import { execFile } from 'child_process'
import { app, BrowserWindow } from 'electron'
import {
  existsSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync
} from 'graceful-fs'
import { join } from 'path'
import { defaultIconColor, logoParts, logoShapes } from 'common/logo'
import type { AppSettings } from 'common/types'
import { backendEvents } from './backend_events'
import { GlobalConfig } from './config'
import { appId, isWindows } from './constants/environment'
import { appFolder, windowIcon } from './constants/paths'
import { portableData, zeroExe } from './constants/portable'
import { logInfo, LogPrefix, logWarning } from './logger'

type Color = [red: number, green: number, blue: number]

/** The logo is drawn on this many pixels in both directions */
const GRID = 32
const SIZES = [16, 24, 32, 48, 64, 128, 256]
const HEADER = 40

const backgrounds: Record<'dark' | 'light', { tile: Color; edge: Color }> = {
  dark: { tile: [14, 12, 15], edge: [38, 32, 38] },
  light: { tile: [244, 241, 238], edge: [206, 200, 196] }
}

function drawGrid(
  logo: keyof typeof logoShapes,
  color: string,
  light: boolean
) {
  const { tile, edge } = backgrounds[light ? 'light' : 'dark']
  const grid: (Color | undefined)[] = []
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const fromSide = Math.min(x, GRID - 1 - x)
      const fromTop = Math.min(y, GRID - 1 - y)
      const corner = fromSide + fromTop
      if (corner < 2) grid.push(undefined)
      else grid.push(!fromSide || !fromTop || corner === 2 ? edge : tile)
    }
  }

  const base = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16))
  const colors = {
    light: base.map((part) => Math.min(255, part + 44)) as Color,
    mark: base as Color,
    shade: base.map((part) => Math.floor(part * 0.62)) as Color
  }
  for (const part of logoParts) {
    const runs = logoShapes[logo][part].matchAll(/M(\d+) (\d+)h(\d+)/g)
    for (const run of runs) {
      const [x, y, width] = run.slice(1).map(Number)
      grid.fill(colors[part], y * GRID + x, y * GRID + x + width)
    }
  }
  return grid
}

/**
 * Every image is stored without compression, so that all icons have the same
 * size and one can be written over another inside Zero.exe.
 */
function drawImage(grid: (Color | undefined)[], size: number) {
  const maskSize = Math.ceil(size / 32) * 4 * size
  const image = Buffer.alloc(HEADER + size * size * 4 + maskSize)
  image.writeUInt32LE(HEADER, 0)
  image.writeInt32LE(size, 4)
  image.writeInt32LE(size * 2, 8)
  image.writeUInt16LE(1, 12)
  image.writeUInt16LE(32, 14)
  image.writeUInt32LE(size * size * 4 + maskSize, 20)

  // Sizes that do not fit the grid are blended from several points
  const points = size % GRID ? 4 : 1
  const position = (pixel: number, point: number) =>
    Math.floor(((pixel * points + point) * GRID) / (size * points))

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0]
      let count = 0
      for (let a = 0; a < points; a++) {
        for (let b = 0; b < points; b++) {
          const color = grid[position(y, a) * GRID + position(x, b)]
          if (!color) continue
          count++
          color.forEach((part, index) => (sum[index] += part))
        }
      }
      if (!count) continue
      const [red, green, blue] = sum.map((part) => Math.floor(part / count))
      const alpha = Math.floor((count * 255) / (points * points))
      // The lowest row comes first
      const at = HEADER + ((size - 1 - y) * size + x) * 4
      image.set([blue, green, red, alpha], at)
    }
  }
  return image
}

export function drawIcon({
  logo = 'worn',
  iconColor = defaultIconColor,
  lightIcon = false
}: Partial<AppSettings>) {
  const grid = drawGrid(logo, iconColor, lightIcon)
  const images = SIZES.map((size) => drawImage(grid, size))

  const head = Buffer.alloc(6 + 16 * SIZES.length)
  head.writeUInt16LE(1, 2)
  head.writeUInt16LE(SIZES.length, 4)
  let offset = head.length
  SIZES.forEach((size, index) => {
    const at = 6 + 16 * index
    head.set([size % 256, size % 256], at)
    head.writeUInt16LE(1, at + 4)
    head.writeUInt16LE(32, at + 6)
    head.writeUInt32LE(images[index].length, at + 8)
    head.writeUInt32LE(offset, at + 12)
    offset += images[index].length
  })
  return { ico: Buffer.concat([head, ...images]), images }
}

/** @returns the program with other icons, or null if it has none to replace */
export function replaceIcons(program: Buffer, images: Buffer[]) {
  const result = Buffer.from(program)
  for (const image of images) {
    const at = program.indexOf(image.subarray(0, 20))
    if (at < 0) return null
    image.copy(result, at)
  }
  return result
}

/**
 * The Zero.exe people see only starts the real one, so it can be changed. It
 * still runs when a game got started from Steam or a shortcut. Windows lets a
 * running program be renamed but not overwritten, so it is swapped.
 */
function colorStarter(images: Buffer[]) {
  const starter = zeroExe()
  if (!portableData || starter === app.getPath('exe')) return
  const next = join(portableData, 'Zero.exe.new')
  const last = join(portableData, 'Zero.exe.old')
  try {
    rmSync(last, { force: true })
    const program = readFileSync(starter)
    const changed = replaceIcons(program, images)
    if (!changed || changed.equals(program)) return

    writeFileSync(next, changed)
    renameSync(starter, last)
    try {
      renameSync(next, starter)
    } catch (error) {
      renameSync(last, starter)
      throw error
    }
    logInfo('Zero.exe has the icon from the settings now', LogPrefix.Backend)
    // Makes the desktop and the folders draw it again
    execFile('ie4uinit.exe', ['-show'], () => undefined)
  } catch (error) {
    logWarning(['Zero.exe keeps its icon:', error], LogPrefix.Backend)
  }
}

const iconFile = join(portableData ?? appFolder, 'icon.ico')

/** The icon for the window and the tray */
export const programIcon = () => (isWindows ? iconFile : windowIcon)

export function initProgramIcon(mainWindow: BrowserWindow) {
  if (!isWindows) return mainWindow.setIcon(windowIcon)

  const update = () => {
    const { ico, images } = drawIcon(GlobalConfig.get().getSettings())
    if (!existsSync(iconFile) || !readFileSync(iconFile).equals(ico)) {
      writeFileSync(iconFile, ico)
    }
    mainWindow.setIcon(iconFile)
    // What Windows uses when Zero gets pinned to the taskbar
    mainWindow.setAppDetails({
      appId,
      appIconPath: iconFile,
      appIconIndex: 0,
      relaunchCommand: `"${zeroExe()}"`,
      relaunchDisplayName: 'Zero'
    })
    return images
  }

  // Zero.exe follows at the next start, the settings say so
  colorStarter(update())
  backendEvents.on('settingChanged', ({ key }) => {
    if (!['logo', 'iconColor', 'lightIcon'].includes(key)) return
    update()
    backendEvents.emit('programIconChanged')
  })
}

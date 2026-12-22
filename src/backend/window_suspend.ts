import type { BrowserWindow } from 'electron'

// The interface is the largest part of Heroic's memory use and is not needed
// while nobody looks at it: launches, downloads and save syncs all run in the
// backend. Its process is ended a moment after the window got hidden or
// minimized, and started again when the window comes back.

const SUSPEND_DELAY_MS = 10_000

// Everything else is requested again by the interface when it starts
const keptChannels = new Set(['showDialog', 'installGame', 'openScreen'])

let window: BrowserWindow | null = null
let timer: NodeJS.Timeout | undefined
let suspended = false
let loading = false
let keptMessages: { channel: string; args: unknown[] }[] = []

const isHidden = () =>
  !!window &&
  !window.isDestroyed() &&
  (!window.isVisible() || window.isMinimized())

function schedule() {
  clearTimeout(timer)
  timer = setTimeout(suspend, SUSPEND_DELAY_MS)
}

function suspend() {
  if (!window || !isHidden() || suspended) return
  // Do not throw away a login the user is in the middle of
  if (/login/i.test(window.webContents.getURL())) return
  suspended = true
  loading = false
  window.webContents.forcefullyCrashRenderer()
}

function resume() {
  clearTimeout(timer)
  if (!window || !suspended || loading) return
  loading = true
  window.webContents.reload()
}

export function initWindowSuspend(mainWindow: BrowserWindow) {
  window = mainWindow
  mainWindow.on('hide', schedule)
  mainWindow.on('minimize', schedule)
  mainWindow.on('show', resume)
  mainWindow.on('restore', resume)
}

/**
 * @returns true if the interface is not running and the message was handled
 */
export function holdMessage(channel: string, args: unknown[]): boolean {
  if (!suspended) return false
  if (keptChannels.has(channel)) keptMessages.push({ channel, args })
  return true
}

/** Has to be called whenever the interface finished starting */
export function onInterfaceReady() {
  suspended = false
  loading = false
  for (const { channel, args } of keptMessages) {
    window?.webContents.send(channel, ...args)
  }
  keptMessages = []
  if (isHidden()) schedule()
}

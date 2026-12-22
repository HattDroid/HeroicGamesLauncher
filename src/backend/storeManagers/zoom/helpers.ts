import * as fs from 'fs'
import { selectedZoomFileGroups, ZoomFileGroups } from 'common/zoomFiles'
import { ZoomDownloadFile } from 'common/types/zoom'
import { ExecResult } from 'common/types'
import { findStartScript } from './install'
import { sep } from 'path'

export function installerLookupError(status?: number): string {
  const detail = status ? `HTTP ${status}` : 'network or auth error'
  return `Zoom installer lookup failed (${detail})`
}

export function missingInstallersError(platform: string): string {
  return `No installers available for ${platform} on this product`
}

export function steamRuntimeForWrappers(
  isNative: boolean,
  steamRuntime: string[] | undefined
): string[] | undefined {
  return isNative && steamRuntime?.length ? [...steamRuntime] : undefined
}

// Files are selected by id in the install modal. Without a selection the
// backend falls back to every game file, which keeps older callers working.
export function resolveZoomInstallSelection(
  files: ZoomFileGroups,
  requestedIds: string[] | undefined,
  missingSelectionError: string
): { selection: ZoomFileGroups; ids: string[] } | { error: string } {
  const ids = requestedIds ?? files.game.map((file) => file.id)
  const selection = selectedZoomFileGroups(files, ids)

  if (!selection.game.length) {
    return { error: missingSelectionError }
  }

  return {
    selection,
    ids: [...selection.game, ...selection.extras].map((file) => file.id)
  }
}

type RunZoomFile = (file: ZoomDownloadFile) => Promise<ExecResult>

// Applies the Linux game files in order. A base archive and a later patch can
// add separate top-level folders, so the start script is looked up after each
// file and the last one found is kept: a later archive that makes the lookup
// ambiguous must not discard an executable that already worked.
export async function applyLinuxGameFiles(
  gameFiles: ZoomDownloadFile[],
  installPath: string,
  run: RunZoomFile,
  log: (message: string) => void
): Promise<{ executable?: string; error?: string }> {
  let executable: string | undefined

  for (const file of gameFiles) {
    const result = await run(file)

    if (result.error) {
      return { error: result.error }
    }

    const found = findStartScript(installPath)
    if (found) {
      executable = found
      await fs.promises.chmod(found, '755')
      log(`Found start script: ${found}`)
    }
  }

  return { executable }
}

/** Re-points a value that lived under the old install path to the new one. */
export function remapInstallPath(
  value: string | undefined,
  previousPath: string,
  newInstallPath: string
): string | undefined {
  if (!value || !previousPath) {
    return value
  }

  // Compare against the folder boundary so `/games/Game` does not claim
  // `/games/Game2/start.sh` as its own.
  const base = previousPath.endsWith(sep)
    ? previousPath
    : `${previousPath}${sep}`
  if (value !== previousPath && !value.startsWith(base)) {
    return value
  }

  if (value === previousPath) {
    return newInstallPath
  }

  return `${newInstallPath}${value.slice(previousPath.length)}`
}

export function withInstallPath<
  T extends { appName?: string; install_path: string; executable?: string }
>(installed: T[], appName: string, newInstallPath: string): T[] | undefined {
  const index = installed.findIndex((game) => game.appName === appName)

  if (index === -1) {
    return undefined
  }

  const updated = [...installed]
  const game = installed[index]
  updated[index] = {
    ...game,
    install_path: newInstallPath,
    // The executable is stored as an absolute path, so moving the game without
    // this leaves the launch pointing at the folder it was moved out of.
    executable: remapInstallPath(
      game.executable,
      game.install_path,
      newInstallPath
    )
  }

  return updated
}

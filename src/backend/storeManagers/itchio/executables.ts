import {
  chmodSync,
  closeSync,
  existsSync,
  lstatSync,
  openSync,
  readSync,
  readdirSync
} from 'graceful-fs'
import { LogPrefix, logWarning } from 'backend/logger'
import { basename, join } from 'path'

// butlerd heals executable bits on download, but syncs, imports and older
// butler builds can still leave a native binary or script without them.
export function ensureExecutablePermission(
  executable: string | undefined,
  platformKey: ButlerdPlatformKey | undefined
): void {
  if (!executable) return
  if (platformKey !== 'linux' && platformKey !== 'osx') return
  if (platformKey === 'osx' && executable.endsWith('.app')) return
  try {
    chmodSync(executable, 0o755)
  } catch (err) {
    logWarning(
      `itch.io: could not make ${executable} executable: ${
        (err as Error).message
      }`,
      LogPrefix.Itchio
    )
  }
}

export type ButlerdPlatformKey = 'windows' | 'linux' | 'osx'

export interface ButlerdVerdictCandidate {
  path: string
  size?: number
  depth?: number
  // butlerd flavor: 'linux'|'macos'|'windows'|'love'|'jar'|'html'|'script'|...
  flavor?: string
  arch?: string
  scriptInfo?: unknown
  // butlerd sets `symbols: true` for unstripped player builds. The server
  // upload metadata spells the field in snake_case.
  linuxInfo?: { symbols?: boolean }
  linux_info?: { symbols?: boolean }
}

export interface ButlerdVerdict {
  basePath?: string
  candidates?: ButlerdVerdictCandidate[]
}

// Non-game Windows exes commonly shipped alongside the actual binary.
// Catches Unity (UnityCrashHandler64.exe), Unreal (CrashReportClient.exe),
// Chromium (crashpad_handler.exe), generic *crash_report* variants, and
// installers/uninstallers. Without this, size-sorted picks can land on
// the crash handler instead of the game.
export const WINDOWS_AUX_EXE_RE = /uninst|crash(.?report|handler|pad)|setup/i

// Unity Linux builds ship `UnityPlayer_s.debug` / `LinuxPlayer_s.debug` next
// to the real entry point. Those are ELF debug shared objects, larger than
// the game binary, so a size-based pick launches the debug file and it
// crashes on start.
const DEBUG_SYMBOL_FILE_RE = /\.debug$/i

export function isDebugSymbolFile(path: string): boolean {
  return DEBUG_SYMBOL_FILE_RE.test(path)
}

function isDebugSymbolCandidate(candidate: ButlerdVerdictCandidate): boolean {
  return (
    candidate.linuxInfo?.symbols === true ||
    candidate.linux_info?.symbols === true ||
    isDebugSymbolFile(candidate.path)
  )
}

const FLAVOR_BY_KEY: Record<ButlerdPlatformKey, string> = {
  osx: 'macos',
  linux: 'linux',
  windows: 'windows'
}

const bySize = (a: ButlerdVerdictCandidate, b: ButlerdVerdictCandidate) =>
  (b.size ?? 0) - (a.size ?? 0)

// Entry-point scripts live at the top of the folder, so prefer the
// shallowest when there is more than one script candidate.
const byDepthThenSize = (
  a: ButlerdVerdictCandidate,
  b: ButlerdVerdictCandidate
) =>
  (a.depth ?? Infinity) - (b.depth ?? Infinity) || (b.size ?? 0) - (a.size ?? 0)

// butlerd reports a shebang script as flavor 'script', not 'linux'. The
// flavor alone is not enough: newer payloads also set scriptInfo, and the
// path ending in .sh covers older ones.
function isLinuxScript(candidate: ButlerdVerdictCandidate): boolean {
  if (candidate.flavor !== 'script') return false
  return (
    candidate.path.toLowerCase().endsWith('.sh') ||
    Boolean(candidate.scriptInfo)
  )
}

function pickLinuxCandidate(
  candidates: ButlerdVerdictCandidate[]
): ButlerdVerdictCandidate | undefined {
  const linux = candidates.filter(
    (c) => c.flavor === 'linux' && !isDebugSymbolCandidate(c)
  )
  if (linux.length > 0) return linux.slice().sort(bySize)[0]

  const scripts = candidates.filter(isLinuxScript)
  if (scripts.length > 0) return scripts.slice().sort(byDepthThenSize)[0]

  // Jar/love have no dedicated launch path yet, but they are still better
  // targets than game data. Never fall back to html or arbitrary files.
  const bundles = candidates.filter(
    (c) => c.flavor === 'jar' || c.flavor === 'love'
  )
  if (bundles.length > 0) return bundles.slice().sort(bySize)[0]

  return undefined
}

// Pick a launchable candidate from butlerd's verdict. Linux gets its own
// flavor order; Windows and macOS keep the previous behavior of preferring
// the native flavor and then the largest file.
export function pickLaunchCandidate(
  verdict: ButlerdVerdict | undefined,
  platformKey: ButlerdPlatformKey
): ButlerdVerdictCandidate | undefined {
  const candidates = verdict?.candidates ?? []
  if (candidates.length === 0) return undefined

  if (platformKey === 'linux') {
    return pickLinuxCandidate(candidates)
  }

  const desiredFlavor = FLAVOR_BY_KEY[platformKey]
  const native = candidates.filter((c) => c.flavor === desiredFlavor)
  const pool = native.length ? native : candidates
  // On Windows, butlerd can return e.g. UnityCrashHandler64.exe as the
  // largest candidate. Strip those out, but fall back to the unfiltered
  // pool if filtering would leave nothing to launch.
  const filtered =
    platformKey === 'windows'
      ? pool.filter((c) => !WINDOWS_AUX_EXE_RE.test(basename(c.path)))
      : pool
  const finalPool = filtered.length ? filtered : pool
  return finalPool.slice().sort(bySize)[0]
}

const MAX_SCAN_DEPTH = 4
const LINUX_EXCLUDED_EXTENSIONS = [
  '.so',
  '.dylib',
  '.dll',
  '.a',
  '.o',
  '.dat',
  '.pak',
  '.pck',
  '.jar',
  '.love',
  '.html',
  '.bin'
]
// Installers are auxiliary files too; without this a top-level install.sh
// can beat the real binary deeper in the tree.
const LINUX_AUXILIARY_RE = /^(install|setup|unins)/i

type ExecutableHit = {
  path: string
  size: number
  depth: number
  isShellScript: boolean
}

// `.app` is a directory; spawn() needs the inner Mach-O at
// Contents/MacOS/<bin>. Returns the largest executable-bit file there
// (helpers are usually small).
export function resolveAppBundleExecutable(
  appBundlePath: string
): { path: string; size: number } | undefined {
  const macOsDir = join(appBundlePath, 'Contents', 'MacOS')
  let entries: string[]
  try {
    entries = readdirSync(macOsDir)
  } catch {
    return undefined
  }
  let best: { path: string; size: number } | undefined
  for (const name of entries) {
    if (name.startsWith('.')) continue
    const full = join(macOsDir, name)
    try {
      const s = lstatSync(full)
      if (s.isSymbolicLink()) continue
      if (!s.isFile() || (s.mode & 0o111) === 0) continue
      if (!best || s.size > best.size) best = { path: full, size: s.size }
    } catch {
      /* ignore */
    }
  }
  return best
}

// Linux uploads often ship assets and shared libraries next to the real
// entry point, so a size-sorted walk picks the wrong file. Keep only ELF
// binaries and shebang scripts, and skip the usual library/data folders.
function isLinuxExecutableContent(path: string): boolean {
  let fd: number | undefined
  try {
    fd = openSync(path, 'r')
    const header = Buffer.alloc(256)
    const bytes = readSync(fd, header, 0, header.length, 0)
    if (bytes >= 4) {
      const isElf =
        header[0] === 0x7f &&
        header[1] === 0x45 &&
        header[2] === 0x4c &&
        header[3] === 0x46
      if (isElf) return true
    }
    if (bytes < 2 || header[0] !== 0x23 || header[1] !== 0x21) return false
    let i = 2
    while (i < bytes && (header[i] === 0x20 || header[i] === 0x09)) i++
    // Require an absolute interpreter path: "#!RP6502" is not a script.
    return i < bytes && header[i] === 0x2f
  } catch {
    return false
  } finally {
    if (fd !== undefined) {
      try {
        closeSync(fd)
      } catch {
        /* ignore */
      }
    }
  }
}

function isExcludedLinuxLibraryDir(name: string): boolean {
  return /^lib(?:s|32|64|x32)?$/i.test(name)
}

function isExcludedLinuxFile(name: string): boolean {
  const lower = name.toLowerCase()
  if (LINUX_AUXILIARY_RE.test(lower)) return true
  if (isDebugSymbolFile(lower)) return true
  if (lower.includes('.so.')) return true
  return LINUX_EXCLUDED_EXTENSIONS.some((extension) =>
    lower.endsWith(extension)
  )
}

function compareLinuxHits(a: ExecutableHit, b: ExecutableHit): number {
  return (
    a.depth - b.depth ||
    b.size - a.size ||
    Number(b.isShellScript) - Number(a.isShellScript)
  )
}

// Walked only when butlerd's verdict is empty.
export function scanForExecutable(
  folder: string,
  platformKey: ButlerdPlatformKey
): string | undefined {
  if (!folder || !existsSync(folder)) return undefined
  const hits: ExecutableHit[] = []

  const walk = (dir: string, depth: number): void => {
    let entries: string[]
    try {
      entries = readdirSync(dir)
    } catch {
      return
    }
    for (const name of entries) {
      if (platformKey === 'linux' && name.startsWith('.')) continue
      const full = join(dir, name)
      let s: ReturnType<typeof lstatSync>
      try {
        s = lstatSync(full)
      } catch {
        continue
      }
      if (s.isSymbolicLink()) continue
      if (s.isDirectory()) {
        if (platformKey === 'osx' && name.endsWith('.app')) {
          const inner = resolveAppBundleExecutable(full)
          if (inner) {
            hits.push({
              path: inner.path,
              size: inner.size,
              depth,
              isShellScript: false
            })
          }
          continue
        }
        if (
          depth < MAX_SCAN_DEPTH &&
          !(platformKey === 'linux' && isExcludedLinuxLibraryDir(name))
        ) {
          walk(full, depth + 1)
        }
        continue
      }
      if (!s.isFile()) continue

      if (platformKey === 'windows') {
        if (!name.toLowerCase().endsWith('.exe')) continue
        if (WINDOWS_AUX_EXE_RE.test(name)) continue
        hits.push({
          path: full,
          size: s.size,
          depth,
          isShellScript: false
        })
      } else if (platformKey === 'linux') {
        if (isExcludedLinuxFile(name)) continue
        if (!isLinuxExecutableContent(full)) continue
        hits.push({
          path: full,
          size: s.size,
          depth,
          isShellScript: name.toLowerCase().endsWith('.sh')
        })
      }
    }
  }

  walk(folder, 0)
  if (hits.length === 0) return undefined
  const sorted =
    platformKey === 'linux'
      ? hits.slice().sort(compareLinuxHits)
      : hits.slice().sort((a, b) => b.size - a.size)
  return sorted[0].path
}

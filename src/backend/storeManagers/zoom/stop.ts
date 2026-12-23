import {
  accessSync,
  constants,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  statSync
} from 'node:fs'
import { basename, join, resolve, sep } from 'node:path'

export interface NativeProcess {
  pid: number
  ppid: number
  cmdline: string[]
  cwd?: string
  executable?: string
}

const attempt = <T>(read: () => T): T | undefined => {
  try {
    return read()
  } catch {
    // The process or file is gone, or belongs to another user
    return undefined
  }
}

/**
 * Reads the process table from /proc. Only own processes are readable, which
 * is enough: the game runs as the same user as Zero.
 */
export function readNativeProcesses(procRoot = '/proc'): NativeProcess[] {
  const entries = attempt(() => readdirSync(procRoot)) ?? []
  return entries.flatMap((entry) => {
    if (!/^\d+$/.test(entry)) return []
    const base = join(procRoot, entry)

    const process = attempt(() => {
      const status = readFileSync(join(base, 'status'), 'utf-8')
      return {
        pid: Number(entry),
        ppid: Number(/^PPid:\s+(\d+)$/m.exec(status)?.[1]),
        cmdline: readFileSync(join(base, 'cmdline'), 'utf-8')
          .split('\0')
          .filter(Boolean),
        cwd: attempt(() => readlinkSync(join(base, 'cwd'))),
        executable: attempt(() =>
          readlinkSync(join(base, 'exe')).replace(/ \(deleted\)$/, '')
        )
      }
    })
    return process && Number.isFinite(process.ppid) ? [process] : []
  })
}

const resolveExistingPath = (path: string) =>
  attempt(() => realpathSync(path)) ?? resolve(path)

const isRegularFile = (path: string) =>
  attempt(() => statSync(path).isFile()) ?? false

const isExecutableFile = (path: string) =>
  attempt(() => {
    accessSync(path, constants.X_OK)
    return true
  }) ?? false

// Scripts can be run without the executable bit when they are handed to an
// interpreter, for example `bash /path/install/start.sh`.
const scriptInterpreters = new Set([
  'bash',
  'sh',
  'dash',
  'zsh',
  'ksh',
  'fish',
  'csh',
  'tcsh',
  'python',
  'python3',
  'perl',
  'ruby',
  'php',
  'node',
  'java',
  'mono',
  'love',
  'env'
])

/**
 * Finds the native game's processes. Zero aborts the direct child first, so
 * a launcher script may already be gone and its children reparented; matching
 * by executable path and script argument still finds them.
 */
export function findNativeGamePids(
  processes: NativeProcess[],
  executable: string,
  installPath: string
): number[] {
  const installDir = resolveExistingPath(installPath)
  const executablePath = resolveExistingPath(resolve(installDir, executable))
  const isInstalled = (path: string) =>
    path === installDir || path.startsWith(`${installDir}${sep}`)

  const matches = ({ cmdline, cwd, executable }: NativeProcess) => {
    if (executable && isInstalled(resolveExistingPath(executable))) return true

    const [command] = cmdline
    if (!command) return false
    const isInterpreter = scriptInterpreters.has(basename(command))

    return (
      cmdline.slice(0, 2).some((argument) => {
        const path = resolveExistingPath(resolve(cwd ?? '/', argument))
        return (
          (path === executablePath || isInstalled(path)) &&
          isRegularFile(path) &&
          (isInterpreter || isExecutableFile(path))
        )
      }) ||
      (!!cwd && isInterpreter && isInstalled(resolveExistingPath(cwd)))
    )
  }

  const pids = new Set(processes.filter(matches).map(({ pid }) => pid))
  // A set also visits what is added while going through it
  for (const parent of pids) {
    for (const { pid, ppid } of processes) if (ppid === parent) pids.add(pid)
  }

  return [...pids].sort((a, b) => a - b)
}

interface StopNativeGameOptions {
  readProcesses?: () => NativeProcess[]
  kill?: (pid: number, signal?: NodeJS.Signals) => void
}

/**
 * Terminates every process of a native Linux game. Returns the pids that were
 * signalled. A process that already exited is ignored.
 */
export function stopNativeGame(
  executable: string,
  installPath: string,
  {
    readProcesses = readNativeProcesses,
    kill = (pid, signal) => process.kill(pid, signal)
  }: StopNativeGameOptions = {}
): number[] {
  return findNativeGamePids(readProcesses(), executable, installPath)
    .reverse()
    .filter(
      (pid) =>
        pid !== process.pid &&
        attempt(() => {
          kill(pid, 'SIGTERM')
          return true
        })
    )
}

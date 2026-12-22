import { genericSpawnWrapper } from './os/processes'
import { access } from 'fs/promises'
import { join } from 'path'
import type { Path } from 'backend/schemas'
import { z } from 'zod'
import { userInfo } from 'os'
import { promises as fsp } from 'graceful-fs'
import { logError } from 'backend/logger'
import { isFlatpak } from 'backend/constants/environment'

async function getDiskInfo_unix(path: Path): Promise<DiskInfo> {
  const rootPath = await findFirstExistingPath(path)

  const { stdout } = await genericSpawnWrapper('df', ['-P', '-k', rootPath])
  const lineSplit = stdout.split('\n')[1].split(/\s+/)
  const [, totalSpaceKiBStr, , freeSpaceKiBStr] = lineSplit
  return {
    totalSpace: Number(totalSpaceKiBStr ?? 0) * 1024,
    freeSpace: Number(freeSpaceKiBStr ?? 0) * 1024
  }
}

/**
 * Finds the first existing path in the path's hierarchy
 * @example
 * findFirstExistingPath('/foo/bar/baz')
 * // => '/foo/bar/baz' if it exists, otherwise '/foo/bar', otherwise '/foo', otherwise '/'
 */
async function findFirstExistingPath(path: Path): Promise<Path> {
  let maybeExistingPath = path
  while (!(await isWritable_unix(maybeExistingPath))) {
    maybeExistingPath = join(maybeExistingPath, '..') as Path
  }
  return maybeExistingPath
}

async function isWritable_unix(path: Path): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false
  )
}

export { getDiskInfo_unix, isWritable_unix }

const Win32_LogicalDisk = z.object({
  Caption: z.string(),
  FreeSpace: z.number().nullable(),
  Size: z.number().nullable()
})
type Win32_LogicalDisk = z.infer<typeof Win32_LogicalDisk>

const AccessControlEntry = z.object({
  FileSystemRights: z.number(),
  IdentityReference: z
    .object({ Value: z.string() })
    .transform((obj) => obj.Value)
})
type AccessControlEntry = z.infer<typeof AccessControlEntry>
// Taken from https://learn.microsoft.com/en-us/dotnet/api/system.security.accesscontrol.filesystemrights
const FileSystemRightModify = 197055

async function getDiskInfo_windows(path: Path): Promise<DiskInfo> {
  const { stdout } = await genericSpawnWrapper('powershell', [
    'Get-CimInstance',
    '-Class',
    'Win32_LogicalDisk',
    '-Property',
    'Caption,FreeSpace,Size',
    '|',
    'Select-Object',
    'Caption,FreeSpace,Size',
    '|',
    'ConvertTo-Json',
    '-Compress'
  ])

  let parsedDisks: Win32_LogicalDisk[]
  try {
    const parsed = Win32_LogicalDisk.or(Win32_LogicalDisk.array()).parse(
      JSON.parse(stdout)
    )
    if (Array.isArray(parsed)) parsedDisks = parsed
    else parsedDisks = [parsed]
  } catch {
    parsedDisks = []
  }

  for (const disk of parsedDisks) {
    // Disk drives without media inserted will have "null" as their FreeSpace &
    // Size. We can just skip those
    if (!disk.FreeSpace || !disk.Size) continue

    if (path.startsWith(disk.Caption))
      return { freeSpace: disk.FreeSpace, totalSpace: disk.Size }
  }

  return { freeSpace: 0, totalSpace: 0 }
}

async function isWritable_windows(path: Path): Promise<boolean> {
  const { stdout } = await genericSpawnWrapper('powershell', [
    '(Get-Acl',
    `${path}).Access`,
    '|',
    'Select-Object',
    'FileSystemRights,IdentityReference',
    '|',
    'ConvertTo-Json',
    '-Compress'
  ])

  let parsedAccess: AccessControlEntry[]
  try {
    parsedAccess = AccessControlEntry.array().parse(JSON.parse(stdout))
  } catch {
    return false
  }

  const userName = userInfo().username
  const userAccess = parsedAccess.find((entry) =>
    entry.IdentityReference.endsWith(userName)
  )
  if (!userAccess) return false

  // "Modify" should include everything we need
  return (
    (userAccess.FileSystemRights & FileSystemRightModify) ===
    FileSystemRightModify
  )
}

export { getDiskInfo_windows, isWritable_windows }

/**
 * Reads the last `n` bytes of a file as a Buffer.
 * If the file is smaller than `n` bytes, the whole file is read.
 */
export async function readLastBytes(path: string, n: number): Promise<Buffer> {
  let fileHandle: fsp.FileHandle | undefined
  try {
    fileHandle = await fsp.open(path, 'r')
    const { size: fileSize } = await fileHandle.stat()
    const bytesToRead = Math.min(fileSize, n)
    const position = fileSize - bytesToRead

    const buffer = Buffer.alloc(bytesToRead)
    await fileHandle.read(buffer, 0, bytesToRead, position)
    return buffer
  } catch (error) {
    logError(`Error reading last bytes of ${path}: ${error}`)
    throw error
  } finally {
    if (fileHandle !== undefined) {
      await fileHandle.close()
    }
  }
}

interface DiskInfo {
  freeSpace: number
  totalSpace: number
}

/**
 * Gathers information about the disk `path` is on.
 * `path` does not have to exist.
 */
async function getDiskInfo(path: Path): Promise<DiskInfo> {
  switch (process.platform) {
    case 'linux':
    case 'darwin': {
      return getDiskInfo_unix(path)
    }
    case 'win32': {
      return getDiskInfo_windows(path)
    }
    default:
      return { freeSpace: 0, totalSpace: 0 }
  }
}

async function isWritable(path: Path): Promise<boolean> {
  switch (process.platform) {
    case 'linux':
    case 'darwin': {
      return isWritable_unix(path)
    }
    case 'win32': {
      return isWritable_windows(path)
    }
    default:
      return false
  }
}

const isAccessibleWithinFlatpakSandbox = (path: Path): boolean =>
  !isFlatpak || !path.startsWith(process.env.XDG_RUNTIME_DIR || '/run/user/')

export { getDiskInfo, isWritable, isAccessibleWithinFlatpakSandbox }
export type { DiskInfo }

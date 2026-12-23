import {
  closeSync,
  createReadStream,
  createWriteStream,
  mkdirSync,
  openSync,
  readSync,
  rmSync,
  statSync,
  symlinkSync
} from 'graceful-fs'
import { dirname, isAbsolute, resolve, sep } from 'path'
import type { Readable } from 'stream'
import { text } from 'stream/consumers'
import { pipeline } from 'stream/promises'
import { Entry, open as openZip, ZipFile } from 'yauzl'
import { LogPrefix, logInfo } from 'backend/logger'

const ZIP_LOCAL_FILE_SIGNATURE = 0x04034b50
const ZIP_END_OF_CENTRAL_DIRECTORY_SIGNATURE = 0x06054b50
const ZIP64_END_OF_CENTRAL_DIRECTORY_SIGNATURE = 0x06064b50
const ZIP64_END_OF_CENTRAL_DIRECTORY_LOCATOR_SIGNATURE = 0x07064b50

const ZIP_END_OF_CENTRAL_DIRECTORY_SIZE = 22
const ZIP_MAX_COMMENT_SIZE = 0xffff
const ZIP64_END_OF_CENTRAL_DIRECTORY_SIZE = 56
const ZIP64_END_OF_CENTRAL_DIRECTORY_LOCATOR_SIZE = 20
const EMBEDDED_ZIP_TRAILER_SIZE = 64 * 1024
const MOJOSETUP_PAYLOAD_PREFIX = 'data/'
const MOJOSETUP_ENTRY_NAMES = [
  'scripts/mojosetup_mainline.lua',
  'scripts/mojosetup_mainline.luac'
]

type ArchiveKind =
  | 'zip'
  | 'tar'
  | 'gzip'
  | 'bzip2'
  | 'xz'
  | 'elf'
  | 'script'
  | 'pe'

interface EmbeddedZip {
  offset: number
  centralDirectoryTail: Buffer
}

function readFileSlice(
  filePath: string,
  position: number,
  length: number
): Buffer {
  const descriptor = openSync(filePath, 'r')
  try {
    const buffer = Buffer.alloc(length)
    const bytesRead = readSync(descriptor, buffer, 0, length, position)
    return buffer.subarray(0, bytesRead)
  } finally {
    closeSync(descriptor)
  }
}

function lastSignatureIndex(buffer: Buffer, signature: number): number {
  for (let index = buffer.length - 4; index >= 0; index--) {
    if (buffer.readUInt32LE(index) === signature) {
      return index
    }
  }
  return -1
}

const ARCHIVE_SIGNATURES: [ArchiveKind, number, Buffer][] = [
  ['zip', 0, Buffer.from('PK\x03\x04')],
  ['zip', 0, Buffer.from('PK\x05\x06')],
  ['elf', 0, Buffer.from('\x7fELF')],
  ['gzip', 0, Buffer.from([0x1f, 0x8b])],
  ['bzip2', 0, Buffer.from('BZh')],
  ['xz', 0, Buffer.from([0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00])],
  ['tar', 257, Buffer.from('ustar')],
  ['script', 0, Buffer.from('#!')],
  ['pe', 0, Buffer.from('MZ')]
]

export function detectArchiveKind(filePath: string): ArchiveKind | undefined {
  const header = readFileSlice(filePath, 0, 512)
  return ARCHIVE_SIGNATURES.find(([, offset, magic]) =>
    header.subarray(offset, offset + magic.length).equals(magic)
  )?.[0]
}

/**
 * Humble's old Linux downloads (MojoSetup) are ELF installers with a ZIP
 * payload appended. The ZIP offsets are relative to the start of the ZIP, so
 * yauzl cannot open the file directly; find where the embedded archive starts.
 */
function locateEmbeddedZip(archivePath: string): EmbeddedZip | undefined {
  const { size } = statSync(archivePath)
  const tailLength = Math.min(
    size,
    ZIP_END_OF_CENTRAL_DIRECTORY_SIZE +
      ZIP_MAX_COMMENT_SIZE +
      ZIP64_END_OF_CENTRAL_DIRECTORY_LOCATOR_SIZE +
      ZIP64_END_OF_CENTRAL_DIRECTORY_SIZE
  )
  if (tailLength < ZIP_END_OF_CENTRAL_DIRECTORY_SIZE) {
    return undefined
  }

  const tail = readFileSlice(archivePath, size - tailLength, tailLength)
  const eocdIndex = lastSignatureIndex(
    tail,
    ZIP_END_OF_CENTRAL_DIRECTORY_SIGNATURE
  )
  if (eocdIndex < 0) {
    return undefined
  }

  const eocdPosition = size - tailLength + eocdIndex
  let centralDirectorySize = tail.readUInt32LE(eocdIndex + 12)
  let centralDirectoryOffset = tail.readUInt32LE(eocdIndex + 16)
  let centralDirectoryEnd = eocdPosition

  const needsZip64 =
    centralDirectorySize === 0xffffffff ||
    centralDirectoryOffset === 0xffffffff ||
    tail.readUInt16LE(eocdIndex + 10) === 0xffff

  if (needsZip64) {
    const locatorPosition =
      eocdPosition - ZIP64_END_OF_CENTRAL_DIRECTORY_LOCATOR_SIZE
    if (locatorPosition < 0) {
      return undefined
    }
    const locator = readFileSlice(
      archivePath,
      locatorPosition,
      ZIP64_END_OF_CENTRAL_DIRECTORY_LOCATOR_SIZE
    )
    if (
      locator.length < ZIP64_END_OF_CENTRAL_DIRECTORY_LOCATOR_SIZE ||
      locator.readUInt32LE(0) !==
        ZIP64_END_OF_CENTRAL_DIRECTORY_LOCATOR_SIGNATURE
    ) {
      return undefined
    }

    // The locator offset is relative to the start of the embedded archive in
    // these bundles, so locate the zip64 EOCD record right before the locator.
    const searchLength = Math.min(locatorPosition, EMBEDDED_ZIP_TRAILER_SIZE)
    const search = readFileSlice(
      archivePath,
      locatorPosition - searchLength,
      searchLength
    )
    const zip64Position = findZip64EndRecord(
      archivePath,
      search,
      locatorPosition - searchLength,
      locatorPosition
    )
    if (zip64Position === undefined) {
      return undefined
    }

    const record = readFileSlice(
      archivePath,
      zip64Position,
      ZIP64_END_OF_CENTRAL_DIRECTORY_SIZE
    )
    if (record.length < ZIP64_END_OF_CENTRAL_DIRECTORY_SIZE) {
      return undefined
    }
    centralDirectorySize = Number(record.readBigUInt64LE(40))
    centralDirectoryOffset = Number(record.readBigUInt64LE(48))
    centralDirectoryEnd = zip64Position
  }

  const offset =
    centralDirectoryEnd - centralDirectorySize - centralDirectoryOffset
  if (offset <= 0 || offset >= size) {
    return undefined
  }

  const localHeader = readFileSlice(archivePath, offset, 4)
  if (
    localHeader.length < 4 ||
    localHeader.readUInt32LE(0) !== ZIP_LOCAL_FILE_SIGNATURE
  ) {
    return undefined
  }

  // The installer markers sit at the end of the central directory, so a
  // bounded tail is enough and keeps huge archives from being fully buffered.
  const tailSize = Math.min(centralDirectorySize, EMBEDDED_ZIP_TRAILER_SIZE)
  const centralDirectoryTail = readFileSlice(
    archivePath,
    centralDirectoryEnd - tailSize,
    tailSize
  )

  return { offset, centralDirectoryTail }
}

function findZip64EndRecord(
  archivePath: string,
  search: Buffer,
  searchStart: number,
  locatorPosition: number
): number | undefined {
  for (let index = search.length - 4; index >= 0; index--) {
    if (
      search.readUInt32LE(index) !== ZIP64_END_OF_CENTRAL_DIRECTORY_SIGNATURE
    ) {
      continue
    }
    const position = searchStart + index
    const record = readFileSlice(
      archivePath,
      position,
      ZIP64_END_OF_CENTRAL_DIRECTORY_SIZE
    )
    if (record.length < ZIP64_END_OF_CENTRAL_DIRECTORY_SIZE) {
      continue
    }
    const recordSize = Number(record.readBigUInt64LE(4))
    if (position + 12 + recordSize === locatorPosition) {
      return position
    }
  }
  return undefined
}

function isMojoSetupBundle(embedded: EmbeddedZip): boolean {
  return MOJOSETUP_ENTRY_NAMES.some((name) =>
    embedded.centralDirectoryTail.includes(name)
  )
}

/**
 * Extract the game payload from a MojoSetup self-extracting installer.
 * Returns false when the file is not one of those bundles.
 */
export async function extractMojoSetupBundle(
  archivePath: string,
  destination: string
): Promise<boolean> {
  const embedded = locateEmbeddedZip(archivePath)
  if (!embedded || !isMojoSetupBundle(embedded)) {
    return false
  }

  mkdirSync(destination, { recursive: true })
  const payloadPath = `${archivePath}.payload.zip`
  logInfo(
    [`Extracting embedded MojoSetup payload from ${archivePath}`],
    LogPrefix.HumbleBundle
  )

  try {
    await pipeline(
      createReadStream(archivePath, { start: embedded.offset }),
      createWriteStream(payloadPath)
    )
    await extractZip(payloadPath, destination, MOJOSETUP_PAYLOAD_PREFIX)
  } finally {
    rmSync(payloadPath, { force: true })
  }

  return true
}

const openEntry = (zipFile: ZipFile, entry: Entry) =>
  new Promise<Readable>((resolvePromise, reject) =>
    zipFile.openReadStream(entry, (error, stream) =>
      stream
        ? resolvePromise(stream)
        : reject(error ?? new Error(`Could not read ${entry.fileName}`))
    )
  )

async function extractEntry(
  zipFile: ZipFile,
  entry: Entry,
  name: string,
  destination: string
) {
  const root = resolve(destination) + sep
  const target = resolve(destination, name)
  if (!target.startsWith(root)) {
    throw new Error(`Zip entry escapes the destination: ${entry.fileName}`)
  }
  if (name.endsWith('/')) {
    mkdirSync(target, { recursive: true })
    return
  }
  mkdirSync(dirname(target), { recursive: true })

  const mode = (entry.externalFileAttributes >>> 16) & 0xffff
  const stream = await openEntry(zipFile, entry)
  if ((mode & 0o170000) !== 0o120000) {
    await pipeline(
      stream,
      createWriteStream(target, { mode: mode & 0o777 || 0o644 })
    )
    return
  }

  const linkTarget = await text(stream)
  if (
    isAbsolute(linkTarget) ||
    !resolve(dirname(target), linkTarget).startsWith(root)
  ) {
    throw new Error(`Zip symlink escapes the destination: ${entry.fileName}`)
  }
  rmSync(target, { force: true })
  symlinkSync(linkTarget, target)
}

/**
 * With a prefix, only the entries below it are extracted and it is left out of
 * their paths: the game files of a MojoSetup bundle live under `data/`.
 */
export function extractZip(
  archivePath: string,
  destination: string,
  prefix = ''
): Promise<void> {
  return new Promise((resolvePromise, reject) => {
    openZip(archivePath, { lazyEntries: true }, (openError, zipFile) => {
      if (openError || !zipFile) {
        reject(openError ?? new Error(`Could not open zip: ${archivePath}`))
        return
      }

      const fail = (error: Error) => {
        zipFile.close()
        reject(error)
      }

      zipFile.on('error', fail)
      zipFile.on('end', () => resolvePromise())
      zipFile.on('entry', (entry: Entry) => {
        const name = entry.fileName.replace(/\\/g, '/')
        if (!name.startsWith(prefix) || name === prefix) {
          zipFile.readEntry()
          return
        }
        extractEntry(
          zipFile,
          entry,
          name.slice(prefix.length),
          destination
        ).then(() => zipFile.readEntry(), fail)
      })

      zipFile.readEntry()
    })
  })
}

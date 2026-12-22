import type { Runner } from 'common/types'

async function formatLogMessage(
  message: unknown,
  logLevel: LogLevel,
  logPrefix: LogPrefix
): Promise<string> {
  const prefixes: string[] = []

  const now = new Date()
  const timePrefix = [now.getHours(), now.getMinutes(), now.getSeconds()]
    .map((n) => n.toString().padStart(2, '0'))
    .join(':')
  prefixes.push(`(${timePrefix})`)

  const logLevelPrefix = `[${logLevel}]:`.padEnd(MaxLogLevelLength + 3, ' ')
  prefixes.push(logLevelPrefix)

  if (logPrefix)
    prefixes.push(`[${logPrefix}]:`.padEnd(MaxLogPrefixLength + 3, ' '))

  const joinedPrefixes = prefixes.join(' ')
  const messageStr = await convertUnknownToString(message)
  // HACK: Return an empty string if `messageStr` is empty. This is done to skip
  //       logging completely if we only have (usually hardcoded) prefixes
  if (!messageStr.length) return ''
  return `${joinedPrefixes} ${messageStr}`
}

async function convertUnknownToString(message: unknown): Promise<string> {
  if (Array.isArray(message)) {
    const messageParts = await Promise.all(message.map(convertUnknownToString))
    return messageParts.join(' ')
  }

  if (
    typeof message === 'string' ||
    typeof message === 'number' ||
    typeof message === 'boolean'
  )
    return message.toString()

  if (message instanceof Promise) return convertUnknownToString(await message)
  if (message instanceof Error) return message.stack ?? message.message

  return JSON.stringify(message, null, 2)
}

export { formatLogMessage }

type RunnerOrComet = Runner | 'comet'

interface FullLogOptions {
  prefix?: LogPrefix
  forceLog?: boolean
}
type LogOptions = FullLogOptions | LogPrefix

export type { RunnerOrComet, LogOptions }

const LogPrefix = {
  General: '',
  Legendary: 'Legendary',
  Gog: 'Gog',
  Nile: 'Nile',
  Zoom: 'Zoom',
  Itchio: 'Itchio',
  Steam: 'Steam',
  WineDownloader: 'WineDownloader',
  ToolInstaller: 'ToolInstaller',
  GlobalConfig: 'GlobalConfig',
  GameConfig: 'GameConfig',
  ProtocolHandler: 'ProtocolHandler',
  Frontend: 'Frontend',
  Backend: 'Backend',
  Runtime: 'Runtime',
  Shortcuts: 'Shortcuts',
  WineTricks: 'Winetricks',
  Connection: 'Connection',
  DownloadManager: 'DownloadManager',
  ExtraGameInfo: 'ExtraGameInfo',
  Sideload: 'Sideload',
  LogUploader: 'LogUploader',
  ImportExport: 'ImportExport',
  HumbleBundle: 'HumbleBundle'
}
type LogPrefix = (typeof LogPrefix)[keyof typeof LogPrefix]

const MaxLogPrefixLength = Math.max(
  ...Object.values(LogPrefix).map((prefix) => prefix.length)
)

const RunnerToLogPrefixMap: Record<Runner, LogPrefix> = {
  legendary: LogPrefix.Legendary,
  gog: LogPrefix.Gog,
  nile: LogPrefix.Nile,
  sideload: LogPrefix.Sideload,
  zoom: LogPrefix.Zoom,
  itchio: LogPrefix.Itchio,
  steam: LogPrefix.Steam,
  'humble-bundle': LogPrefix.HumbleBundle
}

const LogLevel = ['DEBUG', 'INFO', 'WARNING', 'ERROR'] as const
type LogLevel = (typeof LogLevel)[number]

const MaxLogLevelLength = Math.max(...LogLevel.map((level) => level.length))

export {
  LogPrefix,
  MaxLogPrefixLength,
  RunnerToLogPrefixMap,
  LogLevel,
  MaxLogLevelLength
}

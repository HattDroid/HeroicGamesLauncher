import { GameConfig } from 'backend/game_config'
import { GlobalConfig } from 'backend/config'
import { formatSystemInfo, getSystemInfo } from 'backend/utils/systeminfo'
import { backendEvents } from 'backend/backend_events'

import {
  LogPrefix,
  RunnerToLogPrefixMap,
  type RunnerOrComet,
  GameLogType,
  getLogFilePath
} from './formatter'
import LogWriter from './log_writer'

import type { Runner } from 'common/types'

let appLogWriter: LogWriter
const runnerLogWriters = new Map<RunnerOrComet, LogWriter>()

const logDebug = (...params: Parameters<LogWriter['logDebug']>) => {
  appLogWriter.logDebug(...params)
}
const logInfo = (...params: Parameters<LogWriter['logInfo']>) => {
  appLogWriter.logInfo(...params)
}
const logWarning = (...params: Parameters<LogWriter['logWarning']>) => {
  appLogWriter.logWarning(...params)
}
const logError = (...params: Parameters<LogWriter['logError']>) => {
  appLogWriter.logError(...params)
}

function getRunnerLogWriter(runner: RunnerOrComet) {
  const writer = runnerLogWriters.get(runner)
  if (writer) return writer

  const globalConfig = GlobalConfig.get().getSettings()
  const newWriter = new LogWriter(
    getLogFilePath({ runner }),
    false,
    globalConfig.disableLogs
  )
  runnerLogWriters.set(runner, newWriter)
  return newWriter
}

async function createGameLogWriter(
  appName: string,
  runner: Runner,
  type: GameLogType = 'launch'
): Promise<LogWriter> {
  const logsDisabledGlobally = GlobalConfig.get().getSettings().disableLogs
  const logsDisabledPerGame =
    type === 'launch'
      ? !(await GameConfig.get(appName).getSettings()).verboseLogs
      : false

  return new LogWriter(
    getLogFilePath({ appName, runner, type }),
    false,
    logsDisabledGlobally || logsDisabledPerGame
  )
}

function init() {
  // Add a basic error handler to our stdout/stderr. If we don't do this,
  // the main `process.on('uncaughtException', ...)` handler catches them (and
  // presents an error message to the user, which is hardly necessary for
  // "just" failing to write to the streams)
  for (const channel of ['stdout', 'stderr'] as const) {
    process[channel].once('error', (error: Error) => {
      appLogWriter.writeString(`Error writing to ${channel}: ${error.stack}`)

      process[channel].on('error', () => {
        // Silence further write errors
      })
    })
  }

  const globalConfig = GlobalConfig.get()
  const globalSettings = globalConfig.getSettings()
  appLogWriter = new LogWriter(
    getLogFilePath({}),
    true,
    globalSettings.disableLogs
  )

  if (globalSettings.disableLogs)
    appLogWriter.logWarning(
      'IMPORTANT: Logs are disabled. Enable logs before reporting any issue',
      { forceLog: true }
    )

  if (globalConfig.loadError)
    appLogWriter.logError(
      [
        'config.json was damaged, using the default settings:',
        globalConfig.loadError
      ],
      LogPrefix.Backend
    )

  // Reading it starts a few programs
  if (!globalSettings.disableLogs)
    appLogWriter.logInfo(
      ['System Information:', getSystemInfo().then(formatSystemInfo)],
      LogPrefix.Backend
    )

  backendEvents.on('settingChanged', ({ key, oldValue, newValue }) =>
    appLogWriter.logInfo([
      'Settings key',
      key,
      'changed from',
      oldValue,
      'to',
      newValue
    ])
  )
}

export {
  init,
  logDebug,
  logInfo,
  logWarning,
  logError,
  getRunnerLogWriter,
  createGameLogWriter,
  LogPrefix,
  RunnerToLogPrefixMap,
  getLogFilePath
}

import { appendFile, mkdir, rename } from 'fs/promises'
import path from 'path'

import { LogLevel, LogPrefix, formatLogMessage } from './formatter'
import type { LogOptions } from './formatter'

import { getLogFilePath, logDebug } from './index'

const LOG_LEVEL_LOGGING_FUNC: Record<LogLevel, (message: string) => unknown> = {
  DEBUG: console.log,
  INFO: console.log,
  WARNING: console.warn,
  ERROR: console.error
}

export default class LogWriter {
  /** The log file path the writer should write into */
  public readonly logFilePath: string
  /** Whether the writer should also output to `console.log`/`.warn`/`.error` */
  readonly #outputToOsStreams: boolean
  /**
   * Whether logs are disabled. If they are, calls to {@link logBase} that don't
   * have the {@link LogOptions#forceLog} option set aren't logged
   */
  readonly #logsDisabled: boolean

  readonly #isGeneralLog: boolean

  /** Whether {@link logFilePath} was prepared for this writer */
  #isPrepared = false
  /** Whether the log file was closed by calling {@link close} */
  #isClosed = false
  /** Messages are written one after the other, in the order they came in */
  #queue: Promise<unknown> = Promise.resolve()

  public constructor(
    logFilePath: string,
    outputToOsStreams: boolean,
    logsDisabled: boolean
  ) {
    this.logFilePath = logFilePath
    this.#outputToOsStreams = outputToOsStreams
    this.#logsDisabled = logsDisabled
    this.#isGeneralLog = logFilePath === getLogFilePath({})
  }

  public get oldLogFilePath(): string {
    return this.logFilePath + '.old'
  }

  /** Keeps the previous log as {@link oldLogFilePath} */
  async #prepareLogFile() {
    if (this.#isPrepared) return
    this.#isPrepared = true

    await mkdir(path.dirname(this.logFilePath), { recursive: true })
    await rename(this.logFilePath, this.oldLogFilePath).catch(() => undefined)
    if (!this.#isGeneralLog)
      logDebug(`Logging to file(s) ${this.logFilePath}`, LogPrefix.Backend)
  }

  /**
   * Writes a string to the log file, waiting for any previous messages in the
   * queue to be written first
   */
  async writeString(
    message: string | Promise<string>,
    forceLog: boolean = false
  ): Promise<void> {
    if (this.#isClosed)
      throw new Error(
        `Attempted to write to log file "${this.logFilePath}" after it was closed`
      )

    if (this.#logsDisabled && !forceLog) return

    // It may fail before its turn, which is handled below
    if (message instanceof Promise) message.catch(() => undefined)

    const write = this.#queue.then(async () => {
      const text = await message
      if (!text.trim().length) return

      await this.#prepareLogFile()
      // Messages may bring their own line breaks
      const line = text.endsWith('\n') ? text : `${text}\n`
      await appendFile(this.logFilePath, line, 'utf-8')
    })
    // A message that fails must not block the next ones
    this.#queue = write.catch(() => undefined)
    return write
  }

  /**
   * Formats a log message and logs it to {@link logFilePath} and, if enabled,
   * the console
   */
  private async logBase(
    message: unknown,
    level: LogLevel,
    options_or_prefix?: LogOptions
  ): Promise<void> {
    let options: LogOptions
    if (typeof options_or_prefix === 'string') {
      options = { prefix: options_or_prefix }
    } else {
      options = options_or_prefix ?? {}
    }

    const messageStrPromise = formatLogMessage(
      message,
      level,
      options.prefix ?? LogPrefix.General
    )

    const fileWritePromise = this.writeString(
      messageStrPromise,
      options.forceLog
    )
    const consoleLogWritePromise = this.#outputToOsStreams
      ? messageStrPromise.then(LOG_LEVEL_LOGGING_FUNC[level])
      : Promise.resolve()
    await Promise.all([fileWritePromise, consoleLogWritePromise])
  }

  public logDebug(message: unknown, options?: LogOptions) {
    return this.logBase(message, 'DEBUG', options)
  }

  public logInfo(message: unknown, options?: LogOptions) {
    return this.logBase(message, 'INFO', options)
  }

  public logWarning(message: unknown, options?: LogOptions) {
    return this.logBase(message, 'WARNING', options)
  }

  public logError(message: unknown, options?: LogOptions) {
    return this.logBase(message, 'ERROR', options)
  }

  /**
   * Writes a final message to the log file before closing it. Any future calls
   * of {@link writeString} will throw an Error
   */
  public async close() {
    await this.writeString('============= End of log =============')
    this.#isClosed = true
  }
}

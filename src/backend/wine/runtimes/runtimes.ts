import { axiosClient, downloadFile, extractFiles } from 'backend/utils'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  rmSync
} from 'graceful-fs'
import { join } from 'path'
import { logError, logInfo, LogPrefix } from 'backend/logger'
import { Runtime, RuntimeName } from 'common/types'
import { runtimePath } from 'backend/constants/paths'

async function _get(): Promise<Runtime[]> {
  const { data } = await axiosClient.get<Runtime[] | undefined>(
    'https://lutris.net/api/runtimes'
  )
  if (!data) logError('Failed to fetch runtime list', LogPrefix.Runtime)
  return data ?? []
}

async function download(name: RuntimeName): Promise<boolean> {
  try {
    const runtimes = await _get()
    const runtime = runtimes.find((inst) => inst.name === name)
    if (!runtime) {
      throw new Error(`Runtime ${name} was not found in runtime list`)
    }
    logInfo(
      ['Downloading runtime', name, 'with download link', runtime.url],
      LogPrefix.Runtime
    )

    mkdirSync(runtimePath, { recursive: true })
    const tarFilePath = join(runtimePath, runtime.url.split('/').pop()!)
    await downloadFile({ url: runtime.url, dest: tarFilePath })

    const extractedFolderPath = join(runtimePath, name)
    rmSync(extractedFolderPath, { recursive: true, force: true })
    mkdirSync(extractedFolderPath, { recursive: true })
    const { error } = await extractFiles({
      path: tarFilePath,
      destination: extractedFolderPath,
      strip: 1
    })
    rmSync(tarFilePath, { force: true })
    if (error !== undefined) throw new Error(error)

    writeFileSync(
      join(extractedFolderPath, 'current_version'),
      runtime.created_at
    )

    return true
  } catch (error) {
    logError(
      ['Failed to download runtime', `${name}:`, error],
      LogPrefix.Runtime
    )
    return false
  }
}

async function isInstalled(name: RuntimeName) {
  if (!existsSync(join(runtimePath, name))) return false

  const runtimes = await _get().catch(() => [])
  const runtime = runtimes.find((inst) => inst.name === name)

  // this should be impossible, so prevent redownload by faking it's installed
  if (!runtime) {
    logError('Runtime not found in runtime list', LogPrefix.Runtime)
    return true
  }

  const versionFile = join(runtimePath, name, 'current_version')
  return (
    existsSync(versionFile) &&
    readFileSync(versionFile, 'utf-8') === runtime.created_at
  )
}

export { download, isInstalled }

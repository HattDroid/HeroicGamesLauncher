import { axiosClient, extractFiles } from 'backend/utils'
import { existsSync, mkdirSync, writeFile } from 'graceful-fs'

async function downloadFile(url: string, filePath: string) {
  const response = await axiosClient
    .get(url, { responseType: 'arraybuffer' })
    .catch((error) => {
      throw new Error(`Failed to download ${url}: ${error.toJSON()}`)
    })
  if (response.status !== 200) {
    throw new Error(
      `Failed to download ${url}: HTTP error code ${response.status}`
    )
  }
  return new Promise<void>((res, rej) => {
    writeFile(filePath, response.data, (err) => {
      if (err) {
        rej(new Error(`Failed to save downloaded data to file: ${err.stack}`))
      }
      res()
    })
  })
}

async function extractTarFile(
  filePath: string,
  options?: { extractedPath?: string; strip?: number }
) {
  if (!existsSync(filePath)) {
    throw new Error('Specified file does not exist: ' + filePath)
  }

  let extractedPath = options?.extractedPath ?? ''
  if (!extractedPath) {
    const splitPath = filePath.split('.tar')
    splitPath.pop()
    extractedPath = splitPath.join('.tar')
  }
  mkdirSync(extractedPath, { recursive: true })
  const strip = options?.strip

  return extractFiles({
    path: filePath,
    destination: extractedPath,
    strip: strip || 0
  })
}

export { downloadFile, extractTarFile }

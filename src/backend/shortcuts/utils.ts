import {
  copyFileSync,
  existsSync,
  mkdirSync,
  unlinkSync,
  writeFileSync
} from 'graceful-fs'
import { GameInfo } from 'common/types'
import { join, parse } from 'path'
import { fileURLToPath } from 'url'
import { libraryManagerMap } from '../storeManagers'
import { downloadFile } from 'backend/utils'
import { createAbortController } from 'backend/utils/aborthandler/aborthandler'
import { heroicIconFolder as iconsFolder } from 'backend/constants/paths'

function createImage(
  buffer: Buffer,
  outputFilePath: string
): string | undefined {
  try {
    writeFileSync(outputFilePath, buffer, {
      encoding: 'ascii'
    })
  } catch (error) {
    return `${error}`
  }
  return
}

function downloadImage(
  imageURL: string,
  outputFilePath: string
): string | undefined {
  try {
    // Preset artwork and user-picked images live on disk, not on the network.
    if (imageURL.startsWith('file://')) {
      copyFileSync(fileURLToPath(imageURL), outputFilePath)
      return
    }
    void downloadFile({
      url: imageURL,
      dest: outputFilePath,
      abortSignal: createAbortController(imageURL).signal
    }).catch((error) => {
      console.log(`Downloading of ${imageURL} failed:`, error)
    })
  } catch (error) {
    return `Downloading of ${imageURL} failed with:\n${error}`
  }
  return
}

function removeImage(imagePath: string): string | undefined {
  try {
    unlinkSync(imagePath)
  } catch (error) {
    return `Removing of ${imagePath} failed with:\n${error}`
  }
  return
}

function checkImageExistsAlready(image: string): boolean {
  const { dir, name } = parse(image)
  return ['.png', '.jpg'].some((ext) => existsSync(join(dir, name + ext)))
}

async function getIcon(appName: string, gameInfo: GameInfo) {
  mkdirSync(iconsFolder, { recursive: true })

  // By default use vertical image - art_square in jpg format
  let image = gameInfo.art_square.replaceAll(' ', '%20').replace('{ext}', 'jpg')
  let icon = `${iconsFolder}/${appName}.jpg`

  if (gameInfo.runner === 'gog') {
    const ownIcon = [`goggame-${appName}.ico`, join('support', 'icon.png')]
      .map((file) => join(gameInfo.install.install_path!, file))
      .find((file) => existsSync(file))
    if (ownIcon) return ownIcon

    const productApiData = await libraryManagerMap['gog'].getProductApi(appName)
    if (productApiData?.data.images?.icon) {
      image = 'https:' + productApiData.data.images.icon
      icon = `${iconsFolder}/${appName}.png` // Allow transparency
    }
  }

  if (!checkImageExistsAlready(icon)) {
    downloadImage(image, icon)
  }
  return icon
}

export {
  createImage,
  downloadImage,
  removeImage,
  checkImageExistsAlready,
  getIcon
}

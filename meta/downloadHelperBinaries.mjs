// Downloads the store programs into public/bin, unless they are there already.
// Set NODE_USE_ENV_PROXY=1 to use the proxy from HTTPS_PROXY.
import { createWriteStream } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { fromBufferPromise } from 'yauzl'

const FOLDER = 'public/bin/x64/win32'
const TAGS = 'public/bin/.release_tags'

const github = (repo, tag, file) =>
  `https://github.com/${repo}/releases/download/${tag}/${file}`

// Versions
const legendary = '0.21.1'
const gogdl = 'v1.4.1'
const nile = 'v1.2.0'
const comet = 'v0.4.1'
const aurelia = 'v0.5.8'
const epicIntegration = 'v0.4'
const butler = '15.32.0'

const PROGRAMS = {
  'legendary.exe': github(
    'legendary-gl/legendary',
    legendary,
    'legendary_windows_x64.exe'
  ),
  'gogdl.exe': github(
    'Heroic-Games-Launcher/heroic-gogdl',
    gogdl,
    'gogdl_windows_x86_64.exe'
  ),
  'nile.exe': github('imLinguin/nile', nile, 'nile_windows_x86_64.exe'),
  'comet.exe': github(
    'imLinguin/comet',
    comet,
    'comet-x86_64-pc-windows-msvc.exe'
  ),
  'aurelia.exe': github(
    'Drackrath/Aurelia',
    aurelia,
    'aurelia_windows_x86_64.exe'
  ),
  'EpicGamesLauncher.exe': github(
    'BananaWorks07/heroic-epic-integration',
    epicIntegration,
    'EpicGamesLauncher.exe'
  )
}

// Zip files, with the names of the files to take. None: all of them.
const ARCHIVES = {
  [github('imLinguin/comet', comet, 'dummy-service.zip')]: [
    'GalaxyCommunication.exe'
  ],
  // Needs the libraries next to it. From https://broth.itch.zone/butler
  [`https://broth.itch.zone/butler/windows-amd64/${butler}/archive/default`]: []
}

async function download(url, attempts = 4) {
  try {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`status ${response.status}`)
    return Buffer.from(await response.arrayBuffer())
  } catch (error) {
    if (attempts === 1) throw new Error(`Could not download ${url}: ${error}`)
    console.warn(`Trying again: ${url}, ${error}`)
    await new Promise((resolve) => setTimeout(resolve, 5000))
    return download(url, attempts - 1)
  }
}

async function extract(url, names) {
  const zip = await fromBufferPromise(await download(url))
  for await (const entry of zip.eachEntry()) {
    const name = entry.fileName
    if (name.endsWith('/') || (names.length && !names.includes(name))) continue
    await pipeline(
      await zip.openReadStreamPromise(entry),
      createWriteStream(join(FOLDER, name))
    )
  }
}

const wanted = JSON.stringify([PROGRAMS, ARCHIVES])
if ((await readFile(TAGS, 'utf8').catch(() => '')) !== wanted) {
  await mkdir(FOLDER, { recursive: true })
  await Promise.all([
    ...Object.entries(PROGRAMS).map(async ([name, url]) =>
      writeFile(join(FOLDER, name), await download(url))
    ),
    ...Object.entries(ARCHIVES).map(([url, names]) => extract(url, names))
  ])
  await writeFile(TAGS, wanted)
}

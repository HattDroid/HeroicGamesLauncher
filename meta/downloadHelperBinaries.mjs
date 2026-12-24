// Downloads the store programs into public/bin, unless they are there already.
// Set NODE_USE_ENV_PROXY=1 to use the proxy from HTTPS_PROXY.
import { createWriteStream } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { fromBufferPromise } from 'yauzl'

const FOLDER = 'public/bin'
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

const isLinux = process.platform === 'linux'

const programs = (folder, end, names) =>
  Object.fromEntries(
    Object.entries({
      legendary: ['legendary-gl/legendary', legendary],
      gogdl: ['Heroic-Games-Launcher/heroic-gogdl', gogdl],
      nile: ['imLinguin/nile', nile],
      comet: ['imLinguin/comet', comet],
      aurelia: ['Drackrath/Aurelia', aurelia]
    }).map(([name, [repo, tag]]) => [
      `${folder}/${name}${end}`,
      github(repo, tag, names[name])
    ])
  )

const PROGRAMS = {
  // Games on Linux use this one and GalaxyCommunication.exe through Wine
  'x64/win32/EpicGamesLauncher.exe': github(
    'BananaWorks07/heroic-epic-integration',
    epicIntegration,
    'EpicGamesLauncher.exe'
  ),
  ...(isLinux
    ? {
        ...programs('x64/linux', '', {
          legendary: 'legendary_linux_x64',
          gogdl: 'gogdl_linux_x86_64',
          nile: 'nile_linux_x86_64',
          comet: 'comet-x86_64-unknown-linux-gnu',
          aurelia: 'aurelia_linux_x86_64'
        }),
        'x64/linux/vulkan-helper':
          'https://github.com/Heroic-Games-Launcher/HeroicGamesLauncher/raw/v2.22.2/public/bin/x64/linux/vulkan-helper'
      }
    : programs('x64/win32', '.exe', {
        legendary: 'legendary_windows_x64.exe',
        gogdl: 'gogdl_windows_x86_64.exe',
        nile: 'nile_windows_x86_64.exe',
        comet: 'comet-x86_64-pc-windows-msvc.exe',
        aurelia: 'aurelia_windows_x86_64.exe'
      }))
}

// Zip files, with their folder and the names of the files to take. None: all
// of them.
const butlerZip = (channel) =>
  `https://broth.itch.zone/butler/${channel}/${butler}/archive/default`
const ARCHIVES = {
  [github('imLinguin/comet', comet, 'dummy-service.zip')]: [
    'x64/win32',
    'GalaxyCommunication.exe'
  ],
  // Needs the libraries next to it. From https://broth.itch.zone/butler
  [butlerZip(isLinux ? 'linux-amd64' : 'windows-amd64')]: [
    isLinux ? 'x64/linux' : 'x64/win32'
  ]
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

async function extract(url, [folder, ...names]) {
  const zip = await fromBufferPromise(await download(url))
  for await (const entry of zip.eachEntry()) {
    const name = entry.fileName
    if (name.endsWith('/') || (names.length && !names.includes(name))) continue
    await pipeline(
      await zip.openReadStreamPromise(entry),
      createWriteStream(join(FOLDER, folder, name), { mode: 0o755 })
    )
  }
}

const wanted = JSON.stringify([PROGRAMS, ARCHIVES])
if ((await readFile(TAGS, 'utf8').catch(() => '')) !== wanted) {
  for (const folder of ['x64/win32', 'x64/linux']) {
    await mkdir(join(FOLDER, folder), { recursive: true })
  }
  await Promise.all([
    ...Object.entries(PROGRAMS).map(async ([name, url]) =>
      writeFile(join(FOLDER, name), await download(url), { mode: 0o755 })
    ),
    ...Object.entries(ARCHIVES).map(([url, names]) => extract(url, names))
  ])
  await writeFile(TAGS, wanted)
}

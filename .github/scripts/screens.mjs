// Takes pictures of the packaged app with a small library.
// Usage: node screens.mjs <app folder> <output folder>
import { spawn, execSync } from 'node:child_process'
import { copyFileSync, cpSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = join(process.env.RUNNER_TEMP, 'screens', 'Zero')
const output = resolve(process.argv[3])
mkdirSync(output, { recursive: true })
cpSync(resolve(process.argv[2]), root, { recursive: true })
const data = join(root, 'data', 'heroic')
for (const dir of ['sideload_apps', 'store']) mkdirSync(join(data, dir), { recursive: true })
copyFileSync('src/frontend/assets/heroic_card.jpg', join(root, 'cover.jpg'))
const cover = pathToFileURL(join(root, 'cover.jpg')).href
const games = Array.from({ length: 40 }, (_, n) => ({
  runner: 'sideload', app_name: `game-${n}`, title: `Game number ${n}`,
  install: { executable: join(root, 'Zero.exe'), platform: 'Windows', is_dlc: false },
  art_cover: cover, art_square: cover, is_installed: n % 3 > 0, canRunOffline: true
}))
writeFileSync(join(data, 'sideload_apps', 'library.json'), JSON.stringify({ games }))
writeFileSync(join(data, 'store', 'config.json'), '{"skipVcRuntime": true}')

const sleep = (ms) => new Promise((done) => setTimeout(done, ms))
const app = spawn(join(root, 'Zero.exe'), ['--remote-debugging-port=9336'], { stdio: 'ignore' })

let page
while (!page) {
  await sleep(300)
  const targets = await fetch('http://127.0.0.1:9336/json').then((r) => r.json()).catch(() => [])
  page = targets.find(({ type, url }) => type === 'page' && url.includes('index.html'))
}
const socket = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((done) => (socket.onopen = done))
const waiting = new Map()
const errors = []
let id = 0
socket.onmessage = ({ data }) => {
  const { id, result, method, params } = JSON.parse(data)
  waiting.get(id)?.(result)
  if (method === 'Runtime.exceptionThrown') {
    const { text, exception } = params.exceptionDetails
    errors.push(exception?.description ?? text)
  }
  if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
    errors.push(params.args.map(({ value, description }) => value ?? description).join(' '))
  }
}
const send = (method, params = {}) =>
  new Promise((done) => {
    waiting.set(++id, done)
    socket.send(JSON.stringify({ id, method, params }))
  })
await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 1360, height: 850, deviceScaleFactor: 1, mobile: false })

const run = async (expression) =>
  (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }))?.result?.value
const picture = async (name) => {
  const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 })
  writeFileSync(join(output, `${name}.jpg`), Buffer.from(data, 'base64'))
}
const middle = async (selector) => {
  const at = await run(`(() => {
    const element = document.querySelector(${JSON.stringify(selector)})
    if (!element) return
    element.scrollIntoView({ block: 'nearest' })
    const { x, y, width, height } = element.getBoundingClientRect()
    return { x: x + width / 2, y: y + height / 2 }
  })()`)
  if (!at) errors.push(`screens: ${selector} was not found`)
  return at
}
const mouse = (type, at, more = {}) => send('Input.dispatchMouseEvent', { type, ...at, ...more })
const hover = async (selector) => {
  const at = await middle(selector)
  if (at) await mouse('mouseMoved', at)
  await sleep(600)
  return at
}
const click = async (selector, button = 'left') => {
  const at = await hover(selector)
  if (!at) return
  await mouse('mousePressed', at, { button, clickCount: 1 })
  await mouse('mouseReleased', at, { button, clickCount: 1 })
  await sleep(700)
}
const key = async (name, code) => {
  for (const type of ['rawKeyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: name, code: name, windowsVirtualKeyCode: code })
  await sleep(500)
}
const open = async (path) => {
  await mouse('mouseMoved', { x: 1300, y: 840 })
  await run(`location.hash = '#${path}'`)
  await sleep(1500)
}

while (!(await run("document.querySelectorAll('.gameCard > a').length"))) await sleep(200)
await sleep(3000)
await key('Escape', 27)

const steps = {
  library: () => mouse('mouseMoved', { x: 1300, y: 840 }),
  'library-hint': () => hover('.gameCard .icons button:last-child'),
  'library-menu': () => click('.gameCard', 'right'),
  sidebar: async () => { await key('Escape', 27); await hover('.Sidebar__item') },
  'sidebar-pinned': async () => { await click('.Sidebar__pin'); await mouse('mouseMoved', { x: 1300, y: 840 }); await sleep(400) },
  'add-game': async () => { await click('.Sidebar__pin'); await open('/'); await click('[data-tour="library-add-game"]') },
  tour: async () => { await key('Escape', 27); await open('/'); await click('.library-tour-button') },
  'tour-anchored': async () => { await key('ArrowRight', 39); await key('ArrowRight', 39) },
  changelog: async () => { await key('Escape', 27); await hover('.Sidebar__item'); await click('.heroicVersion'); await sleep(2500) },
  'game-page': async () => { await key('Escape', 27); await open('/'); await click('.gameCard.installed > a'); await sleep(1500) },
  'game-settings': async () => {
    await open('/')
    await click('.gameCard.installed', 'right')
    await run("[...document.querySelectorAll('.Menu [role=menuitem]')].find((item) => item.textContent === 'Settings')?.click()")
    await sleep(1500)
  },
  'settings-general': async () => { await key('Escape', 27); await open('/settings/general') },
  'settings-select': async () => {
    // As with a controller: Enter opens it, the options get the focus
    await run("document.querySelector('#languageSelector').focus()")
    await key('Enter', 13)
    await key('ArrowDown', 40)
    const tag = await run('document.activeElement.tagName')
    if (tag !== 'OPTION') errors.push(`screens: the focus of an open select is on ${tag}`)
  },
  'settings-general-end': async () => { await key('Escape', 27); await run("document.querySelector('.settingsWrapper, .Settings, .content').lastElementChild?.scrollIntoView({ block: 'end' })"); await sleep(400) },
  'settings-import': () => open('/settings/importexport'),
  'settings-gamepad': () => open('/settings/gamepad'),
  'settings-gamepad-top': async () => { await run("document.querySelector('#gamepadDeadzone')?.scrollIntoView({ block: 'center' })"); await sleep(300) },
  'settings-advanced': () => open('/settings/advanced'),
  'settings-log': () => open('/settings/log'),
  'settings-system': () => open('/settings/systeminfo'),
  accessibility: () => open('/accessibility'),
  downloads: () => open('/download-manager'),
  deals: async () => { await open('/discounts'); await sleep(8000) },
  'deals-menu': () => click('.selectButton'),
  'deals-end': async () => { await key('Escape', 27); await run("document.querySelectorAll('.rangeSlider')[0]?.scrollIntoView({ block: 'center' })"); await sleep(500) },
  login: () => open('/login'),
  console: () => open('/console')
}
let n = 0
for (const [name, step] of Object.entries(steps)) {
  await step()
  await picture(`${String(++n).padStart(2, '0')}-${name}`)
}
writeFileSync(join(output, 'errors.txt'), [...new Set(errors)].join('\n\n'))
execSync(`taskkill /pid ${app.pid} /t /f`, { stdio: 'ignore' })
process.exit(0)

import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

jest.mock('node:fs', (): typeof import('node:fs') => ({
  ...jest.requireActual<typeof import('node:fs')>('node:fs'),
  readdirSync: jest.fn()
}))

import {
  findNativeGamePids,
  readNativeProcesses,
  stopNativeGame,
  type NativeProcess
} from '../stop'

function nativeProcess(
  pid: number,
  ppid: number,
  cwd: string,
  executable: string,
  ...args: string[]
): NativeProcess {
  return { pid, ppid, cwd, executable, cmdline: [executable, ...args] }
}

// POSIX permissions and symlinks decide the match, so these cases do not
// apply on Windows.
const describePosix = process.platform === 'win32' ? describe.skip : describe
const readdirSyncMock = jest.mocked(readdirSync)

describePosix('findNativeGamePids', () => {
  let root: string
  let install: string
  let linkedInstall: string
  let script: string

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'zoom-stop-'))
    install = join(root, 'Games', 'Foo')
    mkdirSync(install, { recursive: true })
    script = join(install, 'start.sh')
    writeFileSync(script, '#!/bin/sh\n', { mode: 0o755 })
    symlinkSync(join(root, 'Games'), join(root, 'GamesLink'))
    linkedInstall = join(root, 'GamesLink', 'Foo')
  })

  const find = (...processes: NativeProcess[]) =>
    findNativeGamePids(processes, 'start.sh', install)

  /** The launcher script and the game it started */
  const running = () => [
    nativeProcess(100, 1, install, '/usr/bin/bash', script),
    nativeProcess(101, 100, join(install, 'bin'), join(install, 'bin', 'game'))
  ]

  afterEach(() => {
    rmSync(root, { recursive: true, force: true })
  })

  it('finds the launcher script and its children', () => {
    expect(
      find(...running(), nativeProcess(200, 1, root, '/usr/bin/unrelated'))
    ).toEqual([100, 101])
  })

  it('finds a child that was reparented after the script was aborted', () => {
    expect(
      find(
        nativeProcess(
          101,
          1,
          join(install, 'bin'),
          join(install, 'bin', 'game')
        )
      )
    ).toEqual([101])
  })

  it('finds an interpreter with cwd inside the install and no game argv', () => {
    expect(find(nativeProcess(301, 1, install, '/usr/bin/python3'))).toEqual([
      301
    ])
  })

  it('finds a script that is not executable when an interpreter runs it', () => {
    chmodSync(script, 0o644)
    expect(
      find(nativeProcess(300, 1, root, '/usr/bin/python3', script))
    ).toEqual([300])
  })

  it('matches the script through a symlinked install path', () => {
    const linkedScript = join(linkedInstall, 'start.sh')
    const processes = [
      nativeProcess(400, 1, linkedInstall, '/usr/bin/bash', linkedScript)
    ]

    expect(findNativeGamePids(processes, 'start.sh', linkedInstall)).toEqual([
      400
    ])
  })

  it('ignores a media file passed to another program', () => {
    const soundtrack = join(install, 'soundtrack.ogg')
    writeFileSync(soundtrack, 'audio')

    expect(
      find(nativeProcess(500, 1, root, '/usr/bin/mpv', soundtrack))
    ).toEqual([])
  })

  it('does not match a sibling folder with the same prefix', () => {
    const sibling = join(root, 'Games', 'Foobar')
    mkdirSync(sibling, { recursive: true })
    const siblingScript = join(sibling, 'start.sh')
    writeFileSync(siblingScript, '#!/bin/sh\n', { mode: 0o755 })

    expect(
      find(nativeProcess(700, 1, sibling, '/usr/bin/bash', siblingScript))
    ).toEqual([])
  })

  it('returns no processes when proc cannot be read', () => {
    readdirSyncMock.mockImplementationOnce(() => {
      throw new Error('denied')
    })

    expect(readNativeProcesses('/proc')).toEqual([])
  })

  it('ignores processes outside the install path', () => {
    const outside = join(root, 'Bar', 'game.love')
    mkdirSync(join(root, 'Bar'), { recursive: true })
    writeFileSync(outside, '')

    expect(find(nativeProcess(600, 1, root, '/usr/bin/love', outside))).toEqual(
      []
    )
  })

  it('terminates the matched processes', () => {
    const kill = jest.fn()
    const killed = stopNativeGame('start.sh', install, {
      readProcesses: () => running(),
      kill
    })

    expect(kill).toHaveBeenCalledTimes(2)
    expect(kill).toHaveBeenCalledWith(100, 'SIGTERM')
    expect(kill).toHaveBeenCalledWith(101, 'SIGTERM')
    expect([...killed].sort((a, b) => a - b)).toEqual([100, 101])
  })

  it('ignores processes that already exited', () => {
    const kill = jest.fn((pid: number) => {
      if (pid === 101) {
        throw new Error('kill ESRCH')
      }
    })

    const killed = stopNativeGame('start.sh', install, {
      readProcesses: () => running(),
      kill
    })

    expect(killed).toEqual([100])
  })

  it('survives an unreadable process table', () => {
    readdirSyncMock.mockImplementation(() => {
      throw Object.assign(new Error('EACCES'), { code: 'EACCES' })
    })
    const kill = jest.fn()

    const killed = stopNativeGame('start.sh', install, { kill })

    expect(killed).toEqual([])
    expect(kill).not.toHaveBeenCalled()
  })

  it('never terminates Zero itself', () => {
    const kill = jest.fn()
    const killed = stopNativeGame('start.sh', install, {
      readProcesses: () => [
        nativeProcess(process.pid, 1, install, '/usr/bin/node', script)
      ],
      kill
    })

    expect(kill).not.toHaveBeenCalled()
    expect(killed).toEqual([])
  })
})

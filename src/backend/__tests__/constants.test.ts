import { fixAsarPath } from 'backend/constants/paths'

export function overrideProcessPlatform(os: string): string {
  const original_os = process.platform
  Object.defineProperty(process, 'platform', { value: os })
  return original_os
}

jest.mock('../logger')

test.each(['path/app.asar/bin', 'path/app.asar.unpacked/bin'])(
  'fixAsarPath points %s to the unpacked files',
  (path) => expect(fixAsarPath(path)).toBe('path/app.asar.unpacked/bin')
)

test.each([
  ['linux', '/bin/bash'],
  ['win32', 'powershell.exe'],
  ['darwin', '/bin/zsh']
])('the shell on %s is %s', async (platform, shell) => {
  const originalPlatform = overrideProcessPlatform(platform)
  jest.resetModules()
  const { execOptions } = await import('../constants/others')
  expect(execOptions.shell).toBe(shell)
  overrideProcessPlatform(originalPlatform)
})

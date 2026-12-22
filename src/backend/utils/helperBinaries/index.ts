import { stat } from 'fs/promises'
import { join } from 'path'
import CacheStore from 'backend/cache'
import {
  getAureliaBin,
  getCometBin,
  getGOGdlBin,
  getLegendaryBin,
  getNileBin
} from 'backend/utils'
import { genericSpawnWrapper } from '../os/processes'
import { libraryManagerMap } from '../../storeManagers'

// Most of these unpack themselves on every start, only to print their version.
// It is asked again when the file changes.
const versionStore = new CacheStore<{ file: string; version: string }>(
  'helper_versions',
  null
)

async function cachedVersion(
  name: string,
  { dir, bin }: { dir: string; bin: string },
  readVersion: () => Promise<string>
): Promise<string> {
  const path = join(dir, bin)
  const stats = await stat(path).catch(() => null)
  const file = stats ? `${path}|${stats.size}|${stats.mtimeMs}` : ''

  const cached = versionStore.get(name)
  if (file && cached?.file === file) return cached.version

  const version = await readVersion().catch(() => 'invalid')
  if (file && version && version !== 'invalid')
    versionStore.set(name, { file, version })
  return version
}

const getLegendaryVersion = async () =>
  cachedVersion('legendary', getLegendaryBin(), async () => {
    const { stdout, error, abort } = await libraryManagerMap[
      'legendary'
    ].runRunnerCommand(
      { subcommand: undefined, '--version': true },
      { abortId: 'legendary-version' }
    )
    if (error ?? abort) return 'invalid'

    const [, version, codename] = stdout.match(/"([\d.]*)".*"(.*)"$/m) ?? []
    return version && codename ? `${version} ${codename}` : 'invalid'
  })

const runnerVersion = async (
  name: string,
  runner: 'gog' | 'nile' | 'steam',
  binary: { dir: string; bin: string }
) =>
  cachedVersion(name, binary, async () => {
    const { stdout, error } = await libraryManagerMap[runner].runRunnerCommand(
      ['--version'],
      { abortId: `${name}-version` }
    )
    return error ? 'invalid' : stdout.trimEnd()
  })

const getGogdlVersion = async () => runnerVersion('gogdl', 'gog', getGOGdlBin())
const getNileVersion = async () => runnerVersion('nile', 'nile', getNileBin())
const getAureliaVersion = async () =>
  runnerVersion('aurelia', 'steam', getAureliaBin())

const getCometVersion = async () => {
  const binary = getCometBin()
  return cachedVersion('comet', binary, async () => {
    const { stdout } = await genericSpawnWrapper(join(binary.dir, binary.bin), [
      '--version'
    ])
    return stdout.trimEnd() || 'invalid'
  })
}

export {
  getLegendaryVersion,
  getGogdlVersion,
  getNileVersion,
  getCometVersion,
  getAureliaVersion
}

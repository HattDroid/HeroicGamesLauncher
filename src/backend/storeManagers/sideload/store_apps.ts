import { genericSpawnWrapper } from 'backend/utils/os/processes'

import type { StoreApp } from 'common/types'

// Get-StartApps lists programs as well, only Store apps have such an id
const SCRIPT =
  '[Console]::OutputEncoding = [Text.Encoding]::UTF8; ' +
  "ConvertTo-Json -Compress @(Get-StartApps | Where-Object AppID -Match '_[a-z0-9]{13}!' | " +
  'Select-Object @{ n = "name"; e = { $_.Name } }, @{ n = "id"; e = { $_.AppID } })'

/** The installed Microsoft Store apps, games included */
export async function getStoreApps(): Promise<StoreApp[]> {
  const { stdout } = await genericSpawnWrapper('powershell', [
    '-NoProfile',
    '-NonInteractive',
    '-Command',
    SCRIPT
  ])
  const apps = JSON.parse(stdout.replace(/^\uFEFF/, '')) as StoreApp[]
  return apps.sort((a, b) => a.name.localeCompare(b.name))
}

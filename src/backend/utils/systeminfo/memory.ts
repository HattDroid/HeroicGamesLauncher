import os from 'os'
import process from 'process'
import { readFile } from 'fs/promises'
import { genericSpawnWrapper } from '../os/processes'
import type { SystemInformation } from '.'

async function getMemoryInfo_linux(): Promise<PartialMemoryInfo> {
  const meminfo = await readFile('/proc/meminfo', 'utf-8')

  const valueOf = (key: string) =>
    Number(meminfo.match(new RegExp(`^${key}:\\s*(\\d+) kB`, 'm'))?.[1] ?? 0) *
    1024

  const total = valueOf('MemTotal')
  const available = valueOf('MemAvailable')
  return {
    total,
    used: total > 0 ? total - available : 0
  }
}

export { getMemoryInfo_linux }

const DEFAULT_PAGE_SIZE = 4096
async function getPageSize(): Promise<number> {
  const { stdout } = await genericSpawnWrapper('sysctl', ['-n', 'vm.pagesize'])
  const pageSize = Number(stdout.trim())
  return Number.isNaN(pageSize) ? DEFAULT_PAGE_SIZE : pageSize
}

async function getActiveAndWiredPages(): Promise<{
  activePages: number
  wiredPages: number
}> {
  const { stdout } = await genericSpawnWrapper('vm_stat')
  const match = stdout.match(
    /^Pages active:\s*(\d*)[\s\S]*^Pages wired down:\s*(\d*)/m
  )
  const activePagesString = match?.[1]
  const wiredPagesString = match?.[2]
  if (!activePagesString || !wiredPagesString)
    return { activePages: 0, wiredPages: 0 }
  return {
    activePages: Number(activePagesString),
    wiredPages: Number(wiredPagesString)
  }
}

async function getMemoryInfo_macos(): Promise<PartialMemoryInfo> {
  const total = os.totalmem()

  const pageSize = await getPageSize()
  const { activePages, wiredPages } = await getActiveAndWiredPages()
  const used = activePages * pageSize + wiredPages * pageSize

  return { total, used }
}

export { getMemoryInfo_macos }

function getMemoryInfo_windows(): PartialMemoryInfo {
  const { total, free } = process.getSystemMemoryInfo()
  return {
    total: total * 1024,
    used: (total - free) * 1024
  }
}

export { getMemoryInfo_windows }

type PartialMemoryInfo = Omit<
  SystemInformation['memory'],
  'totalFormatted' | 'usedFormatted'
>

async function getMemoryInfo(): Promise<PartialMemoryInfo> {
  switch (process.platform) {
    case 'linux': {
      return getMemoryInfo_linux()
    }
    case 'win32': {
      return getMemoryInfo_windows()
    }
    case 'darwin': {
      return getMemoryInfo_macos()
    }
    default:
      return { total: 0, used: 0 }
  }
}

export { getMemoryInfo }
export type { PartialMemoryInfo }

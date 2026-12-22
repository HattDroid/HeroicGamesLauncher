import { create } from 'zustand'
import { useShallow } from 'zustand/react/shallow'
import { GameInfo } from 'common/types'
import type { InstallProgress, Runner } from 'common/types'
import type { DisplayUnits } from 'common/format'

type StoreType = Record<`${string}_${Runner}`, InstallProgress>

const useInstallProgressRaw = create<StoreType>()(() => ({}))

const storeKey = (appName: string, runner: Runner) =>
  `${appName}_${runner}` as const

/**
 * A resumed download reports its own counter, which can be lower than what was
 * already shown. Keep the highest percent until the install is cleared.
 */
export function mergeProgress(
  previous: InstallProgress | undefined,
  next: InstallProgress
): InstallProgress {
  if (previous?.percent === undefined || next.percent === undefined) {
    return next
  }
  return { ...next, percent: Math.max(previous.percent, next.percent) }
}

window.api.onProgressUpdate((e, { appName, progress, runner }) => {
  if (!progress || !runner) return
  const key = storeKey(appName, runner)
  useInstallProgressRaw.setState({
    [key]: mergeProgress(useInstallProgressRaw.getState()[key], progress)
  })
})

export function clearInstallProgress(appName: string, runner?: Runner) {
  if (!runner) return
  const key = storeKey(appName, runner)
  useInstallProgressRaw.setState((state) => {
    if (!(key in state)) return state
    const next = { ...state }
    delete next[key]
    return next
  }, true)
}

export const useInstallProgress = <T>(
  selector: Parameters<typeof useShallow<StoreType, T>>[0]
) => useInstallProgressRaw(useShallow(selector))

interface DisplayUnitsState {
  units: DisplayUnits
  setUnits: (units: DisplayUnits) => void
}

export const useDisplayUnits = create<DisplayUnitsState>((set) => ({
  units: 'mib',
  setUnits: (units) => set({ units })
}))

if (typeof window !== 'undefined' && window.api?.requestAppSettings) {
  void window.api
    .requestAppSettings()
    .then(({ downloadUnits }) =>
      useDisplayUnits.getState().setUnits(downloadUnits)
    )
}

interface StoreStatusWarningState {
  gameInfo: GameInfo | null
  resolve: ((proceed: boolean) => void) | null
}

export const useStoreStatusWarning = create<StoreStatusWarningState>()(() => ({
  gameInfo: null,
  resolve: null
}))

// Acknowledged games, this session
const acknowledged = new Set<string>()

/**
 * Warns once before using abandoned games
 */
export async function confirmStoreStatus(
  gameInfo: GameInfo | null | undefined
): Promise<boolean> {
  if (!gameInfo?.storeStatus) return true
  const key = `${gameInfo.runner}_${gameInfo.app_name}`
  if (acknowledged.has(key)) return true

  // Settle any already open warning
  useStoreStatusWarning.getState().resolve?.(false)

  const proceed = await new Promise<boolean>((resolve) =>
    useStoreStatusWarning.setState({ gameInfo, resolve })
  )
  if (proceed) acknowledged.add(key)
  return proceed
}

export function closeStoreStatusWarning(proceed: boolean) {
  const { resolve } = useStoreStatusWarning.getState()
  useStoreStatusWarning.setState({ gameInfo: null, resolve: null })
  resolve?.(proceed)
}

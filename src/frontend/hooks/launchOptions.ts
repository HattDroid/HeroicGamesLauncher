import { useCallback, useEffect, useMemo, useState, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { LaunchOption, Runner, type GameInfo } from 'common/types'
import type { SteamLaunchTarget } from 'common/types/steam'

interface UseLaunchOptionsProps {
  appName: string
  runner: Runner | undefined
  lastUsedOption?: LaunchOption
  onSelectionChange?: (option: LaunchOption | undefined, index: number) => void
  // Refetches once a game gets installed
  isInstalled?: boolean
}

export const useLaunchOptions = ({
  appName,
  runner,
  lastUsedOption,
  onSelectionChange,
  isInstalled
}: UseLaunchOptionsProps) => {
  const { t } = useTranslation('gamepage')
  const [launchOptions, setLaunchOptions] = useState<LaunchOption[]>([])
  const [selectedIndex, setSelectedIndex] = useState(-1)
  const [reloads, setReloads] = useState(0)

  // A Steam game's options depend on the version picked to launch
  useEffect(() => {
    const onTargetChanged = (event: CustomEvent<{ appName: string }>) => {
      if (event.detail.appName === appName) setReloads((count) => count + 1)
    }
    window.addEventListener('steam-launch-target-changed', onTargetChanged)
    return () => {
      window.removeEventListener('steam-launch-target-changed', onTargetChanged)
    }
  }, [appName])

  // Fetch launch options
  useEffect(() => {
    setSelectedIndex(-1)
    const fetchOptions = async () => {
      try {
        const options = await window.api.getLaunchOptions(
          appName,
          runner as Runner
        )
        setLaunchOptions(options)
      } catch (error) {
        console.error('Error fetching launch options:', error)
      }
    }

    if (appName && runner) {
      void fetchOptions()
    }
  }, [appName, runner, isInstalled, reloads])

  // Find and set the previously used option
  useMemo(() => {
    if (lastUsedOption && launchOptions.length > 0) {
      const foundIndex = findLaunchOptionIndex(launchOptions, lastUsedOption)
      if (foundIndex !== -1 && foundIndex !== selectedIndex) {
        setSelectedIndex(foundIndex)
      }
    }
  }, [launchOptions, lastUsedOption, selectedIndex])

  // Generate label for a launch option
  const labelForLaunchOption = useCallback(
    (option: LaunchOption) => {
      if (
        (option.type === undefined || option.type === 'basic') &&
        option.name === 'Default' &&
        option.parameters === ''
      ) {
        return t('launch.default', 'Default')
      }
      switch (option.type) {
        case undefined:
        case 'basic':
          return 'name' in option ? option.name : 'Launch Option'
        case 'dlc':
          return 'dlcTitle' in option ? option.dlcTitle : 'DLC'
        case 'altExe':
          return 'executable' in option
            ? option.executable
            : 'Alternative Executable'
        default:
          return 'Launch Option'
      }
    },
    [t]
  )

  // Handle selection change
  const handleLaunchOptionChange = useCallback(
    (index: number) => {
      setSelectedIndex(index)
      const option = index >= 0 ? launchOptions[index] : undefined
      onSelectionChange?.(option, index)
    },
    [launchOptions, onSelectionChange]
  )

  return {
    launchOptions,
    selectedIndex,
    labelForLaunchOption,
    handleLaunchOptionChange
  }
}

// Helper function to find launch option index by matching properties
const findLaunchOptionIndex = (
  options: LaunchOption[],
  targetOption: LaunchOption
): number => {
  return options.findIndex((option) => {
    if (option.type !== targetOption.type) return false

    if (
      (option.type === undefined || option.type === 'basic') &&
      'name' in option &&
      'name' in targetOption &&
      'parameters' in option &&
      'parameters' in targetOption
    ) {
      return (
        option.name === targetOption.name &&
        option.parameters === targetOption.parameters
      )
    }

    if (
      option.type === 'dlc' &&
      'dlcAppName' in option &&
      'dlcAppName' in targetOption
    ) {
      return option.dlcAppName === targetOption.dlcAppName
    }

    if (
      option.type === 'altExe' &&
      'executable' in option &&
      'executable' in targetOption
    ) {
      return option.executable === targetOption.executable
    }

    return false
  })
}

export interface SteamLaunchTargetsState {
  targets: SteamLaunchTarget[]
  // Chosen id, empty for automatic
  selected: string
  select: (targetId: string) => Promise<void>
  refresh: () => Promise<void>
  // Chosen target, else the default
  effective?: SteamLaunchTarget
  // Launch platform, known offline too
  platform?: string
  // Missing picks download on their own
  pinsPlatform: boolean
}

/**
 * The game versions Aurelia can launch a Steam game with, and the user's pick.
 */
export function useSteamLaunchTargets(
  appName: string,
  gameInfo: GameInfo | null | undefined,
  enabled: boolean
): SteamLaunchTargetsState {
  const [targets, setTargets] = useState<SteamLaunchTarget[]>([])
  const [selected, setSelected] = useState('')
  const [pinsPlatform, setPinsPlatform] = useState(false)
  // Pick when settings opened
  const initial = useRef<string>()
  const latest = useRef<string>()

  const active =
    enabled && gameInfo?.runner === 'steam' && !!gameInfo.is_installed
  const installPath = gameInfo?.install?.install_path

  const refresh = useCallback(async () => {
    if (!active) {
      setTargets([])
      return
    }
    const result = await window.api.getSteamLaunchTargets(appName)
    setTargets(result.targets)
    setSelected(result.selected ?? '')
    initial.current ??= result.selected ?? ''
    latest.current ??= result.selected ?? ''
    setPinsPlatform(result.pinsPlatform ?? false)
  }, [appName, active])

  useEffect(() => {
    void refresh()
  }, [refresh, installPath])

  // Changed pick applies on settings close
  useEffect(() => {
    initial.current = undefined
    latest.current = undefined
    return () => {
      if (latest.current !== initial.current) {
        void window.api.applySteamLaunchTarget(appName)
      }
    }
  }, [appName])

  const select = useCallback(
    async (targetId: string) => {
      setSelected(targetId)
      latest.current = targetId
      await window.api.setSteamLaunchTarget(appName, targetId)
      // Launch options follow the platform
      window.dispatchEvent(
        new CustomEvent('steam-launch-target-changed', { detail: { appName } })
      )
    },
    [appName]
  )

  const effective =
    targets.find((target) => target.id === selected) ??
    targets.find((target) => target.isDefault)

  // Aurelia lists targets only online
  const platform = active
    ? (effective?.platform ??
      targetIdPlatform(selected) ??
      String(gameInfo?.install?.platform ?? '').toLowerCase())
    : undefined

  return {
    targets,
    selected,
    select,
    refresh,
    effective,
    platform,
    pinsPlatform
  }
}

/** Platform encoded in a target id. */
function targetIdPlatform(targetId: string): string | undefined {
  if (targetId.startsWith('linux')) return 'linux'
  if (targetId.startsWith('macos')) return 'macos'
  if (targetId.startsWith('windows')) return 'windows'
  return undefined
}

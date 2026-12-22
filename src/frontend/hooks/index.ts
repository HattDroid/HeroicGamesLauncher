import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
  RefObject,
  useContext
} from 'react'
import SettingsContext from 'frontend/screens/Settings/SettingsContext'
import {
  AppSettings,
  GameInfo,
  Runner,
  type ControllerBattery
} from 'common/types'
import { SettingsContextType } from 'frontend/types'
import { useTranslation } from 'react-i18next'
import useGlobalState from 'frontend/state/GlobalStateV2'
import ContextProvider from 'frontend/state/ContextProvider'

/**
 * Asynchronously invokes `getter` with `args` and returns either its return
 * value, or `null` (if the response is not there yet)
 *
 * NOTE: Make sure that `getter` has a fixed identity (that it is not a
 *       dynamically computed function expression (`() => { ... }`)). Either
 *       pass in a direct reference (e.g. `window.api.foo` instead of
 *       `() => window.api.foo()`) or memoize it first
 *       (`useCallback(() => { ... })`).
 *       If `getter` is not fixed, using this hook will cause infinite
 *       re-renders (`getter` returning a value triggers a re-render, which
 *       changes `getter`'s identity, which means it's called again and returns
 *       a new value... repeat).
 * @param getter The async function to invoke (potentially with `args`)
 * @param args The arguments to pass to `getter`
 */
export function useAwaited<T, Args extends unknown[]>(
  getter: (...args: Args) => Promise<T>,
  ...args: Args
): T | null {
  const [value, setValue] = useState<T | null>(null)
  const setValueIfMounted = useRef<Dispatch<SetStateAction<T | null>>>(setValue)

  useEffect(() => {
    void getter(...args).then((result) => setValueIfMounted.current(result))
    return () => {
      // TODO: Send signal to BE to abort the promise
      setValueIfMounted.current = () => {
        // We want to do nothing with the value here, since the component
        // requesting it no longer exists
      }
    }
    // `args` is generated dynamically, so its identity will always change between function calls
    // Adding it to the dependency array directly will thus cause an infinite re-render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [getter, ...args])

  return value
}

const MARGIN = '800px'

type Callback = (isNear: boolean, height: number) => void

const callbacks = new WeakMap<Element, Callback>()
let observer: IntersectionObserver | undefined

// One observer for every card. The body is what scrolls, so the margin only
// has an effect with it as the root.
function getObserver() {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting, boundingClientRect } of entries) {
        callbacks.get(target)?.(isIntersecting, boundingClientRect.height)
      }
    },
    { root: document.body, rootMargin: MARGIN }
  )
  return observer
}

/**
 * Tells whether an element is on screen or close to it, so that what is far
 * away does not have to exist.
 * @returns The height is the last one the element had while it was near
 */
export function useIsNearViewport(ref: RefObject<HTMLElement>) {
  const [state, setState] = useState<{ isNear: boolean; height?: number }>({
    isNear: false
  })

  useEffect(() => {
    const element = ref.current
    if (!element) return

    callbacks.set(element, (isNear, height) =>
      setState((current) => {
        if (current.isNear === isNear) return current
        if (isNear) return { isNear }
        // Keyboard and controller navigation continue from the focused card
        if (element.contains(document.activeElement)) return current
        return { isNear, height }
      })
    )
    getObserver().observe(element)

    return () => {
      getObserver().unobserve(element)
      callbacks.delete(element)
    }
  }, [])

  return state
}

export function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches)

  useEffect(() => {
    const list = window.matchMedia(query)
    const update = () => setMatches(list.matches)
    update()
    list.addEventListener('change', update)
    return () => list.removeEventListener('change', update)
  }, [query])

  return matches
}

export const useSetting = <T extends keyof AppSettings>(
  key: T,
  fallback: NonNullable<AppSettings[T]>
): [NonNullable<AppSettings[T]>, (newVal: AppSettings[T]) => void] => {
  const { getSetting, setSetting } = useContext(SettingsContext)

  const currentValue = getSetting(key, fallback)

  const setSettingF = (newValue: AppSettings[T]) => {
    setSetting(key, newValue)
  }

  return [currentValue, setSettingF]
}

type Props = {
  appName: string
  gameInfo?: GameInfo
  runner?: Runner
}

export const useSettingsContext = ({ appName, gameInfo, runner }: Props) => {
  const [currentConfig, setCurrentConfig] = useState<Partial<AppSettings>>({})
  const currentConfigRef = useRef(currentConfig)
  const { i18n } = useTranslation()
  const { platform } = useContext(ContextProvider)
  const { settingsModalProps } = useGlobalState.keys('settingsModalProps')

  const isDefault = appName === 'default'
  const isLinux = platform === 'linux'
  const isMac = platform === 'darwin'
  const isMacNative =
    isMac &&
    (['Mac', 'osx'].includes(gameInfo?.install.platform ?? '') || false)
  const isLinuxNative =
    isLinux && (gameInfo?.install.platform === 'linux' || false)

  // Load Heroic's or game's config, only if not loaded already
  useEffect(() => {
    const getSettings = async () => {
      const config = isDefault
        ? await window.api.requestAppSettings()
        : await window.api.requestGameSettings(appName)
      currentConfigRef.current = config
      setCurrentConfig(config)
    }
    void getSettings()
  }, [appName, isDefault, i18n.language, settingsModalProps.isOpen])

  const contextValues: SettingsContextType = {
    getSetting: (key, fallback) => currentConfig[key] ?? fallback,
    setSetting: (key, value) => {
      const currentValue = currentConfigRef.current[key]
      if (JSON.stringify(value) === JSON.stringify(currentValue)) {
        return
      }
      const next = { ...currentConfigRef.current, [key]: value }
      currentConfigRef.current = next
      setCurrentConfig(next)
      window.api.setSetting({ appName, key, value })
    },
    config: currentConfig,
    isDefault,
    appName,
    runner,
    gameInfo,
    isLinuxNative,
    isMacNative
  }

  if (Object.keys(contextValues.config).length === 0) {
    return null
  }

  return contextValues
}

const POLL_INTERVAL = 60_000

/**
 * Batteries of connected controllers as reported by the system. Empty on
 * platforms where Heroic cannot read them (anything but Linux).
 */
export const useControllerBattery = () => {
  const [batteries, setBatteries] = useState<ControllerBattery[]>([])

  useEffect(() => {
    let cancelled = false

    const load = async () => {
      const list = await window.api.getControllerBatteries()
      if (!cancelled) setBatteries(list)
    }

    void load()
    const interval = window.setInterval(() => void load(), POLL_INTERVAL)

    return () => {
      cancelled = true
      window.clearInterval(interval)
    }
  }, [])

  return batteries
}

export const hasHelp = (
  helpItemId: string,
  title: string,
  content: JSX.Element
) => {
  const { help } = useContext(ContextProvider)

  useEffect(() => {
    help.addHelpItem(helpItemId, {
      title,
      content
    })

    return () => {
      help.removeHelpItem(helpItemId)
    }
  }, [])
}

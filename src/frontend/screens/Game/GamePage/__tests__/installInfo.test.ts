import { InstallInfo } from 'common/types'
import {
  getMissingInstallInfoAction,
  isGoodieInstallInfo
} from '../installInfo'

describe('getMissingInstallInfoAction', () => {
  it('keeps the Steam page usable when the lookup fails', () => {
    expect(getMissingInstallInfoAction('steam')).toBe('ignore')
  })

  it.each(['gog', 'zoom', 'itchio'] as const)(
    'marks %s as having no install info instead of an error',
    (runner) => {
      expect(getMissingInstallInfoAction(runner)).toBe(
        'install-info-unavailable'
      )
    }
  )

  it.each(['legendary', 'nile', 'sideload'] as const)(
    'keeps the generic error for %s',
    (runner) => {
      expect(getMissingInstallInfoAction(runner)).toBe('error')
    }
  )
})

describe('isGoodieInstallInfo', () => {
  it('detects the zero-size goodie manifest', () => {
    expect(
      isGoodieInstallInfo({
        manifest: { disk_size: 0, download_size: 0 }
      } as InstallInfo)
    ).toBe(true)
  })

  it('keeps a normal manifest installable', () => {
    expect(
      isGoodieInstallInfo({
        manifest: { disk_size: 100, download_size: 50 }
      } as InstallInfo)
    ).toBe(false)
    expect(isGoodieInstallInfo({} as InstallInfo)).toBe(false)
  })
})

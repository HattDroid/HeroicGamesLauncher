import { mibPerSecondFromKbit } from 'common/format'
import {
  PRESETS_KBIT,
  equivalentText,
  getProgressSummary,
  rateText,
  rowAmountUnits
} from '../format'

describe('getProgressSummary', () => {
  it('renders the downloaded amount and percent in MiB', () => {
    expect(
      getProgressSummary({ bytes: 512.3, percent: 45, eta: '' }, 'mib')
    ).toBe('(512.3\u00A0MiB · 45%)')
  })

  it('converts the amount when decimal units are selected', () => {
    expect(
      getProgressSummary({ bytes: 512.3, percent: 45, eta: '' }, 'mb')
    ).toBe('(537.2\u00A0MB · 45%)')
  })

  it('re-formats an already completed row when the units change', () => {
    const completed = { bytes: 512.3, percent: 100, eta: '' }

    expect(getProgressSummary(completed, 'mib')).toBe('(512.3\u00A0MiB · 100%)')
    expect(getProgressSummary(completed, 'mb')).toBe('(537.2\u00A0MB · 100%)')
  })

  it('drops the value segment when the runner reported no bytes', () => {
    expect(getProgressSummary({ percent: 45, eta: '' }, 'mib')).toBe('(45%)')
  })

  it('still shows a percent when none was reported', () => {
    expect(getProgressSummary({ eta: '' }, 'mib')).toBe('(0%)')
  })
})

describe('rowAmountUnits', () => {
  it('follows the setting while the row has a numeric size', () => {
    expect(rowAmountUnits(true, 'mb')).toBe('mb')
    expect(rowAmountUnits(true, 'mib')).toBe('mib')
  })

  it('forces the binary family for legacy rows with a preformatted total', () => {
    expect(rowAmountUnits(false, 'mb')).toBe('mib')
  })
})

describe('limit text', () => {
  it('converts kbit to MiB/s', () => {
    expect(mibPerSecondFromKbit(400000)).toBeCloseTo(47.6837, 4)
    expect(mibPerSecondFromKbit(1000000)).toBeCloseTo(119.2093, 4)
    expect(mibPerSecondFromKbit(10000)).toBeCloseTo(1.1921, 4)
  })

  it('renders the rate with the Mbit/s constant', () => {
    expect(rateText(10000)).toBe('10\u00A0Mbit/s')
    expect(rateText(8000)).toBe('8\u00A0Mbit/s')
    expect(rateText(12345)).toBe('12.3\u00A0Mbit/s')
    expect(rateText(1000000)).toBe('1000\u00A0Mbit/s')
  })

  it('renders the equivalent in the selected units', () => {
    expect(equivalentText(400000, 'mib')).toBe('47.7\u00A0MiB/s')
    expect(equivalentText(400000, 'mb')).toBe('50\u00A0MB/s')
    expect(equivalentText(1000000, 'mb')).toBe('125\u00A0MB/s')
    expect(equivalentText(10000, 'mb')).toBe('1.3\u00A0MB/s')
    expect(equivalentText(10000, 'mib')).toBe('1.2\u00A0MiB/s')
  })

  it('keeps the documented preset list in kbit', () => {
    expect(PRESETS_KBIT).toEqual([
      10000, 25000, 50000, 100000, 250000, 500000, 1000000
    ])
  })
})

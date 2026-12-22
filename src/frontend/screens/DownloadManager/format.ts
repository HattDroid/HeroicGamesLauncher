import type { InstallProgress } from 'common/types'
import {
  type DisplayUnits,
  MEGABITS_PER_SECOND,
  formatMeasured,
  formatSize,
  formatSpeed,
  mibPerSecondFromKbit
} from 'common/format'

export const PRESETS_KBIT = [
  10000, 25000, 50000, 100000, 250000, 500000, 1000000
]

export const rateText = (kbit: number) =>
  formatMeasured(kbit / 1000, MEGABITS_PER_SECOND)

export const equivalentText = (kbit: number, units: DisplayUnits) =>
  formatSpeed(mibPerSecondFromKbit(kbit), units)

export function getProgressSummary(
  progress: InstallProgress,
  units: DisplayUnits
): string {
  const percent = `${Math.round(progress.percent ?? 0)}%`

  return progress.bytes === undefined
    ? `(${percent})`
    : `(${formatSize(progress.bytes * 1024 ** 2, units)} · ${percent})`
}

// Legacy rows keep the old preformatted total, so their amount must stay in
// the same (binary) family instead of following the setting.
export const rowAmountUnits = (
  hasNumericSize: boolean,
  units: DisplayUnits
): DisplayUnits => (hasNumericSize ? units : 'mib')

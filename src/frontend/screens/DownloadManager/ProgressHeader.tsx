import { useEffect, useMemo, useState } from 'react'
import { AreaChart, Area, ResponsiveContainer, YAxis } from 'recharts'
import { useTranslation } from 'react-i18next'
import { ArrowDownToLine, HardDrive } from 'lucide-react'
import { DownloadManagerState, Runner } from 'common/types'
import { formatSpeed } from 'common/format'
import { StatCard } from 'frontend/components/UI'
import { hasProgress } from 'frontend/hooks/hasProgress'
import { useDisplayUnits } from 'frontend/state/DisplayUnits'

interface Point {
  download: number
  disk: number
}

// Steam mirrors the download speed, itch sends none, zoom pins it to 0 and
// sideload has no progress at all.
const RUNNERS_WITH_DISK_SPEED: Runner[] = ['legendary', 'gog', 'nile']

const SMOOTHING = 0.3
const SAMPLES = 100

const EMPTY = {
  points: Array<Point>(SAMPLES).fill({ download: 0, disk: 0 }),
  // whether the store ever told us these
  download: false,
  disk: false
}

const COLORS = {
  download: 'var(--success, #10b981)',
  disk: 'var(--secondary, var(--accent))'
}

function smoothPoints(points: Point[]): Point[] {
  let { download, disk } = points[0]
  return points.map((point) => {
    download += SMOOTHING * (point.download - download)
    disk += SMOOTHING * (point.disk - disk)
    return { download, disk }
  })
}

export default function ProgressHeader({
  appName,
  runner,
  state
}: {
  appName: string
  runner: Runner
  state: DownloadManagerState
}) {
  const { t } = useTranslation()
  const units = useDisplayUnits((state) => state.units)
  const [progress] = hasProgress(appName, runner)
  const [speeds, setSpeeds] = useState(EMPTY)

  useEffect(() => {
    if (state === 'idle') {
      setSpeeds(EMPTY)
      return
    }
    const { downSpeed, diskSpeed } = progress
    setSpeeds(({ points, download, disk }) => {
      const last = points[points.length - 1]
      return {
        points: [
          ...points.slice(1),
          {
            download: downSpeed ?? last.download,
            disk: diskSpeed ?? last.disk
          }
        ],
        download: download || downSpeed !== undefined,
        disk: disk || diskSpeed !== undefined
      }
    })
  }, [progress, state])

  const chartData = useMemo(() => smoothPoints(speeds.points), [speeds.points])
  const showDiskSpeed = RUNNERS_WITH_DISK_SPEED.includes(runner)
  const shown = showDiskSpeed
    ? (['disk', 'download'] as const)
    : (['download'] as const)
  const speedText = (kind: keyof Point) =>
    speeds[kind] ? formatSpeed(speeds.points[SAMPLES - 1][kind], units) : '—'

  return (
    <div className="DownloadStats">
      <div className="DownloadStats__chart">
        <ResponsiveContainer width="100%" height={88}>
          <AreaChart data={chartData} margin={{ top: 4, right: 0, bottom: 0 }}>
            {/* keeps the baseline at the bottom of the chart while idle */}
            <YAxis
              hide
              domain={[0, (dataMax: number) => Math.max(dataMax, 1)]}
            />
            <defs>
              {shown.map((kind) => (
                <linearGradient
                  key={kind}
                  id={`${kind}Rate`}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop
                    offset="0%"
                    stopColor={COLORS[kind]}
                    stopOpacity={0.28}
                  />
                  <stop
                    offset="100%"
                    stopColor={COLORS[kind]}
                    stopOpacity={0}
                  />
                </linearGradient>
              ))}
            </defs>
            {shown.map((kind) => (
              <Area
                key={kind}
                isAnimationActive={false}
                type="monotone"
                dataKey={kind}
                stroke={COLORS[kind]}
                strokeWidth="1.5px"
                strokeLinejoin="round"
                strokeLinecap="round"
                fill={`url(#${kind}Rate)`}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div
        className={`DownloadStats__cards${
          showDiskSpeed ? '' : ' DownloadStats__cards--single'
        }`}
      >
        <StatCard
          glyph={ArrowDownToLine}
          label={t('download-manager.label.speed', 'Download')}
          value={speedText('download')}
          className="DownloadStats__card DownloadStats__card--download"
        />
        {showDiskSpeed && (
          <StatCard
            glyph={HardDrive}
            label={t('download-manager.label.disk-write', 'Disk write')}
            value={speedText('disk')}
            className="DownloadStats__card DownloadStats__card--disk"
          />
        )}
      </div>
    </div>
  )
}

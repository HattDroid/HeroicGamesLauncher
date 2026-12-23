import { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Cpu,
  HardDrive,
  MemoryStick,
  MonitorPlay,
  Network,
  Volume2,
  type LucideIcon
} from 'lucide-react'
import { Reqs } from 'common/types'
import { REQS_NOTES_TITLE, REQS_OTHER_TITLE } from 'common/utils'
import { DetailList } from 'frontend/components/UI'
import type { DetailItem } from 'frontend/components/UI/layout'

type Props = {
  reqs?: Reqs[]
}

const GLYPHS: { match: RegExp; glyph: LucideIcon }[] = [
  { match: /processor|cpu/i, glyph: Cpu },
  { match: /memory|ram/i, glyph: MemoryStick },
  { match: /storage|disk|space/i, glyph: HardDrive },
  { match: /sound|audio/i, glyph: Volume2 },
  { match: /network|internet/i, glyph: Network }
]

const FULL_WIDTH_TITLES: string[] = [REQS_OTHER_TITLE, REQS_NOTES_TITLE]

function glyphFor(title: string) {
  return GLYPHS.find(({ match }) => match.test(title))?.glyph ?? MonitorPlay
}

function toItems(reqs: Reqs[], key: 'minimum' | 'recommended'): DetailItem[] {
  return reqs.map((req) => ({
    glyph: glyphFor(req.title),
    label: req.title,
    value: req[key] || '-'
  }))
}

function GameRequirements({ reqs }: Props) {
  const { t } = useTranslation('gamepage')

  if (!reqs?.length) return null

  // Other/Notes render as full-width panels
  const specs = reqs.filter(
    (req) =>
      req?.title &&
      !FULL_WIDTH_TITLES.includes(req.title) &&
      (req.minimum || req.recommended)
  )
  const columns = [
    { key: 'minimum', label: t('specs.minimum') },
    { key: 'recommended', label: t('specs.recommended') }
  ] as const
  const sections = [
    { title: REQS_OTHER_TITLE, label: t('specs.other') },
    { title: REQS_NOTES_TITLE, label: t('specs.notes') }
  ]

  return (
    <div className="gameRequirements">
      {columns
        .filter(({ key }) => specs.some((req) => req[key]))
        .map(({ key, label }) => (
          <section
            key={key}
            className="gameRequirements__column gameRequirements__specs"
            style={{ '--requirements-rows': specs.length + 1 } as CSSProperties}
          >
            <h3 className="gameRequirements__title">{label}</h3>
            <DetailList
              layout="inline"
              items={toItems(specs, key)}
              className="gameRequirements__list"
            />
          </section>
        ))}
      {sections.map(({ title, label }) => {
        const text = reqs.find((req) => req?.title === title)?.minimum
        return text ? (
          <section
            key={title}
            className="gameRequirements__column gameRequirements__section"
          >
            <h3 className="gameRequirements__title">{label}</h3>
            <p className="gameRequirements__text">{text}</p>
          </section>
        ) : null
      })}
    </div>
  )
}

export default GameRequirements

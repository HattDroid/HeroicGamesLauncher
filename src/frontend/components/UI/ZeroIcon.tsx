import type { SVGProps } from 'react'
import { logoParts, logoShapes } from 'common/logo'

/** All logos, the style sheet shows the one from the settings */
export default function ZeroIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="5 1 22 30" shapeRendering="crispEdges" {...props}>
      {Object.entries(logoShapes).map(([logo, shapes]) => (
        <g key={logo} className={`zeroLogo__${logo}`}>
          {logoParts.map((part) => (
            <path key={part} className={`zeroLogo__${part}`} d={shapes[part]} />
          ))}
        </g>
      ))}
    </svg>
  )
}

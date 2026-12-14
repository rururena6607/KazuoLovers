import type { MouseEvent } from 'react'
import { ZONES } from '../../contracts/index.ts'
import {
  COURT_W,
  MARGIN_X,
  VIEW_W,
  eventToSvg,
  svgToCourt,
  zoneLabel,
} from '../../components/courtGeometry.ts'

// サーブを打つ位置（エンドライン上の x）。左から後衛のゾーン（自コートは⑤⑥①、相手コートは①⑥⑤）。

const H = 12

interface Props {
  /** どちらのエンドラインか。省略時は自コート */
  side?: 'own' | 'opponent'
  x: number | null
  onChange: (x: number) => void
}

export default function EndlinePicker({ side = 'own', x, onChange }: Props) {
  const handleClick = (e: MouseEvent<SVGSVGElement>) => {
    const pt = eventToSvg(e)
    if (!pt) return
    const cx = svgToCourt(side, pt).x
    onChange(Math.min(1, Math.max(0, cx)))
  }

  return (
    <svg
      className="endline"
      viewBox={`0 0 ${VIEW_W} ${H}`}
      role="img"
      aria-label={side === 'own' ? '打つ位置（自コートのエンドライン）' : '相手が打った位置（相手コートのエンドライン・任意）'}
      onClick={handleClick}
    >
      <line x1={MARGIN_X} x2={MARGIN_X + COURT_W} y1={3} y2={3} className="court-line" />
      {ZONES[side].back.map((z, i) => (
        <text key={z} x={MARGIN_X + (COURT_W * (i + 0.5)) / 3} y={9} className="endline-num">
          {zoneLabel(z)}
        </text>
      ))}
      {x !== null && <circle cx={MARGIN_X + x * COURT_W} cy={3} r={2.6} className="court-mark" />}
    </svg>
  )
}

import { useId, type MouseEvent } from 'react'
import { ATTACK_LINE_Y, DEFAULT_COL_SPLITS, type Side, type TouchRecord } from '../contracts/index.ts'
import { courtSideOf, zoneBounds, zoneCenter, type ColSplits } from '../lib/court/index.ts'
import { allZones, eventToSvg, zoneColor, zoneLabel, type CourtPoint } from './courtGeometry.ts'
import {
  WIDE_COURT,
  WIDE_NET_X,
  WIDE_SIDE,
  WIDE_VIEW_H,
  WIDE_VIEW_W,
  isLeft,
  spotToWide,
  wideToSpot,
  type CourtSpot,
  type OwnSide,
} from './wideCourt.ts'

// 横向きの両面コート図（F-28 矢印の記録）。ネットが縦で、矢印に番号を付ける。
// 周りの余白はアウト（エンドラインの後ろはサーブを打つ位置にも使う）としてタップできる。

interface Props {
  label: string
  /** 自チームのコートが左か右か */
  own: OwnSide
  oppName: string
  touches: readonly TouchRecord[]
  /** サーブの始点だけを置いたところ */
  start?: CourtSpot | null
  /** 太く出す矢印の clientId。省略時は最後の矢印 */
  currentId?: string | null
  onTap?: (spot: CourtSpot) => void
  colSplits?: ColSplits
}

const SIDES: readonly Side[] = ['us', 'opp']

/** 2つの角 → 長方形 */
const rectOf = (a: CourtPoint, b: CourtPoint) => ({
  x: Math.min(a.x, b.x),
  y: Math.min(a.y, b.y),
  width: Math.abs(a.x - b.x),
  height: Math.abs(a.y - b.y),
})

export default function ArrowCourt({
  label,
  own,
  oppName,
  touches,
  start = null,
  currentId,
  onTap,
  colSplits = DEFAULT_COL_SPLITS,
}: Props) {
  const markerId = useId()
  const current = currentId ?? touches.at(-1)?.clientId
  const at = (side: Side, x: number, y: number) => spotToWide({ side, x, y }, own)
  const startAt = start && spotToWide(start, own)

  const handleClick = (e: MouseEvent<SVGSVGElement>) => {
    if (!onTap) return
    const pt = eventToSvg(e)
    if (pt) onTap(wideToSpot(pt, own))
  }

  return (
    <svg
      className="court court-wide"
      viewBox={`0 0 ${WIDE_VIEW_W} ${WIDE_VIEW_H}`}
      role="img"
      aria-label={label}
      onClick={handleClick}
    >
      <defs>
        <marker id={markerId} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
          <path d="M 0 0 L 10 5 L 0 10 z" className="court-arrow-head" />
        </marker>
      </defs>
      {SIDES.map((side) => {
        const court = courtSideOf(side)
        const attack = [at(side, 0, ATTACK_LINE_Y), at(side, 1, ATTACK_LINE_Y)] as const
        const nameX = WIDE_NET_X + ((isLeft(side, own) ? -1 : 1) * WIDE_COURT) / 2
        return (
          <g key={side}>
            <rect {...rectOf(at(side, 0, 0), at(side, 1, 1))} className="court-floor" />
            {allZones(court).map((z) => {
              const b = zoneBounds(court, z, colSplits)
              const c = zoneCenter(court, z, colSplits)
              if (!b || !c) return null
              const p = at(side, c.x, c.y)
              return (
                <g key={z}>
                  <rect {...rectOf(at(side, b.x0, b.y0), at(side, b.x1, b.y1))} fill={zoneColor(z)} className="court-zone" />
                  <text x={p.x} y={p.y} className="court-zone-num" style={{ fill: zoneColor(z) }}>
                    {zoneLabel(z)}
                  </text>
                </g>
              )
            })}
            <line x1={attack[0].x} y1={attack[0].y} x2={attack[1].x} y2={attack[1].y} className="court-line" />
            <rect {...rectOf(at(side, 0, 0), at(side, 1, 1))} className="court-line" />
            <text x={nameX} y={WIDE_SIDE / 2} className="court-side-name">
              {side === 'us' ? '自チーム' : oppName}
            </text>
          </g>
        )
      })}
      <line x1={WIDE_NET_X} x2={WIDE_NET_X} y1={WIDE_SIDE / 2} y2={WIDE_COURT + WIDE_SIDE * 1.5} className="court-net" />

      {touches.map((t) => {
        const a = at(t.fromSide, t.fromX, t.fromY)
        const b = at(t.toSide, t.toX, t.toY)
        const cls = `touch-arrow${t.fromSide === 'opp' ? ' is-opp' : ''}${t.clientId === current ? ' is-current' : ''}`
        return (
          <g key={t.clientId} className={cls}>
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="court-arrow" markerEnd={`url(#${markerId})`} />
            <circle cx={a.x} cy={a.y} r={4.4} />
            <text x={a.x} y={a.y}>
              {t.no}
            </text>
          </g>
        )
      })}
      {startAt && <circle cx={startAt.x} cy={startAt.y} r={3.4} className="court-mark" />}
    </svg>
  )
}

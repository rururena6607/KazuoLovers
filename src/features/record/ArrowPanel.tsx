import { useState } from 'react'
import ArrowCourt from '../../components/ArrowCourt.tsx'
import type { ColSplits } from '../../components/courtGeometry.ts'
import type { CourtSpot, OwnSide } from '../../components/wideCourt.ts'
import type { PointCause, PointRecord, Side, TouchRecord } from '../../contracts/index.ts'
import { pointSideOfTouch, type TouchRally } from '../../lib/rally/index.ts'
import { newClientId, newIds } from './ids.ts'
import { buildTouch, lastStepOf, openRallyOf } from './touch.ts'

// 矢印担当（F-28、6 章「矢印の記録」）。サーブは打った位置と落ちた位置の2回、そのあとは1回のタップで矢印1本。
// 「ラリー終了」で、最後の矢印から得点を決める。

interface Props {
  setId: string
  own: OwnSide
  oppName: string
  rallies: readonly TouchRally[]
  touches: readonly TouchRecord[]
  points: readonly PointRecord[]
  /** セットが終わっている（矢印も得点も足さない。「戻る」はできる） */
  over: boolean
  colSplits: ColSplits
  onSave: (t: TouchRecord) => void
  onPoint: (side: Side, cause: PointCause, sourceId: string | null) => void
  onRemove: (clientId: string) => void
  onFlip: () => void
}

const SIDE_NAME: Record<Side, string> = { us: '自チーム', opp: '相手' }

export default function ArrowPanel({
  setId,
  own,
  oppName,
  rallies,
  touches,
  points,
  over,
  colSplits,
  onSave,
  onPoint,
  onRemove,
  onFlip,
}: Props) {
  /** 次のサーブの始点（1回目のタップ） */
  const [start, setStart] = useState<CourtSpot | null>(null)
  const open = openRallyOf(rallies)
  const last = open?.touches.at(-1) ?? null
  const winnerSide = last && pointSideOfTouch(last)
  const step = lastStepOf(touches, points)

  const tap = (spot: CourtSpot) => {
    if (over) return
    if (!open && !start) {
      setStart(spot)
      return
    }
    const touch = buildTouch(open, start, spot, { ...newIds(), setId }, newClientId)
    if (touch) onSave(touch)
    setStart(null)
  }

  const finish = (side: Side, cause: PointCause) => {
    onPoint(side, cause, last?.clientId ?? null)
    setStart(null)
  }

  const back = () => {
    if (start) setStart(null)
    else if (step) onRemove(step.clientId)
  }

  const hint = over
    ? 'セットが終わりました'
    : open
      ? `${open.touches.length}本目まで記録：次にボールが行った位置をタップ`
      : start
        ? 'サーブが落ちた（受けた）位置をタップ'
        : 'サーブを打った位置をタップ'

  return (
    <>
      <div className="arrow-court">
        <p className="rally-hint" aria-live="polite">
          {hint}
        </p>
        <ArrowCourt
          label="コート（ボールの動きの矢印）"
          own={own}
          oppName={oppName}
          // 終わったラリーの矢印は、次のサーブを置くまで残す（得点が合っているか見直せるように）
          touches={open ? open.touches : start ? [] : (rallies.at(-1)?.touches ?? [])}
          start={start}
          onTap={tap}
          colSplits={colSplits}
        />
      </div>
      <div className="arrow-buttons">
        <button
          type="button"
          className="btn rally-end"
          disabled={!winnerSide || over}
          onClick={() => winnerSide && finish(winnerSide, 'touch')}
        >
          ラリー終了{winnerSide && !over && ` → ${SIDE_NAME[winnerSide]}の得点`}
        </button>
        <div className="row">
          <button type="button" className="btn" disabled={!start && !step} onClick={back}>
            戻る
          </button>
          <button type="button" className="btn" onClick={onFlip}>
            コートチェンジ
          </button>
        </div>
        <div className="row" role="group" aria-label="反則で終わったとき、得点するチーム">
          <span className="chips-label">反則で得点</span>
          <button type="button" className="btn btn-sm" disabled={over} onClick={() => finish('us', 'foul')}>
            自チーム
          </button>
          <button type="button" className="btn btn-sm" disabled={over} onClick={() => finish('opp', 'foul')}>
            相手
          </button>
        </div>
      </div>
    </>
  )
}

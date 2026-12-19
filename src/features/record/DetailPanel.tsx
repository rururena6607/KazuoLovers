import { useState } from 'react'
import ArrowCourt from '../../components/ArrowCourt.tsx'
import type { ColSplits } from '../../components/courtGeometry.ts'
import type { OwnSide } from '../../components/wideCourt.ts'
import type { Player, TouchRecord } from '../../contracts/index.ts'
import { courtSideOf, zoneOf } from '../../lib/court/index.ts'
import { actionOfTouch, type TouchRally } from '../../lib/rally/index.ts'
import { GRADES, SERVE_TYPES, playerLabel, toggle } from './labels.ts'
import SpeedPicker from './SpeedPicker.tsx'
import {
  ACTION_LABELS,
  TOSS_QUALITIES,
  actionChoices,
  currentTouch,
  directionText,
  isFilled,
  shownRally,
  withDetail,
  type Detail,
  type Selection,
} from './touch.ts'

// 詳細担当（F-28、6 章「矢印の記録」）。矢印担当が足した矢印が、番号付きの一覧ですぐに出る。
// 1本ずつ、誰が・何を・どうやったかを入れる。全部入ったら次の矢印に進む。どれも任意で、あとからでも入れられる。

interface Props {
  own: OwnSide
  oppName: string
  rallies: readonly TouchRally[]
  players: readonly Player[]
  /** 引退した選手も含む（前の記録の表示用） */
  allPlayers: readonly Player[]
  colSplits: ColSplits
  onSave: (t: TouchRecord) => void
}

/** 1つだけ選ぶボタンの並び。押し直すと外す */
function Choices<T extends string>({
  label,
  options,
  value,
  onChange,
  className = 'row',
}: {
  label: string
  options: readonly { value: T; label: string }[]
  value: T | null
  onChange: (v: T | null) => void
  className?: string
}) {
  return (
    <div className={className} role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className="btn"
          aria-pressed={value === o.value}
          onClick={() => onChange(toggle(value, o.value))}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export default function DetailPanel({ own, oppName, rallies, players, allPlayers, colSplits, onSave }: Props) {
  const [pinned, setPinned] = useState<Selection | null>(null)
  const [sel, setSel] = useState<Selection | null>(null)
  const rally = shownRally(rallies, pinned)
  const touch = rally && currentTouch(rally.touches, sel)

  if (!rally || !touch) {
    return (
      <div className="role-waiting">
        <p>矢印を待っています。矢印担当がサーブの矢印を足すと、ここに出ます</p>
      </div>
    )
  }

  const index = rallies.indexOf(rally)
  const newest = rallies.length - 1
  const action = actionOfTouch(touch)
  const before = rally.touches.find((t) => t.no === touch.no - 1)
  const after = rally.touches.find((t) => t.no === touch.no + 1)

  const openRally = (i: number) => {
    const next = rallies[i]
    if (!next) return
    // 最新のラリーに戻ったら、また次のラリーについていく
    setPinned(i === newest ? null : { id: next.id, stay: true })
    setSel(null)
  }
  /** 入力を始めたラリーは、終わるまで次のラリーに切り替えない */
  const keepRally = () => {
    if (rally.id !== pinned?.id) setPinned({ id: rally.id, stay: false })
  }
  const select = (t: TouchRecord) => {
    setSel({ id: t.clientId, stay: true })
    keepRally()
  }
  const update = (patch: Partial<Detail>) => {
    onSave(withDetail(touch, patch, allPlayers))
    // 全部入ったら次へ進む。もう全部入っていた矢印を直しているときは、動かさない
    setSel({ id: touch.clientId, stay: isFilled(touch) })
    keepRally()
  }

  const whoOf = (t: TouchRecord): string => {
    if (t.fromSide === 'opp') {
      const zone = zoneOf(courtSideOf('opp'), t.fromX, t.fromY, colSplits)
      return zone === null ? '相手' : `相手 Z${zone}`
    }
    const p = allPlayers.find((x) => x.id === t.playerId)
    return p ? playerLabel(p) : '？'
  }
  const whatOf = (t: TouchRecord): string => {
    const a = actionOfTouch(t)
    return a ? ACTION_LABELS[a] : '？'
  }

  return (
    <>
      <div className="arrow-court">
        <div className="rally-nav">
          <button type="button" className="btn btn-sm" aria-label="前のラリー" disabled={index === 0} onClick={() => openRally(index - 1)}>
            ←
          </button>
          <span className="num">
            ラリー {index + 1}
            {rally.point ? (rally.point.side === 'us' ? '・得点' : '・失点') : '・途中'}
          </span>
          <button
            type="button"
            className="btn btn-sm"
            aria-label="次のラリー"
            disabled={index === newest}
            onClick={() => openRally(index + 1)}
          >
            →
          </button>
          {index < newest && (
            <button type="button" className="btn btn-sm" onClick={() => openRally(newest)}>
              最新へ（あと{newest - index}）
            </button>
          )}
        </div>
        <ArrowCourt
          label="コート（記録した矢印）"
          own={own}
          oppName={oppName}
          touches={rally.touches}
          currentId={touch.clientId}
          colSplits={colSplits}
        />
        <ol className="touch-list" aria-label="矢印">
          {rally.touches.map((t) => (
            <li key={t.clientId}>
              <button
                type="button"
                className={`btn btn-sm${isFilled(t) ? ' is-filled' : ''}`}
                aria-pressed={t.clientId === touch.clientId}
                onClick={() => select(t)}
              >
                <span className="num">{t.no}</span> {directionText(t)} {whoOf(t)} {whatOf(t)}
              </button>
            </li>
          ))}
        </ol>
      </div>

      <div className="touch-edit">
        <p className="rally-hint">
          {touch.no}本目（{directionText(touch)}）{touch.fromSide === 'opp' && ` ${whoOf(touch)}`}
          {touch.no === 1 && ' サーブ'}
        </p>
        {touch.fromSide === 'us' && (
          <div className="chips" role="group" aria-label="誰が">
            {players.map((p) => (
              <button
                key={p.id}
                type="button"
                className="btn chip"
                aria-pressed={touch.playerId === p.id}
                onClick={() => update({ playerId: toggle(touch.playerId, p.id) })}
              >
                {playerLabel(p)}
              </button>
            ))}
          </div>
        )}
        {/* 1本目はいつもサーブなので選ばない */}
        {touch.no > 1 && (
          <Choices
            label="何を"
            className="touch-actions"
            options={actionChoices(touch, before).map((value) => ({ value, label: ACTION_LABELS[value] }))}
            value={action}
            onChange={(v) => update({ action: v })}
          />
        )}
        {action === 'serve' && (
          <>
            <Choices
              label="サーブの種類"
              options={SERVE_TYPES}
              value={touch.serveType}
              onChange={(serveType) => update({ serveType })}
            />
            <SpeedPicker value={touch.speed} onChange={(speed) => update({ speed })} />
          </>
        )}
        {(action === 'spike' || action === 'feint') && (
          <SpeedPicker
            spike
            value={touch.speed}
            onChange={(speed) => update({ speed })}
            height={touch.height}
            onHeightChange={(height) => update({ height })}
          />
        )}
        {(action === 'receive' || action === 'dig') && (
          <Choices
            label="評価"
            options={GRADES.map((g) => ({ value: g, label: g }))}
            value={touch.grade}
            onChange={(grade) => update({ grade })}
          />
        )}
        {action === 'toss' && (
          <Choices
            label="トスの評価"
            options={TOSS_QUALITIES}
            value={touch.toss}
            onChange={(toss) => update({ toss })}
          />
        )}
        {after && (
          <button type="button" className="btn btn-sm" onClick={() => select(after)}>
            次の矢印へ
          </button>
        )}
      </div>
    </>
  )
}

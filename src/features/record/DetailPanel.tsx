import { useState } from 'react'
import ArrowCourt from '../../components/ArrowCourt.tsx'
import type { ColSplits } from '../../components/courtGeometry.ts'
import type { OwnSide } from '../../components/wideCourt.ts'
import type { Player, TouchRecord } from '../../contracts/index.ts'
import { courtSideOf, zoneOf } from '../../lib/court/index.ts'
import { actionOfTouch, type TouchRally } from '../../lib/rally/index.ts'
import { GRADES, SERVE_TYPES, playerLabel, toggle } from './labels.ts'
import { guessRally, usualSetter } from './guess.ts'
import SpeedPicker from './SpeedPicker.tsx'
import {
  ACTION_LABELS,
  TOSS_QUALITIES,
  actionChoices,
  currentTouch,
  directionText,
  isConfirmed,
  shownRally,
  withDetail,
  type Detail,
  type Selection,
} from './touch.ts'

// 詳細担当（F-28、6 章「矢印の記録」）。矢印担当が足した矢印が、番号付きの一覧ですぐに出る。
// 動作は矢印から予想して出す（guess.ts）。自チームの「誰が」を順に選び、「OK」で1ラリーをまとめて確かめる。
// 「どうやったか」は任意。どれも、あとからでも入れられる。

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
  /** 「ほか」を開いた矢印 */
  const [moreFor, setMoreFor] = useState<string | null>(null)

  const rally = shownRally(rallies, pinned)
  const guesses = guessRally(rally?.touches ?? [])
  const setter = usualSetter(rallies)
  const actionNow = (t: TouchRecord) => actionOfTouch(t) ?? guesses[t.no - 1]?.action ?? null
  /** 予想した選手（トスはいつものセッター） */
  const guessedPlayer = (t: TouchRecord) =>
    t.fromSide === 'us' && t.playerId === null && actionNow(t) === 'toss' && players.some((p) => p.id === setter) ? setter : null
  const needsWho = (t: TouchRecord) => t.fromSide === 'us' && t.playerId === null && guessedPlayer(t) === null
  const touch = rally && currentTouch(rally.touches, sel, needsWho)

  if (!rally || !touch) {
    return (
      <div className="role-waiting">
        <p>矢印を待っています。矢印担当がサーブの矢印を足すと、ここに出ます</p>
      </div>
    )
  }

  const index = rallies.indexOf(rally)
  const newest = rallies.length - 1
  const action = actionNow(touch)
  const before = rally.touches.find((t) => t.no === touch.no - 1)
  const guess = guesses[touch.no - 1]
  const confirmed = isConfirmed(rally.touches)
  const missing = rally.touches.filter(needsWho).length
  /** 前のラリーで、まだ確かめていないもの */
  const undone = rallies.filter((x) => x.point !== null && x !== rally && !isConfirmed(x.touches))
  const likely = guess?.options ?? []
  const shownActions =
    moreFor === touch.clientId
      ? [...likely, ...actionChoices(touch, before).filter((x) => !likely.includes(x))]
      : action && !likely.includes(action) ? [...likely, action] : likely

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
  /** 動作・どうやったかを直す。選手を選ぶまで、同じ矢印のまま */
  const update = (patch: Partial<Detail>) => {
    onSave(withDetail(touch, { action, ...patch }, allPlayers))
    setSel({ id: touch.clientId, stay: true })
    keepRally()
  }
  /** 選手を選ぶと、見えている動作も確かめたことにして、次の「誰が」に進む */
  const choosePlayer = (id: string) => {
    onSave(withDetail(touch, { action, playerId: toggle(touch.playerId, id) }, allPlayers))
    setSel({ id: touch.clientId, stay: touch.playerId !== null })
    keepRally()
  }
  /** 残りの予想をまとめて確かめる。選手が分からない矢印は空のまま */
  const confirmAll = () => {
    for (const t of rally.touches) {
      const playerId = t.playerId ?? guessedPlayer(t)
      if (t.action === null || playerId !== t.playerId) onSave(withDetail(t, { action: actionNow(t), playerId }, allPlayers))
    }
    setSel(null)
    setPinned(null)
  }

  const whoOf = (t: TouchRecord): string => {
    if (t.fromSide === 'opp') {
      const zone = zoneOf(courtSideOf('opp'), t.fromX, t.fromY, colSplits)
      return zone === null ? '相手' : `相手 Z${zone}`
    }
    const p = allPlayers.find((x) => x.id === (t.playerId ?? guessedPlayer(t)))
    return p ? playerLabel(p) : '誰？'
  }
  const whatOf = (t: TouchRecord): string => {
    const a = actionNow(t)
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
          {undone[0] && (
            <button type="button" className="btn btn-sm" onClick={() => openRally(rallies.indexOf(undone[0]!))}>
              まだ {undone.length}
            </button>
          )}
          {index < newest && (
            <button type="button" className="btn btn-sm" onClick={() => openRally(newest)}>
              最新へ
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
                className={`btn touch-tile${t.action !== null ? ' is-filled' : ''}${t.fromSide === 'opp' ? ' is-opp' : ''}${needsWho(t) ? ' needs-who' : ''}`}
                aria-pressed={t.clientId === touch.clientId}
                onClick={() => select(t)}
              >
                <span>
                  <span className="num">{t.no}</span> {whatOf(t)}
                  {t.action === null && t.no > 1 && <small>予想</small>}
                </span>
                <span>{whoOf(t)}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>

      <div className="touch-edit">
        <p className="rally-hint">
          {touch.no}本目（{directionText(touch)}）{touch.fromSide === 'opp' ? ` ${whoOf(touch)}` : ' 誰が？'}
        </p>
        <button type="button" className="btn detail-ok" disabled={confirmed || rally.point === null} onClick={confirmAll}>
          {confirmed ? '入力ずみ' : rally.point === null ? 'ラリー中' : missing > 0 ? `OK（誰が？ あと${missing}）` : 'このラリー OK'}
        </button>
        {touch.fromSide === 'us' && (
          <div className="chips" role="group" aria-label="誰が">
            {players.map((p) => (
              <button
                key={p.id}
                type="button"
                className="btn chip"
                aria-pressed={touch.playerId === p.id}
                onClick={() => choosePlayer(p.id)}
              >
                {playerLabel(p)}
                {guessedPlayer(touch) === p.id && <small>予想</small>}
              </button>
            ))}
          </div>
        )}
        {/* 1本目はいつもサーブなので選ばない */}
        {touch.no > 1 && (
          <div className="touch-actions" role="group" aria-label="何を">
            {shownActions.map((v) => (
              <button key={v} type="button" className="btn" aria-pressed={action === v} onClick={() => update({ action: v })}>
                {ACTION_LABELS[v]}
              </button>
            ))}
            {moreFor !== touch.clientId && (
              <button type="button" className="btn" onClick={() => setMoreFor(touch.clientId)}>
                ほか
              </button>
            )}
          </div>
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
      </div>
    </>
  )
}

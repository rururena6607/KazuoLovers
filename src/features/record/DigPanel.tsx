import { useState } from 'react'
import FullCourt from '../../components/FullCourt.tsx'
import type { OppAttackRecord, OppAttackResult, OpponentPlayer, Player, RecordPart } from '../../contracts/index.ts'
import AddOppNumber from './AddOppNumber.tsx'
import { numberLabel } from './scrimmage.ts'
import {
  attachToDig,
  buildDig,
  completeDig,
  digDraftOf,
  digResultsOf,
  emptyDigDraft,
  withDigArrowTap,
  type DigDraft,
  type DigMode,
} from './dig.ts'
import { newIds } from './ids.ts'
import { playerLabel, toggle } from './labels.ts'
import SpeedPicker from './SpeedPicker.tsx'

// 相手のスパイクの記録（F-25）。結果ボタン（拾えず／A〜D／ブロック／相手ミス）で確定する（最短1タップ）。
// 拾った選手（ブロックならブロックした選手）・打った相手の背番号・矢印（打った位置 → 落ちた位置）・速さは任意。
// 拾えず・ブロック・相手ミスは得点を自動で更新する（6 章「得点とサーブ権」）。
// 係に分かれているときは（F-14、6 章「係の順番」）、スパイク係（ball）がコースを入れて「入った」を押し、
// レシーブ係（receive）が拾った選手と結果を足す。

interface Props {
  setId: string
  players: readonly Player[]
  oppPlayers: readonly OpponentPlayer[]
  onSave: (rec: OppAttackRecord, part?: RecordPart) => void
  mode?: DigMode
  /** receive：結果を足すレシーブ待ちの1本。ball：コースなどを足す、もう記録がある1本 */
  target?: OppAttackRecord | null
  /** 相手の背番号をその場で足す（F-04）。足せないときは undefined */
  onAddOpp?: (number: number, playerId?: string) => Promise<OpponentPlayer>
  /** 相手の選手のボタンの文字（紅白戦の B チームは部員の名前。F-27）。省略時は背番号 */
  oppLabel?: (o: OpponentPlayer) => string
  /** 紅白戦のとき、B チームに足せる部員（F-27） */
  bCandidates?: readonly Player[]
}

export default function DigPanel({
  setId,
  players,
  oppPlayers,
  onSave,
  mode = 'all',
  target = null,
  onAddOpp,
  oppLabel = numberLabel,
  bCandidates,
}: Props) {
  const [input, setDraft] = useState<DigDraft>(emptyDigDraft)
  /** スパイク係が、もう記録がある1本にコースなどを足しているところ */
  const attaching = mode === 'ball' ? target : null
  const draft = attaching ? digDraftOf(attaching) : input
  const change = (next: DigDraft) => {
    if (attaching) onSave(attachToDig(attaching, next), 'ball')
    else setDraft(next)
  }
  const update = (patch: Partial<DigDraft>) => change({ ...draft, ...patch })

  const confirm = (result: OppAttackResult) => {
    if (mode === 'receive' && target) {
      onSave(completeDig(target, draft.diggerId, result), 'receive')
    } else {
      // スパイク係が選べるのはブロックした選手だけ。拾った選手はレシーブ係が入れる
      const own = mode === 'ball' && result !== 'blocked' ? { ...draft, diggerId: null } : draft
      onSave(buildDig(own, result, { ...newIds(), setId }))
    }
    setDraft(emptyDigDraft())
  }

  const diggerLabel =
    mode === 'ball' ? 'ブロックした選手（任意）' : mode === 'receive' ? '拾った選手（任意）' : '拾った・ブロックした選手（任意）'
  const diggers = !attaching && (
    <div className="chips" role="group" aria-label={diggerLabel}>
      {mode === 'ball' && <span className="chips-label">ブロックした選手</span>}
      {players.map((p) => (
        <button
          key={p.id}
          type="button"
          className="btn chip"
          aria-pressed={draft.diggerId === p.id}
          onClick={() => update({ diggerId: toggle(draft.diggerId, p.id) })}
        >
          {playerLabel(p)}
        </button>
      ))}
    </div>
  )

  return (
    <div className="panel">
      {mode !== 'ball' && diggers}

      {attaching ? (
        <p className="court-hint">
          {attaching.result === 'in' && 'レシーブ係の結果を待っています。'}
          この1本は記録しました。コース・打った相手・速さを足せます
        </p>
      ) : (
        <div className="row results" role="group" aria-label="相手のスパイクの結果">
          {digResultsOf(mode).map((r) => (
            <button
              key={r.value}
              type="button"
              // 「拾えず」「ブロック」「相手ミス」は A〜D より文字が多いので、少し広くして折り返さない
              className={r.label.length > 1 ? 'btn btn-word' : 'btn'}
              onClick={() => confirm(r.value)}
            >
              {r.label}
            </button>
          ))}
        </div>
      )}

      {mode !== 'receive' && (
        <>
          <SpeedPicker spike value={draft.speed} onChange={(speed) => update({ speed })} />

          <div className="chips chips-sm" role="group" aria-label="打った相手（任意）">
            <span className="chips-label">打った相手</span>
            {oppPlayers.map((o) => (
              <button
                key={o.id}
                type="button"
                className={o.playerId ? 'btn chip' : 'btn chip num'}
                aria-pressed={draft.hitterId === o.id}
                onClick={() => update({ hitterId: toggle(draft.hitterId, o.id) })}
              >
                {oppLabel(o)}
              </button>
            ))}
            <AddOppNumber onAdd={onAddOpp} candidates={bCandidates} onAdded={(p) => update({ hitterId: p.id })} />
          </div>

          <p className="court-hint">矢印（任意）：相手コートで打った位置、自コートで落ちた位置・拾った位置をタップ</p>
          <FullCourt
            label="コート（相手が打った位置から落ちた位置への矢印・任意）"
            from={draft.from && { side: 'opponent', p: draft.from }}
            to={draft.to && { side: 'own', p: draft.to }}
            onTap={(end) => change(withDigArrowTap(draft, end.side, end.p))}
          />
        </>
      )}
      {mode === 'ball' && diggers}
    </div>
  )
}

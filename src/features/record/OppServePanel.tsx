import { useState } from 'react'
import type { OpponentPlayer, Player, ReceptionRecord, RecordPart } from '../../contracts/index.ts'
import AddOppNumber from './AddOppNumber.tsx'
import EndlinePicker from './EndlinePicker.tsx'
import { newIds } from './ids.ts'
import { SERVE_TYPES, toggle } from './labels.ts'
import {
  attachToReception,
  buildOppServe,
  emptyReceptionDraft,
  type OppServeDraft,
  type OppServeOutcome,
} from './reception.ts'
import { numberLabel } from './scrimmage.ts'
import SpeedPicker from './SpeedPicker.tsx'

// サーブ係が、相手のサーブを記録する（F-14、6 章「係の順番」）。
// 「入った」でレシーブ待ちの1本を作ると、レシーブ係の画面が切り替わる。相手サーバー・種類・打った位置・速さは任意。
// もう記録がある1本（自分が「入った」を押した、レシーブ係が先に記録した）には、任意項目だけを足す。

interface Props {
  setId: string
  oppPlayers: readonly OpponentPlayer[]
  onSave: (rec: ReceptionRecord, part?: RecordPart) => void
  /** 任意項目を足す、もう記録がある1本。なければ次の1本の入力 */
  target: ReceptionRecord | null
  onAddOpp?: (number: number, playerId?: string) => Promise<OpponentPlayer>
  oppLabel?: (o: OpponentPlayer) => string
  bCandidates?: readonly Player[]
}

const OUTCOMES: readonly { value: OppServeOutcome; label: string }[] = [
  { value: 'in', label: '入った' },
  { value: 'opp_miss', label: '相手ミス' },
]

export default function OppServePanel({
  setId,
  oppPlayers,
  onSave,
  target,
  onAddOpp,
  oppLabel = numberLabel,
  bCandidates,
}: Props) {
  const [draft, setDraft] = useState<OppServeDraft>(emptyReceptionDraft)

  const confirm = (outcome: OppServeOutcome) => {
    onSave(buildOppServe(draft, outcome, { ...newIds(), setId }))
    // 相手サーバーと種類は続けて同じことが多いので残す（レシーブの欄と同じ）。打った位置と速さは1本ごとに違う
    setDraft((d) => ({ ...d, oppServeFromX: null, oppServeSpeed: null }))
  }

  const update = (patch: Partial<OppServeDraft>) => {
    if (!target) {
      setDraft((d) => ({ ...d, ...patch }))
      return
    }
    const updated = attachToReception(target, patch)
    if (updated !== target) onSave(updated, 'ball')
  }

  const value: OppServeDraft = target
    ? {
        oppServerId: target.oppServerId,
        oppServeType: target.oppServeType,
        oppServeFromX: target.oppServeFromX ?? null,
        oppServeSpeed: target.oppServeSpeed ?? null,
      }
    : draft

  return (
    <div className="panel">
      {target ? (
        <p className="court-hint">この1本は記録しました。相手サーバー・種類・打った位置・速さを足せます</p>
      ) : (
        <div className="row results" role="group" aria-label="相手のサーブの結果">
          {OUTCOMES.map((o) => (
            <button key={o.value} type="button" className="btn" onClick={() => confirm(o.value)}>
              {o.label}
            </button>
          ))}
        </div>
      )}

      <div className="chips chips-sm" role="group" aria-label="相手サーバー（任意）">
        <span className="chips-label">相手サーバー</span>
        {oppPlayers.map((o) => (
          <button
            key={o.id}
            type="button"
            className={o.playerId ? 'btn chip' : 'btn chip num'}
            aria-pressed={value.oppServerId === o.id}
            onClick={() => update({ oppServerId: toggle(value.oppServerId, o.id) })}
          >
            {oppLabel(o)}
          </button>
        ))}
        <AddOppNumber onAdd={onAddOpp} candidates={bCandidates} onAdded={(p) => update({ oppServerId: p.id })} />
      </div>
      <div className="row" role="group" aria-label="相手のサーブの種類（任意）">
        {SERVE_TYPES.map((t) => (
          <button
            key={t.value}
            type="button"
            className="btn btn-sm"
            aria-pressed={value.oppServeType === t.value}
            onClick={() => update({ oppServeType: toggle(value.oppServeType, t.value) })}
          >
            {t.label}
          </button>
        ))}
      </div>
      <p className="court-hint">相手が打った位置（任意）：エンドラインをタップ</p>
      <EndlinePicker side="opponent" x={value.oppServeFromX} onChange={(oppServeFromX) => update({ oppServeFromX })} />
      <SpeedPicker value={value.oppServeSpeed} onChange={(oppServeSpeed) => update({ oppServeSpeed })} />
    </div>
  )
}

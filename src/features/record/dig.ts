// 相手のスパイク1本と、自チームのレシーブ（ディグ）を作る（要件定義書 F-25）。画面から切り離してテストする。
import type { Grade, OppAttackRecord, OppAttackResult, Speed } from '../../contracts/index.ts'
import type { CourtSide } from '../../lib/court/index.ts'

/** 結果ボタンを押す前の入力。どれも任意 */
export interface DigDraft {
  /** 打った相手選手（opponent_players の id） */
  hitterId: string | null
  /** 拾った（触った）自チームの選手 */
  diggerId: string | null
  /** 相手が打った位置（矢印の始点。相手コート） */
  from: { x: number; y: number } | null
  /** 落ちた位置・拾った位置（矢印の終点。自コート） */
  to: { x: number; y: number } | null
  speed: Speed | null
}

export const emptyDigDraft = (): DigDraft => ({
  hitterId: null,
  diggerId: null,
  from: null,
  to: null,
  speed: null,
})

/**
 * 両面のコート図のタップ。F-25「打った位置（相手コート）から落ちた位置（自コート）への矢印」。
 * 相手コートを押したら打った位置、自コートを押したら落ちた位置・拾った位置にする
 */
export function withDigArrowTap(
  draft: DigDraft,
  side: CourtSide,
  p: { x: number; y: number },
): DigDraft {
  return side === 'opponent' ? { ...draft, from: p } : { ...draft, to: p }
}

/** 出すボタン：1台で全部（all）、スパイク係（ball。「入った」でレシーブ係に渡す）、レシーブ係（receive） */
export type DigMode = 'all' | 'ball' | 'receive'

/** 結果ボタン（F-25「拾えず／A／B／C／D／ブロック／相手ミス」）の並び */
export const DIG_RESULTS: readonly { value: OppAttackResult; label: string }[] = [
  { value: 'killed', label: '拾えず' },
  { value: 'A', label: 'A' },
  { value: 'B', label: 'B' },
  { value: 'C', label: 'C' },
  { value: 'D', label: 'D' },
  { value: 'blocked', label: 'ブロック' },
  { value: 'opp_error', label: '相手ミス' },
]

const labelOf = (value: OppAttackResult) => DIG_RESULTS.find((r) => r.value === value)?.label ?? ''

/** 係ごとの結果ボタン（6 章「係の順番」） */
export const digResultsOf = (mode: DigMode): readonly { value: OppAttackResult; label: string }[] => {
  switch (mode) {
    case 'all':
      return DIG_RESULTS
    case 'ball':
      return [
        { value: 'in', label: '入った' },
        { value: 'blocked', label: labelOf('blocked') },
        { value: 'opp_error', label: labelOf('opp_error') },
      ]
    case 'receive':
      return DIG_RESULTS.filter((r) => r.value === 'killed' || digGradeOf(r.value) !== null)
  }
}

/** レシーブ待ちの1本に、レシーブ係の結果を足す。コースと時刻は変えない */
export const completeDig = (
  waiting: OppAttackRecord,
  diggerId: string | null,
  result: OppAttackResult,
): OppAttackRecord => ({ ...waiting, diggerId, result })

/** もう記録がある1本に、スパイク係の項目（打った相手・コース・速さ）を足す */
export const attachToDig = (rec: OppAttackRecord, draft: DigDraft): OppAttackRecord => ({
  ...rec,
  hitterId: draft.hitterId,
  fromX: draft.from?.x ?? null,
  fromY: draft.from?.y ?? null,
  // ブロックは自コートに落ちていない（5 章「相手のスパイク」）
  toX: rec.result === 'blocked' ? null : (draft.to?.x ?? null),
  toY: rec.result === 'blocked' ? null : (draft.to?.y ?? null),
  speed: draft.speed,
})

const pointOf = (x: number | null, y: number | null) => (x === null || y === null ? null : { x, y })

/** 記録を入力の形に戻す（付け足すときに、いまの値を選んだ状態で出す） */
export const digDraftOf = (rec: OppAttackRecord): DigDraft => ({
  hitterId: rec.hitterId,
  diggerId: rec.diggerId,
  from: pointOf(rec.fromX, rec.fromY),
  to: pointOf(rec.toX, rec.toY),
  speed: rec.speed,
})

/** 拾えた（A〜D）ときの評価。拾えず・ブロック・相手ミス・レシーブ待ちは null */
export const digGradeOf = (result: OppAttackResult): Grade | null =>
  result === 'killed' || result === 'blocked' || result === 'opp_error' || result === 'in' ? null : result

/**
 * 確定した1本。結果ボタンで確定し、ほかは任意なので必ず作れる。入れたものをそのまま残す。
 * ブロックは自コートに落ちていないので、落ちた位置だけは残さない（5 章「相手のスパイク」）
 */
export function buildDig(
  draft: DigDraft,
  result: OppAttackResult,
  ids: { clientId: string; setId: string; recordedAt: string },
): OppAttackRecord {
  const to = result === 'blocked' ? null : draft.to
  return {
    kind: 'opp_attack',
    clientId: ids.clientId,
    setId: ids.setId,
    hitterId: draft.hitterId,
    diggerId: draft.diggerId,
    fromX: draft.from?.x ?? null,
    fromY: draft.from?.y ?? null,
    toX: to?.x ?? null,
    toY: to?.y ?? null,
    speed: draft.speed,
    result,
    recordedAt: ids.recordedAt,
  }
}

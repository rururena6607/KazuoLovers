// 相手のサーブ1本と自チームのレシーブを作る（要件定義書 F-09）。画面から切り離してテストする。
import type { Grade, ReceptionRecord, ServeType, Speed } from '../../contracts/index.ts'

/** 打った側の入力（サーブ係）。どれも任意 */
export interface OppServeDraft {
  oppServerId: string | null
  oppServeType: ServeType | null
  /** 打った位置（相手コートのエンドライン上の x） */
  oppServeFromX: number | null
  oppServeSpeed: Speed | null
}

/** 結果ボタンを押す前の入力。受けた位置と、打った側の入力は任意 */
export interface ReceptionDraft extends OppServeDraft {
  receiverId: string | null
  at: { x: number; y: number } | null
}

/** 結果ボタン：被エース、A〜D、相手ミス */
export type ReceptionOutcome = 'ace' | Grade | 'opp_miss'

/** サーブ係の結果ボタン：入った（レシーブ待ち）、相手ミス */
export type OppServeOutcome = 'in' | 'opp_miss'

export const emptyReceptionDraft = (): ReceptionDraft => ({
  receiverId: null,
  at: null,
  oppServerId: null,
  oppServeType: null,
  oppServeFromX: null,
  oppServeSpeed: null,
})

/** 相手ミス以外は受けた選手が要る（receptions テーブルの制約と同じ。被エースは近くにいた選手） */
export const needsReceiver = (outcome: ReceptionOutcome): boolean => outcome !== 'opp_miss'

/** あとから付け足せる任意項目 */
export type ReceptionPatch = Partial<Omit<ReceptionDraft, 'receiverId'>>

/** 確定した1本。受けた選手が要るのにいなければ null */
export function buildReception(
  draft: ReceptionDraft,
  outcome: ReceptionOutcome,
  ids: { clientId: string; setId: string; recordedAt: string },
): ReceptionRecord | null {
  if (needsReceiver(outcome) && draft.receiverId === null) return null
  const oppMiss = outcome === 'opp_miss'
  return {
    kind: 'reception',
    clientId: ids.clientId,
    setId: ids.setId,
    // 相手ミスは誰も受けていない
    receiverId: oppMiss ? null : draft.receiverId,
    oppServerId: draft.oppServerId,
    oppServeType: draft.oppServeType,
    oppServeSpeed: draft.oppServeSpeed,
    oppServeFromX: draft.oppServeFromX,
    atX: oppMiss ? null : (draft.at?.x ?? null),
    atY: oppMiss ? null : (draft.at?.y ?? null),
    result: outcome,
    recordedAt: ids.recordedAt,
  }
}

/** サーブ係が確定した相手のサーブ1本（F-14）。「入った」は、レシーブ係が結果を足すまでレシーブ待ち */
export const buildOppServe = (
  draft: OppServeDraft,
  outcome: OppServeOutcome,
  ids: { clientId: string; setId: string; recordedAt: string },
): ReceptionRecord => ({
  kind: 'reception',
  clientId: ids.clientId,
  setId: ids.setId,
  receiverId: null,
  oppServerId: draft.oppServerId,
  oppServeType: draft.oppServeType,
  oppServeSpeed: draft.oppServeSpeed,
  oppServeFromX: draft.oppServeFromX,
  atX: null,
  atY: null,
  result: outcome,
  recordedAt: ids.recordedAt,
})

/** レシーブ待ちの1本に、レシーブ係の結果を足す。打った側の項目と時刻は変えない。受けた選手がいなければ null */
export const completeReception = (
  waiting: ReceptionRecord,
  draft: ReceptionDraft,
  result: 'ace' | Grade,
): ReceptionRecord | null =>
  draft.receiverId === null
    ? null
    : {
        ...waiting,
        receiverId: draft.receiverId,
        atX: draft.at?.x ?? null,
        atY: draft.at?.y ?? null,
        result,
      }

/**
 * 任意項目を直前の1本に付け足す（6 章「任意項目はあとから付けられる」）。
 * 相手ミスは誰も受けていないので、受けた位置は付けない。何も変わらなければ rec をそのまま返す。
 */
export function attachToReception(rec: ReceptionRecord, patch: ReceptionPatch): ReceptionRecord {
  const next = { ...rec }
  if (patch.at !== undefined && rec.result !== 'opp_miss') {
    next.atX = patch.at?.x ?? null
    next.atY = patch.at?.y ?? null
  }
  if (patch.oppServerId !== undefined) next.oppServerId = patch.oppServerId
  if (patch.oppServeType !== undefined) next.oppServeType = patch.oppServeType
  if (patch.oppServeSpeed !== undefined) next.oppServeSpeed = patch.oppServeSpeed
  if (patch.oppServeFromX !== undefined) next.oppServeFromX = patch.oppServeFromX
  // 何も変わらないときは同じものを返す（画面で保存を省くため）
  const same = (Object.keys(next) as (keyof ReceptionRecord)[]).every((k) => next[k] === rec[k])
  return same ? rec : next
}

/** レシーブの評価（A〜D）。被エース・相手ミス・レシーブ待ちは null */
export const gradeOf = (rec: ReceptionRecord): Grade | null =>
  rec.result === 'ace' || rec.result === 'opp_miss' || rec.result === 'in' ? null : rec.result

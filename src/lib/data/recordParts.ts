// 2人で1件を入れる記録（相手のサーブ・相手のスパイク）を、係ごとの項目に分けて重ねる（F-14、T-54）。
// 要件定義書 6 章「係の順番」：係の端末は自分の係の項目だけを書き換え、結果が入った記録をレシーブ待ちに戻さない。
import type { AnyRecord, OppAttackRecord, ReceptionRecord, RecordPart } from '../../contracts/index.ts'

type SplitRecord = ReceptionRecord | OppAttackRecord

/** 係ごとの項目。ここにない項目（clientId・setId・recordedAt）は、作ったときのまま変えない */
export const RECEPTION_PARTS = {
  ball: ['oppServerId', 'oppServeType', 'oppServeSpeed', 'oppServeHeight'],
  receive: ['receiverId', 'atX', 'atY', 'result'],
} as const satisfies Record<RecordPart, readonly (keyof ReceptionRecord)[]>

export const OPP_ATTACK_PARTS = {
  ball: ['hitterId', 'fromX', 'fromY', 'toX', 'toY', 'speed'],
  receive: ['diggerId', 'result'],
} as const satisfies Record<RecordPart, readonly (keyof OppAttackRecord)[]>

export const isSplitRecord = (rec: AnyRecord): rec is SplitRecord =>
  rec.kind === 'reception' || rec.kind === 'opp_attack'

/** レシーブ待ち：打った側だけが入っていて、レシーブ係の結果がまだ */
export const isWaiting = (rec: AnyRecord): boolean => isSplitRecord(rec) && rec.result === 'in'

/** その係が書き換える項目の名前 */
export const partFields = (rec: SplitRecord, part: RecordPart): readonly string[] =>
  rec.kind === 'reception' ? RECEPTION_PARTS[part] : OPP_ATTACK_PARTS[part]

const pick = <T extends object, K extends keyof T>(from: T, keys: readonly K[]): Pick<T, K> => {
  const out: Partial<T> = {}
  for (const k of keys) out[k] = from[k]
  return out as Pick<T, K>
}

/** base に、rec のその係の項目だけを重ねる。種類が違う・分けない記録なら rec をそのまま返す */
export function mergePart(base: AnyRecord, rec: AnyRecord, part: RecordPart): AnyRecord {
  if (base.kind === 'reception' && rec.kind === 'reception') {
    return { ...base, ...(part === 'ball' ? pick(rec, RECEPTION_PARTS.ball) : pick(rec, RECEPTION_PARTS.receive)) }
  }
  if (base.kind === 'opp_attack' && rec.kind === 'opp_attack') {
    return { ...base, ...(part === 'ball' ? pick(rec, OPP_ATTACK_PARTS.ball) : pick(rec, OPP_ATTACK_PARTS.receive)) }
  }
  return rec
}

/**
 * もう保存されている base に、保存の操作（rec と part）を重ねた記録。
 * part がなければ rec で置き換えるが、レシーブ待ちの rec は打った側だけを重ねる
 * （遅れて届いたレシーブ待ちで、レシーブ係の結果を消さない）
 */
export function mergeSave(base: AnyRecord, rec: AnyRecord, part?: RecordPart): AnyRecord {
  if (part) return mergePart(base, rec, part)
  return isWaiting(rec) ? mergePart(base, rec, 'ball') : rec
}

// 2人で1件を入れる記録（相手のサーブ・相手のスパイク）を、係ごとの項目に分けて重ねる（F-14、T-54）。
// 要件定義書 6 章「係の順番」：係の端末は自分の係の項目だけを書き換え、結果が入った記録をレシーブ待ちに戻さない。
import type {
  AnyRecord,
  OppAttackRecord,
  ReceptionRecord,
  RecordPart,
  TouchRecord,
} from '../../contracts/index.ts'

type SplitRecord = ReceptionRecord | OppAttackRecord | TouchRecord
/** 相手のサーブ・相手のスパイクの2つの係 */
type ReceivePart = Exclude<RecordPart, 'detail'>

/** 係ごとの項目。ここにない項目（clientId・setId・recordedAt）は、作ったときのまま変えない */
export const RECEPTION_PARTS = {
  ball: ['oppServerId', 'oppServeType', 'oppServeFromX', 'oppServeSpeed'],
  receive: ['receiverId', 'atX', 'atY', 'result'],
} as const satisfies Record<ReceivePart, readonly (keyof ReceptionRecord)[]>

export const OPP_ATTACK_PARTS = {
  ball: ['hitterId', 'fromX', 'fromY', 'toX', 'toY', 'speed'],
  receive: ['diggerId', 'result'],
} as const satisfies Record<ReceivePart, readonly (keyof OppAttackRecord)[]>

/** 矢印の、詳細担当の項目（F-28）。始点・終点などは、作ったあとに変えない */
export const TOUCH_DETAIL = [
  'playerId',
  'action',
  'serveType',
  'speed',
  'height',
  'grade',
  'toss',
] as const satisfies readonly (keyof TouchRecord)[]

export const isSplitRecord = (rec: AnyRecord): rec is SplitRecord =>
  rec.kind === 'reception' || rec.kind === 'opp_attack' || rec.kind === 'touch'

/** レシーブ待ち：打った側だけが入っていて、レシーブ係の結果がまだ */
export const isWaiting = (rec: AnyRecord): boolean => 
  (rec.kind === 'reception' || rec.kind === 'opp_attack') && rec.result === 'in'

/** 矢印に、詳細担当の項目が1つでも入っているか */
export const hasDetail = (rec: TouchRecord): boolean => TOUCH_DETAIL.some((k) => rec[k] !== null)

/**
 * 一部の係の項目だけを持つ保存か：レシーブ待ち（ball だけ）か、矢印（始点・終点だけ、または詳細つき）。
 * 行がもうあれば、その係の項目だけを書き換える。ふつうの記録なら null
 */
export const ownPartOf = (rec: AnyRecord): RecordPart | null =>
  isWaiting(rec) ? 'ball' : rec.kind === 'touch' ? 'detail' : null

/** その係が書き換える項目の名前 */
export const partFields = (rec: SplitRecord, part: RecordPart): readonly string[] => {
  if (rec.kind === 'touch') return part === 'detail' ? TOUCH_DETAIL : []
  if (part === 'detail') return []
  return rec.kind === 'reception' ? RECEPTION_PARTS[part] : OPP_ATTACK_PARTS[part]
}

const pick = <T extends object, K extends keyof T>(from: T, keys: readonly K[]): Pick<T, K> => {
  const out: Partial<T> = {}
  for (const k of keys) out[k] = from[k]
  return out as Pick<T, K>
}

/** base に、rec のその係の項目だけを重ねる。種類が違う・分けない記録なら rec をそのまま返す */
export function mergePart(base: AnyRecord, rec: AnyRecord, part: RecordPart): AnyRecord {
  if (part === 'detail') {
    return base.kind === 'touch' && rec.kind === 'touch' ? { ...base, ...pick(rec, TOUCH_DETAIL) } : rec
  }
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
 * （遅れて届いたレシーブ待ちで、レシーブ係の結果を消さない）。
 * 矢印の始点・終点は作ったあとに変わらないので、詳細がまだない rec は base のまま（詳細担当の項目を消さない）
 */
export function mergeSave(base: AnyRecord, rec: AnyRecord, part?: RecordPart): AnyRecord {
  if (part) return mergePart(base, rec, part)
  if (rec.kind === 'touch' && base.kind === 'touch') return hasDetail(rec) ? mergePart(base, rec, 'detail') : base
  return isWaiting(rec) ? mergePart(base, rec, 'ball') : rec
}

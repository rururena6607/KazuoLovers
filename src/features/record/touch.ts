// 矢印の記録（F-28）の入力。画面から切り離してテストする（要件定義書 6 章「矢印の記録」）。
import type { CourtSpot } from '../../components/wideCourt.ts'
import { actionOfTouch, landsIn, type TouchRally } from '../../lib/rally/index.ts'
import type {
  Player,
  PointRecord,
  Side,
  TossQuality,
  TouchAction,
  TouchRecord,
} from '../../contracts/index.ts'

export const ACTION_LABELS: Record<TouchAction, string> = {
  serve: 'サーブ',
  spike: 'スパイク',
  feint: 'フェイント',
  return: '返球',
  block: 'ブロック',
  receive: 'レシーブ',
  dig: 'ディグ',
  toss: 'トス',
}

export const TOSS_QUALITIES: readonly { value: TossQuality; label: string }[] = [
  { value: 'good', label: '良い' },
  { value: 'bad', label: '悪い' },
]

/** 終わっていない最後のラリー。なければ null（次の矢印はサーブ） */
export const openRallyOf = (rallies: readonly TouchRally[]): TouchRally | null => {
  const last = rallies.at(-1)
  return last && last.point === null ? last : null
}

/** 新しい矢印。rally があれば続き（始点は前の矢印の終点）、なければサーブの始点 start から新しいラリーを始める */
export function buildTouch(
  rally: TouchRally | null,
  start: CourtSpot | null,
  end: CourtSpot,
  ids: { clientId: string; setId: string; recordedAt: string },
  newRallyId: () => string,
): TouchRecord | null {
  const prev = rally?.touches.at(-1)
  const from: CourtSpot | null = prev ? { side: prev.toSide, x: prev.toX, y: prev.toY } : start
  if (!from) return null
  return {
    kind: 'touch',
    ...ids,
    rallyId: prev ? prev.rallyId : newRallyId(),
    no: prev ? prev.no + 1 : 1,
    fromSide: from.side,
    fromX: from.x,
    fromY: from.y,
    toSide: end.side,
    toX: end.x,
    toY: end.y,
    playerId: null,
    action: null,
    serveType: null,
    speed: null,
    height: null,
    grade: null,
    toss: null,
  }
}

/** 「戻る」で消す1つ：最後の矢印か、そのあとに入った得点（ラリーの終わり）。なければ null */
export function lastStepOf(
  touches: readonly TouchRecord[],
  points: readonly PointRecord[],
): TouchRecord | PointRecord | null {
  const touch = touches.at(-1) ?? null
  const point = points.at(-1) ?? null
  if (!touch || !point) return touch ?? point
  return point.recordedAt > touch.recordedAt ? point : touch
}

const ATTACKS: readonly TouchAction[] = ['spike', 'feint', 'return', 'block']

/**
 * 「何を」の選択肢。矢印の向きに合いそうな動作を先に並べるが、どれでも選べる（例：ネットにかけたスパイクは自→自）。
 * 1本目はサーブだけ。before は前の矢印
 */
export function actionChoices(t: TouchRecord, before: TouchRecord | undefined): readonly TouchAction[] {
  if (t.no === 1) return ['serve']
  const fromOpponent = before !== undefined && before.fromSide !== t.fromSide
  const keeps: readonly TouchAction[] = !fromOpponent
    ? ['toss', 'dig', 'receive']
    : before.no === 1
      ? ['receive', 'dig', 'toss']
      : ['dig', 'receive', 'toss']
  const crosses = t.toSide !== t.fromSide
  // アウトは、相手から来たボールをはじいたのか、打ってアウトかが向きでは分からないので、直前に触ったチームで決める
  const attackFirst = landsIn(t) ? crosses : !fromOpponent
  return attackFirst ? [...ATTACKS, ...keeps] : [...keeps, ...ATTACKS]
}

/** 詳細担当の項目 */
export type Detail = Pick<TouchRecord, 'playerId' | 'action' | 'serveType' | 'speed' | 'height' | 'grade' | 'toss'>

const usesSpeed = (a: TouchAction | null) => a === 'serve' || a === 'spike' || a === 'feint'
const usesHeight = (a: TouchAction | null) => a === 'spike' || a === 'feint'
const usesGrade = (a: TouchAction | null) => a === 'receive' || a === 'dig'

/**
 * 詳細を足した矢印。動作に合わない評価は空に戻し（スパイク → トスに直したときなど）、相手の矢印に選手は入れない。
 * サーブの種類は、選手を選んだときに空なら、その選手のいつもの種類にする
 */
export function withDetail(t: TouchRecord, patch: Partial<Detail>, players: readonly Player[]): TouchRecord {
  const next = { ...t, ...patch }
  const action = actionOfTouch(next)
  const usual = patch.playerId ? players.find((p) => p.id === patch.playerId)?.serveType : undefined
  return {
    ...next,
    action,
    playerId: t.fromSide === 'us' ? next.playerId : null,
    serveType: action === 'serve' ? (next.serveType ?? usual ?? null) : null,
    speed: usesSpeed(action) ? next.speed : null,
    height: usesHeight(action) ? next.height : null,
    grade: usesGrade(action) ? next.grade : null,
    toss: action === 'toss' ? next.toss : null,
  }
}

/** 誰が・何を・どうやったかが、全部入っているか */
export function isFilled(t: TouchRecord): boolean {
  const action = actionOfTouch(t)
  if (action === null) return false
  if (t.fromSide === 'us' && t.playerId === null) return false
  if (action === 'serve' && t.serveType === null) return false
  if (usesSpeed(action) && t.speed === null) return false
  if (usesHeight(action) && t.height === null) return false
  if (usesGrade(action) && t.grade === null) return false
  return action !== 'toss' || t.toss !== null
}

/** 選んでいる矢印。stay：自分で選んだ（全部入っていても動かさない） */
export interface Selection {
  id: string
  stay: boolean
}

/**
 * いま詳細を入れる矢印。自分で選んだものか、入れ終わったら次のまだのもの。
 * 選んでいなければ、まだ入っていない最初の矢印（なければ最後）
 */
export function currentTouch(touches: readonly TouchRecord[], sel: Selection | null): TouchRecord | null {
  const chosen = sel ? touches.find((t) => t.clientId === sel.id) : undefined
  if (chosen && (sel?.stay || !isFilled(chosen))) return chosen
  const rest = chosen ? touches.filter((t) => t.no > chosen.no) : touches
  return rest.find((t) => !isFilled(t)) ?? chosen ?? touches.at(-1) ?? null
}

/**
 * 詳細担当に出すラリー。入力を始めたラリー（pinned）が終わるまでは、次のラリーが始まっても切り替えない。
 * stay：自分で戻って開いたラリーは、入れ終わっても動かさない
 */
export function shownRally(rallies: readonly TouchRally[], pinned: Selection | null): TouchRally | null {
  const latest = rallies.at(-1) ?? null
  const chosen = pinned ? rallies.find((r) => r.id === pinned.id) : undefined
  if (!chosen) return latest
  const done = chosen.point !== null && chosen.touches.every(isFilled)
  return pinned?.stay || !done ? chosen : latest
}

const SIDE_SHORT: Record<Side, string> = { us: '自', opp: '相' }

/** 矢印の向き：「自→相」「自→アウト」 */
export const directionText = (t: TouchRecord): string =>
  `${SIDE_SHORT[t.fromSide]}→${landsIn(t) ? SIDE_SHORT[t.toSide] : 'アウト'}`

// 矢印の記録（要件定義書 6 章「矢印の記録」「得点とサーブ権」。F-28）。T-59。
import type { PointRecord, Side, TouchAction, TouchRecord } from '../../contracts/index.ts'

const other = (side: Side): Side => (side === 'us' ? 'opp' : 'us')

const inRange = (v: number): boolean => v >= 0 && v <= 1

/** 終点がコートの中か。線の上（ちょうど 0.0・1.0）は中 */
export const landsIn = (t: Pick<TouchRecord, 'toX' | 'toY'>): boolean => inRange(t.toX) && inRange(t.toY)

/**
 * ラリーの最後の矢印から、得点する側を決める。始点のあるコートのチームが、最後に触ったチーム。
 * 終点が相手コートの中なら最後に触ったチーム、アウトか自分のコートの中なら相手チームの得点
 */
export const pointSideOfTouch = (last: Pick<TouchRecord, 'fromSide' | 'toSide' | 'toX' | 'toY'>): Side =>
  last.toSide !== last.fromSide && landsIn(last) ? last.fromSide : other(last.fromSide)

/** その矢印の動作。ラリーの1本目は、入力がなくてもサーブ。それ以外の未入力は null */
export const actionOfTouch = (t: Pick<TouchRecord, 'no' | 'action'>): TouchAction | null =>
  t.no === 1 ? 'serve' : t.action

/** 1つのラリー。touches は順番どおりで、1本以上ある */
export interface TouchRally {
  id: string
  touches: TouchRecord[]
  /** そのラリーの得点。まだ終わっていなければ null */
  point: PointRecord | null
}

/** 矢印をラリーごとにまとめる（始まった順）。得点は、元になった矢印（sourceId）で結ぶ */
export function touchRalliesOf(
  touches: readonly TouchRecord[],
  points: readonly PointRecord[],
): TouchRally[] {
  const rallies = new Map<string, TouchRecord[]>()
  for (const t of touches) {
    const list = rallies.get(t.rallyId)
    if (list) list.push(t)
    else rallies.set(t.rallyId, [t])
  }
  const pointOf = new Map(points.map((p) => [p.sourceId, p]))
  return [...rallies].map(([id, list]) => {
    const sorted = list.sort((a, b) => a.no - b.no)
    const source = [...sorted].reverse().find((t) => pointOf.has(t.clientId))
    return { id, touches: sorted, point: source ? (pointOf.get(source.clientId) ?? null) : null }
  })
}

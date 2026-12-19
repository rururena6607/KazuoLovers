// 矢印の記録の分析（要件定義書 5 章「矢印の記録の分析（F-28）」）。アプリ独自の数え方で、JVA の記録票にはない。T-60。
// 得点が入ったラリーだけを数える。ラリーにまとめる関数と動作を決める関数（lib/rally の touchRalliesOf・actionOfTouch）、
// ゾーンに分ける関数（lib/court の zoneOf）は、呼ぶ側が使う・引数で渡す（lib/stats は lib/rally・lib/court に依存しない）。
import type { PointRecord, Side, TouchAction, TouchRecord } from '../../contracts/index.ts'
import type { SplitsOf, ZoneOf } from './aggregate.ts'
import { shareOf, type CourseShare } from './course.ts'

/** 得点が入ったラリー。touches は順番どおりで、1本以上 */
export interface ScoredRally {
  touches: readonly TouchRecord[]
  point: PointRecord
}

/** その矢印の動作。未入力は null */
export type ActionOf = (t: TouchRecord) => TouchAction | null

export interface TouchMiss {
  /** null は選手が未入力 */
  playerId: string | null
  /** null は動作が未入力 */
  action: TouchAction | null
}

/** ミス：最後の矢印を触ったのが自チームで、自動の判定で相手の得点になったラリー。反則・手動の得点は入れない */
export function touchMissesOf(rallies: readonly ScoredRally[], actionOf: ActionOf): TouchMiss[] {
  return rallies.flatMap(({ touches, point }) => {
    const last = touches.at(-1)
    return last && last.fromSide === 'us' && point.cause === 'touch' && point.side === 'opp'
      ? [{ playerId: last.playerId, action: actionOf(last) }]
      : []
  })
}

export interface TouchCounts {
  rallies: number
  /** いちばん長いラリーの本数。ラリーがなければ null */
  longest: number | null
  /** タッチ数の合計 ÷ ラリー数。ラリーがなければ null */
  average: number | null
}

/** ラリーごとのタッチ数（矢印の本数。両チームの合計、サーブも1本） */
export function touchCountsOf(rallies: readonly ScoredRally[]): TouchCounts {
  const counts = rallies.map((r) => r.touches.length)
  if (counts.length === 0) return { rallies: 0, longest: null, average: null }
  return {
    rallies: counts.length,
    longest: Math.max(...counts),
    average: counts.reduce((a, b) => a + b, 0) / counts.length,
  }
}

/** 得点・失点のもとになったプレー。side はそのプレーをしたチーム */
export type PointOrigin = { side: Side; action: TouchAction | null } | 'foul'

/** 相手から来たボールを、落とした・はじいたとみなす動作（未入力も入れる） */
const isReceiving = (a: TouchAction | null): boolean =>
  a === null || a === 'receive' || a === 'dig' || a === 'block'

/**
 * 1ラリーのもとになったプレー。ふつうは最後の矢印。
 * 失点したチームが、相手から来たボールの1本目をレシーブ・ディグ・ブロックで失敗したときは、その前の打った矢印
 */
export function pointOriginOf({ touches, point }: ScoredRally, actionOf: ActionOf): PointOrigin | null {
  if (point.cause === 'foul') return 'foul'
  const last = touches.at(-1)
  if (!last) return null
  const before = touches.at(-2)
  const beaten =
    last.fromSide !== point.side && before?.fromSide === point.side && isReceiving(actionOf(last))
  const origin = beaten && before ? before : last
  return { side: origin.fromSide, action: actionOf(origin) }
}

/**
 * 相手の攻撃の位置（相手コートのゾーン別の割合）。相手が触って自チームのコート（アウトを含む）に向かった矢印のうち、
 * スパイク・フェイントと、動作が未入力のもの。始点がコートの外のものは、分母（total）にだけ入る
 */
export function oppAttackOriginShare(
  rallies: readonly ScoredRally[],
  actionOf: ActionOf,
  zoneOf: ZoneOf,
  splitsOf?: SplitsOf,
): CourseShare {
  const attacks = rallies.flatMap((r) =>
    r.touches.filter((t) => {
      const action = actionOf(t)
      return (
        t.fromSide === 'opp' &&
        t.toSide === 'us' &&
        (action === 'spike' || action === 'feint' || action === null)
      )
    }),
  )
  return shareOf(
    attacks.map((t) => zoneOf('opponent', t.fromX, t.fromY, splitsOf?.(t.setId))),
    attacks.length,
  )
}

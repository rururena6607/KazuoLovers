// 横向きの両面コート図（ArrowCourt）の寸法と座標の変換。ネットが縦で、左右に自コートと相手コートを並べる。
// コートの座標は contracts のとおり（記録する側から見て x は左端 0.0、y はネット側 0.0）。
// 縦の両面コート図（上が相手、下が自コート）を、自コートが左に来るよう右に、右に来るよう左に 90 度回した向き。
import type { Side } from '../contracts/index.ts'
import type { CourtPoint } from './courtGeometry.ts'

/** 片方のコートの奥行き・幅（実物と同じ 9m × 9m の比） */
export const WIDE_COURT = 90
/** エンドラインの後ろ（サーブを打つ位置・アウト）と、サイドラインの外のタップできる余白 */
export const WIDE_END = 27
export const WIDE_SIDE = 14
export const WIDE_VIEW_W = 2 * (WIDE_COURT + WIDE_END)
export const WIDE_VIEW_H = WIDE_COURT + 2 * WIDE_SIDE
export const WIDE_NET_X = WIDE_END + WIDE_COURT

/** 自チームのコートが画面の左か右か */
export type OwnSide = 'left' | 'right'

/** コートの中の位置と、どちらのコートか（アウトなら、どちらのコートの外か） */
export interface CourtSpot extends CourtPoint {
  side: Side
}

/** そのチームのコートが画面の左か */
export const isLeft = (side: Side, own: OwnSide): boolean => (side === 'us') === (own === 'left')

export function spotToWide(spot: CourtSpot, own: OwnSide): CourtPoint {
  const depth = spot.y * WIDE_COURT
  const across = own === 'left' ? spot.x : 1 - spot.x
  return {
    x: isLeft(spot.side, own) ? WIDE_NET_X - depth : WIDE_NET_X + depth,
    y: WIDE_SIDE + across * WIDE_COURT,
  }
}

/** 図の上の点 → コートの位置。spotToWide の逆。ネットの線の上は右のコート */
export function wideToSpot(p: CourtPoint, own: OwnSide): CourtSpot {
  const left = p.x < WIDE_NET_X
  const across = (p.y - WIDE_SIDE) / WIDE_COURT
  return {
    side: left === (own === 'left') ? 'us' : 'opp',
    x: own === 'left' ? across : 1 - across,
    y: Math.abs(p.x - WIDE_NET_X) / WIDE_COURT,
  }
}

// 自チームのコートが画面の左か右か（要件定義書 6 章「矢印の記録」）。セットごとに端末に覚える。
// 見え方だけの設定で、保存する座標は変わらない。記録する2人がコートの反対側にいてもよいよう、端末ごとに持つ。
import type { OwnSide } from '../../components/wideCourt.ts'
import type { KeyValue } from './bestOf.ts'

/** セットの番号 → 選んだ側 */
export type CourtSides = Readonly<Record<number, OwnSide>>

const key = (matchId: string) => `kazuolovers.courtSide.${matchId}`

const browser = (): KeyValue | null => {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

export const flip = (side: OwnSide): OwnSide => (side === 'left' ? 'right' : 'left')

/**
 * そのセットの側。選んでいないセットは、前のセットから1セットごとに左右を入れ替える。
 * 前のセットでも選んでいなければ null（最初に聞く）
 */
export function ownSideOf(sides: CourtSides, setNo: number): OwnSide | null {
  for (let n = setNo, flips = 0; n >= 1; n--, flips++) {
    const side = sides[n]
    if (side) return flips % 2 === 0 ? side : flip(side)
  }
  return null
}

export function loadCourtSides(matchId: string, storage: KeyValue | null = browser()): CourtSides {
  try {
    const saved: unknown = JSON.parse(storage?.getItem(key(matchId)) ?? '{}')
    if (typeof saved !== 'object' || saved === null) return {}
    return Object.fromEntries(
      Object.entries(saved).filter((e): e is [string, OwnSide] => e[1] === 'left' || e[1] === 'right'),
    )
  } catch {
    return {}
  }
}

export function saveCourtSides(matchId: string, sides: CourtSides, storage: KeyValue | null = browser()): void {
  try {
    storage?.setItem(key(matchId), JSON.stringify(sides))
  } catch {
    // 覚えられなくても、この画面を開いているあいだは使える
  }
}

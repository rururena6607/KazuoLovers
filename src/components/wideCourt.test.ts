import { describe, expect, it } from 'vitest'
import { WIDE_COURT, WIDE_END, WIDE_NET_X, WIDE_SIDE, WIDE_VIEW_W, spotToWide, wideToSpot } from './wideCourt.ts'

describe('横向きのコート図の座標', () => {
  it('自コートが左：自コートのエンドラインは左、左端（x=0）は上', () => {
    expect(spotToWide({ side: 'us', x: 0, y: 1 }, 'left')).toEqual({ x: WIDE_END, y: WIDE_SIDE })
    expect(spotToWide({ side: 'opp', x: 0, y: 1 }, 'left')).toEqual({ x: WIDE_VIEW_W - WIDE_END, y: WIDE_SIDE })
  })
  it('自コートが右：左右と上下が入れ替わる（180 度回した向き）', () => {
    expect(spotToWide({ side: 'us', x: 0, y: 1 }, 'right')).toEqual({ x: WIDE_VIEW_W - WIDE_END, y: WIDE_SIDE + WIDE_COURT })
  })
  it('図の点から元の位置に戻る（左右どちらでも、アウトも）', () => {
    for (const own of ['left', 'right'] as const) {
      for (const side of ['us', 'opp'] as const) {
        const back = wideToSpot(spotToWide({ side, x: 0.2, y: 1.1 }, own), own)
        expect(back.side).toBe(side)
        expect(back.x).toBeCloseTo(0.2)
        expect(back.y).toBeCloseTo(1.1)
      }
    }
  })
  it('端までタップしても、DB の座標の範囲（-0.5〜1.5）に入る', () => {
    const p = wideToSpot({ x: 0, y: 0 }, 'left')
    expect(p.y).toBeLessThan(1.5)
    expect(p.x).toBeGreaterThan(-0.5)
    expect(wideToSpot({ x: WIDE_NET_X, y: 0 }, 'left').y).toBe(0)
  })
})

import { describe, expect, it } from 'vitest'
import type { PointRecord, Side, TouchRecord } from '../../contracts/index.ts'
import { actionOfTouch, pointSideOfTouch, touchRalliesOf } from './index.ts'

const touch = (rallyId: string, no: number, patch: Partial<TouchRecord> = {}): TouchRecord => ({
  kind: 'touch',
  clientId: `${rallyId}-${no}`,
  setId: 's1',
  rallyId,
  no,
  fromSide: 'us',
  fromX: 0.5,
  fromY: 0.5,
  toSide: 'opp',
  toX: 0.5,
  toY: 0.5,
  playerId: null,
  action: null,
  serveType: null,
  speed: null,
  height: null,
  grade: null,
  toss: null,
  recordedAt: `2026-12-19T10:00:0${no}.000Z`,
  ...patch,
})

// 要件定義書 6 章「得点とサーブ権」の規則と例
describe('pointSideOfTouch', () => {
  const side = (fromSide: Side, toSide: Side, toX = 0.5, toY = 0.5) => pointSideOfTouch({ fromSide, toSide, toX, toY })

  it('終点が相手コートの中 → 最後に触ったチームの得点', () => {
    expect(side('us', 'opp')).toBe('us')
    expect(side('opp', 'us')).toBe('opp')
  })
  it('終点がアウト → 相手チームの得点', () => {
    // 相手が打ったボールを自チームが触らずアウト → 自チームの得点
    expect(side('opp', 'us', 0.5, 1.1)).toBe('us')
    // 相手から来たボールを自チームが触ってアウト（自分のコートの外・相手コートの外のどちらでも）→ 相手の得点
    expect(side('us', 'us', -0.1, 0.5)).toBe('opp')
    expect(side('us', 'opp', 1.1, 0.5)).toBe('opp')
  })
  it('終点が自分のコートの中 → 相手チームの得点', () => {
    expect(side('us', 'us')).toBe('opp')
    expect(side('opp', 'opp')).toBe('us')
  })
  it('線の上はコートの中', () => {
    expect(side('us', 'opp', 0, 1)).toBe('us')
    expect(side('us', 'opp', 1, 0)).toBe('us')
  })
})

describe('actionOfTouch', () => {
  it('1本目は未入力でもサーブ、2本目からは入力のまま', () => {
    expect(actionOfTouch(touch('r', 1))).toBe('serve')
    expect(actionOfTouch(touch('r', 2))).toBeNull()
    expect(actionOfTouch(touch('r', 2, { action: 'dig' }))).toBe('dig')
  })
})

describe('touchRalliesOf', () => {
  const point = (sourceId: string | null): PointRecord => ({
    kind: 'point', clientId: `p-${sourceId}`, setId: 's1', side: 'us', cause: 'touch', sourceId, ourScore: 1, oppScore: 0, recordedAt: '2026-12-19T10:00:09.000Z',
  })
  it('ラリーごとに順番どおりにまとめ、得点を結ぶ。終わっていないラリーの得点は null', () => {
    const p = point('r1-2')
    const rallies = touchRalliesOf([touch('r1', 2), touch('r1', 1), touch('r2', 1)], [point(null), p])
    expect(rallies.map((r) => [r.id, r.touches.map((t) => t.no), r.point])).toEqual([
      ['r1', [1, 2], p],
      ['r2', [1], null],
    ])
  })
  it('矢印がなければ空', () => {
    expect(touchRalliesOf([], [point(null)])).toEqual([])
  })
})

import { describe, expect, it } from 'vitest'
import type { PointCause, Side, TouchAction, TouchRecord } from '../../contracts/index.ts'
import { oppAttackOriginShare, pointOriginOf, touchCountsOf, touchMissesOf, type ScoredRally } from './index.ts'

type Arrow = [from: Side, to: Side, action: TouchAction | null, playerId?: string, fromX?: number]

const rally = (side: Side, arrows: Arrow[], cause: PointCause = 'touch'): ScoredRally => ({
  touches: arrows.map(
    ([fromSide, toSide, action, playerId, fromX], i): TouchRecord => ({
      kind: 'touch', clientId: `t${i}`, setId: 's1', rallyId: 'r', no: i + 1,
      fromSide, fromX: fromX ?? 0.5, fromY: 0.5, toSide, toX: 0.5, toY: 0.5,
      playerId: playerId ?? null, action, serveType: null, speed: null, height: null, grade: null, toss: null,
      recordedAt: `2026-12-19T10:00:0${i}.000Z`,
    }),
  ),
  point: {
    kind: 'point', clientId: 'p', setId: 's1', side, cause, sourceId: null, ourScore: 0, oppScore: 0, recordedAt: '2026-12-19T10:00:09.000Z',
  },
})
const actionOf = (t: TouchRecord) => t.action

// 要件定義書 5 章「矢印の記録の分析」の計算例
const example: ScoredRally[] = [
  // ① 自チームのサーブ（アウト）
  rally('opp', [['us', 'opp', 'serve', 'p1']]),
  // ② 相手のサーブ → 渡辺のレシーブ → 佐藤のトス → 渡辺のスパイク（相手コートに落ちた）
  rally('us', [
    ['opp', 'us', 'serve'],
    ['us', 'us', 'receive', 'p7'],
    ['us', 'us', 'toss', 'p1'],
    ['us', 'opp', 'spike', 'p7'],
  ]),
  // ③ 自チームのサーブ → 相手のレシーブ → 相手のスパイク → 渡辺のディグ（アウト）
  rally('opp', [
    ['us', 'opp', 'serve', 'p1'],
    ['opp', 'opp', 'receive'],
    ['opp', 'us', 'spike', undefined, 0.1],
    ['us', 'us', 'dig', 'p7'],
  ]),
]

describe('計算例（5 章）', () => {
  it('平均タッチ数 = (1 + 4 + 4) ÷ 3 = 3.0、最長 4', () => {
    expect(touchCountsOf(example)).toEqual({ rallies: 3, average: 3, longest: 4 })
  })
  it('ミスは、サーブ1本と渡辺のディグ1本', () => {
    expect(touchMissesOf(example, actionOf)).toEqual([
      { playerId: 'p1', action: 'serve' },
      { playerId: 'p7', action: 'dig' },
    ])
  })
  it('もとになったプレー：自チームのサーブ・自チームのスパイク・相手のスパイク', () => {
    expect(example.map((r) => pointOriginOf(r, actionOf))).toEqual([
      { side: 'us', action: 'serve' },
      { side: 'us', action: 'spike' },
      { side: 'opp', action: 'spike' },
    ])
  })
})

describe('touchMissesOf', () => {
  it('反則・手動の失点、相手が最後に触った失点は、選手のミスに入れない', () => {
    const spiked: Arrow[] = [['us', 'opp', 'serve', 'p1'], ['opp', 'us', 'spike']]
    expect(
      touchMissesOf(
        [rally('opp', [['us', 'us', 'toss', 'p1']], 'foul'), rally('opp', [['us', 'us', 'toss', 'p1']], 'manual'), rally('opp', spiked)],
        actionOf,
      ),
    ).toEqual([])
  })
})

describe('pointOriginOf', () => {
  it('はじいたのではなく、つないだあとのミスは、失点したチームのプレー', () => {
    const r = rally('opp', [['opp', 'us', 'serve'], ['us', 'us', 'receive', 'p7'], ['us', 'us', 'toss', 'p1']])
    expect(pointOriginOf(r, actionOf)).toEqual({ side: 'us', action: 'toss' })
  })
  it('相手のスパイクを1本目で打ち返してアウトなら、そのスパイクのミス', () => {
    const r = rally('opp', [['opp', 'us', 'spike'], ['us', 'opp', 'spike', 'p7']])
    expect(pointOriginOf(r, actionOf)).toEqual({ side: 'us', action: 'spike' })
  })
  it('ブロックで落とした：ブロックした側の得点', () => {
    const r = rally('us', [['opp', 'us', 'spike'], ['us', 'opp', 'block', 'p1']])
    expect(pointOriginOf(r, actionOf)).toEqual({ side: 'us', action: 'block' })
  })
  it('反則は反則', () => {
    expect(pointOriginOf(rally('us', [['us', 'opp', 'serve']], 'foul'), actionOf)).toBe('foul')
  })
})

describe('touchCountsOf', () => {
  it('ラリーがなければ null', () => {
    expect(touchCountsOf([])).toEqual({ rallies: 0, average: null, longest: null })
  })
})

describe('oppAttackOriginShare', () => {
  it('相手のスパイク・フェイント・未入力だけを数える（サーブ・返球・トスは除く）。外から打った1本は分母だけ', () => {
    // x が 0 未満はコートの外（null）、0.5 より左は 2、それ以外は 4 とする仮のゾーン
    const zoneOf = (_s: 'own' | 'opponent', x: number | null) => (x === null || x < 0 ? null : x < 0.5 ? 2 : 4)
    const r = rally('us', [
      ['opp', 'us', 'serve', undefined, 0.1],
      ['opp', 'us', 'spike', undefined, 0.1],
      ['opp', 'us', 'feint', undefined, 0.9],
      ['opp', 'us', null, undefined, 0.2],
      ['opp', 'us', 'spike', undefined, -0.1],
      ['opp', 'us', 'return', undefined, 0.1],
      ['opp', 'opp', 'toss', undefined, 0.1],
      ['us', 'opp', 'spike', 'p7', 0.1],
    ])
    const share = oppAttackOriginShare([r], actionOf, zoneOf)
    // 分母 4（0.1・0.9・0.2・外）。ゾーン 2 は 2 ÷ 4 = 50%、ゾーン 4 は 1 ÷ 4 = 25%
    expect(share.total).toBe(4)
    expect(share.zones.get(2)).toEqual({ count: 2, share: 50 })
    expect(share.zones.get(4)).toEqual({ count: 1, share: 25 })
  })
})

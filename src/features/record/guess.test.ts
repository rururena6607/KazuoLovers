import { describe, expect, it } from 'vitest'
import type { Side, TouchAction, TouchRecord } from '../../contracts/index.ts'
import { guessRally, usualSetter } from './guess.ts'

type A = [from: Side, fromY: number, to: Side, opts?: { action?: TouchAction; playerId?: string; toY?: number }]
const rally = (...list: A[]): TouchRecord[] =>
  list.map(([fromSide, fromY, toSide, o], i) => ({
    kind: 'touch', clientId: `t${i}`, setId: 's', rallyId: 'r', no: i + 1, fromSide, fromX: 0.5, fromY, toSide, toX: 0.5, toY: o?.toY ?? 0.5,
    playerId: o?.playerId ?? null, action: o?.action ?? null, serveType: null, speed: null, height: null, grade: null, toss: null,
    recordedAt: `2026-12-19T00:00:${String(i).padStart(2, '0')}.000Z`,
  }))
const actions = (t: TouchRecord[]) => guessRally(t).map((g) => g.action)

describe('guessRally', () => {
  it('サーブ → レシーブ → トス → スパイク → ディグ', () => {
    expect(actions(rally(['opp', 1.1, 'us'], ['us', 0.7, 'us'], ['us', 0.2, 'us'], ['us', 0.2, 'opp'], ['opp', 0.6, 'opp'])))
      .toEqual(['serve', 'receive', 'toss', 'spike', 'dig'])
  })
  it('ネットぎわで受けたらブロック。そのあとはディグ → トス → スパイク', () => {
    expect(actions(rally(['us', 1.1, 'opp'], ['opp', 0.6, 'opp'], ['opp', 0.1, 'opp'], ['opp', 0.1, 'us'],
      ['us', 0.06, 'us'], ['us', 0.5, 'us'], ['us', 0.1, 'us'], ['us', 0.2, 'opp'])))
      .toEqual(['serve', 'receive', 'toss', 'spike', 'block', 'dig', 'toss', 'spike'])
  })
  it('ブロックで返ったボールは、ネットぎわでもブロックではなくディグ', () => {
    expect(actions(rally(['us', 1.1, 'opp'], ['opp', 0.6, 'us'], ['us', 0.05, 'opp'], ['opp', 0.05, 'opp'])).slice(2)).toEqual(['block', 'dig'])
  })
  it('1〜2m は、相手に返ったときだけブロック。どちらも選択肢に出す', () => {
    const back = guessRally(rally(['us', 1.1, 'opp'], ['opp', 0.6, 'us'], ['us', 0.18, 'opp']))[2]
    const kept = guessRally(rally(['us', 1.1, 'opp'], ['opp', 0.6, 'us'], ['us', 0.18, 'us']))[2]
    expect([back?.action, kept?.action]).toEqual(['block', 'dig'])
    expect(kept?.options).toContain('block')
  })
  it('続けて4回触ったら1本目はブロック', () => {
    expect(actions(rally(['us', 1.1, 'opp'], ['opp', 0.6, 'us'], ['us', 0.3, 'us'], ['us', 0.5, 'us'], ['us', 0.1, 'us'], ['us', 0.2, 'opp'])).slice(2))
      .toEqual(['block', 'dig', 'toss', 'spike'])
  })
  it('2本目で返したらツーアタック。直した動作で、続きの予想が変わる', () => {
    expect(actions(rally(['opp', 1.1, 'us'], ['us', 0.7, 'us'], ['us', 0.1, 'opp']))[2]).toBe('spike')
    expect(actions(rally(['us', 1.1, 'opp'], ['opp', 0.6, 'us'], ['us', 0.05, 'us', { action: 'dig' }], ['us', 0.3, 'us']))[3]).toBe('toss')
  })
})
it('usualSetter：自チームのトスがいちばん多い選手', () => {
  const t = rally(['us', 0.1, 'us', { action: 'toss', playerId: 'a' }], ['us', 0.1, 'us', { action: 'toss', playerId: 'b' }], ['us', 0.1, 'us', { action: 'toss', playerId: 'a' }], ['us', 0.1, 'us', { action: 'dig', playerId: 'c' }])
  expect(usualSetter([{ id: 'r', touches: t, point: null }])).toBe('a')
  expect(usualSetter([])).toBeNull()
})

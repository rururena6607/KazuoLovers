import { describe, expect, it } from 'vitest'
import type { PointRecord, TouchRecord } from '../../contracts/index.ts'
import { pointSideOfTouch, touchRalliesOf, type TouchRally } from '../../lib/rally/index.ts'
import { ownSideOf, loadCourtSides } from './courtSide.ts'
import { DEMO_PLAYERS } from './demo.ts'
import {
  actionChoices,
  buildTouch,
  currentTouch,
  directionText,
  isConfirmed,
  lastStepOf,
  openRallyOf,
  shownRally,
  withDetail,
} from './touch.ts'

const ids = (n: number) => ({ clientId: `t${n}`, setId: 's1', recordedAt: `2026-12-19T10:00:0${n}.000Z` })
const spot = (side: 'us' | 'opp', x: number, y: number) => ({ side, x, y })
const point = (sourceId: string | null, at: number): PointRecord => ({
  kind: 'point', clientId: `p${at}`, setId: 's1', side: 'us', cause: 'touch', sourceId, ourScore: 1, oppScore: 0, recordedAt: `2026-12-19T10:00:0${at}.500Z`,
})
const must = (t: TouchRecord | null): TouchRecord => {
  if (!t) throw new Error('矢印が作れない')
  return t
}

/** 自チームのサーブ → 相手のレシーブ → 相手のスパイク（触らずアウト） */
const play = (): TouchRecord[] => {
  const t1 = must(buildTouch(null, spot('us', 0.8, 1.1), spot('opp', 0.5, 0.7), ids(1), () => 'r1'))
  const rally = (touches: TouchRecord[]): TouchRally => ({ id: 'r1', touches, point: null })
  const t2 = must(buildTouch(rally([t1]), null, spot('opp', 0.4, 0.1), ids(2), () => 'x'))
  const t3 = must(buildTouch(rally([t1, t2]), null, spot('us', 0.3, 1.2), ids(3), () => 'x'))
  return [t1, t2, t3]
}

describe('矢印を足す（6 章「矢印の記録」）', () => {
  it('サーブは始点と終点、2本目からは前の終点が始点になる', () => {
    const [t1, t2, t3] = play()
    expect(t1).toMatchObject({ rallyId: 'r1', no: 1, fromSide: 'us', fromY: 1.1, toSide: 'opp', toY: 0.7 })
    expect(t2).toMatchObject({ rallyId: 'r1', no: 2, fromSide: 'opp', fromX: 0.5, fromY: 0.7, toX: 0.4 })
    expect(t3).toMatchObject({ rallyId: 'r1', no: 3, fromX: 0.4, fromY: 0.1, toSide: 'us' })
    // 相手が打ったボールを自チームが触らずアウト → 自チームの得点
    expect(t3 && pointSideOfTouch(t3)).toBe('us')
    expect(t3 && directionText(t3)).toBe('相→アウト')
  })

  it('始点がなければ作らない', () => {
    expect(buildTouch(null, null, spot('us', 0.5, 0.5), ids(1), () => 'r1')).toBeNull()
  })

  it('得点が入ったら、次の矢印は新しいラリーのサーブになる', () => {
    const touches = play()
    expect(openRallyOf(touchRalliesOf(touches, []))?.id).toBe('r1')
    expect(openRallyOf(touchRalliesOf(touches, [point('t3', 3)]))).toBeNull()
  })
})

describe('lastStepOf（戻る）', () => {
  it('ラリーが終わったあとは得点だけを消し（ラリーを開き直す）、そのあとは矢印を新しい順に消す', () => {
    const touches = play()
    const p = point('t3', 3)
    expect(lastStepOf(touches, [p])).toBe(p)
    expect(lastStepOf(touches, [])?.clientId).toBe('t3')
    expect(lastStepOf(touches, [point(null, 0)])?.clientId).toBe('t3')
    expect(lastStepOf([], [])).toBeNull()
  })
})

describe('actionChoices（何を）', () => {
  const [t1, t2, t3] = play() as [TouchRecord, TouchRecord, TouchRecord]
  it('1本目はサーブだけ。2本目からはサーブのほかの7つをどれでも選べる', () => {
    expect(actionChoices(t1, undefined)).toEqual(['serve'])
    expect([...actionChoices(t2, t1)].sort()).toEqual(['block', 'dig', 'feint', 'receive', 'return', 'spike', 'toss'])
  })
  it('サーブのあとはレシーブ、スパイクのあとはディグ、味方のあとはトス、相手コートへはスパイクが先', () => {
    expect(actionChoices(t2, t1)[0]).toBe('receive')
    expect(actionChoices(t3, t2)[0]).toBe('spike')
    const dig = { ...t2, no: 4, fromSide: 'us' as const, toSide: 'us' as const }
    expect(actionChoices(dig, t3)[0]).toBe('dig')
    expect(actionChoices({ ...dig, no: 5 }, dig)[0]).toBe('toss')
  })
})

describe('withDetail（どうやったか）', () => {
  const [serve, oppTouch] = play() as [TouchRecord, TouchRecord]
  it('サーブの選手を選ぶと、いつもの種類が入る', () => {
    const who = withDetail(serve, { playerId: 'p7' }, DEMO_PLAYERS)
    expect(who).toMatchObject({ action: 'serve', serveType: 'jump' })
    expect(withDetail(who, { speed: 'fast' }, DEMO_PLAYERS)).toMatchObject({ playerId: 'p7', serveType: 'jump', speed: 'fast' })
  })
  it('相手の矢印には選手を入れない', () => {
    const t = withDetail(oppTouch, { playerId: 'p7', action: 'receive', grade: 'B' }, DEMO_PLAYERS)
    expect(t).toMatchObject({ playerId: null, action: 'receive', grade: 'B' })
  })
  it('動作を選び直したら、合わない評価は空に戻す', () => {
    const own = { ...oppTouch, fromSide: 'us' as const, playerId: 'p1' }
    const spike = withDetail(own, { action: 'spike', speed: 'fast', height: 'high' }, DEMO_PLAYERS)
    expect(spike).toMatchObject({ speed: 'fast', height: 'high' })
    const toss = withDetail(spike, { action: 'toss' }, DEMO_PLAYERS)
    expect(toss).toMatchObject({ action: 'toss', speed: null, height: null, toss: null })
    expect(withDetail(toss, { toss: 'bad' }, DEMO_PLAYERS).toss).toBe('bad')
    // ブロック・返球は評価なし
    expect(withDetail(spike, { action: 'block', grade: 'A', toss: 'good' }, DEMO_PLAYERS)).toMatchObject({
      speed: null, height: null, grade: null, toss: null,
    })
  })
})

describe('詳細を入れる矢印とラリーの選び方', () => {
  const [t1, t2, t3] = play() as [TouchRecord, TouchRecord, TouchRecord]
  const needs = (...ids: string[]) => (t: TouchRecord) => ids.includes(t.clientId)
  it('「誰が」が要る矢印を順に出す。自分で選んだ矢印はそのまま', () => {
    expect(currentTouch([t1, t2, t3], null, needs('t1', 't3'))).toBe(t1)
    expect(currentTouch([t1, t2, t3], { id: 't1', stay: false }, needs('t3'))).toBe(t3)
    expect(currentTouch([t1, t2, t3], { id: 't2', stay: true }, needs('t3'))).toBe(t2)
    // あとになければ、飛ばした前の矢印に戻る
    expect(currentTouch([t1, t2, t3], { id: 't3', stay: false }, needs('t1'))).toBe(t1)
    // 全部入ったら動かない
    expect(currentTouch([t1, t2, t3], { id: 't2', stay: false }, needs())).toBe(t2)
    // 選んでいた矢印が「戻る」で消えた
    expect(currentTouch([t1, t2], { id: 't3', stay: true }, needs())).toBe(t2)
  })
  it('確かめていないラリーは、次のラリーが始まっても切り替えない。OK のあとは最新へ', () => {
    const ok = (t: TouchRecord): TouchRecord => ({ ...t, action: 'dig' })
    const next: TouchRally = { id: 'r2', touches: [{ ...t1, clientId: 'n1', rallyId: 'r2' }], point: null }
    const half: TouchRally = { id: 'r1', touches: [ok(t1), t2], point: point('t2', 2) }
    const full: TouchRally = { id: 'r1', touches: [ok(t1), ok(t2)], point: point('t2', 2) }
    expect([isConfirmed(half.touches), isConfirmed(full.touches)]).toEqual([false, true])
    expect(shownRally([half, next], null)).toBe(next)
    expect(shownRally([half, next], { id: 'r1', stay: false })).toBe(half)
    expect(shownRally([full, next], { id: 'r1', stay: false })).toBe(next)
    expect(shownRally([full, next], { id: 'r1', stay: true })).toBe(full)
    expect(shownRally([], null)).toBeNull()
  })
})

describe('コートの左右', () => {
  it('最初のセットで選び、次のセットは入れ替わる。途中で入れ替えたら、そこから数える', () => {
    expect(ownSideOf({}, 1)).toBeNull()
    expect(ownSideOf({ 1: 'left' }, 1)).toBe('left')
    expect(ownSideOf({ 1: 'left' }, 2)).toBe('right')
    expect(ownSideOf({ 1: 'left' }, 3)).toBe('left')
    expect(ownSideOf({ 1: 'left', 3: 'right' }, 4)).toBe('left')
  })
  it('壊れた値は読まない', () => {
    expect(loadCourtSides('m', { getItem: () => '{"1":"left","2":"up"}', setItem: () => {} })).toEqual({ 1: 'left' })
    expect(loadCourtSides('m', { getItem: () => 'x', setItem: () => {} })).toEqual({})
  })
})

import { describe, expect, it } from 'vitest'
import type { OppAttackRecord, PointRecord, SetRecords, Side } from '../../contracts/index.ts'
import { overlay, prune } from './localRecords.ts'

const point = (id: string, side: Side, sec: number): PointRecord => ({
  kind: 'point',
  clientId: id,
  setId: 's1',
  side,
  cause: 'manual',
  sourceId: null,
  ourScore: 0,
  oppScore: 0,
  recordedAt: `2026-10-29T10:00:${String(sec).padStart(2, '0')}.000Z`,
})

const setOf = (points: PointRecord[]): SetRecords => ({
  setId: 's1',
  serves: [],
  receptions: [],
  attacks: [],
  points,
})

const oppAttack = (id: string, sec: number): OppAttackRecord => ({
  kind: 'opp_attack',
  clientId: id,
  setId: 's1',
  hitterId: null,
  diggerId: null,
  fromX: null,
  fromY: null,
  toX: null,
  toY: null,
  speed: null,
  result: 'A',
  recordedAt: `2026-10-29T10:00:${String(sec).padStart(2, '0')}.000Z`,
})
const withOpp = (oppAttacks: OppAttackRecord[]): SetRecords => ({ ...setOf([]), oppAttacks })

describe('係の項目だけの保存（F-14）', () => {
  const waiting = { ...oppAttack('o1', 1), result: 'in' as const, diggerId: null }
  const done = { ...waiting, diggerId: 'p1', result: 'B' as const }

  it('ほかの係の項目は、通知された新しいほうを出す', () => {
    const local = new Map([['o1', { ...waiting, speed: 'fast' as const }]])
    const parts = new Map([['o1', 'ball' as const]])
    expect(overlay([withOpp([done])], local, parts)[0]!.oppAttacks).toEqual([{ ...done, speed: 'fast' }])
    // 自分の項目が届いたら外す。届くまでは残す
    expect(prune(local, [withOpp([done])], parts).size).toBe(1)
    expect(prune(local, [withOpp([{ ...done, speed: 'fast' }])], parts).size).toBe(0)
  })

  it('この端末で作ったレシーブ待ちは、結果が届いたら結果を出して外す', () => {
    const local = new Map([['o1', waiting]])
    expect(overlay([withOpp([done])], local)[0]!.oppAttacks).toEqual([done])
    expect(prune(local, [withOpp([done])]).size).toBe(0)
  })

  it('ほかの端末で消された1本は、係の項目を足しても出さない', () => {
    const local = new Map([['o1', done]])
    const parts = new Map([['o1', 'receive' as const]])
    expect(overlay([withOpp([])], local, parts)[0]!.oppAttacks).toEqual([])
    expect(prune(local, [withOpp([])], parts).size).toBe(0)
  })
})

describe('overlay', () => {
  it('端末で保存した記録を、通知を待たずに時刻順に入れる', () => {
    const a = point('a', 'us', 1)
    const b = point('b', 'opp', 2)
    const sets = overlay([setOf([b])], new Map([['a', a]]))
    expect(sets[0]?.points).toEqual([a, b])
  })

  it('端末で消した記録は出さない', () => {
    const a = point('a', 'us', 1)
    const sets = overlay([setOf([a])], new Map([['a', null]]))
    expect(sets[0]?.points).toEqual([])
  })

  it('同じ clientId は端末の新しいほう（付け足し）を出す', () => {
    const a = point('a', 'us', 1)
    const edited = { ...a, cause: 'ace' as const }
    const sets = overlay([setOf([a])], new Map([['a', edited]]))
    expect(sets[0]?.points).toEqual([edited])
  })
})

describe('prune', () => {
  it('通知に届いた保存と、なくなった削除を外す', () => {
    const a = point('a', 'us', 1)
    const local = new Map([
      ['a', a],
      ['b', null],
    ])
    expect(prune(local, [setOf([a])]).size).toBe(0)
  })

  it('まだ届いていない変更（送信待ちなど）は残す', () => {
    const a = point('a', 'us', 1)
    const local = new Map([['a', a]])
    expect(prune(local, [setOf([])])).toBe(local)
  })
})

describe('相手のスパイク（opp_attack）', () => {
  it('通知にある相手のスパイクは、無関係な変更を重ねても消えない', () => {
    const out = overlay([withOpp([oppAttack('o1', 1)])], new Map([['x', null]]))
    expect(out[0]!.oppAttacks?.map((r) => r.clientId)).toEqual(['o1'])
  })

  it('端末で保存した相手のスパイクを、通知を待たずに時刻順に入れる（oppAttacks が未設定の古いデータでも）', () => {
    const local = new Map<string, OppAttackRecord>([['o2', oppAttack('o2', 5)]])
    const fromOld = overlay([setOf([])], local)
    expect(fromOld[0]!.oppAttacks?.map((r) => r.clientId)).toEqual(['o2'])
    const both = overlay([withOpp([oppAttack('o1', 9)])], local)
    expect(both[0]!.oppAttacks?.map((r) => r.clientId)).toEqual(['o2', 'o1'])
  })

  it('端末で消した相手のスパイクは出さない', () => {
    const out = overlay([withOpp([oppAttack('o1', 1)])], new Map([['o1', null]]))
    expect(out[0]!.oppAttacks).toEqual([])
  })

  it('prune：通知に届いた保存と、なくなった削除を外す', () => {
    const rec = oppAttack('o1', 1)
    expect(prune(new Map([['o1', rec]]), [withOpp([rec])]).size).toBe(0)
    expect(prune(new Map([['o1', null]]), [withOpp([])]).size).toBe(0)
    // まだ届いていない保存は残す
    expect(prune(new Map([['o1', rec]]), [withOpp([])]).size).toBe(1)
  })
})

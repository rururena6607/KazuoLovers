import { describe, expect, it } from 'vitest'
import type {
  AttackRecord,
  ReceptionRecord,
  ServeRecord,
  SetRecords,
} from '../../contracts/index.ts'
import {
  attackStatsByHeight,
  attackStatsByPlayer,
  isBackAttack,
  attackStatsByPrevReception,
  attackStatsBySpeed,
  attackStatsByRow,
  attackStatsByType,
  opponentReceptionStatsByPlayer,
  practiceStatsByGroup as practiceStatsByGroupWith,
  practiceStatsByPlayer as practiceStatsByPlayerWith,
  practiceStatsByTargetZone as practiceStatsByTargetZoneWith,
  practiceStatsOf as practiceStatsOfWith,
  receptionStatsByOppServeHeight,
  receptionStatsByOppServeSpeed,
  receptionStatsByOppServeType,
  receptionStatsByPlayer,
  receptionStatsByZone as receptionStatsByZoneWith,
  serveStatsByFromZone as serveStatsByFromZoneWith,
  serveStatsByLandingZone as serveStatsByLandingZoneWith,
  serveStatsByPlayer,
  serveStatsByHeight,
  serveStatsBySpeed,
  serveStatsByType,
  summaryByGroup,
  summaryBySet,
} from './aggregate.ts'
import { zoneOf } from '../court/index.ts'

// 集計は ZoneOf を引数で受け取る（lib/stats は lib/court に依存しない）。テストでは本物の zoneOf を渡す
const serveStatsByFromZone = (s: readonly ServeRecord[]) => serveStatsByFromZoneWith(s, zoneOf)
const serveStatsByLandingZone = (s: readonly ServeRecord[]) => serveStatsByLandingZoneWith(s, zoneOf)
const receptionStatsByZone = (r: readonly ReceptionRecord[]) => receptionStatsByZoneWith(r, zoneOf)
const practiceStatsOf = (s: readonly ServeRecord[]) => practiceStatsOfWith(s, zoneOf)
const practiceStatsByPlayer = (s: readonly ServeRecord[]) => practiceStatsByPlayerWith(s, zoneOf)
const practiceStatsByTargetZone = (s: readonly ServeRecord[]) => practiceStatsByTargetZoneWith(s, zoneOf)

const serve = (o: Partial<ServeRecord> = {}): ServeRecord => ({
  kind: 'serve',
  clientId: 'c',
  setId: 's1',
  serverId: 'p1',
  serveType: 'float',
  fromX: 0.5,
  toX: 0.5,
  toY: 0.5,
  result: 'in',
  missType: null,
  reception: 'A',
  receiverId: null,
  targetZone: null,
  recordedAt: '2026-10-29T00:00:00Z',
  ...o,
})

const reception = (o: Partial<ReceptionRecord> = {}): ReceptionRecord => ({
  kind: 'reception',
  clientId: 'c',
  setId: 's1',
  receiverId: 'p1',
  oppServerId: null,
  oppServeType: null,
  atX: null,
  atY: null,
  result: 'A',
  recordedAt: '2026-10-29T00:00:00Z',
  ...o,
})

const attack = (o: Partial<AttackRecord> = {}): AttackRecord => ({
  kind: 'attack',
  clientId: 'c',
  setId: 's1',
  attackerId: 'p1',
  attackType: null,
  isBack: false,
  toX: null,
  toY: null,
  result: 'kill',
  prevReception: null,
  recordedAt: '2026-10-29T00:00:00Z',
  ...o,
})

describe('サーブの集計', () => {
  // p1：エース1・効果1(C)・ミス1・A1 の4本 →（100 + 25 − 25）÷ 4 = 25%
  // p2：ミス1・B1 の2本 → −25 ÷ 2 = −12.5%
  const serves = [
    serve({ serverId: 'p1', result: 'ace', reception: null }),
    serve({ serverId: 'p1', reception: 'C' }),
    serve({ serverId: 'p1', result: 'miss', reception: null, missType: 'net' }),
    serve({ serverId: 'p1', reception: 'A' }),
    serve({ serverId: 'p2', result: 'miss', reception: null, missType: 'out' }),
    serve({ serverId: 'p2', reception: 'B' }),
  ]

  it('選手別', () => {
    const by = serveStatsByPlayer(serves)
    expect(by.get('p1')?.efficiency).toBe(25)
    expect(by.get('p1')?.attempts).toBe(4)
    expect(by.get('p2')?.efficiency).toBe(-12.5)
    expect([...by.keys()]).toEqual(['p1', 'p2'])
  })

  it('サーブの種類別', () => {
    const by = serveStatsByType([
      serve({ serveType: 'float', result: 'ace', reception: null }),
      serve({ serveType: 'jump', reception: 'D' }),
      serve({ serveType: 'jump', reception: 'A' }),
    ])
    expect(by.get('float')?.efficiency).toBe(100)
    expect(by.get('jump')?.efficiency).toBe(12.5)
    expect(by.has('other')).toBe(false)
  })

  it('打つ位置別：エンドライン上の位置を 5・6・1 に分ける。位置なしは入れない', () => {
    const by = serveStatsByFromZone([
      serve({ fromX: 0.1 }),
      serve({ fromX: 0.5 }),
      serve({ fromX: 0.55 }),
      serve({ fromX: 0.9, result: 'ace', reception: null }),
      serve({ fromX: null }),
    ])
    expect(by.get(5)?.attempts).toBe(1)
    expect(by.get(6)?.attempts).toBe(2)
    expect(by.get(1)?.efficiency).toBe(100)
    expect([...by.values()].reduce((n, s) => n + s.attempts, 0)).toBe(4)
  })

  it('打つ位置別：並びは 5・6・1 で固定し、記録がなくても 3 つ返す', () => {
    const only1 = serveStatsByFromZone([serve({ fromX: 0.9 })])
    expect([...only1.keys()]).toEqual([5, 6, 1])
    expect(only1.get(5)).toMatchObject({ attempts: 0, efficiency: null })
    const reversed = serveStatsByFromZone([serve({ fromX: 0.9 }), serve({ fromX: 0.1 })])
    expect([...reversed.keys()]).toEqual([5, 6, 1])
  })

  it('サーブの種類別：並びは種類の決まった順（記録の順ではない）', () => {
    const forward = serveStatsByType([serve({ serveType: 'other' }), serve({ serveType: 'float' }), serve({ serveType: 'jump' })])
    expect([...forward.keys()]).toEqual(['float', 'jump', 'other'])
  })

  it('着弾ゾーン別：6 ゾーンすべてを返し、アウトとネットは入れない', () => {
    const by = serveStatsByLandingZone([
      serve({ toX: 0.1, toY: 0.1, reception: 'C' }), // ゾーン 2
      serve({ toX: 0.15, toY: 0.2, reception: 'A' }), // ゾーン 2
      serve({ toX: 0.5, toY: 0.9, result: 'ace', reception: null }), // ゾーン 6
      serve({ toX: 0.5, toY: 1.1, result: 'miss', reception: null, missType: 'out' }), // アウト
      serve({ toX: null, toY: null, result: 'miss', reception: null, missType: 'net' }), // ネット
    ])
    expect([...by.keys()]).toEqual([1, 2, 3, 4, 5, 6])
    expect(by.get(2)).toMatchObject({ attempts: 2, effects: 1 })
    expect(by.get(2)?.efficiency).toBe(12.5)
    expect(by.get(6)?.efficiency).toBe(100)
    expect(by.get(1)?.attempts).toBe(0)
    expect(by.get(1)?.efficiency).toBeNull()
  })

  it('相手選手別のサーブレシーブ成功率：エースは被エース、ミスは入れない', () => {
    const by = opponentReceptionStatsByPlayer([
      serve({ receiverId: 'o5', reception: 'A' }),
      serve({ receiverId: 'o5', reception: 'B' }),
      serve({ receiverId: 'o5', result: 'ace', reception: null }),
      serve({ receiverId: 'o5', result: 'miss', reception: null, missType: 'net' }),
      serve({ receiverId: 'o8', reception: 'D' }),
      serve({ receiverId: 'o8', reception: null }),
      serve({ receiverId: null, reception: 'A' }),
    ])
    // o5：受数3、A1・B1・被エース1 →（100 + 50）÷ 3 = 50
    expect(by.get('o5')).toMatchObject({ receptions: 3, aced: 1 })
    expect(by.get('o5')?.successRate).toBe(50)
    expect(by.get('o8')?.receptions).toBe(1)
    expect(by.get('o8')?.successRate).toBe(0)
    expect(by.size).toBe(2)
  })
})

describe('レシーブの集計', () => {
  it('選手別：相手ミスは入れない', () => {
    const by = receptionStatsByPlayer([
      reception({ receiverId: 'p1', result: 'A' }),
      reception({ receiverId: 'p1', result: 'C' }),
      reception({ receiverId: 'p2', result: 'ace' }),
      reception({ receiverId: null, result: 'opp_miss' }),
    ])
    expect(by.get('p1')?.successRate).toBe(50)
    expect(by.get('p2')?.acedRate).toBe(100)
    expect(by.size).toBe(2)
  })

  it('相手のサーブの種類別：種類なしは入れない', () => {
    const by = receptionStatsByOppServeType([
      reception({ oppServeType: 'jump', result: 'D' }),
      reception({ oppServeType: 'jump', result: 'B' }),
      reception({ oppServeType: 'float', result: 'A' }),
      reception({ oppServeType: null, result: 'A' }),
    ])
    expect(by.get('jump')?.successRate).toBe(25)
    expect(by.get('float')?.successRate).toBe(100)
    expect(by.size).toBe(2)
  })

  it('受けた位置別（自コート）：ゾーン 4 は自コートの前衛の左', () => {
    const by = receptionStatsByZone([
      reception({ atX: 0.1, atY: 0.1, result: 'C' }), // 自コート ネット側の左 = 4
      reception({ atX: 0.9, atY: 0.9, result: 'A' }), // 奥の右 = 1
      reception({ atX: null, atY: null, result: 'A' }),
    ])
    expect(by.get(4)?.successRate).toBe(0)
    expect(by.get(1)?.successRate).toBe(100)
    expect(by.get(5)?.receptions).toBe(0)
  })
})

describe('アタックの集計', () => {
  const attacks = [
    attack({ attackerId: 'p1', result: 'kill', attackType: 'left', prevReception: 'A' }),
    attack({ attackerId: 'p1', result: 'continue', attackType: 'left', prevReception: 'A' }),
    attack({ attackerId: 'p1', result: 'blocked', attackType: 'center', prevReception: 'C' }),
    attack({ attackerId: 'p2', result: 'kill', isBack: true, attackType: 'back' }),
    attack({ attackerId: 'p2', result: 'error', isBack: true }),
  ]

  it('選手別', () => {
    const by = attackStatsByPlayer(attacks)
    expect(by.get('p1')?.killRate).toBeCloseTo(100 / 3, 10)
    expect(by.get('p1')?.efficiency).toBe(0)
    expect(by.get('p2')?.killRate).toBe(50)
  })

  it('攻撃の種類別：種類なしは入れない。並びは種類の決まった順（記録の順ではない）', () => {
    const by = attackStatsByType(attacks)
    expect(by.get('left')?.attempts).toBe(2)
    expect(by.get('center')?.efficiency).toBe(-100)
    expect(by.get('back')?.killRate).toBe(100)
    expect([...by.keys()]).toEqual(['left', 'center', 'back'])
    expect([...attackStatsByType([...attacks].reverse()).keys()]).toEqual(['left', 'center', 'back'])
  })

  it('前のレシーブの評価別：A〜D の順に 0 本でも返し、切り返しは入れない', () => {
    const by = attackStatsByPrevReception(attacks)
    expect([...by.keys()]).toEqual(['A', 'B', 'C', 'D'])
    expect(by.get('A')?.killRate).toBe(50)
    expect(by.get('C')?.killRate).toBe(0)
    expect(by.get('B')?.attempts).toBe(0)
    expect(by.get('D')?.killRate).toBeNull()
  })

  it('前衛とバックアタック', () => {
    const row = attackStatsByRow(attacks)
    expect(row.back).toMatchObject({ attempts: 2, kills: 1 })
    expect(row.back.killRate).toBe(50)
    expect(row.front.attempts).toBe(3)
  })

  it('バックアタックは isBack か種類「バック」のどちらかが付いていれば数える（種類別と本数が合う）', () => {
    expect(isBackAttack(attack({ isBack: true, attackType: null }))).toBe(true)
    expect(isBackAttack(attack({ isBack: false, attackType: 'back' }))).toBe(true)
    expect(isBackAttack(attack({ isBack: false, attackType: 'left' }))).toBe(false)
    const mixed = [attack({ attackType: 'back' }), attack({ isBack: true })]
    expect(attackStatsByRow(mixed).back.attempts).toBe(2)
  })
})

describe('練習の集計', () => {
  const serves = [
    serve({ targetZone: 1, toX: 0.9, toY: 0.9 }), // 着弾はゾーン 5（狙いは 1 で外れ）
    serve({ targetZone: 5, toX: 0.9, toY: 0.9 }), // ゾーン 5 に入った
    serve({ targetZone: 5, toX: 0.9, toY: 0.1 }), // 着弾はゾーン 4（狙いは 5 で外れ）
    serve({ targetZone: 5, result: 'miss', reception: null, missType: 'out', toX: 0.9, toY: 1.1 }),
    serve({ targetZone: null, toX: 0.5, toY: 0.5 }),
  ]

  it('成功率とゾーン的中率', () => {
    const stats = practiceStatsOf(serves)
    expect(stats).toMatchObject({ attempts: 5, successes: 4, zoneHits: 1 })
    expect(stats.successRate).toBe(80)
    // 要件定義書 5 章：狙ったゾーンに入った本数 ÷ 本数（5 本中 1 本）
    expect(stats.zoneHitRate).toBe(20)
  })

  it('ミスは、着弾がコート図の狙ったゾーンの中でも的中に数えない', () => {
    const miss = serve({ targetZone: 5, result: 'miss', reception: null, missType: 'other', toX: 0.9, toY: 0.9 })
    const stats = practiceStatsOf([miss])
    expect(stats).toMatchObject({ successes: 0, zoneHits: 0 })
    expect(stats.zoneHitRate).toBe(0)
  })

  it('日ごとの推移：練習のサーブは成功率と的中率で出す（サーブ効果率にしない）', () => {
    const sets = [
      { setId: 'd1', serves: serves.slice(0, 2), receptions: [], attacks: [], points: [] },
      { setId: 'd2', serves: serves.slice(2, 4), receptions: [], attacks: [], points: [] },
      { setId: 'd3', serves: serves.slice(4), receptions: [], attacks: [], points: [] },
    ]
    const day: Record<string, string | null> = { d1: '10/20', d2: '10/21', d3: null }
    const by = practiceStatsByGroupWith(sets, (set) => day[set.setId] ?? null, zoneOf)
    expect([...by.keys()]).toEqual(['10/20', '10/21'])
    expect(by.get('10/20')).toMatchObject({ attempts: 2, successRate: 100, zoneHitRate: 50 })
    expect(by.get('10/21')).toMatchObject({ attempts: 2, successRate: 50, zoneHitRate: 0 })
  })

  it('選手別・狙ったゾーン別', () => {
    expect(practiceStatsByPlayer(serves).get('p1')?.attempts).toBe(5)
    const by = practiceStatsByTargetZone(serves)
    expect([...by.keys()]).toEqual([1, 2, 3, 4, 5, 6])
    expect(by.get(5)).toMatchObject({ attempts: 3, zoneHits: 1 })
    expect(by.get(5)?.zoneHitRate).toBeCloseTo(100 / 3, 10)
    expect(by.get(1)?.zoneHitRate).toBe(0)
    expect(by.get(2)?.successRate).toBeNull()
  })

  it('本数0 → null', () => {
    const stats = practiceStatsOf([])
    expect(stats.successRate).toBeNull()
    expect(stats.zoneHitRate).toBeNull()
  })
})

describe('セット別・相手別の要約', () => {
  const set = (setId: string, o: Partial<SetRecords>): SetRecords => ({
    setId,
    serves: [],
    receptions: [],
    attacks: [],
    points: [],
    ...o,
  })
  const sets = [
    set('s1', {
      serves: [serve({ result: 'ace', reception: null }), serve({ reception: 'A' })],
      receptions: [reception({ result: 'A' })],
      attacks: [attack({ result: 'kill' })],
    }),
    set('s2', {
      serves: [serve({ result: 'miss', reception: null, missType: 'net' }), serve({ reception: 'C' })],
      receptions: [reception({ result: 'C' })],
      attacks: [attack({ result: 'error' })],
    }),
    set('s3', { serves: [serve({ reception: 'A' })] }),
  ]

  it('セット別', () => {
    const by = summaryBySet(sets)
    expect(by.get('s1')?.serve.efficiency).toBe(50)
    expect(by.get('s2')?.serve.efficiency).toBe(0)
    expect(by.get('s1')?.reception.successRate).toBe(100)
    expect(by.get('s2')?.attack.killRate).toBe(0)
    expect(by.get('s3')?.attack.killRate).toBeNull()
  })

  it('相手別：セットを相手ごとにまとめて、本数から出し直す', () => {
    const opponentOf: Record<string, string | null> = { s1: 'oppA', s2: 'oppA', s3: 'oppB' }
    const by = summaryByGroup(sets, (s) => opponentOf[s.setId] ?? null)
    // oppA：4本、エース1・効果1・ミス1 →（100 + 25 − 25）÷ 4 = 25
    expect(by.get('oppA')?.serve.efficiency).toBe(25)
    expect(by.get('oppA')?.serve.attempts).toBe(4)
    expect(by.get('oppA')?.reception.successRate).toBe(50)
    expect(by.get('oppB')?.serve.attempts).toBe(1)
  })

  it('キーが null のセットは入れない', () => {
    expect(summaryByGroup(sets, () => null).size).toBe(0)
  })
})

describe('高さ別と、相手のサーブの速さ別・高さ別（F-26。5 章「速さ別・高さ別の成績」）', () => {
  it('サーブ：高い＝エース1・C1・ミス1 の3本 →（100 ＋ 25 − 25）÷ 3 ≒ 33.3%、低い＝A1・D1 の2本 → 25 ÷ 2 = 12.5%', () => {
    const by = serveStatsByHeight([
      serve({ height: 'low', reception: 'A' }),
      serve({ height: 'low', reception: 'D' }),
      serve({ height: 'high', result: 'ace', reception: null }),
      serve({ height: 'high', reception: 'C' }),
      serve({ height: 'high', result: 'miss', reception: null, missType: 'net' }),
      serve({ height: null, result: 'ace', reception: null }), // 高さなし：どちらにも入れない
      serve({ result: 'ace', reception: null }),
    ])
    expect([...by.keys()]).toEqual(['high', 'low'])
    expect(by.get('high')?.efficiency).toBeCloseTo(33.33, 1)
    expect(by.get('low')?.efficiency).toBe(12.5)
  })

  it('アタック：高い＝決定1・継続1 の2本 → 決定率 50%。高さなしは入れない', () => {
    const by = attackStatsByHeight([
      attack({ height: 'high', result: 'kill' }),
      attack({ height: 'high', result: 'continue' }),
      attack({ result: 'kill' }),
    ])
    expect([...by.keys()]).toEqual(['high'])
    expect(by.get('high')?.killRate).toBe(50)
  })

  it('レシーブ：相手のサーブが速い＝A1・B1・被エース1・レシーブ待ち1 → 受数3、（100 ＋ 50）÷ 3 = 50%、被エース率 33.3%', () => {
    const records = [
      reception({ oppServeSpeed: 'fast', oppServeHeight: 'low', result: 'A' }),
      reception({ oppServeSpeed: 'fast', oppServeHeight: 'low', result: 'B' }),
      reception({ oppServeSpeed: 'fast', oppServeHeight: 'low', result: 'ace' }),
      reception({ oppServeSpeed: 'fast', oppServeHeight: 'low', result: 'in', receiverId: null }),
      reception({ result: 'D' }),
    ]
    for (const s of [
      receptionStatsByOppServeSpeed(records).get('fast'),
      receptionStatsByOppServeHeight(records).get('low'),
    ]) {
      expect(s?.receptions).toBe(3)
      expect(s?.successRate).toBe(50)
      expect(s?.acedRate).toBeCloseTo(33.33, 1)
    }
    expect(receptionStatsByOppServeSpeed(records).size).toBe(1)
  })
})

describe('速さ別の成績（F-26。5 章：上の式をそのまま使い、速さを入れなかった本数はどちらにも入れない）', () => {
  it('サーブ：速い＝エース1・C1・ミス1 の3本 →（100 ＋ 25 − 25）÷ 3 ≒ 33.3%、遅い＝A1・D1 の2本 → 25 ÷ 2 = 12.5%', () => {
    const by = serveStatsBySpeed([
      serve({ speed: 'fast', result: 'ace', reception: null }),
      serve({ speed: 'fast', reception: 'C' }),
      serve({ speed: 'fast', result: 'miss', reception: null, missType: 'net' }),
      serve({ speed: 'slow', reception: 'A' }),
      serve({ speed: 'slow', reception: 'D' }),
      serve({ speed: null, result: 'ace', reception: null }), // 速さなし：どちらにも入れない
      serve({ result: 'ace', reception: null }), // speed を持たない記録も同じ
    ])
    expect([...by.keys()]).toEqual(['fast', 'slow'])
    expect(by.get('fast')?.attempts).toBe(3)
    expect(by.get('fast')?.efficiency).toBeCloseTo(33.33, 1)
    expect(by.get('slow')?.attempts).toBe(2)
    expect(by.get('slow')?.efficiency).toBe(12.5)
  })

  it('アタック：速い＝決定1・継続1 の2本 → 決定率 50%、遅い＝ミス1 の1本 → 0%', () => {
    const by = attackStatsBySpeed([
      attack({ speed: 'fast', result: 'kill' }),
      attack({ speed: 'fast', result: 'continue' }),
      attack({ speed: 'slow', result: 'error' }),
      attack({ speed: null, result: 'kill' }),
    ])
    expect(by.get('fast')?.attempts).toBe(2)
    expect(by.get('fast')?.killRate).toBe(50)
    expect(by.get('slow')?.attempts).toBe(1)
    expect(by.get('slow')?.killRate).toBe(0)
  })

  it('速さを入れた記録がなければ空', () => {
    expect(serveStatsBySpeed([serve()]).size).toBe(0)
    expect(attackStatsBySpeed([attack()]).size).toBe(0)
  })

  it('遅い記録だけでも、速い・遅いの順は変わらない（記録のあるものだけ）', () => {
    expect([...serveStatsBySpeed([serve({ speed: 'slow' }), serve({ speed: 'fast' })]).keys()]).toEqual([
      'fast',
      'slow',
    ])
  })
})

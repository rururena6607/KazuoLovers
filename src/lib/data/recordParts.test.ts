// 2台が同じ1件に別々の項目を入れる（F-14、T-54）。完了条件：どちらの項目も残り、結果が in に戻らない。
import { describe, expect, it } from 'vitest'
import type { AnyRecord, OppAttackRecord, ReceptionRecord, RecordPart, SetRecords, TouchRecord } from '../../contracts/index.ts'
import { createFakeRecordRepository } from './fakeRecordRepository.ts'
import { hasDetail, mergeSave, ownPartOf } from './recordParts.ts'
import {
  createRecordRepository,
  memoryPendingStore,
  type PendingOp,
  type RemoteChanges,
  type RemoteRecordStore,
} from './recordRepository.ts'
import { COLUMNS, emptySetRecords, partRow, recordFromRow, toRow, type RecordRow, type RecordTable } from './recordRows.ts'

/** サーブ係の「入った」で作った、レシーブ待ちの1本 */
const waitingServe: ReceptionRecord = {
  kind: 'reception',
  clientId: 'r1',
  setId: 's1',
  receiverId: null,
  oppServerId: 'o4',
  oppServeType: 'jump',
  oppServeFromX: null,
  oppServeSpeed: null,
  atX: null,
  atY: null,
  result: 'in',
  recordedAt: '2026-12-13T10:00:00.000Z',
}
/** レシーブ係が足した結果 */
const received: ReceptionRecord = { ...waitingServe, receiverId: 'p7', atX: 0.4, atY: 0.6, result: 'B' }

const waitingSpike: OppAttackRecord = {
  kind: 'opp_attack',
  clientId: 'a1',
  setId: 's1',
  hitterId: null,
  diggerId: null,
  fromX: 0.2,
  fromY: 0.1,
  toX: 0.7,
  toY: 0.8,
  speed: null,
  result: 'in',
  recordedAt: '2026-12-13T10:00:05.000Z',
}

/** supabaseRecordStore と同じ規則で、行の列ごとに書き換えるデータベースの代わり */
function createServer() {
  const rows = new Map<string, { table: RecordTable; row: RecordRow }>()
  const watchers = new Set<RemoteChanges>()
  const state = { online: true }
  const remoteFor = (online: () => boolean): RemoteRecordStore => ({
    async upsert(rec, part) {
      if (!online()) throw new Error('Failed to fetch')
      const old = rows.get(rec.clientId)
      const full = toRow(rec)
      if (part && !old) return
      const own = part ?? ownPartOf(rec)
      if (old && own) {
        // 詳細のない矢印は、行があれば何もしない（supabaseRecordStore と同じ）
        if (!part && rec.kind === 'touch' && !hasDetail(rec)) return
        rows.set(rec.clientId, { table: old.table, row: { ...old.row, ...partRow(rec, own) } })
      } else rows.set(rec.clientId, full)
      const now = rows.get(rec.clientId)
      if (now) for (const w of watchers) w.onRecord(recordFromRow(now.table, now.row))
    },
    async remove(clientId) {
      rows.delete(clientId)
      for (const w of watchers) w.onReload()
    },
    async listBySet(setId) {
      const out = emptySetRecords(setId)
      for (const { table, row } of rows.values()) {
        const r = recordFromRow(table, row)
        if (r.kind === 'reception') out.receptions.push(r)
        if (r.kind === 'opp_attack') out.oppAttacks?.push(r)
        if (r.kind === 'touch') out.touches?.push(r)
      }
      return out
    },
    listSetIds: async () => ['s1'],
    watch(_m, _ids, changes) {
      watchers.add(changes)
      return () => watchers.delete(changes)
    },
  })
  const get = (id: string): AnyRecord | null => {
    const r = rows.get(id)
    return r ? recordFromRow(r.table, r.row) : null
  }
  return { rows, state, remoteFor, get }
}

const tick = () => new Promise((r) => setTimeout(r, 0))

async function device(server: ReturnType<typeof createServer>, restored: PendingOp[] = []) {
  const net = { online: true }
  const store = { ...memoryPendingStore(), loadAll: async () => restored }
  const repo = createRecordRepository(server.remoteFor(() => net.online), store)
  let sets: SetRecords[] = []
  repo.subscribe('m1', (s) => (sets = s))
  await tick()
  return { repo, net, reception: () => sets[0]?.receptions[0], spike: () => sets[0]?.oppAttacks?.[0], touch: () => sets[0]?.touches?.[0] }
}

const arrow: TouchRecord = {
  kind: 'touch',
  clientId: 't1',
  setId: 's1',
  rallyId: 'rally1',
  no: 2,
  fromSide: 'us',
  fromX: 0.3,
  fromY: 0.7,
  toSide: 'us',
  toX: 0.6,
  toY: 0.1,
  playerId: null,
  action: null,
  serveType: null,
  speed: null,
  height: null,
  grade: null,
  toss: null,
  recordedAt: '2026-12-19T10:00:00.000Z',
}

describe('矢印担当と詳細担当（F-28）', () => {
  const detailed: TouchRecord = { ...arrow, playerId: 'p7', action: 'receive', grade: 'A' }

  it('詳細担当の項目は両方の端末に出る。矢印担当が送り直しても消えない', async () => {
    const server = createServer()
    const a = await device(server)
    const d = await device(server)
    await a.repo.save(arrow)
    expect(d.touch()).toEqual(arrow)
    await d.repo.save(detailed, 'detail')
    expect(a.touch()).toEqual(detailed)
    // 届いたのに返事が来なかった矢印を、開き直したあとに送り直す
    const again = await device(server, [{ type: 'save', rec: arrow }])
    await again.repo.retry()
    expect(server.get('t1')).toEqual(detailed)
  })

  it('入れた詳細は、あとから外せる', async () => {
    const server = createServer()
    const d = await device(server)
    await d.repo.save(arrow)
    await d.repo.save(detailed, 'detail')
    await d.repo.save(arrow, 'detail')
    expect(server.get('t1')).toEqual(arrow)
    expect(d.touch()).toEqual(arrow)
  })

  it('電波がないあいだに矢印を作って詳細も足したら、つながったときに両方送る', async () => {
    const server = createServer()
    const d = await device(server)
    d.net.online = false
    await d.repo.save(arrow)
    await d.repo.save(detailed, 'detail')
    d.net.online = true
    await d.repo.retry()
    expect(server.get('t1')).toEqual(detailed)
  })

  it('「戻る」で消えた矢印に詳細を足しても、戻らない', async () => {
    const server = createServer()
    const a = await device(server)
    const d = await device(server)
    await a.repo.save(arrow)
    await a.repo.remove('t1')
    await d.repo.save(detailed, 'detail')
    await tick()
    expect(server.get('t1')).toBeNull()
    expect(d.touch()).toBeUndefined()
  })

  it('touches の列と行がそろっていて、元に戻せる', () => {
    const { table, row } = toRow(detailed)
    expect(table).toBe('touches')
    expect(Object.keys(row)).toEqual(COLUMNS.touches.split(','))
    expect(recordFromRow(table, row)).toEqual(detailed)
    expect(partRow(detailed, 'detail')).toEqual({
      player_id: 'p7', action: 'receive', serve_type: null, speed: null, height: null, grade: 'A', toss: null,
    })
  })
})

describe('2台で同じ1件に入れる', () => {
  it('レシーブ係の結果のあとにサーブ係が速さを足しても、どちらも残る', async () => {
    const server = createServer()
    const serve = await device(server)
    const receive = await device(server)
    await serve.repo.save(waitingServe)
    expect(receive.reception()).toEqual(waitingServe)

    await receive.repo.save(received, 'receive')
    // サーブ係の手元の版（結果がまだ in）から保存しても、結果は消えない
    await serve.repo.save({ ...waitingServe, oppServeSpeed: 'fast' }, 'ball')
    const both = { ...received, oppServeSpeed: 'fast' }
    expect(server.get('r1')).toEqual(both)
    expect(serve.reception()).toEqual(both)
    expect(receive.reception()).toEqual(both)
  })

  it('相手のスパイクも同じ：コースと拾った結果がどちらも残る', async () => {
    const server = createServer()
    const spike = await device(server)
    const receive = await device(server)
    await spike.repo.save(waitingSpike)
    await spike.repo.save({ ...waitingSpike, speed: 'slow' }, 'ball')
    await receive.repo.save({ ...waitingSpike, diggerId: 'p7', result: 'A' }, 'receive')
    expect(server.get('a1')).toEqual({ ...waitingSpike, speed: 'slow', diggerId: 'p7', result: 'A' })
  })

  it('レシーブ待ちを送り直しても（届いたのに返事が来なかった・アプリを開き直した）、結果は in に戻らない', async () => {
    const server = createServer()
    const first = await device(server)
    await first.repo.save(waitingServe)
    await first.repo.save(received, 'receive')
    const again = await device(server, [{ type: 'save', rec: waitingServe }])
    await again.repo.retry()
    expect(server.get('r1')).toEqual(received)
    expect(again.reception()).toEqual(received)
  })

  it('電波がないあいだに直した項目は、ほかの係の項目を受け取っても残る', async () => {
    const server = createServer()
    const serve = await device(server)
    const receive = await device(server)
    await serve.repo.save(waitingServe)
    serve.net.online = false
    await serve.repo.save({ ...waitingServe, oppServeFromX: 0.2 }, 'ball')
    await receive.repo.save(received, 'receive')
    const both = { ...received, oppServeFromX: 0.2 }
    expect(serve.reception()).toEqual(both)
    serve.net.online = true
    await serve.repo.retry()
    expect(server.get('r1')).toEqual(both)
  })

  it('作った1本をまだ送れていないうちに足した項目も、まとめて送る', async () => {
    const server = createServer()
    const d = await device(server)
    d.net.online = false
    await d.repo.save(waitingServe)
    await d.repo.save({ ...waitingServe, oppServeSpeed: 'fast' }, 'ball')
    await d.repo.save({ ...received, oppServeSpeed: 'fast' }, 'receive')
    d.net.online = true
    await d.repo.retry()
    expect(server.get('r1')).toEqual({ ...received, oppServeSpeed: 'fast' })
  })

  it('ほかの端末で消した記録は、係の項目を足しても戻らない', async () => {
    const server = createServer()
    const serve = await device(server)
    const receive = await device(server)
    await serve.repo.save(waitingServe)
    await serve.repo.remove('r1')
    await tick()
    await receive.repo.save(received, 'receive')
    expect(server.get('r1')).toBeNull()
    expect(receive.reception()).toBeUndefined()
  })
})

describe('フェイクも同じ規則', () => {
  it('係の項目だけを書き換える', async () => {
    const repo = createFakeRecordRepository({ m1: ['s1'] })
    await repo.save(waitingServe)
    await repo.save(received, 'receive')
    await repo.save({ ...waitingServe, oppServeSpeed: 'fast' }, 'ball')
    expect((await repo.listBySet('s1')).receptions).toEqual([{ ...received, oppServeSpeed: 'fast' }])
  })
})

describe('mergeSave・partRow', () => {
  it('part のない保存は、今までどおり全体を置き換える', () => {
    expect(mergeSave(received, { ...received, result: 'D', oppServerId: null })).toMatchObject({
      result: 'D',
      oppServerId: null,
    })
  })

  it('2つの係の列を合わせると、作ったときのまま変えない列を除く全部になる（列の足し忘れを見つける）', () => {
    const fixed = ['client_id', 'set_id', 'recorded_at']
    const cols = (rec: AnyRecord) =>
      (['ball', 'receive'] as RecordPart[]).flatMap((p) => Object.keys(partRow(rec, p))).sort()
    const all = (table: 'receptions' | 'opp_attacks') =>
      COLUMNS[table].split(',').filter((c) => !fixed.includes(c)).sort()
    expect(cols(received)).toEqual(all('receptions'))
    expect(cols(waitingSpike)).toEqual(all('opp_attacks'))
  })
})

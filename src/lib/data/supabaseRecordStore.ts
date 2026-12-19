// 記録を Supabase のテーブルに送る RemoteRecordStore と、アプリで使う RecordRepository。
// 別のチームの記録は RLS で読めず、書けない（supabase/migrations）。
import type { SupabaseClient } from '@supabase/supabase-js'
import type { RecordRepository, SetRecords } from '../../contracts/index.ts'
import { createRecordRepository, type RemoteRecordStore } from './recordRepository.ts'
import {
  COLUMNS,
  TABLES,
  attackFromRow,
  oppAttackFromRow,
  partRow,
  pointFromRow,
  receptionFromRow,
  recordFromRow,
  serveFromRow,
  toRow,
  touchFromRow,
  type AttackRow,
  type OppAttackRow,
  type PointRow,
  type ReceptionRow,
  type RecordRow,
  type RecordTable,
  type ServeRow,
  type TouchRow,
} from './recordRows.ts'
import { hasDetail, ownPartOf } from './recordParts.ts'
import { getSupabase } from './supabaseClient.ts'
import { startAutoRetry } from './autoRetry.ts'
import { createIndexedDbPendingStore } from './pendingStore.ts'
import { createRoleChannels } from './roles.ts'

const ALL_TABLES = Object.values(TABLES)

/** Supabase は失敗しても reject せず error を返すので、reject に直す */
function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  if (res.data === null) throw new Error('データが返りませんでした')
  return res.data
}

/** getClient は最初に使うときに呼ぶ */
export function createSupabaseRecordStore(getClient: () => SupabaseClient): RemoteRecordStore {
  const select = async <R>(table: RecordTable, setId: string): Promise<R[]> =>
    check(
      await getClient()
        .from(table)
        .select(COLUMNS[table])
        .eq('set_id', setId)
        .order('recorded_at')
        .returns<R[]>(),
    )

  return {
    async upsert(rec, part) {
      const { table, row } = toRow(rec)
      // 型のないクライアントでは、テーブルの和集合から行の型を1つに決められないので、ただのオブジェクトとして渡す
      const values: Record<string, unknown> = { ...row }
      const ownPart = ownPartOf(rec)
      if (!part) {
        // レシーブ待ちと矢印は、もう行があれば上書きしない（ほかの係が足した結果・詳細を消さない）
        const { error } = await getClient()
          .from(table)
          .upsert(values, { onConflict: 'client_id', ignoreDuplicates: ownPart !== null })
        if (error) throw new Error(error.message)
        if (ownPart === null || (rec.kind === 'touch' && !hasDetail(rec))) return
      }
      const own = partRow(rec, part ?? ownPart ?? 'ball')
      const { error } = await getClient().from(table).update(own).eq('client_id', rec.clientId)
      if (error) throw new Error(error.message)
    },
    async remove(clientId) {
      // どのテーブルの記録かは clientId からは分からないので、全部のテーブルから消す（ないものは何もしない）
      const results = await Promise.all(
        ALL_TABLES.map((t) => getClient().from(t).delete().eq('client_id', clientId)),
      )
      for (const { error } of results) if (error) throw new Error(error.message)
    },
    async listBySet(setId): Promise<SetRecords> {
      const [serves, receptions, attacks, oppAttacks, touches, points] = await Promise.all([
        select<ServeRow>(TABLES.serve, setId),
        select<ReceptionRow>(TABLES.reception, setId),
        select<AttackRow>(TABLES.attack, setId),
        select<OppAttackRow>(TABLES.oppAttack, setId),
        select<TouchRow>(TABLES.touch, setId),
        select<PointRow>(TABLES.point, setId),
      ])
      return {
        setId,
        serves: serves.map(serveFromRow),
        receptions: receptions.map(receptionFromRow),
        attacks: attacks.map(attackFromRow),
        oppAttacks: oppAttacks.map(oppAttackFromRow),
        touches: touches.map(touchFromRow),
        points: points.map(pointFromRow),
      }
    },
    watch(matchId, setIds, { onRecord, onReload }) {
      const client = getClient()
      const channel = client.channel(`records:${matchId}:${crypto.randomUUID()}`)
      // in の絞り込みは 100 件まで。1試合は5セットまでなので足りる
      const filter = `set_id=in.(${setIds.join(',')})`
      for (const table of ALL_TABLES) {
        if (setIds.length > 0) {
          for (const event of ['INSERT', 'UPDATE'] as const) {
            channel.on('postgres_changes', { event, schema: 'public', table, filter }, (payload) =>
              onRecord(recordFromRow(table, payload.new as RecordRow)),
            )
          }
        }
        // 消したときは RLS により id しか届かず（client_id が分からない）、絞り込みもできないので読み直す
        channel.on('postgres_changes', { event: 'DELETE', schema: 'public', table }, onReload)
      }
      // ほかの端末で次のセットを作った
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sets', filter: `match_id=eq.${matchId}` },
        onReload,
      )
      // 電波が切れてつなぎ直したら、そのあいだの変更を取りこぼしているので読み直す
      let joined = false
      channel.subscribe((status) => {
        if (status !== 'SUBSCRIBED') return
        if (joined) onReload()
        joined = true
      })
      return () => {
        void client.removeChannel(channel)
      }
    },
    async listSetIds(matchId) {
      const rows = check(
        await getClient()
          .from('sets')
          .select('id')
          .eq('match_id', matchId)
          .order('set_no')
          .returns<{ id: string }[]>(),
      )
      return rows.map((r) => r.id)
    },
  }
}

/**
 * アプリで使う RecordRepository。画面はフェイクの代わりにこれを使う。
 * 送信待ちは IndexedDB に残し、未送信があるあいだは自動で送り直す（T-15）
 */
export const recordRepository: RecordRepository = {
  ...createRecordRepository(createSupabaseRecordStore(getSupabase), createIndexedDbPendingStore()),
  // 同時記録の担当を知らせ合う（F-14、T-42。Realtime の Presence）
  joinRoles: createRoleChannels(getSupabase),
}
startAutoRetry(recordRepository)

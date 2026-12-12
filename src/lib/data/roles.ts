// 同時記録の担当を知らせ合う（F-14、T-42）。Supabase Realtime の Presence を使う。
// Presence は同じ名前のチャンネルにいる端末を知らせる。端末ごとの key に、知らせた担当（{ role }）がつく。
// supabase-js は同じ名前のチャンネルを使い回し、外すのは非同期なので、チャンネルは試合ごとに1つ作って開いたままにし、
// 画面を閉じたら担当を取り下げる（untrack）だけにする。
import type { SupabaseClient } from '@supabase/supabase-js'
import type { RoleChannel } from '../../contracts/index.ts'

/** Presence の状態（key → その端末が知らせた中身。同じ端末がつなぎ直すと複数入ることがある） */
export type PresenceState = Readonly<Record<string, readonly { role?: unknown }[]>>

/** 自分の端末（myKey）を除いた担当。1つの端末からは最後に知らせた担当を1つだけ数える */
export function othersOf(state: PresenceState, myKey: string): string[] {
  const out: string[] = []
  for (const [key, metas] of Object.entries(state)) {
    if (key === myKey) continue
    const role = metas.at(-1)?.role
    if (typeof role === 'string') out.push(role)
  }
  return out
}

interface Entry {
  key: string
  channel: ReturnType<SupabaseClient['channel']>
  subscribed: boolean
  /** いま知らせている担当。null は取り下げている */
  role: string | null
  listeners: Set<(others: readonly string[]) => void>
}

/** getClient は最初に使うときに呼ぶ */
export function createRoleChannels(getClient: () => SupabaseClient) {
  const entries = new Map<string, Entry>()

  const others = (e: Entry) => othersOf(e.channel.presenceState<{ role?: unknown }>(), e.key)

  const sync = (e: Entry) => {
    if (!e.subscribed) return
    if (e.role === null) void e.channel.untrack()
    else void e.channel.track({ role: e.role })
  }

  const entryOf = (matchId: string): Entry => {
    const found = entries.get(matchId)
    if (found) return found
    // crypto.randomUUID は https か localhost でしか使えない（LAN の http で開いても落ちないように）
    const key =
      typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
    const channel = getClient().channel(`roles:${matchId}`, { config: { presence: { key } } })
    const e: Entry = { key, channel, subscribed: false, role: null, listeners: new Set() }
    channel.on('presence', { event: 'sync' }, () => {
      const list = others(e)
      for (const fn of e.listeners) fn(list)
    })
    channel.subscribe((status) => {
      if (status !== 'SUBSCRIBED') return
      // つなぎ直したときも、今の担当を知らせ直す（まだ知らせていなければ何もしない）
      e.subscribed = true
      if (e.role !== null) sync(e)
    })
    entries.set(matchId, e)
    return e
  }

  return function joinRoles(matchId: string, onChange: (others: readonly string[]) => void): RoleChannel {
    const e = entryOf(matchId)
    e.listeners.add(onChange)
    if (e.subscribed) onChange(others(e))
    let left = false
    return {
      announce(role) {
        if (left) return
        e.role = role
        sync(e)
      },
      leave() {
        if (left) return
        left = true
        e.listeners.delete(onChange)
        if (e.listeners.size === 0) {
          e.role = null
          sync(e)
        }
      },
    }
  }
}

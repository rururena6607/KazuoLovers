import { describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createRoleChannels, othersOf } from './roles.ts'

describe('othersOf', () => {
  it('自分の端末を除き、ほかの端末の担当を返す', () => {
    expect(othersOf({ me: [{ role: 'serve' }], a: [{ role: 'serve' }], b: [{ role: 'rally' }] }, 'me')).toEqual([
      'serve',
      'rally',
    ])
  })

  it('1つの端末は最後に知らせた担当だけ。担当のないものは数えない', () => {
    expect(othersOf({ a: [{ role: 'serve' }, { role: 'reception' }], b: [{}], c: [] }, 'me')).toEqual(['reception'])
  })
})

/** Presence の偽物。track・untrack を覚え、sync を手で起こす */
function fakeClient() {
  const calls: string[] = []
  let onSync: () => void = () => {}
  let onStatus: (s: string) => void = () => {}
  let state: Record<string, { role?: unknown }[]> = {}
  let created = 0
  const channel = {
    on(_type: string, _filter: unknown, cb: () => void) {
      onSync = cb
      return channel
    },
    subscribe(cb: (s: string) => void) {
      onStatus = cb
      return channel
    },
    presenceState: () => state,
    track: (p: { role: string }) => {
      calls.push(`track:${p.role}`)
      return Promise.resolve('ok')
    },
    untrack: () => {
      calls.push('untrack')
      return Promise.resolve('ok')
    },
  }
  const client = {
    channel: () => {
      created += 1
      return channel
    },
  } as unknown as SupabaseClient
  return {
    client,
    calls,
    created: () => created,
    connect: () => onStatus('SUBSCRIBED'),
    setState: (s: typeof state) => {
      state = s
      onSync()
    },
  }
}

describe('createRoleChannels', () => {
  it('つながるまで待ってから担当を知らせ、変えたら知らせ直す', () => {
    const f = fakeClient()
    const join = createRoleChannels(() => f.client)
    const ch = join('m1', () => {})
    ch.announce('serve')
    expect(f.calls).toEqual([])
    f.connect()
    ch.announce('rally')
    expect(f.calls).toEqual(['track:serve', 'track:rally'])
  })

  it('ほかの端末の担当を受け取る', () => {
    const f = fakeClient()
    const seen: (readonly string[])[] = []
    createRoleChannels(() => f.client)('m1', (o) => seen.push(o))
    f.connect()
    f.setState({ x: [{ role: 'serve' }] })
    expect(seen).toEqual([['serve']])
  })

  it('同じ試合はチャンネルを使い回し、最後の画面が閉じたら担当を取り下げる', () => {
    const f = fakeClient()
    const join = createRoleChannels(() => f.client)
    const a = join('m1', () => {})
    const b = join('m1', () => {})
    expect(f.created()).toBe(1)
    f.connect()
    a.announce('serve')
    a.leave()
    expect(f.calls).toEqual(['track:serve'])
    b.leave()
    expect(f.calls).toEqual(['track:serve', 'untrack'])
    // 閉じたあとの announce は無視する
    a.announce('rally')
    expect(f.calls).toEqual(['track:serve', 'untrack'])
  })
})

import { afterEach, describe, expect, it } from 'vitest'
import { renderToString } from 'react-dom/server'
import type { MatchContext } from '../../contracts/index.ts'
import { createDemoBackend } from '../../app/backend.ts'
import { DEMO_MATCH, DEMO_PLAYERS, DEMO_SETS } from './demo.ts'
import RecordScreen from './RecordScreen.tsx'
import { saveRole, type RecordRole } from './role.ts'

// 同時記録の担当（F-14）：係の端末は自分の入力欄だけを出し、自分の番でなければ案内を出す。
// 記録のない第1セットは自チームのサーブから始まる（ラリー中ではない）

const ctx: MatchContext = {
  match: DEMO_MATCH,
  opponent: null,
  sets: [DEMO_SETS[0]],
  players: [...DEMO_PLAYERS],
  opponentPlayers: [],
}

const data = new Map<string, string>()
const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) }

const render = (role: RecordRole) => {
  saveRole(role, storage)
  const original = globalThis.localStorage
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true })
  try {
    const { repo } = createDemoBackend()
    return renderToString(<RecordScreen repo={repo} ctx={ctx} onNextSet={() => Promise.resolve()} />)
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  }
}

/** 自分の番でないときの案内を出しているか（案内は番のときは描かない） */
const visibleWaiting = (html: string) => html.includes('class="role-waiting"')

afterEach(() => data.clear())

/** 得点のボタンが押せないか */
const scoreLocked = (html: string) => (html.match(/class="score" disabled=""/g) ?? []).length

describe('RecordScreen（得点の ＋1・−1）', () => {
  it('すべて・スパイク係は押せる', () => {
    expect(scoreLocked(render('all'))).toBe(0)
    expect(scoreLocked(render('rally'))).toBe(0)
  })

  it('サーブ係・レシーブ係は見るだけ（2台で押して2点にならないように）', () => {
    expect(scoreLocked(render('serve'))).toBe(2)
    expect(scoreLocked(render('reception'))).toBe(2)
  })
})

describe('RecordScreen（同時記録の担当）', () => {
  it('すべて：案内は出さない', () => {
    const html = render('all')
    expect(html).toContain('<option value="all" selected="">すべて</option>')
    expect(visibleWaiting(html)).toBe(false)
  })

  it('サーブ係：自チームのサーブなので入力欄を出し、案内は出さない', () => {
    expect(visibleWaiting(render('serve'))).toBe(false)
  })

  it('レシーブ係：自チームのサーブなので「サーブ係が記録します」と案内する', () => {
    expect(render('reception')).toContain('サーブ係が記録します')
  })

  it('スパイク係：ラリー前なので「ラリーが始まると入力欄が出ます」と案内する', () => {
    expect(render('rally')).toContain('ラリーが始まると入力欄が出ます')
  })
})

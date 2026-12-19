import { afterEach, describe, expect, it } from 'vitest'
import { renderToString } from 'react-dom/server'
import type { MatchContext } from '../../contracts/index.ts'
import { createDemoBackend } from '../../app/backend.ts'
import { DEMO_MATCH, DEMO_PLAYERS, DEMO_SETS } from './demo.ts'
import RecordScreen from './RecordScreen.tsx'
import { saveCourtSides } from './courtSide.ts'
import { saveRole, type RecordRole } from './role.ts'

// 同時記録の担当（F-14・F-28）：担当ごとの画面が出る

const ctx: MatchContext = {
  match: DEMO_MATCH,
  opponent: null,
  sets: [DEMO_SETS[0]],
  players: [...DEMO_PLAYERS],
  opponentPlayers: [],
}

const data = new Map<string, string>()
const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) }

const render = (role: RecordRole, sideChosen = true) => {
  saveRole(role, storage)
  if (sideChosen) saveCourtSides(DEMO_MATCH.id, { 1: 'left' }, storage)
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

afterEach(() => data.clear())

/** 得点のボタンが押せないか */
const scoreLocked = (html: string) => (html.match(/class="score" disabled=""/g) ?? []).length

describe('RecordScreen（担当ごとの画面）', () => {
  it('すべて：今までの入力欄。得点を押せる', () => {
    const html = render('all')
    expect(html).toContain('<option value="all" selected="">すべて</option>')
    expect(html).toContain('role="group" aria-label="サーブ権"')
    expect(html).not.toContain('ラリー終了')
    expect(scoreLocked(html)).toBe(0)
  })

  it('矢印担当：コート図とラリー終了のボタン。得点を押せる', () => {
    const html = render('arrow')
    expect(html).toContain('サーブを打った位置をタップ')
    expect(html).toContain('ラリー終了')
    expect(html).not.toContain('role="group" aria-label="サーブ権"')
    expect(scoreLocked(html)).toBe(0)
  })

  it('詳細担当：矢印がまだなければ案内。得点は見るだけ', () => {
    const html = render('detail')
    expect(html).toContain('矢印を待っています')
    expect(scoreLocked(html)).toBe(2)
  })

  it('コートの左右をまだ選んでいなければ、先に聞く（すべてでは聞かない）', () => {
    expect(render('arrow', false)).toContain('自チームのコートは、どちら側ですか')
    data.clear()
    expect(render('all', false)).not.toContain('どちら側ですか')
  })
})

import { describe, expect, it } from 'vitest'
import { loadRole, panelOf, saveRole, type PanelState } from './role.ts'

const base: PanelState = {
  role: 'all',
  showList: false,
  rally: false,
  rallyTab: null,
  turn: 'us',
  shown: 'us',
}

describe('panelOf', () => {
  it('すべて：今までどおり（ラリー中はタブ、それ以外はサーブ権の側）', () => {
    expect(panelOf(base)).toBe('serve')
    expect(panelOf({ ...base, shown: 'opp' })).toBe('reception')
    expect(panelOf({ ...base, rally: true, rallyTab: 'attack' })).toBe('attack')
    expect(panelOf({ ...base, rally: true, rallyTab: 'dig' })).toBe('dig')
    // 付け足しのタブや閉じたときは、サーブ・レシーブの欄
    expect(panelOf({ ...base, rally: true, rallyTab: 'serve', shown: 'opp' })).toBe('reception')
    expect(panelOf({ ...base, rally: true, rallyTab: null })).toBe('serve')
  })

  it('一覧を開いているときは、どの担当でも一覧', () => {
    for (const role of ['all', 'serve', 'reception', 'rally'] as const) {
      expect(panelOf({ ...base, role, showList: true })).toBe('list')
    }
  })

  it('サーブ係：自チームのサーブのときだけ。ラリー中も次のサーブのために出す', () => {
    const s = { ...base, role: 'serve' as const }
    expect(panelOf(s)).toBe('serve')
    expect(panelOf({ ...s, rally: true, rallyTab: 'dig', turn: 'opp' })).toBe('serve')
    expect(panelOf({ ...s, shown: 'opp' })).toBe('none')
  })

  it('レシーブ係：相手のサーブのときだけ', () => {
    const s = { ...base, role: 'reception' as const }
    expect(panelOf(s)).toBe('none')
    expect(panelOf({ ...s, shown: 'opp' })).toBe('reception')
    expect(panelOf({ ...s, shown: 'opp', rally: true, rallyTab: 'attack' })).toBe('reception')
  })

  it('スパイク係：ラリー中だけ、攻撃している側の欄', () => {
    const s = { ...base, role: 'rally' as const }
    expect(panelOf(s)).toBe('none')
    expect(panelOf({ ...s, rally: true, turn: 'us', rallyTab: null })).toBe('attack')
    expect(panelOf({ ...s, rally: true, turn: 'opp', rallyTab: null })).toBe('dig')
    // タブで選び直したらそちら
    expect(panelOf({ ...s, rally: true, turn: 'us', rallyTab: 'dig' })).toBe('dig')
    // 付け足しのタブは係の端末にはないので、攻撃している側に戻す
    expect(panelOf({ ...s, rally: true, turn: 'opp', rallyTab: 'serve' })).toBe('dig')
  })
})

describe('loadRole・saveRole', () => {
  it('覚えた担当を読む', () => {
    const data = new Map<string, string>()
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) }
    expect(loadRole(storage)).toBe('all')
    saveRole('rally', storage)
    expect(loadRole(storage)).toBe('rally')
  })

  it('知らない値や、読めないときは「すべて」', () => {
    expect(loadRole({ getItem: () => 'coach' })).toBe('all')
    expect(
      loadRole({
        getItem: () => {
          throw new Error('blocked')
        },
      }),
    ).toBe('all')
    expect(() =>
      saveRole('serve', {
        setItem: () => {
          throw new Error('blocked')
        },
      }),
    ).not.toThrow()
  })
})

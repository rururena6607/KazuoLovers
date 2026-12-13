import { describe, expect, it } from 'vitest'
import { canEditScore, conflictText, loadRole, saveRole, visiblePanel, type PanelState } from './role.ts'

const base: PanelState = {
  role: 'all',
  showList: false,
  rally: false,
  rallyTab: null,
  turn: 'us',
  shown: 'us',
}

describe('visiblePanel', () => {
  it('すべて：今までどおり（ラリー中はタブ、それ以外はサーブ権の側）', () => {
    expect(visiblePanel(base)).toBe('serve')
    expect(visiblePanel({ ...base, shown: 'opp' })).toBe('reception')
    expect(visiblePanel({ ...base, rally: true, rallyTab: 'attack' })).toBe('attack')
    expect(visiblePanel({ ...base, rally: true, rallyTab: 'dig' })).toBe('dig')
    // 付け足しのタブや閉じたときは、サーブ・レシーブの欄
    expect(visiblePanel({ ...base, rally: true, rallyTab: 'serve', shown: 'opp' })).toBe('reception')
    expect(visiblePanel({ ...base, rally: true, rallyTab: null })).toBe('serve')
  })

  it('一覧を開いているときは、どの担当でも一覧', () => {
    for (const role of ['all', 'serve', 'reception', 'rally'] as const) {
      expect(visiblePanel({ ...base, role, showList: true })).toBe('list')
    }
  })

  it('サーブ係：自チームのサーブのときだけ。ラリー中も次のサーブのために出す', () => {
    const s = { ...base, role: 'serve' as const }
    expect(visiblePanel(s)).toBe('serve')
    expect(visiblePanel({ ...s, rally: true, rallyTab: 'dig', turn: 'opp' })).toBe('serve')
    expect(visiblePanel({ ...s, shown: 'opp' })).toBe('none')
  })

  it('レシーブ係：相手のサーブのときだけ', () => {
    const s = { ...base, role: 'reception' as const }
    expect(visiblePanel(s)).toBe('none')
    expect(visiblePanel({ ...s, shown: 'opp' })).toBe('reception')
    expect(visiblePanel({ ...s, shown: 'opp', rally: true, rallyTab: 'attack' })).toBe('reception')
  })

  it('スパイク係：ラリー中だけ、攻撃している側の欄', () => {
    const s = { ...base, role: 'rally' as const }
    expect(visiblePanel(s)).toBe('none')
    expect(visiblePanel({ ...s, rally: true, turn: 'us', rallyTab: null })).toBe('attack')
    expect(visiblePanel({ ...s, rally: true, turn: 'opp', rallyTab: null })).toBe('dig')
    // タブで選び直したらそちら
    expect(visiblePanel({ ...s, rally: true, turn: 'us', rallyTab: 'dig' })).toBe('dig')
    // 付け足しのタブは係の端末にはないので、攻撃している側に戻す
    expect(visiblePanel({ ...s, rally: true, turn: 'opp', rallyTab: 'serve' })).toBe('dig')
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

describe('canEditScore', () => {
  it('＋1・−1 は「すべて」とスパイク係だけ（2台で押して2点にならないように）', () => {
    expect(canEditScore('all')).toBe(true)
    expect(canEditScore('rally')).toBe(true)
    expect(canEditScore('serve')).toBe(false)
    expect(canEditScore('reception')).toBe(false)
  })
})

describe('conflictText（二重記録の注意）', () => {
  it('ほかの端末がなければ注意しない', () => {
    expect(conflictText('all', [])).toBeNull()
    expect(conflictText('serve', [])).toBeNull()
  })

  it('係がそろっていれば注意しない', () => {
    expect(conflictText('serve', ['reception', 'rally'])).toBeNull()
  })

  it('同じ担当の端末がほかにもあれば注意する', () => {
    expect(conflictText('serve', ['serve', 'rally'])).toContain('「サーブ係」の端末がほかにもあります')
  })

  it('「すべて」とほかの端末が並んだら注意する', () => {
    expect(conflictText('all', ['rally', 'rally'])).toContain('（スパイク係）')
    expect(conflictText('reception', ['all'])).toContain('「すべて」の端末があります')
  })
})

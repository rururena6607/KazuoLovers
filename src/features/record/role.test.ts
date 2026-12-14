import { describe, expect, it } from 'vitest'
import {
  canEditScore,
  conflictText,
  earlyPanelOf,
  loadRole,
  saveRole,
  visiblePanel,
  waitingText,
  type PanelState,
} from './role.ts'

const base: PanelState = {
  role: 'all',
  showList: false,
  rally: false,
  rallyTab: null,
  turn: 'us',
  shown: 'us',
  waiting: null,
  tabChosen: false,
  early: false,
  attaching: false,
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

  it('サーブ係：サーブ権の側のサーブ欄（自チームと相手）。ラリー中も次のサーブのために出す', () => {
    const s = { ...base, role: 'serve' as const }
    expect(visiblePanel(s)).toBe('serve')
    expect(visiblePanel({ ...s, rally: true, rallyTab: 'dig', turn: 'opp' })).toBe('serve')
    expect(visiblePanel({ ...s, shown: 'opp' })).toBe('oppServe')
  })

  it('レシーブ係：前の係の「入った」のあとに、サーブかスパイクの結果の欄が出る', () => {
    const s = { ...base, role: 'reception' as const }
    expect(visiblePanel(s)).toBe('none')
    expect(visiblePanel({ ...s, shown: 'opp' })).toBe('none')
    expect(visiblePanel({ ...s, shown: 'opp', rally: true, waiting: 'reception' })).toBe('reception')
    expect(visiblePanel({ ...s, rally: true, waiting: 'opp_attack' })).toBe('digResult')
  })

  it('レシーブ係：「先に記録する」を押したら、受ける番の欄を待たずに出す', () => {
    const s = { ...base, role: 'reception' as const, early: true }
    expect(visiblePanel({ ...s, shown: 'opp' })).toBe('reception')
    expect(visiblePanel({ ...s, rally: true, turn: 'opp' })).toBe('digResult')
    // 受ける番でなければ出せない（自チームのサーブの前、自チームの攻撃中）
    expect(earlyPanelOf(s)).toBeNull()
    expect(earlyPanelOf({ ...s, rally: true, turn: 'us', shown: 'opp' })).toBeNull()
    expect(visiblePanel(s)).toBe('none')
  })

  it('スパイク係：サーブの結果を待つあいだは案内、スパイクの結果を待つあいだはコースの欄のまま', () => {
    const s = { ...base, role: 'rally' as const, rally: true, rallyTab: 'attack' as const }
    expect(visiblePanel({ ...s, waiting: 'reception' })).toBe('none')
    expect(visiblePanel({ ...s, waiting: 'opp_attack' })).toBe('dig')
    // レシーブ係が遅れたら、タブを押してアタックを先に記録できる
    expect(visiblePanel({ ...s, waiting: 'opp_attack', tabChosen: true })).toBe('attack')
    // 先に記録された1本にコースを足すとき（得点が入ってラリーが終わったあとも）
    expect(visiblePanel({ ...s, rally: false, attaching: true })).toBe('dig')
  })

  it('すべて：ほかの端末が作ったレシーブ待ちがあれば、結果の欄を出す', () => {
    const s = { ...base, rally: true, rallyTab: 'attack' as const }
    expect(visiblePanel({ ...s, waiting: 'reception' })).toBe('reception')
    expect(visiblePanel({ ...s, waiting: 'opp_attack' })).toBe('digResult')
    expect(visiblePanel({ ...s, waiting: 'opp_attack', tabChosen: true })).toBe('attack')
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

describe('waitingText', () => {
  it('だれの入力を待っているかを出す', () => {
    expect(waitingText('reception', { ...base, shown: 'opp' })).toContain('サーブ係が「入った」を押すと')
    expect(waitingText('reception', { ...base, rally: true, turn: 'opp' })).toContain('スパイク係が「入った」を押すと')
    expect(waitingText('rally', { ...base, rally: true, waiting: 'reception' })).toContain('レシーブ係の結果を待っています')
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

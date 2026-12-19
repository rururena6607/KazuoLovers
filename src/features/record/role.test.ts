import { describe, expect, it } from 'vitest'
import { canEditScore, conflictText, loadRole, saveRole } from './role.ts'

describe('loadRole・saveRole', () => {
  it('覚えた担当を読む', () => {
    const data = new Map<string, string>()
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) }
    expect(loadRole(storage)).toBe('all')
    saveRole('arrow', storage)
    expect(loadRole(storage)).toBe('arrow')
  })

  it('知らない値・なくなった担当・読めないときは「すべて」', () => {
    expect(loadRole({ getItem: () => 'serve' })).toBe('all')
    expect(loadRole({ getItem: () => 'coach' })).toBe('all')
    expect(
      loadRole({
        getItem: () => {
          throw new Error('blocked')
        },
      }),
    ).toBe('all')
    expect(() =>
      saveRole('detail', {
        setItem: () => {
          throw new Error('blocked')
        },
      }),
    ).not.toThrow()
  })
})

describe('canEditScore', () => {
  it('＋1・−1 は「すべて」と矢印担当だけ（2台で押して2点にならないように）', () => {
    expect(canEditScore('all')).toBe(true)
    expect(canEditScore('arrow')).toBe(true)
    expect(canEditScore('detail')).toBe(false)
  })
})

describe('conflictText（二重記録の注意）', () => {
  it('ほかの端末がない・担当が分かれているなら注意しない', () => {
    expect(conflictText('all', [])).toBeNull()
    expect(conflictText('arrow', ['detail'])).toBeNull()
    expect(conflictText('detail', ['arrow'])).toBeNull()
  })

  it('同じ担当の端末がほかにもあれば注意する', () => {
    expect(conflictText('arrow', ['arrow', 'detail'])).toContain('「矢印担当」の端末がほかにもあります')
  })

  it('「すべて」とほかの端末が並んだら注意する', () => {
    expect(conflictText('all', ['detail', 'detail'])).toContain('（詳細担当）')
    expect(conflictText('arrow', ['all'])).toContain('「すべて」の端末があります')
  })
})

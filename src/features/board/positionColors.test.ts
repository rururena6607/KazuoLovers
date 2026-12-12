import { describe, expect, it } from 'vitest'
import type { Player } from '../../contracts/index.ts'
import { positionRoleMap, positionRoleOf } from './positionColors.ts'

const player = (id: string, position: string | null): Player => ({
  id,
  teamId: 't',
  number: 1,
  name: id,
  position,
  serveType: 'float',
  active: true,
})

describe('positionRoleOf', () => {
  it('英語の略を読み取る', () => {
    expect(positionRoleOf('S')).toBe('setter')
    expect(positionRoleOf('LI')).toBe('libero')
    expect(positionRoleOf('MB')).toBe('middle')
    expect(positionRoleOf('OH')).toBe('ace')
    expect(positionRoleOf('WS')).toBe('ace')
    expect(positionRoleOf('OP')).toBe('right')
  })

  it('カタカナを読み取る', () => {
    expect(positionRoleOf('セッター')).toBe('setter')
    expect(positionRoleOf('リベロ')).toBe('libero')
    expect(positionRoleOf('センター')).toBe('middle')
    expect(positionRoleOf('ミドル')).toBe('middle')
    expect(positionRoleOf('エース')).toBe('ace')
    expect(positionRoleOf('レフト')).toBe('ace')
    expect(positionRoleOf('アウトサイド')).toBe('ace')
    expect(positionRoleOf('ライト')).toBe('right')
    expect(positionRoleOf('オポジット')).toBe('right')
  })

  it('小文字・空白・「・」があっても読み取る', () => {
    expect(positionRoleOf(' mb ')).toBe('middle')
    expect(positionRoleOf('ミドル・ブロッカー')).toBe('middle')
    expect(positionRoleOf('op')).toBe('right')
  })

  it('空や読み取れない書き方は null（今までの色）', () => {
    expect(positionRoleOf(null)).toBeNull()
    expect(positionRoleOf('')).toBeNull()
    expect(positionRoleOf('控え')).toBeNull()
  })

  it('部によって意味が違う1文字の略は読まない（L＝レフト、C＝キャプテンなど）', () => {
    for (const s of ['L', 'C', 'M', 'R', 'W']) expect(positionRoleOf(s)).toBeNull()
  })
})

describe('positionRoleMap', () => {
  it('読み取れた選手だけを入れる', () => {
    const map = positionRoleMap([player('a', 'S'), player('b', null), player('c', 'リベロ')])
    expect([...map]).toEqual([
      ['a', 'setter'],
      ['c', 'libero'],
    ])
  })
})

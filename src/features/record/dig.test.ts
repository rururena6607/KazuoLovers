import { describe, expect, it } from 'vitest'
import {
  DIG_RESULTS,
  attachToDig,
  buildDig,
  completeDig,
  digDraftOf,
  digGradeOf,
  digResultsOf,
  emptyDigDraft,
  withDigArrowTap,
} from './dig.ts'

const ids = { clientId: 'd1', setId: 's1', recordedAt: '2026-11-05T10:00:00.000Z' }

describe('buildDig（F-25）', () => {
  it('結果だけで作れる（ほかは任意で null）', () => {
    expect(buildDig(emptyDigDraft(), 'killed', ids)).toEqual({
      kind: 'opp_attack',
      clientId: 'd1',
      setId: 's1',
      hitterId: null,
      diggerId: null,
      fromX: null,
      fromY: null,
      toX: null,
      toY: null,
      speed: null,
      result: 'killed',
      recordedAt: ids.recordedAt,
    })
  })
  it('打った相手・拾った選手・矢印・速さを残す', () => {
    const draft = {
      hitterId: 'o4',
      diggerId: 'p7',
      from: { x: 0.1, y: 0.2 },
      to: { x: 0.6, y: 0.7 },
      speed: 'fast' as const,
    }
    expect(buildDig(draft, 'B', ids)).toMatchObject({
      hitterId: 'o4',
      diggerId: 'p7',
      fromX: 0.1,
      fromY: 0.2,
      toX: 0.6,
      toY: 0.7,
      speed: 'fast',
      result: 'B',
    })
  })
})

describe('withDigArrowTap', () => {
  it('相手コートは打った位置、自コートは落ちた位置・拾った位置', () => {
    const a = withDigArrowTap(emptyDigDraft(), 'opponent', { x: 0.3, y: 0.4 })
    const b = withDigArrowTap(a, 'own', { x: 0.8, y: 0.9 })
    expect(b).toMatchObject({ from: { x: 0.3, y: 0.4 }, to: { x: 0.8, y: 0.9 } })
  })
})

describe('ブロック（F-25）', () => {
  it('ブロックした選手と打った位置は残し、落ちた位置は残さない', () => {
    const draft = { ...emptyDigDraft(), diggerId: 'p1', from: { x: 0.3, y: 0.4 }, to: { x: 0.8, y: 0.1 } }
    expect(buildDig(draft, 'blocked', { clientId: 'c', setId: 's', recordedAt: 't' })).toMatchObject({
      diggerId: 'p1',
      fromX: 0.3,
      fromY: 0.4,
      toX: null,
      toY: null,
      result: 'blocked',
    })
  })
})

describe('係に分かれた記録（F-14、6 章「係の順番」）', () => {
  const ids = { clientId: 'c', setId: 's', recordedAt: 't' }
  const draft = { ...emptyDigDraft(), hitterId: 'o4', from: { x: 0.3, y: 0.4 }, to: { x: 0.8, y: 0.1 } }

  it('スパイク係は 入った／ブロック／相手ミス、レシーブ係は 拾えず／A〜D', () => {
    expect(digResultsOf('ball').map((r) => r.label)).toEqual(['入った', 'ブロック', '相手ミス'])
    expect(digResultsOf('receive').map((r) => r.label)).toEqual(['拾えず', 'A', 'B', 'C', 'D'])
  })

  it('レシーブ係の結果を足しても、コースは変わらない', () => {
    const waiting = buildDig(draft, 'in', ids)
    expect(completeDig(waiting, 'p3', 'B')).toEqual({ ...waiting, diggerId: 'p3', result: 'B' })
  })

  it('先に記録された1本にコースを足しても、拾った選手と結果は変わらない', () => {
    const first = buildDig({ ...emptyDigDraft(), diggerId: 'p3' }, 'A', ids)
    const added = attachToDig(first, { ...digDraftOf(first), from: draft.from, speed: 'fast' })
    expect(added).toEqual({ ...first, fromX: 0.3, fromY: 0.4, speed: 'fast' })
  })
})

describe('DIG_RESULTS / digGradeOf', () => {
  it('ボタンは 拾えず／A／B／C／D／ブロック／相手ミス の順（F-25）', () => {
    expect(DIG_RESULTS.map((r) => r.label)).toEqual(['拾えず', 'A', 'B', 'C', 'D', 'ブロック', '相手ミス'])
  })
  it('A〜D だけが拾えた評価', () => {
    expect(digGradeOf('C')).toBe('C')
    expect(digGradeOf('killed')).toBeNull()
    expect(digGradeOf('blocked')).toBeNull()
    expect(digGradeOf('opp_error')).toBeNull()
  })
})

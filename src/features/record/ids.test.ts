import { afterEach, describe, expect, it, vi } from 'vitest'
import { newClientId, recordedAtAfter } from './ids.ts'

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

describe('recordedAtAfter', () => {
  const now = new Date('2026-12-13T10:00:00.000Z')
  it('ふつうは今の時刻', () => {
    expect(recordedAtAfter(now, null)).toBe('2026-12-13T10:00:00.000Z')
    expect(recordedAtAfter(now, '2026-12-13T09:59:58.000Z')).toBe('2026-12-13T10:00:00.000Z')
  })
  it('この端末の時計が遅れていても、ほかの端末の最後の記録よりあとにする', () => {
    expect(recordedAtAfter(now, '2026-12-13T10:00:03.000Z')).toBe('2026-12-13T10:00:03.001Z')
  })
})

describe('newClientId', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('UUID v4 の形', () => {
    expect(newClientId()).toMatch(UUID_V4)
  })

  it('randomUUID がない（http で開いた）ときも UUID v4 を作る', () => {
    const real = globalThis.crypto
    vi.stubGlobal('crypto', {
      getRandomValues: <T extends ArrayBufferView>(a: T) => real.getRandomValues(a),
    })
    expect(newClientId()).toMatch(UUID_V4)
  })
})

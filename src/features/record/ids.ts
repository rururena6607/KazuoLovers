// 記録1本の clientId と記録した時刻を作る。

/**
 * 端末で作る記録の id（UUID v4）。
 * crypto.randomUUID は HTTPS か localhost でしか使えないので、
 * スマホから http://192.168.x.x:5173 で試すときは getRandomValues で作る。
 */
export function newClientId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = ((b[6] ?? 0) & 0x0f) | 0x40
  b[8] = ((b[8] ?? 0) & 0x3f) | 0x80
  const hex = Array.from(b, (v) => v.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/** 開いている試合の、いちばん新しい記録の時刻（ほかの端末の記録も含む）。なければ null */
let latestRecordedAt: string | null = null

export const noteLatestRecordedAt = (recordedAt: string | null): void => {
  latestRecordedAt = recordedAt
}

/**
 * 新しい1本の時刻。端末どうしの時計が少しずれていても、見えている記録よりあとの時刻にする。
 * 係に分かれた記録（F-14）は、前の係の1本との順番で次の画面を決めるので、順番が逆になると流れが止まる
 */
export function recordedAtAfter(now: Date, latest: string | null): string {
  const after = latest === null ? now.getTime() : Math.max(now.getTime(), new Date(latest).getTime() + 1)
  return new Date(after).toISOString()
}

/** 新しい1本の clientId と記録した時刻 */
export const newIds = (): { clientId: string; recordedAt: string } => ({
  clientId: newClientId(),
  recordedAt: recordedAtAfter(new Date(), latestRecordedAt),
})

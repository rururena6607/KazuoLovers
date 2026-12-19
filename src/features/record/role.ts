// 同時記録の担当（F-14・F-28）。2台で同じ試合を開き、端末ごとに担当を選ぶ。
// 記録は Realtime でほかの端末に届く（T-25）。「すべて」は矢印を使わず、1台でサーブ・レシーブ・アタックを記録する（予備）。
// 担当は端末に覚えておく（試合が変わっても同じ人が同じ担当をすることが多いので）。

export type RecordRole = 'all' | 'arrow' | 'detail'

export const ROLES: readonly { value: RecordRole; label: string }[] = [
  { value: 'all', label: 'すべて' },
  { value: 'arrow', label: '矢印担当' },
  { value: 'detail', label: '詳細担当' },
]

const KEY = 'kazuolovers.recordRole'
const isRole = (v: unknown): v is RecordRole => ROLES.some((r) => r.value === v)

/** 覚えている担当。読めないとき（プライベートモードなど）や、なくなった担当（サーブ係など）は「すべて」 */
export function loadRole(storage: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage): RecordRole {
  try {
    const v = storage?.getItem(KEY)
    return isRole(v) ? v : 'all'
  } catch {
    return 'all'
  }
}

export function saveRole(role: RecordRole, storage: Pick<Storage, 'setItem'> | undefined = globalThis.localStorage) {
  try {
    storage?.setItem(KEY, role)
  } catch {
    // 覚えられなくても、この画面のあいだは選んだ担当で記録できる
  }
}

const labelOf = (role: string) => ROLES.find((r) => r.value === role)?.label ?? role

/**
 * 二重記録の注意（F-14「同じ担当の端末が2台あるときは注意を表示」）。others はほかの端末の担当。
 * 「すべて」はほかの担当と同じラリーを記録するので、「すべて」とほかの端末が並んだときも注意する。注意がなければ null
 */
export function conflictText(role: RecordRole, others: readonly string[]): string | null {
  if (others.length === 0) return null
  if (role === 'all') {
    const list = [...new Set(others)].map(labelOf).join('・')
    return `ほかにも記録している端末があります（${list}）。二重に記録しないよう、この端末の担当を選んでください`
  }
  if (others.includes('all')) {
    return 'ほかに「すべて」の端末があります。二重に記録しないよう、その端末の担当を選んでください'
  }
  if (others.includes(role)) {
    return `「${labelOf(role)}」の端末がほかにもあります。二重に記録しないよう、どちらかの担当を変えてください`
  }
  return null
}

/**
 * 得点の ＋1・−1 を押せる担当（F-14「二重記録を防ぐ」）。
 * 2台で同じ点を押すと2点になるので、ラリーの終わりを決める「すべて」と矢印担当だけにする
 */
export const canEditScore = (role: RecordRole): boolean => role !== 'detail'

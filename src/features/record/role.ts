// 同時記録の担当（F-14、T-42。監督の要望）。
// 2〜3台で同じ試合を開き、端末ごとに担当を選ぶ。記録は Realtime でほかの端末に届く（T-25）ので、
// 担当の端末は自分の入力欄だけを出す。「すべて」は今までどおり1台で全部を記録する。
// 担当は端末に覚えておく（試合が変わっても同じ人が同じ係をすることが多いので）。

export type RecordRole = 'all' | 'serve' | 'reception' | 'rally'

export const ROLES: readonly { value: RecordRole; label: string }[] = [
  { value: 'all', label: 'すべて' },
  { value: 'serve', label: 'サーブ係' },
  { value: 'reception', label: 'レシーブ係' },
  { value: 'rally', label: 'スパイク係' },
]

const KEY = 'kazuolovers.recordRole'

const isRole = (v: unknown): v is RecordRole => ROLES.some((r) => r.value === v)

/** 覚えている担当。読めないとき（プライベートモードなど）は「すべて」 */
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

/** いま出す入力欄 */
export type Panel = 'serve' | 'reception' | 'attack' | 'dig' | 'list' | 'none'

export interface PanelState {
  role: RecordRole
  /** 一覧を開いている */
  showList: boolean
  /** ラリー中（サーブ・レシーブのあと、得点が入る前） */
  rally: boolean
  /** ラリー中に開いているタブ（「すべて」のとき、押して切り替える） */
  rallyTab: 'attack' | 'dig' | 'serve' | null
  /** 相手が打ってくる番か（rallyTurnOf） */
  turn: 'us' | 'opp'
  /** サーブ・レシーブのどちらの欄か（サーブ権の側、または付け足しで選んだ側） */
  shown: 'us' | 'opp'
}

/**
 * 出す入力欄を決める。
 * - すべて：今までどおり（ラリー中はタブで選んだ欄、それ以外はサーブ権の側）
 * - サーブ係：自チームのサーブのときだけサーブ欄（ラリー中も次のサーブと付け足しのために出す）
 * - レシーブ係：相手のサーブのときだけレシーブ欄
 * - スパイク係：ラリー中だけ、攻撃している側の欄（自チーム＝アタック、相手＝相手のスパイク）
 * 自分の番でないときは 'none'（画面は「待っています」と出す）
 */
export function visiblePanel(s: PanelState): Panel {
  if (s.showList) return 'list'
  switch (s.role) {
    case 'all':
      if (s.rally && s.rallyTab === 'attack') return 'attack'
      if (s.rally && s.rallyTab === 'dig') return 'dig'
      return s.shown === 'us' ? 'serve' : 'reception'
    case 'serve':
      return s.shown === 'us' ? 'serve' : 'none'
    case 'reception':
      return s.shown === 'opp' ? 'reception' : 'none'
    case 'rally':
      if (!s.rally) return 'none'
      // タブで選び直したらそちら。閉じたとき（null）や付け足しのタブは、攻撃している側
      if (s.rallyTab === 'attack' || s.rallyTab === 'dig') return s.rallyTab
      return s.turn === 'us' ? 'attack' : 'dig'
  }
}

const labelOf = (role: string) => ROLES.find((r) => r.value === role)?.label ?? role

/**
 * 二重記録の注意（F-14「同じ担当の端末が2台あるときは注意を表示」）。others はほかの端末の担当。
 * 「すべて」はどの係とも同じ1本を記録するので、「すべて」とほかの端末が並んだときも注意する。注意がなければ null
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

/** 自分の番でないときに出す案内 */
export function waitingText(role: RecordRole): string {
  switch (role) {
    case 'serve':
      return '相手のサーブです。レシーブ係が記録します。自チームのサーブになると入力欄が出ます'
    case 'reception':
      return '自チームのサーブです。サーブ係が記録します。相手のサーブになると入力欄が出ます（セットが相手のサーブから始まるときは、上の「相手のサーブ」を押してください）'
    case 'rally':
      return 'サーブ・レシーブを待っています。ラリーが始まると入力欄が出ます'
    case 'all':
      return ''
  }
}

/**
 * 得点の ＋1・−1 を押せる担当（F-14「二重記録を防ぐ」）。
 * 2台で同じ点を押すと2点になるので、ラリーの終わりを見ている「すべて」とスパイク係だけにする。
 * サーブ係・レシーブ係の端末は、得点を見るだけ（エース・ミスなどの自動の得点はそのまま入る）
 */
export function canEditScore(role: RecordRole): boolean {
  return role === 'all' || role === 'rally'
}

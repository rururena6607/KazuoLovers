// 同時記録の担当（F-14、T-42。監督の要望）。
// 2〜3台で同じ試合を開き、端末ごとに担当を選ぶ。記録は Realtime でほかの端末に届く（T-25）ので、
// 担当の端末は自分の入力欄だけを出し、前の係が入力すると切り替わる（6 章「係の順番」）。「すべて」は今までどおり1台で全部を記録する。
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
export type Panel = 'serve' | 'oppServe' | 'reception' | 'attack' | 'dig' | 'digResult' | 'list' | 'none'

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
  /** レシーブ係の結果を待っている1本の種類（6 章「係の順番」）。なければ null */
  waiting: 'reception' | 'opp_attack' | null
  /** ラリー中のタブを、この1本のあとに自分で押したか（押していなければ自動で決めた欄） */
  tabChosen: boolean
  /** レシーブ係が「先に記録する」を押した */
  early: boolean
  /** 直前の1本への付け足しを開いている（レシーブ係：レシーブ、スパイク係：相手のスパイク） */
  attaching: boolean
}

/**
 * 出す入力欄を決める。
 * - すべて：今までどおり（ラリー中はタブで選んだ欄、それ以外はサーブ権の側）
 *   ほかの端末が作ったレシーブ待ちの1本があれば、その結果の欄
 * - サーブ係：サーブ権の側のサーブ欄（ラリー中も次のサーブと付け足しのために出す）
 * - レシーブ係：レシーブ待ちの1本があるとき、その結果の欄。「先に記録する」を押したら待たずに出す
 * - スパイク係：ラリー中だけ、攻撃している側の欄（自チーム＝アタック、相手＝相手のスパイク）。
 *   相手のスパイクの結果を待つあいだは、コースを足せるようにその欄のまま
 * 自分の番でないときは 'none'（画面は「待っています」と出す）
 */
export function visiblePanel(s: PanelState): Panel {
  if (s.showList) return 'list'
  switch (s.role) {
    case 'all':
      if (s.waiting && !s.tabChosen) return resultPanel(s.waiting)
      if (s.rally && s.rallyTab === 'attack') return 'attack'
      if (s.rally && s.rallyTab === 'dig') return 'dig'
      return s.shown === 'us' ? 'serve' : 'reception'
    case 'serve':
      return s.shown === 'us' ? 'serve' : 'oppServe'
    case 'reception':
      if (s.waiting) return resultPanel(s.waiting)
      if (s.attaching) return 'reception'
      return s.early ? (earlyPanelOf(s) ?? 'none') : 'none'
    case 'rally':
      if (s.attaching) return 'dig'
      if (!s.rally) return 'none'
      if (s.waiting && !s.tabChosen) return s.waiting === 'opp_attack' ? 'dig' : 'none'
      // タブで選び直したらそちら。閉じたとき（null）や付け足しのタブは、攻撃している側
      if (s.rallyTab === 'attack' || s.rallyTab === 'dig') return s.rallyTab
      return s.turn === 'us' ? 'attack' : 'dig'
  }
}

/** レシーブ待ちの1本に結果を足す欄 */
const resultPanel = (waiting: 'reception' | 'opp_attack'): Panel =>
  waiting === 'reception' ? 'reception' : 'digResult'

/**
 * レシーブ係が「先に記録する」で出せる欄（6 章「前の係が遅れたとき」）。
 * 相手のサーブの番ならレシーブ、ラリー中で相手が打ってくる番なら相手のスパイクの結果。受ける番でなければ null
 */
export function earlyPanelOf(s: Pick<PanelState, 'rally' | 'turn' | 'shown' | 'waiting'>): Panel | null {
  if (s.waiting) return null
  if (s.rally) return s.turn === 'opp' ? 'digResult' : null
  return s.shown === 'opp' ? 'reception' : null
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
export function waitingText(role: RecordRole, s: Pick<PanelState, 'rally' | 'turn' | 'shown' | 'waiting'>): string {
  switch (role) {
    case 'reception':
      if (s.rally) {
        return s.turn === 'opp'
          ? '相手の攻撃です。スパイク係が「入った」を押すと、レシーブの入力欄が出ます'
          : '自チームの攻撃です。スパイク係が記録します'
      }
      return s.shown === 'opp'
        ? '相手のサーブです。サーブ係が「入った」を押すと、レシーブの入力欄が出ます'
        : '自チームのサーブです。サーブ係が記録します'
    case 'rally':
      return s.waiting
        ? 'レシーブ係の結果を待っています。結果が入ると、アタックの入力欄が出ます'
        : 'サーブ・レシーブを待っています。ラリーが始まると入力欄が出ます'
    case 'serve':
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

// ポジションごとの駒の色（作戦ボード F-23。監督の要望）。
// セッター＝黄、リベロ＝赤、センター（ミドル）＝紫、エース（レフト・ウイング）＝白、ライト（オポジット）＝青。
// 管理画面のポジションは自由に書けるので、よく使う書き方（英語の略・カタカナ）を読み取る。
// 1文字の略は部によって意味が違う（L＝レフト、C＝キャプテンなど）ので読まない。S（セッター）だけは読む。
// 読み取れないとき（空・ほかの書き方）は null で、今までの色のままにする。
import type { Player } from '../../contracts/index.ts'

export type PositionRole = 'setter' | 'libero' | 'middle' | 'ace' | 'right'

/** 書き方 → ポジション。比べるときは大文字にし、空白と「・」を除く */
const ALIASES: Readonly<Record<PositionRole, readonly string[]>> = {
  setter: ['S', 'SE', 'SET', 'SETTER', 'セッター', 'セッタ'],
  libero: ['LI', 'LIB', 'LIBERO', 'リベロ'],
  middle: ['MB', 'CE', 'MIDDLE', 'CENTER', 'センター', 'ミドル', 'ミドルブロッカー'],
  ace: ['OH', 'WS', 'AS', 'LEFT', 'ACE', 'エース', 'レフト', 'ウイング', 'ウィング', 'ウイングスパイカー', 'アウトサイド', 'アウトサイドヒッター'],
  right: ['OP', 'RS', 'OPP', 'RIGHT', 'ライト', 'オポジット'],
}

const normalize = (s: string) => s.toUpperCase().replace(/[\s・･]/g, '')

const LOOKUP: ReadonlyMap<string, PositionRole> = new Map(
  (Object.entries(ALIASES) as [PositionRole, readonly string[]][]).flatMap(([role, names]) =>
    names.map((n) => [normalize(n), role] as const),
  ),
)

/** ポジションの文字（Player.position）から、色分けに使うポジションを決める */
export function positionRoleOf(position: string | null): PositionRole | null {
  if (!position) return null
  return LOOKUP.get(normalize(position)) ?? null
}

/** 凡例に出す順と名前 */
export const POSITION_LEGEND: readonly { role: PositionRole; label: string }[] = [
  { role: 'setter', label: 'セッター' },
  { role: 'ace', label: 'エース' },
  { role: 'middle', label: 'センター' },
  { role: 'right', label: 'ライト' },
  { role: 'libero', label: 'リベロ' },
]

/** 選手 id → ポジション（読み取れた選手だけ） */
export function positionRoleMap(players: readonly Player[]): ReadonlyMap<string, PositionRole> {
  const map = new Map<string, PositionRole>()
  for (const p of players) {
    const role = positionRoleOf(p.position)
    if (role) map.set(p.id, role)
  }
  return map
}

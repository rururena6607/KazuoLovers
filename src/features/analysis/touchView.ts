// 矢印の記録の分析（F-28、要件定義書 5 章「矢印の記録の分析」）の表示用の値。数え方は lib/stats の touch.ts にある。
import type { Player, SetRecords, Side, TouchAction } from '../../contracts/index.ts'
import { zoneOf } from '../../lib/court/index.ts'
import { actionOfTouch, touchRalliesOf } from '../../lib/rally/index.ts'
import {
  oppAttackOriginShare,
  pointOriginOf,
  touchCountsOf,
  touchMissesOf,
  type PointOrigin,
  type ScoredRally,
  type SplitsOf,
} from '../../lib/stats/index.ts'
import { NO_VALUE, isReference } from './format.ts'
import { byNumber, countCell, makeHeatmap, playerLabel, type Cell, type Heatmap, type Metric, type Table } from './view.ts'

const ACTIONS: readonly { value: TouchAction | null; label: string }[] = [
  { value: 'serve', label: 'サーブ' },
  { value: 'spike', label: 'スパイク' },
  { value: 'feint', label: 'フェイント' },
  { value: 'return', label: '返球' },
  { value: 'block', label: 'ブロック' },
  { value: 'receive', label: 'レシーブ' },
  { value: 'dig', label: 'ディグ' },
  { value: 'toss', label: 'トス' },
  { value: null, label: '未入力' },
]
const actionLabel = (action: TouchAction | null): string =>
  ACTIONS.find((a) => a.value === action)?.label ?? ''

export interface RallyRow {
  id: string
  /** 「3ラリー目」 */
  no: number
  touches: number
  side: Side
  /** 例：「相手のスパイク」 */
  text: string
}

export interface TouchView {
  metrics: Metric[]
  /** 選手 × 動作のミスの本数 */
  misses: Table
  /** もとになったプレー別の得点・失点 */
  origins: Table
  oppAttacks: Heatmap
  /** ラリーごとのタッチ数。セットを1つ選んでいるときだけ（何ラリー目かがセットの中の順番なので） */
  rallies: RallyRow[] | null
}

/** 範囲に矢印の記録があるか */
export const hasTouches = (sets: readonly SetRecords[]): boolean => sets.some((s) => (s.touches?.length ?? 0) > 0)

/** 矢印だけの記録か（サーブ・レシーブ・アタックの記録がない）。最初に「ラリー」を開くのに使う */
export const onlyTouches = (sets: readonly SetRecords[]): boolean =>
  hasTouches(sets) && sets.every((s) => s.serves.length + s.receptions.length + s.attacks.length === 0)

const scoredRallies = (set: SetRecords): (ScoredRally & { id: string })[] =>
  touchRalliesOf(set.touches ?? [], set.points).flatMap(({ id, touches, point }) =>
    point ? [{ id, touches, point }] : [],
  )

const originText = (o: PointOrigin): string =>
  o === 'foul' ? '反則' : `${o.side === 'us' ? '自チーム' : '相手'}の${actionLabel(o.action)}`

/** 選手が未入力の行の key */
const UNKNOWN = 'unknown'
const NONE: Cell = { text: NO_VALUE, reference: false, negative: false }

export function touchView(
  sets: readonly SetRecords[],
  players: readonly Player[],
  splitsOf: SplitsOf,
  oneSet: boolean,
): TouchView {
  const rallies = sets.flatMap(scoredRallies)
  const counts = touchCountsOf(rallies)
  const misses = touchMissesOf(rallies, actionOfTouch)

  // ミス：記録のある動作の列だけを出す（9列あるとスマホで読みにくい）
  const missActions = ACTIONS.filter((a) => misses.some((m) => m.action === a.value))
  const byId = new Map(players.map((p) => [p.id, p]))
  const missPlayers = [...new Set(misses.map((m) => m.playerId))].sort((a, b) =>
    byNumber(players)(a ?? '', b ?? ''),
  )

  // 反則は矢印がなくても（サーブの前のローテーションのミスなど）数える
  const fouls = sets.flatMap((s) => s.points.filter((p) => p.cause === 'foul'))
  const origins = rallies.flatMap((r) => {
    const origin = pointOriginOf(r, actionOfTouch)
    return origin && origin !== 'foul' ? [{ text: originText(origin), side: r.point.side }] : []
  })
  const plays = (['us', 'opp'] as const).flatMap((side) => ACTIONS.map((a) => originText({ side, action: a.value })))
  const tally = (list: readonly { side: Side }[]) => [
    countCell(list.filter((o) => o.side === 'us').length),
    countCell(list.filter((o) => o.side === 'opp').length),
  ]

  const share = oppAttackOriginShare(rallies, actionOfTouch, zoneOf, splitsOf)
  const reference = isReference(counts.rallies)

  return {
    metrics: [
      { label: 'ラリー', cell: countCell(counts.rallies) },
      {
        label: '平均タッチ数',
        cell:
          counts.average === null
            ? NONE
            : { text: `${counts.average.toFixed(1)}${reference ? '*' : ''}`, reference, negative: false },
      },
      {
        label: '最長',
        cell: counts.longest === null ? NONE : countCell(counts.longest),
      },
      { label: 'ミス', cell: countCell(misses.length) },
    ],
    misses: {
      columns: ['計', ...missActions.map((a) => a.label)],
      rows: missPlayers.map((id) => {
        const own = misses.filter((m) => m.playerId === id)
        return {
          id: id ?? UNKNOWN,
          label: id === null ? '未入力' : playerLabel(byId.get(id)),
          cells: [
            countCell(own.length),
            ...missActions.map((a) => countCell(own.filter((m) => m.action === a.value).length)),
          ],
        }
      }),
    },
    origins: {
      columns: ['得点', '失点'],
      rows: [
        ...plays.flatMap((text) => {
          const list = origins.filter((o) => o.text === text)
          return list.length === 0 ? [] : [{ id: text, label: text, cells: tally(list) }]
        }),
        ...(fouls.length === 0 ? [] : [{ id: 'foul', label: '反則', cells: tally(fouls) }]),
      ],
    },
    oppAttacks: makeHeatmap(
      'opponent',
      '相手の攻撃の位置',
      [...share.zones].map(([zone, z]) => ({ zone, value: z.share, count: z.count })),
    ),
    rallies: oneSet
      ? rallies.map((r, i) => {
          const origin = pointOriginOf(r, actionOfTouch)
          return {
            id: r.id,
            no: i + 1,
            touches: r.touches.length,
            side: r.point.side,
            text: origin ? originText(origin) : '',
          }
        })
      : null,
  }
}

export const TOUCH_NOTE =
  '矢印で記録した、得点の入ったラリーだけの数です。ミスは、ラリーの最後に触って失点した選手の動作です（反則は含めません）。得点・失点のもとは、決めたプレーです（相手がはじいてアウトなら、打った側のプレー）。相手の攻撃の位置は、スパイク・フェイントと、動作が未入力の矢印の割合です。'

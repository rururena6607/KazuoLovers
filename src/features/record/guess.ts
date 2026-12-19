// 詳細担当の入力を減らすための予想（F-28）。矢印の順番・向き・ネットからの近さから、動作と選択肢を決める。
// 予想は保存しない。詳細担当が選手を選ぶか「OK」を押したときに、確かめたものとして保存する。
import { actionOfTouch, type TouchRally } from '../../lib/rally/index.ts'
import type { TouchAction, TouchRecord } from '../../contracts/index.ts'

/** ネットからこの距離まではブロックとみなす（コートの縦 9m に対する割合。約 1m） */
const BLOCK_NEAR = 0.11
/** ここまではブロックかもしれない（約 2m）。相手側に返るかアウトならブロックとみなす */
const BLOCK_MAYBE = 0.22
/** ブロックは3回のタッチに数えないので、同じチームが続けて4回触ったら、1本目はブロック */
const TOUCHES_WITH_BLOCK = 4
const MAX_TOUCHES = 3

export interface Guess {
  action: TouchAction
  /** 先に出す選択肢（予想を含む）。ほかの動作は「ほか」で出す */
  options: readonly TouchAction[]
}

const DEFENCE: readonly TouchAction[] = ['dig', 'block']
const ATTACK: readonly TouchAction[] = ['spike', 'feint', 'return']

/** 1ラリー分の予想。touches は順番どおり。確かめた動作（action）があれば、それを使って続きを予想する */
export function guessRally(touches: readonly TouchRecord[]): Guess[] {
  const out: Guess[] = []
  /** そのチームが続けて触った回数（ブロックを除く） */
  let count = 0
  let prevAction: TouchAction | null = null
  touches.forEach((t, i) => {
    const prev = touches[i - 1]
    const crossed = prev !== undefined && prev.fromSide !== t.fromSide
    if (crossed) count = 0
    const sendsOver = t.toSide !== t.fromSide
    let guess: Guess
    if (!prev) {
      guess = { action: 'serve', options: ['serve'] }
    } else if (crossed && prev.no === 1) {
      guess = { action: 'receive', options: ['receive', 'return'] }
    } else if (crossed && prevAction !== 'block') {
      const rest = touches.slice(i)
      const end = rest.findIndex((r) => r.fromSide !== t.fromSide)
      const run = end === -1 ? rest.length : end
      const out = t.toX < 0 || t.toX > 1 || t.toY > 1
      const block =
        run >= TOUCHES_WITH_BLOCK || t.fromY <= BLOCK_NEAR || (t.fromY <= BLOCK_MAYBE && (sendsOver || out))
      guess = { action: block ? 'block' : 'dig', options: block ? ['block', 'dig'] : DEFENCE }
    } else if (count === 0) {
      // ブロックのあとの1本目（味方のブロックに当たったボール・相手のブロックで返ってきたボール）
      guess = { action: 'dig', options: ['dig', 'toss'] }
    } else if (sendsOver || count + 1 >= MAX_TOUCHES) {
      guess = { action: 'spike', options: ATTACK }
    } else {
      guess = { action: 'toss', options: ['toss', 'dig', 'spike'] }
    }
    out.push(guess)
    prevAction = actionOfTouch(t) ?? guess.action
    if (prevAction !== 'block') count += 1
  })
  return out
}

/** これまでのトスでいちばん多い選手（同じ数なら新しいほう）。まだなければ null */
export function usualSetter(rallies: readonly TouchRally[]): string | null {
  const counts = new Map<string, number>()
  let best: string | null = null
  for (const t of rallies.flatMap((r) => r.touches)) {
    if (t.fromSide !== 'us' || t.action !== 'toss' || t.playerId === null) continue
    const n = (counts.get(t.playerId) ?? 0) + 1
    counts.set(t.playerId, n)
    if (best === null || n >= (counts.get(best) ?? 0)) best = t.playerId
  }
  return best
}

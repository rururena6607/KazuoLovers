// 何セットマッチか（1・3・5）。最終セットの点数（FINAL_SET_POINTS）と、試合が終わったかを決めるのに使う。
// セットは「次のセットへ」で1つずつ作るので、作ったセットの数からは決められない。
// 試合（Match）にまだこの項目がないので、端末に試合ごとに保つ（#36 のレビューで、Match に足す案を出している）。

const CHOICES = [1, 3, 5] as const

export type BestOf = (typeof CHOICES)[number]

/** 高校の大会は3セットマッチが多い */
export const DEFAULT_BEST_OF: BestOf = 3

/** ボタンを押したときの次の値（1 → 3 → 5 → 1） */
export const nextBestOf = (b: BestOf): BestOf =>
  CHOICES[(CHOICES.indexOf(b) + 1) % CHOICES.length] ?? DEFAULT_BEST_OF

const key = (matchId: string) => `kazuolovers.bestOf.${matchId}`

export interface KeyValue {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/** localStorage が使えない環境（プライベートブラウズなど）でも落ちないようにする */
const browser = (): KeyValue | null => {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

export function loadBestOf(matchId: string, storage: KeyValue | null = browser()): BestOf {
  try {
    const saved = storage?.getItem(key(matchId))
    return CHOICES.find((c) => String(c) === saved) ?? DEFAULT_BEST_OF
  } catch {
    return DEFAULT_BEST_OF
  }
}

export function saveBestOf(matchId: string, bestOf: BestOf, storage: KeyValue | null = browser()): void {
  try {
    storage?.setItem(key(matchId), String(bestOf))
  } catch {
    // 保てなくても、この画面を開いているあいだは使える
  }
}

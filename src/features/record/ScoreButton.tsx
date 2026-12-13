import { useEffect, useRef } from 'react'

// 得点の数字。タップで+1、長押しで−1（要件定義書 6 章「得点とサーブ権」）。
// locked のときは見るだけ（同時記録の係の端末。F-14 の二重記録を防ぐ）。

const LONG_PRESS_MS = 500

interface Props {
  score: number
  label: string
  serving: boolean
  onPlus: () => void
  onMinus: () => void
  /** ＋1・−1 を押せなくする */
  locked?: boolean
}

export default function ScoreButton({ score, label, serving, onPlus, onMinus, locked = false }: Props) {
  const timer = useRef<number | null>(null)
  /** 長押しで −1 したあとの click は +1 にしない */
  const longPressed = useRef(false)

  const cancel = () => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
  }
  const start = () => {
    if (locked) return
    cancel()
    longPressed.current = false
    timer.current = window.setTimeout(() => {
      longPressed.current = true
      onMinus()
    }, LONG_PRESS_MS)
  }

  // 押している途中で画面が消えても −1 しない
  useEffect(() => cancel, [])

  return (
    <button
      type="button"
      className="score"
      disabled={locked}
      aria-label={locked ? `${label} ${score}点` : `${label} ${score}点（タップで+1、長押しで−1）`}
      onPointerDown={start}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => {
        // 長押しのあとの click を1回だけ無視する（キーボードの Enter・Space はそのまま +1）
        if (locked) return
        if (longPressed.current) longPressed.current = false
        else onPlus()
      }}
    >
      <span className="score-label">
        {serving && <span className="score-serve" aria-label="サーブ権">●</span>}
        {label}
      </span>
      <span className="score-num num">{score}</span>
    </button>
  )
}

import type { Height, Speed } from '../../contracts/index.ts'
import { HEIGHTS, SPEEDS, SPIKE_SPEEDS, toggle } from './labels.ts'

// 速さと打点（F-26）。どちらも任意で、1タップで選ぶ。押し直すと外す。入れなくても結果ボタンで確定できる。
// サーブは速い・遅い、アタックと相手のスパイク（spike）は強打・軟打。打点は自チームのアタックだけなので、渡されたときだけ出す。

interface Props {
  value: Speed | null
  onChange: (speed: Speed | null) => void
  /** アタック・相手のスパイク（強打・軟打） */
  spike?: boolean
  height?: Height | null
  onHeightChange?: (height: Height | null) => void
}

export default function SpeedPicker({ value, onChange, spike = false, height = null, onHeightChange }: Props) {
  return (
    <div className="row">
      <div className="row" role="group" aria-label="速さ（任意）">
        <span className="chips-label">速さ</span>
        {(spike ? SPIKE_SPEEDS : SPEEDS).map((s) => (
          <button
            key={s.value}
            type="button"
            className="btn btn-sm"
            aria-pressed={value === s.value}
            onClick={() => onChange(toggle(value, s.value))}
          >
            {s.label}
          </button>
        ))}
      </div>
      {onHeightChange && (
        <div className="row" role="group" aria-label="打点（任意）">
          <span className="chips-label">打点</span>
          {HEIGHTS.map((h) => (
            <button
              key={h.value}
              type="button"
              className="btn btn-sm"
              aria-pressed={height === h.value}
              onClick={() => onHeightChange(toggle(height, h.value))}
            >
              {h.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

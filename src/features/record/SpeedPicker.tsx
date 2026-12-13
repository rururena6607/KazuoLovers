import type { Height, Speed } from '../../contracts/index.ts'
import { HEIGHTS, SPEEDS, toggle } from './labels.ts'

// 速さと高さ（F-26）。どちらも任意で、1タップで選ぶ。押し直すと外す。入れなくても結果ボタンで確定できる。
// 高さは、自チームのサーブ・アタックと相手のサーブだけ（相手のスパイクは速さだけ）なので、渡されたときだけ出す。

interface Props {
  value: Speed | null
  onChange: (speed: Speed | null) => void
  height?: Height | null
  onHeightChange?: (height: Height | null) => void
}

export default function SpeedPicker({ value, onChange, height = null, onHeightChange }: Props) {
  return (
    <div className="row">
      <div className="row" role="group" aria-label="速さ（任意）">
        <span className="chips-label">速さ</span>
        {SPEEDS.map((s) => (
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
        <div className="row" role="group" aria-label="高さ（任意）">
          <span className="chips-label">高さ</span>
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

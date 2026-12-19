import type { OwnSide } from '../../components/wideCourt.ts'

// 試合の最初に、自チームのコートが左か右かを選ぶ（要件定義書 6 章「矢印の記録」）。
export default function CourtSidePicker({ onChoose }: { onChoose: (side: OwnSide) => void }) {
  return (
    <div className="court-side-picker" role="group" aria-label="自チームのコート">
      <p>自チームのコートは、どちら側ですか？</p>
      <div className="row">
        <button type="button" className="btn" onClick={() => onChoose('left')}>
          ← 左
        </button>
        <button type="button" className="btn" onClick={() => onChoose('right')}>
          右 →
        </button>
      </div>
    </div>
  )
}

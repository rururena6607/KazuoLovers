import { Heatmap } from './Heatmap.tsx'
import { MetricRow, StatTable } from './StatTable.tsx'
import { TOUCH_NOTE, type TouchView } from './touchView.ts'

/** 矢印の記録の分析（F-28）。「ラリー」を選んだときに出す */
export function TouchAnalysis({ view }: { view: TouchView }) {
  return (
    <>
      <MetricRow metrics={view.metrics} />
      <StatTable title="選手ごとのミス" nameHeader="選手" table={view.misses} />
      <StatTable title="得点・失点のもとになったプレー" nameHeader="プレー" table={view.origins} />
      <Heatmap map={view.oppAttacks} />
      {view.rallies && (
        <section className="an-section">
          <h3>ラリーごとのタッチ数</h3>
          {view.rallies.length === 0 ? (
            <p className="an-empty">記録がありません</p>
          ) : (
            <ol className="an-trend">
              {view.rallies.map((r) => (
                <li key={r.id} className={r.side === 'us' ? 'an-trend-us' : 'an-trend-opp'}>
                  <span className="an-trend-no">{`${r.no}ラリー目`}</span>
                  <span className="an-num">{`${r.touches}タッチ`}</span>
                  <span>{`${r.side === 'us' ? '得点' : '失点'}：${r.text}`}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
      <p className="an-note">{TOUCH_NOTE}</p>
    </>
  )
}

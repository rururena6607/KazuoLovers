import { describe, expect, it } from 'vitest'
import { renderToString } from 'react-dom/server'
import type { Player, PointCause, SetRecords, Side, TouchAction, TouchRecord } from '../../contracts/index.ts'
import { AnalysisScreen } from './AnalysisScreen.tsx'
import { setResults } from './setResults.ts'
import { onlyTouches, touchView } from './touchView.ts'
import type { AnalysisData } from './view.ts'

const player = (id: string, number: number, name: string): Player => ({
  id, teamId: 't', number, name, position: null, serveType: 'float', active: true,
})
const players = [player('p7', 7, '渡辺'), player('p1', 1, '佐藤')]

type Arrow = [from: Side, to: Side, action: TouchAction | null, playerId?: string]
let clock = 0
const at = () => new Date(Date.UTC(2026, 11, 19) + clock++ * 1000).toISOString()

/** 要件定義書 5 章「矢印の記録の分析」の計算例の3ラリーと、反則の失点・終わっていないラリー */
const set: SetRecords = (() => {
  const touches: TouchRecord[] = []
  const points: SetRecords['points'] = []
  const rally = (id: string, arrows: Arrow[], side?: Side, cause: PointCause = 'touch') => {
    arrows.forEach(([fromSide, toSide, action, playerId], i) =>
      touches.push({
        kind: 'touch', clientId: `${id}-${i}`, setId: 's1', rallyId: id, no: i + 1,
        // 相手コートのゾーン 4（x 0.9・ネット側 0.1）
        fromSide, fromX: 0.9, fromY: 0.1, toSide, toX: 0.5, toY: 0.5,
        playerId: playerId ?? null, action, serveType: null, speed: null, height: null, grade: null, toss: null,
        recordedAt: at(),
      }),
    )
    if (side)
      points.push({
        kind: 'point', clientId: `p-${id}`, setId: 's1', side, cause,
        sourceId: arrows.length > 0 ? `${id}-${arrows.length - 1}` : null, ourScore: 0, oppScore: 0, recordedAt: at(),
      })
  }
  rally('r1', [['us', 'opp', null, 'p1']], 'opp')
  rally('r2', [['opp', 'us', null], ['us', 'us', 'receive', 'p7'], ['us', 'us', 'toss', 'p1'], ['us', 'opp', 'spike', 'p7']], 'us')
  rally('r3', [['us', 'opp', null, 'p1'], ['opp', 'opp', 'receive'], ['opp', 'us', 'spike'], ['us', 'us', 'dig', 'p7']], 'opp')
  rally('foul', [], 'opp', 'foul')
  rally('r4', [['opp', 'us', null]])
  return { setId: 's1', serves: [], receptions: [], attacks: [], touches, points }
})()

const texts = (t: { columns: string[]; rows: { label: string; cells: { text: string }[] }[] }) =>
  t.rows.map((r) => [r.label, ...r.cells.map((c) => c.text)])

describe('touchView（5 章の計算例）', () => {
  const view = touchView([set], players, () => undefined, true)

  it('ラリー3、平均 (1 + 4 + 4) ÷ 3 = 3.0（10 未満なので *）、最長 4、ミス 2', () => {
    expect(view.metrics.map((m) => m.cell.text)).toEqual(['3', '3.0*', '4', '2'])
  })
  it('選手ごとのミス：背番号順に、記録のある動作の列だけ', () => {
    expect(view.misses.columns).toEqual(['計', 'サーブ', 'ディグ'])
    expect(texts(view.misses)).toEqual([['1 佐藤', '1', '1', '0'], ['7 渡辺', '1', '0', '1']])
  })
  it('得点・失点のもと。反則は矢印がなくても出す', () => {
    expect(texts(view.origins)).toEqual([
      ['自チームのサーブ', '0', '1'],
      ['自チームのスパイク', '1', '0'],
      ['相手のスパイク', '0', '1'],
      ['反則', '0', '1'],
    ])
  })
  it('相手の攻撃はスパイク1本で、ゾーン 4 が 100%', () => {
    expect(view.oppAttacks.cells.filter((c) => c.count > 0).map((c) => [c.zone, c.text])).toEqual([[4, '100.0%*（1）']])
  })
  it('ラリーごとのタッチ数は、セットを1つ選んだときだけ', () => {
    expect(view.rallies?.map((r) => [r.no, r.touches, r.side])).toEqual([[1, 1, 'opp'], [2, 4, 'us'], [3, 4, 'opp']])
    expect(touchView([set], players, () => undefined, false).rallies).toBeNull()
  })
})

describe('分析画面', () => {
  const data: AnalysisData = {
    players,
    opponents: [{ id: 'o1', teamId: 't', name: 'A高校' }],
    matches: [{ id: 'm1', teamId: 't', kind: 'match', opponentId: 'o1', date: '2026-12-19', tournament: null, setPoints: 25 }],
    gameSets: [{ id: 's1', matchId: 'm1', setNo: 1, ourScore: 0, oppScore: 0 }],
    records: [set],
  }
  it('矢印だけの試合では「ラリー」を最初に開く', () => {
    const html = renderToString(<AnalysisScreen data={data} />)
    expect(html).toContain('<button type="button" aria-pressed="true">ラリー</button>')
    expect(html).toContain('選手ごとのミス')
    expect(html).not.toContain('サーブ効果率')
  })
  it('矢印のない試合には「ラリー」を出さない', () => {
    const html = renderToString(<AnalysisScreen data={{ ...data, records: [{ ...set, touches: [] }] }} />)
    expect(html).not.toContain('>ラリー</button>')
    expect(html).toContain('サーブ効果率')
  })
  it('セット別の結果：矢印だけのセットのミス数は 0 ではなく「−」', () => {
    expect(onlyTouches([set])).toBe(true)
    expect(setResults('m1', data).rows[0]?.cells.at(-1)?.text).toBe('−')
  })
})

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  MatchContext,
  OppAttackRecord,
  OpponentPlayer,
  PlayRecord,
  ReceptionRecord,
  RecordPart,
  RecordRepository,
  RoleChannel,
  SetRecords,
  Side,
} from '../../contracts/index.ts'
import { colSplitsOf, type ColSplits } from '../../components/courtGeometry.ts'
import { playerColorMap } from '../../components/playerColors.ts'
import { toggleServing } from '../../lib/rally/index.ts'
import { loadBestOf, saveBestOf, type BestOf } from './bestOf.ts'
import { describeEntry, entriesOf, idsToRemove, relinkAttacks, type Entry } from './history.ts'
import { newIds, noteLatestRecordedAt } from './ids.ts'
import { prevReceptionOf, rallyTurnOf } from './attack.ts'
import DigPanel from './DigPanel.tsx'
import OppServePanel from './OppServePanel.tsx'
import RallyPanel from './RallyPanel.tsx'
import { recentServeMarks } from './recentMarks.ts'
import ReceptionPanel from './ReceptionPanel.tsx'
import RecordList from './RecordList.tsx'
import {
  ROLES,
  canEditScore,
  conflictText,
  earlyPanelOf,
  loadRole,
  saveRole,
  visiblePanel,
  waitingText,
  type RecordRole,
} from './role.ts'
import { isScrimmage, notInTeamB, oppLabelOf } from './scrimmage.ts'
import ScoreButton from './ScoreButton.tsx'
import {
  autoPoint,
  inRally,
  lastPointOf,
  latestOf,
  makePoint,
  matchWinner,
  rallyStateOf,
  setWinnersOf,
  startServingOf,
  type ServingOverride,
} from './score.ts'
import ServePanel from './ServePanel.tsx'
import { useMatchRecords } from './useMatchRecords.ts'

// 記録画面（要件定義書 6 章「画面の要素」）。管理画面で選んだ試合（ctx）を記録する。

interface Props {
  repo: RecordRepository
  /** 開いている試合。セット・相手の背番号が増えたら親が作り直して渡す */
  ctx: MatchContext
  /** 次のセットを作る（F-05）。終わったら親が ctx を読み直す */
  onNextSet: () => Promise<void>
  /** 相手の背番号をその場で足す（F-04） */
  onAddOpp?: (number: number, playerId?: string) => Promise<OpponentPlayer>
  /** 練習モード（F-10）に切り替える。なければボタンを出さない */
  onPractice?: () => void
  /**
   * 相手コートの列の境目を保存する（F-24。GameSet の colSplit1・colSplit2）。
   * なければ、動かした境目はこの画面のあいだだけ残る
   */
  onSaveColSplits?: (setId: string, splits: ColSplits) => Promise<void>
}

/** ラリー中に開いている入力：自チームのアタック・相手のスパイク（F-25）・直前の1本への付け足し。null は閉じている */
type RallyTab = 'attack' | 'dig' | 'serve' | null

const hasRecords = (r: SetRecords | undefined): boolean =>
  !!r &&
  r.serves.length + r.receptions.length + r.attacks.length + (r.oppAttacks?.length ?? 0) + r.points.length > 0

/** その1本を入力した欄（サーブ＝自チームのサーブ、レシーブ＝相手のサーブ） */
const panelOf = (rec: PlayRecord): Side | null =>
  rec.kind === 'serve' ? 'us' : rec.kind === 'reception' ? 'opp' : null

/** サーブ係・スパイク係の項目が何も入っていないか（レシーブ係が先に記録した1本を見分ける） */
const noServeInfo = (r: ReceptionRecord): boolean =>
  r.oppServerId === null && r.oppServeType === null && !r.oppServeSpeed && (r.oppServeFromX ?? null) === null
const noSpikeInfo = (r: OppAttackRecord): boolean =>
  r.hitterId === null && r.fromX === null && r.toX === null && r.speed === null

/** 付け足しができる1本か（サーブは A〜D のときだけ受けた相手を付け足せる） */
const canAttach = (rec: PlayRecord): boolean =>
  rec.kind === 'reception' || (rec.kind === 'serve' && rec.result === 'in')

export default function RecordScreen({
  repo,
  ctx,
  onNextSet,
  onAddOpp,
  onPractice,
  onSaveColSplits,
}: Props) {
  const { match, opponent } = ctx
  const [saveError, setSaveError] = useState<string | null>(null)
  const onError = useCallback((e: unknown) => {
    console.error(e)
    setSaveError('保存できませんでした。もう一度押してください')
  }, [])
  const { sets, save, remove } = useMatchRecords(repo, match.id, onError)

  /** 何セットマッチか。最終セットの点数と試合の終わりを決める（bestOf.ts） */
  const [bestOf, setBestOf] = useState<BestOf>(() => loadBestOf(match.id))
  const changeBestOf = (b: BestOf) => {
    setBestOf(b)
    saveBestOf(match.id, b)
  }
  const [creatingSet, setCreatingSet] = useState(false)

  /** この端末の担当（F-14、T-42）。2〜3台で同じ試合を記録するときに分ける */
  const [role, setRole] = useState<RecordRole>(() => loadRole())
  const changeRole = (r: RecordRole) => {
    setRole(r)
    saveRole(r)
    // 付け足しで出していた欄はやめ、サーブ権の側に戻す
    setView(null)
    setEarly(null)
    setAttach(null)
  }
  /** 同じ試合を開いているほかの端末の担当（F-14 の二重記録の注意）。repo が対応していなければ空 */
  const [otherRoles, setOtherRoles] = useState<readonly string[]>([])
  const roleChannel = useRef<RoleChannel | null>(null)
  useEffect(() => {
    if (!repo.joinRoles) return
    const ch = repo.joinRoles(match.id, setOtherRoles)
    roleChannel.current = ch
    return () => {
      ch.leave()
      roleChannel.current = null
      setOtherRoles([])
    }
  }, [repo, match.id])
  useEffect(() => roleChannel.current?.announce(role), [role, repo, match.id])
  const conflict = conflictText(role, otherRoles)

  const [pending, setPending] = useState(0)
  useEffect(() => repo.subscribePending(setPending), [repo])

  /** 「次のセットへ」で進んだセット（まだ記録がないセットへ進むため） */
  const [advancedTo, setAdvancedTo] = useState(0)
  const [override, setOverride] = useState<(ServingOverride & { setId: string }) | null>(null)
  /** 直前の1本に付け足すために出している入力欄。null ならサーブ権の側 */
  const [view, setView] = useState<Side | null>(null)
  /** この画面で最後に保存した1本 */
  const [lastSaved, setLastSaved] = useState<PlayRecord | null>(null)
  const [showList, setShowList] = useState(false)
  /** 取消・削除した clientId。入力欄の「直前の1本」が消えたら付け足しをやめる */
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set())
  /**
   * ラリー中に開いた入力：アタック（T-40）か、直前のサーブ・レシーブへの付け足し。null なら閉じている。
   * どの1本のあとに開いたか（after）も持ち、次の1本が入ったら初めの状態（相手の番なら閉じる）に戻す
   */
  const [rallyChoice, setRallyChoice] = useState<{ after: string; tab: RallyTab } | null>(null)

  /** レシーブ係が「先に記録する」を押したときの、最後の1本と得点の数（どちらかが進んだら終わり） */
  const [early, setEarly] = useState<string | null>(null)
  /** 打った側の項目を足す・足さないと自分で選んだ1本（サーブ係・スパイク係） */
  const [attach, setAttach] = useState<{ id: string; on: boolean } | null>(null)
  /** この端末で保存した1本。ほかの係が先に記録した1本と見分ける */
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set())

  const recordsOf = (setId: string) => sets.find((s) => s.setId === setId)
  // いまのセットは記録から決める（記録がある最後のセット）。画面を開き直しても第1セットに戻らない
  let setIndex = Math.min(advancedTo, ctx.sets.length - 1)
  ctx.sets.forEach((s, i) => {
    if (i > setIndex && hasRecords(recordsOf(s.id))) setIndex = i
  })
  // 管理画面は試合を作るときに第1セットも作るので、ふつうは空にならない
  const set = ctx.sets[setIndex] ?? ctx.sets[0] ?? { id: '', matchId: match.id, setNo: 1, ourScore: 0, oppScore: 0 }
  const oppName = opponent?.name ?? '相手'
  const oppPlayers = ctx.opponentPlayers
  /**
   * 選ぶときは今いる選手だけ。表示（一覧・直前の1本）は引退した選手も含める。
   * 紅白戦（F-27）は両チームとも部員から選ぶ。B チームに入った部員は A チーム（自チーム側）の選択肢から外し、
   * B チームの選手は部員の名前で出す。B チームに足せるのは、まだ B チームにいない部員
   */
  const scrimmage = isScrimmage(match)
  const activePlayers = scrimmage
    ? notInTeamB(ctx.players.filter((p) => p.active), oppPlayers)
    : ctx.players.filter((p) => p.active)
  const oppLabel = scrimmage ? oppLabelOf(ctx.players) : undefined
  const bCandidates = scrimmage ? activePlayers : undefined
  /** 選手ごとの色（F-22）。引退した選手も含めて決めるので、分析画面と同じ色になる */
  const colors = useMemo(() => playerColorMap(ctx.players), [ctx.players])

  /** 動かした列の境目（セットの id → 境目）。まだ動かしていないセットは GameSet の値か 3 等分（F-24） */
  const [movedSplits, setMovedSplits] = useState<ReadonlyMap<string, ColSplits>>(new Map())
  const colSplits = movedSplits.get(set.id) ?? colSplitsOf(set)
  const moveSplits = (splits: ColSplits) => setMovedSplits((m) => new Map(m).set(set.id, splits))
  const commitSplits = (splits: ColSplits) => {
    if (!onSaveColSplits) return
    onSaveColSplits(set.id, splits).catch((e: unknown) => {
      console.error(e)
      setSaveError('列の境目を保存できませんでした。もう一度動かしてください')
    })
  }

  const records = recordsOf(set.id)
  /** このセットの直前のサーブの着弾点（F-22「記録画面は直前の数本」） */
  const recentMarks = recentServeMarks(records?.serves ?? [], ctx.players, colors)
  const points = records?.points ?? []
  const plays: PlayRecord[] = records
    ? [...records.serves, ...records.receptions, ...records.attacks, ...(records.oppAttacks ?? [])]
    : []
  // この端末で切り替えていなければ、得点がないうちは最初の1本からサーブ権を決める（ほかの端末で切り替えた分も分かる）
  const startServing = points.length === 0 ? startServingOf(records?.serves ?? [], records?.receptions ?? []) : null
  const state = rallyStateOf(
    points,
    override?.setId === set.id ? override : startServing ? { serving: startServing, atPoints: 0 } : null,
  )
  const winners = setWinnersOf(
    ctx.sets.map((s) => recordsOf(s.id)?.points ?? []),
    bestOf,
    match.setPoints,
  )
  const winner = winners[setIndex] ?? null
  const matchOver = matchWinner(winners, bestOf) !== null
  const lastPlay = records
    ? latestOf<PlayRecord>(records.serves, records.receptions, records.attacks, records.oppAttacks ?? [])
    : null
  const shown = view ?? state.serving
  const rally = inRally(lastPlay, points)
  const latestAt = latestOf<{ recordedAt: string }>(lastPlay ? [lastPlay] : [], points)?.recordedAt ?? null
  useEffect(() => {
    noteLatestRecordedAt(latestAt)
    return () => noteLatestRecordedAt(null)
  }, [latestAt])

  /**
   * レシーブ係の結果を待っている1本（6 章「係の順番」）。そのあとにサーブや次の1本が始まっていたら待たない。
   * 待つあいだにスパイク係がアタックを先に記録しても、レシーブ係は結果を足せる
   */
  const lastBall = records
    ? latestOf<PlayRecord>(records.serves, records.receptions, records.oppAttacks ?? [])
    : null
  const waitingReception = lastBall?.kind === 'reception' && lastBall.result === 'in' ? lastBall : null
  const waitingSpike = lastBall?.kind === 'opp_attack' && lastBall.result === 'in' ? lastBall : null
  const waitingRec = waitingReception ?? waitingSpike
  const waiting = waitingRec && (role === 'reception' || (rally && waitingRec === lastPlay)) ? waitingRec.kind : null
  const progress = `${lastPlay?.clientId ?? ''}:${points.length}`

  /** サーブ係が任意項目を足す1本：いまのラリーの相手のサーブか、すぐに終わった直前の1本（自分で選んだとき・先に記録されたとき） */
  const rallyServe = rally && lastBall ? (records?.receptions.at(-1) ?? null) : null
  const currentServe =
    rallyServe && rallyServe.recordedAt > (points.at(-1)?.recordedAt ?? '') ? rallyServe : null
  const endedServe = !rally && lastPlay?.kind === 'reception' ? lastPlay : null
  const attachEnded =
    endedServe !== null &&
    (attach?.id === endedServe.clientId ? attach.on : !touched.has(endedServe.clientId) && noServeInfo(endedServe))
  const serveTarget = currentServe ?? (attachEnded ? endedServe : null)

  /** スパイク係がコースを足せる1本：結果待ちの1本か、レシーブ係が先に記録した直前の1本 */
  const lastSpike = lastPlay?.kind === 'opp_attack' ? lastPlay : null
  const attachSpike = lastSpike !== null && attach?.id === lastSpike.clientId && attach.on
  const spikeUnclaimed =
    lastSpike !== null && lastSpike.result !== 'in' && !touched.has(lastSpike.clientId) && noSpikeInfo(lastSpike)
  const spikeTarget = role === 'rally' && (attachSpike || waitingSpike === lastSpike) ? lastSpike : null
  /**
   * 相手が打ってくる番か。自チームのサーブのあとはアタック欄を閉じておき（部活フィードバック）、
   * 代わりに相手のスパイクの欄（F-25）を開く。拾ったら（A〜D）自チームの番になりアタック欄が開く
   */
  const turn = rallyTurnOf(lastPlay)
  const rallyTab: RallyTab =
    lastPlay && rallyChoice?.after === lastPlay.clientId
      ? rallyChoice.tab
      : turn === 'us'
        ? 'attack'
        : 'dig'
  /** 押したタブを開く。開いているタブを押し直したら閉じる */
  const openRallyTab = (tab: Exclude<RallyTab, null>) => {
    // スパイク係は欄を閉じられない（閉じても攻撃している側の欄が出る）ので、押し直しても開いたままにする
    const close = tab === rallyTab && role !== 'rally'
    if (lastPlay) setRallyChoice({ after: lastPlay.clientId, tab: close ? null : tab })
  }
  /** 出す入力欄。担当（role.ts）とラリーの状態から決める */
  const panelState = {
    role,
    showList,
    rally,
    rallyTab,
    turn,
    shown,
    waiting,
    tabChosen: lastPlay !== null && rallyChoice?.after === lastPlay.clientId,
    early: early === progress,
    attaching: role === 'rally' ? attachSpike : role === 'reception' && view === 'opp',
  }
  const panel = visiblePanel(panelState)
  const canStartEarly = role === 'reception' && panel === 'none' && earlyPanelOf(panelState) !== null
  const showAttack = panel === 'attack'
  const showDig = panel === 'dig' || panel === 'digResult'
  /** ラリー中の欄（アタック・相手のスパイク）を出しているあいだは、サーブ・レシーブの欄を隠す */
  const showRallyInput = showAttack || showDig

  const savePlay = (rec: PlayRecord, part?: RecordPart) => {
    setSaveError(null)
    const before = plays.find((p) => p.clientId === rec.clientId)
    /** レシーブ係がレシーブ待ちの1本に結果を足した */
    const completed = part === 'receive' && before !== undefined && before === waitingRec
    save(rec, part)
    setTouched((t) => (t.has(rec.clientId) ? t : new Set(t).add(rec.clientId)))
    // 終わった1本に足しているあいだは、その欄を開いておく。いまのラリーの1本なら、終わったら次の入力に進む
    if (part === 'ball' && (rec.clientId === endedServe?.clientId || attachSpike)) setAttach({ id: rec.clientId, on: true })
    if (rec.kind !== 'attack') setLastSaved(rec)
    if (completed) {
      // 結果より先にアタックが記録されていたら、前のレシーブの評価を付け直す
      for (const a of relinkAttacks(plays.map((p) => (p.clientId === rec.clientId ? rec : p)))) save(a)
      // 待つあいだに得点が入っていたら（数字のタップなど）、このラリーの得点はもうあるので足さない
      if (points.some((p) => p.recordedAt > rec.recordedAt)) return
    }
    // 付け足し（同じ clientId の上書き）では得点を足さない（−1 で消した得点が戻らないように）
    if (before && !completed) return
    // state・plays は保存した記録を通知を待たずに重ねたもの（useMatchRecords）なので、続けて押しても古くならない
    const pt = autoPoint(rec, state, points, newIds())
    // セットが終わったあとは得点を足さない（26-23 を作らない。lib/rally の applyPointInSet と同じ考え）
    if (pt && !winner) save(pt)
    setView(null)
  }

  const plus = (side: Side) => {
    if (winner) return
    setSaveError(null)
    save(makePoint(state, side, 'manual', null, { ...newIds(), setId: set.id }))
    setView(null)
  }

  /** 記録を消す。消したレシーブの直後のアタックの prevReception も付け直す */
  const removeIds = (ids: readonly string[]) => {
    for (const id of ids) remove(id)
    setRemoved((r) => new Set([...r, ...ids]))
    for (const a of relinkAttacks(plays.filter((p) => !ids.includes(p.clientId)))) save(a)
    // 得点が減ったときだけ、手動のサーブ権の切替をやめる（残りの得点から決める）
    if (points.some((p) => ids.includes(p.clientId))) setOverride(null)
  }

  const minus = (side: Side) => {
    const pt = lastPointOf(points, side)
    if (!pt) return
    // 自動の得点なら元の1本（エース・ミスなど）も消す。得点だけ消すと集計にエースが残る
    const source = plays.find((p) => p.clientId === pt.sourceId)
    const ids = source ? idsToRemove(source, points) : [pt.clientId]
    removeIds(ids)
    // −1 ではサーブ権を変えない
    const rest = points.filter((p) => !ids.includes(p.clientId)).length
    setOverride({ setId: set.id, serving: state.serving, atPoints: rest })
  }

  const entries = entriesOf(records)
  const lastEntry = entries.at(-1) ?? null

  /** 1本（または手動の得点）を消す。その1本の得点も消えて、サーブ権は残りの得点から決まる */
  const removeEntry = (entry: Entry) => removeIds(idsToRemove(entry, points))

  /** 評価の修正。直後のアタックの prevReception も付け直す */
  const editEntry = (entry: Entry) => {
    // 相手のサーブ・スパイクは評価だけを直す（ほかの係が同時に足した項目を消さない。F-14）
    save(entry, entry.kind === 'reception' || entry.kind === 'opp_attack' ? 'receive' : undefined)
    if (entry.kind === 'point') return
    for (const a of relinkAttacks(plays.map((p) => (p.clientId === entry.clientId ? entry : p)))) save(a)
  }

  const switchServing = (side: Side) => {
    setView(null)
    if (side === state.serving) return
    setOverride({ setId: set.id, serving: toggleServing(state).serving, atPoints: points.length })
  }

  const goToSet = (index: number) => {
    setAdvancedTo(index)
    setOverride(null)
    setView(null)
    setLastSaved(null)
  }

  /** 次のセットがまだなければ作ってから進む */
  const nextSet = () => {
    const index = setIndex + 1
    if (index < ctx.sets.length) {
      goToSet(index)
      return
    }
    setCreatingSet(true)
    setSaveError(null)
    onNextSet()
      .then(() => goToSet(index))
      .catch((e: unknown) => {
        console.error(e)
        setSaveError('次のセットを作れませんでした。電波を確かめて、もう一度押してください')
      })
      .finally(() => setCreatingSet(false))
  }

  // サーブ権が移って入力欄が替わっても、直前の1本に付け足せるようにする
  const attachSide =
    lastSaved && lastSaved.setId === set.id && !removed.has(lastSaved.clientId) && canAttach(lastSaved)
      ? panelOf(lastSaved)
      : null

  const attachText = attachSide === 'us' ? 'サーブ' : role === 'serve' ? '相手のサーブ' : 'レシーブ'
  /** 係の端末では、付け足せるときだけボタンを出す */
  const canOpenAttach =
    attachSide !== null &&
    (role === 'reception'
      ? panel === 'none'
      : attachSide !== shown &&
        (role !== 'serve' || attachSide === 'us' || endedServe?.clientId === lastSaved?.clientId))

  return (
    <section className="record" aria-label={`${match.date} ${oppName}`}>
      {/* 得点・サーブ権・ラリー中の案内。iPad の横向きでは左の列に出す */}
      <div className="record-side">
        <header className="record-head">
          <span>
            vs {oppName}・第{set.setNo}セット
          </span>
          <button
            type="button"
            className="btn btn-sm"
            aria-label={`${bestOf}セットマッチ（押すと${bestOf === 3 ? 5 : 3}セットマッチに変える）`}
            onClick={() => changeBestOf(bestOf === 3 ? 5 : 3)}
          >
            {bestOf}セットマッチ
          </button>
          {pending > 0 && (
            <span className="pending">
              未送信 {pending}件
              <button type="button" className="btn btn-sm" onClick={() => void repo.retry()}>
                再送
              </button>
            </span>
          )}
          {onPractice && (
            <button type="button" className="btn btn-sm" onClick={onPractice}>
              練習モード
            </button>
          )}
          <label className="record-role">
            担当
            <select value={role} onChange={(e) => changeRole(e.target.value as RecordRole)}>
              {ROLES.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
        </header>
        {conflict && (
          <p className="error" role="alert">
            {conflict}
          </p>
        )}
        {saveError && (
          <p className="error" role="alert">
            {saveError}
          </p>
        )}

        <div className="scoreboard">
          <ScoreButton
            label="自チーム"
            score={state.ourScore}
            serving={state.serving === 'us'}
            onPlus={() => plus('us')}
            onMinus={() => minus('us')}
            locked={!canEditScore(role)}
          />
          <span className="score-sep">-</span>
          <ScoreButton
            label={oppName}
            score={state.oppScore}
            serving={state.serving === 'opp'}
            onPlus={() => plus('opp')}
            onMinus={() => minus('opp')}
            locked={!canEditScore(role)}
          />
        </div>

        {winner && (
          <div className="banner set-over">
            <span>
              セット終了 {state.ourScore}-{state.oppScore}（{winner === 'us' ? '勝ち' : '負け'}）
              {matchOver && '・試合終了'}
            </span>
            {!matchOver && setIndex < bestOf - 1 && (
              <button type="button" className="btn" disabled={creatingSet} onClick={nextSet}>
                次のセットへ
              </button>
            )}
          </div>
        )}

        <div className="row seg" role="group" aria-label="サーブ権">
          <button
            type="button"
            className="btn"
            aria-pressed={state.serving === 'us'}
            onClick={() => switchServing('us')}
          >
            自チームのサーブ
          </button>
          <button
            type="button"
            className="btn"
            aria-pressed={state.serving === 'opp'}
            onClick={() => switchServing('opp')}
          >
            相手のサーブ
          </button>
        </div>

        {rally && !showList && (role === 'all' || role === 'rally') && (
          <>
            <p className={turn === 'us' ? 'rally-hint' : 'rally-hint is-opp'}>
              {waiting
                ? 'ラリー中：レシーブの結果を待っています'
                : turn === 'us'
                  ? 'ラリー中（自チームの攻撃）：アタックを記録するか、得点したチームの数字をタップ'
                  : 'ラリー中（相手の攻撃）：相手のスパイクを記録するか、得点したチームの数字をタップ'}
            </p>
            <div className="row seg" role="group" aria-label="ラリー中の入力">
              <button
                type="button"
                className="btn btn-sm"
                aria-pressed={showAttack}
                onClick={() => openRallyTab('attack')}
              >
                自チームのアタック
              </button>
              <button
                type="button"
                className="btn btn-sm"
                aria-pressed={showDig}
                onClick={() => openRallyTab('dig')}
              >
                相手のスパイク
              </button>
              {role === 'all' && (
                <button
                  type="button"
                  className="btn btn-sm"
                  aria-pressed={rallyTab === 'serve'}
                  onClick={() => openRallyTab('serve')}
                >
                  {shown === 'us' ? 'サーブ' : 'レシーブ'}（付け足し）
                </button>
              )}
            </div>
          </>
        )}

        {/*
          直前の1本への付け足し。係の端末でも、サーブ権が移ったあとに自分の1本へ付け足せるように出す
          （この端末で保存した1本だけが対象なので、サーブ係ならサーブ、レシーブ係ならレシーブだけ）
        */}
        {!showList &&
          !showRallyInput &&
          (view !== null ? (
            <div className="row">
              <button type="button" className="btn btn-sm" onClick={() => setView(null)}>
                次の1本の入力に戻る
              </button>
            </div>
          ) : (
            canOpenAttach && (
              <div className="row">
                <button type="button" className="btn btn-sm" onClick={() => {
                    setView(attachSide)
                    if (lastSaved) setAttach({ id: lastSaved.clientId, on: true })
                  }}
                >
                  直前の1本（{attachText}）に付け足す
                </button>
              </div>
            )
          ))}

        {/* レシーブ係が先に記録した1本（または自分の直前の1本）に、打った側の項目を足す */}
        {panel === 'oppServe' && endedServe && (
          <div className="row">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setAttach({ id: endedServe.clientId, on: !attachEnded })}
            >
              {attachEnded ? '次の相手のサーブを入力する' : '直前の相手のサーブに付け足す'}
            </button>
          </div>
        )}
        {role === 'rally' && !showList && (attachSpike || spikeUnclaimed) && lastSpike && lastSpike.result !== 'in' && (
          <div className="row">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setAttach({ id: lastSpike.clientId, on: !attachSpike })}
            >
              {attachSpike ? '付け足しを終わる' : '直前の相手のスパイクにコースを足す'}
            </button>
          </div>
        )}
      </div>
      {/* 入力欄。iPad の横向きでは右の列に出す */}
      <div className="record-input">
        {showList && (
          <RecordList
            entries={entries}
            players={ctx.players}
            oppPlayers={oppPlayers}
            colSplits={colSplits}
            onRemove={removeEntry}
            onEdit={editEntry}
            onClose={() => setShowList(false)}
          />
        )}

        {/* 入力欄はどれも描いたまま隠し、一覧や付け足しに切り替えても入力途中の内容と直前の1本を残す */}
        {rally && (
          <div hidden={!showAttack}>
            <RallyPanel
              key={set.id}
              setId={set.id}
              players={activePlayers}
              prevReception={prevReceptionOf(lastPlay)}
              colSplits={colSplits}
              onSave={savePlay}
            />
          </div>
        )}
        {(rally || spikeTarget) && (
          <div hidden={panel !== 'dig'}>
            <DigPanel
              key={set.id}
              setId={set.id}
              players={activePlayers}
              oppPlayers={oppPlayers}
              onSave={savePlay}
              mode={role === 'rally' ? 'ball' : 'all'}
              target={spikeTarget}
              onAddOpp={onAddOpp}
              oppLabel={oppLabel}
              bCandidates={bCandidates}
            />
          </div>
        )}
        {panel === 'digResult' && (
          <DigPanel
            key={`${set.id}:result`}
            setId={set.id}
            players={activePlayers}
            oppPlayers={oppPlayers}
            onSave={savePlay}
            mode="receive"
            target={waitingSpike}
          />
        )}
        {panel === 'none' && (
          <div className="role-waiting">
            <p>{waitingText(role, panelState)}</p>
            {canStartEarly && (
              <button type="button" className="btn" onClick={() => setEarly(progress)}>
                先に記録する
              </button>
            )}
          </div>
        )}
        {role === 'serve' && (
          <div hidden={panel !== 'oppServe'}>
            <OppServePanel
              key={set.id}
              setId={set.id}
              oppPlayers={oppPlayers}
              onSave={savePlay}
              target={serveTarget}
              onAddOpp={onAddOpp}
              oppLabel={oppLabel}
              bCandidates={bCandidates}
            />
          </div>
        )}
        <div hidden={panel !== 'serve'}>
          <ServePanel
            key={set.id}
            setId={set.id}
            players={activePlayers}
            oppPlayers={oppPlayers}
            onSave={savePlay}
            removed={removed}
            onAddOpp={onAddOpp}
            oppLabel={oppLabel}
            bCandidates={bCandidates}
            recentMarks={recentMarks}
            colSplits={colSplits}
            onColSplitsChange={moveSplits}
            onColSplitsCommit={commitSplits}
          />
        </div>
        <div hidden={panel !== 'reception'}>
          <ReceptionPanel
            key={set.id}
            setId={set.id}
            players={activePlayers}
            oppPlayers={oppPlayers}
            onSave={savePlay}
            receiveOnly={role === 'reception' || waiting === 'reception'}
            waiting={waiting === 'reception' ? waitingReception : null}
            attachOnly={panelState.attaching && waiting === null}
            removed={removed}
            onAddOpp={onAddOpp}
            oppLabel={oppLabel}
            bCandidates={bCandidates}
          />
        </div>

      </div>
      <footer className="record-foot">
        <span className="num last-entry">
          {lastEntry ? describeEntry(lastEntry, ctx.players, oppPlayers, colSplits) : '—'}
        </span>
        <button
          type="button"
          className="btn btn-sm"
          disabled={!lastEntry}
          onClick={() => lastEntry && removeEntry(lastEntry)}
        >
          取消
        </button>
        <button
          type="button"
          className="btn btn-sm"
          aria-pressed={showList}
          onClick={() => setShowList((v) => !v)}
        >
          一覧
        </button>
      </footer>
    </section>
  )
}

// 記録の保存と読み込み。画面はこのインターフェースだけを使い、Supabase を直接呼ばない。
// 本物は lib/data（ひろし、T-14・T-15）。画面を作るあいだは createFakeRecordRepository を使う。
import type {
  AnyRecord,
  AttackRecord,
  OppAttackRecord,
  PointRecord,
  ReceptionRecord,
  RecordPart,
  ServeRecord,
  TouchRecord,
} from './records.ts'

export interface SetRecords {
  setId: string
  serves: ServeRecord[]
  receptions: ReceptionRecord[]
  attacks: AttackRecord[]
  /** 相手のスパイクと自チームのレシーブ。古いデータ・フェイクでは未設定のことがある */
  oppAttacks?: OppAttackRecord[]
  /** 矢印（F-28）。古いデータ・フェイクでは未設定のことがある */
  touches?: TouchRecord[]
  points: PointRecord[]
}

/** 呼ぶと購読をやめる */
export type Unsubscribe = () => void

/**
 * 同時記録の担当を知らせ合う（F-14、T-42）。同じ試合を開いている端末どうしで、担当を伝える。
 * 担当の値（'all'・'serve' など）は画面が決め、ここでは中身を見ない
 */
export interface RoleChannel {
  /** この端末の担当を知らせる。担当を変えたら、もう一度呼ぶ */
  announce(role: string): void
  /** 知らせるのをやめる（画面を閉じた） */
  leave(): void
}

export interface RecordRepository {
  /**
   * 保存する。送れなくても失敗にせず、送信待ちに残す。同じ clientId は上書きする。
   * part を渡すと、すでにある記録のその係の項目だけを書き換え、ほかの係の項目には触れない
   * （相手のサーブ・相手のスパイク・矢印だけ。F-14・F-28「ほかの係の項目を消さない」）。
   * レシーブ待ち（result が in）の保存は、もう結果が入っている記録をレシーブ待ちに戻さない。
   * 詳細がまだない矢印の保存（送り直しなど）は、もう入っている詳細を消さない
   */
  save(rec: AnyRecord, part?: RecordPart): Promise<void>
  remove(clientId: string): Promise<void>
  listBySet(setId: string): Promise<SetRecords>
  /** その試合のセットの記録が変わるたびに呼ぶ。登録した直後にも1回呼ぶ */
  subscribe(matchId: string, onChange: (sets: SetRecords[]) => void): Unsubscribe
  /** 未送信の件数が変わるたびに呼ぶ。登録した直後にも1回呼ぶ */
  subscribePending(onChange: (count: number) => void): Unsubscribe
  /** 未送信の記録をすぐに送り直す */
  retry(): Promise<void>
  /**
   * 同じ試合を開いているほかの端末の担当を受け取る（F-14、T-42）。変わるたびに呼ぶ。
   * others は自分の端末を除いた担当（同じ担当の端末が2台なら2つ入る）。
   * なければ（デモ・フェイク）、二重記録の注意は出さない
   */
  joinRoles?(matchId: string, onChange: (others: readonly string[]) => void): RoleChannel
}

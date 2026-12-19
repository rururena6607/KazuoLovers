// 1本ごとの記録。要件定義書 7 章のテーブル（serves・receptions・attacks・points）と同じ形。
// 座標はすべて記録する側から見た向きで、x は左端 0.0〜右端 1.0、y はネット側 0.0〜エンドライン 1.0。

/** サーブの種類（要件定義書 5 章「サーブの種類」） */
export type ServeType = 'float' | 'jump_float' | 'jump' | 'other'

/** ボールの速さ（サーブ・アタックの任意項目）。サーブは速い・遅い、アタックと相手のスパイクは強打・軟打の 2 段階 */
export type Speed = 'fast' | 'slow'

/** 打点（自チームのアタックの任意項目。F-26）。高い・低いの 2 段階 */
export type Height = 'high' | 'low'

/** レシーブ評価。A＝優、B＝良、C・D＝失敗（要件定義書 5 章） */
export type Grade = 'A' | 'B' | 'C' | 'D'

export type ServeResult = 'ace' | 'in' | 'miss'
export type MissType = 'net' | 'out' | 'other'

/** 自チームのサーブ1本 */
export interface ServeRecord {
  kind: 'serve'
  clientId: string
  setId: string
  serverId: string
  serveType: ServeType
  /** 自コートのエンドライン上の打った位置 */
  fromX: number | null
  /** 相手コートの着弾点。アウトは範囲外（例：1.1）も許す。ネットは null */
  toX: number | null
  toY: number | null
  result: ServeResult
  /** result が miss のときだけ */
  missType: MissType | null
  /** 試合で result が in のときだけ。練習では null */
  reception: Grade | null
  /** 受けた相手選手（opponent_players の id）。任意 */
  receiverId: string | null
  /** 練習モードで狙ったゾーン。試合では null */
  targetZone: number | null
  /** サーブの速さ。任意。ない（古い記録・入れなかった）ときは null か未設定 */
  speed?: Speed | null
  /** ISO 8601 */
  recordedAt: string
}

/**
 * ace＝被エース、opp_miss＝相手のサーブミス。
 * in＝レシーブ待ち：サーブは入ったが、レシーブ係の結果がまだ（F-14、6 章「係の順番」）。指標には入れない
 */
export type ReceptionResult = 'ace' | Grade | 'opp_miss' | 'in'

/** 相手のサーブ1本と、自チームのレシーブ */
export interface ReceptionRecord {
  kind: 'reception'
  clientId: string
  setId: string
  /** 受けた自チームの選手（players の id）。相手ミス・レシーブ待ちなら null */
  receiverId: string | null
  /** 相手サーバー（opponent_players の id）。任意 */
  oppServerId: string | null
  oppServeType: ServeType | null
  /** 相手がサーブを打った位置。相手コートのエンドライン上の横位置（記録する側から見て左端 0.0、右端 1.0）。任意 */
  oppServeFromX?: number | null
  /** 相手のサーブの速さ。任意 */
  oppServeSpeed?: Speed | null
  /** 自コートでレシーバーが触った位置。任意 */
  atX: number | null
  atY: number | null
  /** ace は被エース */
  result: ReceptionResult
  recordedAt: string
}

export type AttackType = 'left' | 'center' | 'right' | 'back' | 'other'
/** kill＝決定（得点）、continue＝継続、error＝ミス（失点）、blocked＝被ブロック（失点） */
export type AttackResult = 'kill' | 'continue' | 'error' | 'blocked'

/** 自チームのアタック1本 */
export interface AttackRecord {
  kind: 'attack'
  clientId: string
  setId: string
  attackerId: string
  attackType: AttackType | null
  isBack: boolean
  /** 打った位置（矢印の始点）。任意。自コート上の座標 */
  fromX?: number | null
  fromY?: number | null
  /** 打った方向（矢印の終点）。相手コート上の座標 */
  toX: number | null
  toY: number | null
  /** アタックの速さ。任意 */
  speed?: Speed | null
  /** アタックの打点。任意 */
  height?: Height | null
  result: AttackResult
  /** サーブレシーブからの攻撃なら、そのレシーブの評価。ラリー中の切り返しなら null */
  prevReception: Grade | null
  recordedAt: string
}

/**
 * 相手のスパイク1本と、自チームのレシーブ（ディグ）。
 * killed＝拾えず相手の得点、A〜D＝拾えた（サーブレシーブと同じ評価）、
 * in＝レシーブ待ち：スパイク係がコースを入れ、レシーブ係の結果がまだ（F-14、6 章「係の順番」）。指標には入れない。
 * blocked＝自チームのブロックで得点、opp_error＝相手のアタックミス（自チームの得点）
 */
export type OppAttackResult = 'killed' | Grade | 'blocked' | 'opp_error' | 'in'

export interface OppAttackRecord {
  kind: 'opp_attack'
  clientId: string
  setId: string
  /** 打った相手選手（opponent_players の id）。任意 */
  hitterId: string | null
  /** 拾った（触った）自チームの選手（players の id）。blocked ならブロックした選手。任意 */
  diggerId: string | null
  /** 相手が打った位置（矢印の始点）。相手コート上の座標。任意 */
  fromX: number | null
  fromY: number | null
  /** 落ちた位置・拾った位置（矢印の終点）。自コート上の座標。任意 */
  toX: number | null
  toY: number | null
  speed: Speed | null
  result: OppAttackResult
  recordedAt: string
}

export type Side = 'us' | 'opp'

export type PointCause =
  | 'ace' // 自チームのサービスエース
  | 'serve_miss' // 自チームのサーブミス
  | 'opp_miss' // 相手のサーブミス
  | 'aced' // 被エース
  | 'kill' // 自チームのアタック決定
  | 'attack_error' // 自チームのアタックミス
  | 'blocked' // 自チームの被ブロック
  | 'opp_kill' // 相手のアタック決定（拾えず失点）
  | 'opp_attack_error' // 相手のアタックミス（自チームの得点）
  | 'opp_blocked' // 相手のアタックを自チームがブロック（自チームの得点。blocked は自チームの被ブロック）
  | 'touch' // ラリーの最後の矢印から自動で決まった（F-28）
  | 'foul' // 反則のボタン（F-28。ネットタッチ・4回タッチ・ローテーションのミスなど）
  | 'manual' // 得点の数字をタップ

/** 1点ずつの得点 */
export interface PointRecord {
  kind: 'point'
  clientId: string
  setId: string
  side: Side
  cause: PointCause
  /** 元になったサーブ・レシーブ・アタックの clientId。矢印のラリーなら、最後の矢印の clientId。どれもなければ null */
  sourceId: string | null
  /** その1点が入ったあとの得点 */
  ourScore: number
  oppScore: number
  recordedAt: string
}

/**
 * ボールに触った1回で何をしたか（F-28）。serve はラリーの最初の矢印だけ。
 * return＝返球（スパイク・フェイント以外で相手コートに返した）
 */
export type TouchAction = 'serve' | 'spike' | 'feint' | 'return' | 'block' | 'receive' | 'dig' | 'toss'

/** トスの評価。良い・悪いの 2 段階 */
export type TossQuality = 'good' | 'bad'

/**
 * ボールに触った1回＝矢印1本（F-28）。始点は触った位置、終点はボールが次に行った位置。
 * 矢印担当が始点・終点までを作り、詳細担当があとから誰が・何を・どうやったかを足す（RecordPart の detail）。
 * 座標は、どちらのコートか（fromSide・toSide）と、そのコートでの位置。アウトは範囲外（例：1.1）
 */
export interface TouchRecord {
  kind: 'touch'
  clientId: string
  setId: string
  /** 同じラリーの矢印で同じ値（UUID） */
  rallyId: string
  /** ラリーの中で何本目か。1 から。1 本目がサーブ */
  no: number
  /** 触ったチーム（始点のあるコート） */
  fromSide: Side
  fromX: number
  fromY: number
  /** 終点のあるコート。アウトなら、どちらのコートの外か */
  toSide: Side
  toX: number
  toY: number
  /** 触った自チームの選手（players の id）。相手の矢印では、いつも null */
  playerId: string | null
  action: TouchAction | null
  /** サーブのときだけ */
  serveType: ServeType | null
  /** サーブ（速い・遅い）と、スパイク・フェイント（強打・軟打）のときだけ */
  speed: Speed | null
  /** スパイク・フェイントの打点 */
  height: Height | null
  /** レシーブ・ディグの評価 */
  grade: Grade | null
  /** トスの評価 */
  toss: TossQuality | null
  recordedAt: string
}

/**
 * 2人で1件を入れる記録の、係ごとの項目（F-14・F-28）。
 * ball＝打った側（誰が・種類・打った位置・速さ・コース）、receive＝受けた側（受けた選手・受けた位置・結果）：相手のサーブ・相手のスパイク。
 * detail＝詳細担当の項目（誰が・何を・どうやったか）：矢印（TouchRecord）
 */
export type RecordPart = 'ball' | 'receive' | 'detail'

export type PlayRecord = ServeRecord | ReceptionRecord | AttackRecord | OppAttackRecord
export type AnyRecord = PlayRecord | TouchRecord | PointRecord

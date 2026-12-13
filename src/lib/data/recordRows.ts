// 記録（contracts）と、テーブル（serves・receptions・attacks・points）の行との変換。
// 列は supabase/migrations の初期スキーマと同じ。id と created_by は Supabase が入れるので扱わない。
import type {
  AnyRecord,
  AttackRecord,
  OppAttackRecord,
  PointRecord,
  ReceptionRecord,
  RecordPart,
  ServeRecord,
  SetRecords,
} from '../../contracts/index.ts'
import { isSplitRecord, partFields } from './recordParts.ts'

export const TABLES = {
  serve: 'serves',
  reception: 'receptions',
  attack: 'attacks',
  oppAttack: 'opp_attacks',
  point: 'points',
} as const

export type RecordTable = (typeof TABLES)[keyof typeof TABLES]

export interface ServeRow {
  client_id: string
  set_id: string
  server_id: string
  serve_type: ServeRecord['serveType']
  from_x: number | null
  to_x: number | null
  to_y: number | null
  target_zone: number | null
  speed: ServeRecord['speed']
  height: ServeRecord['height']
  result: ServeRecord['result']
  miss_type: ServeRecord['missType']
  reception: ServeRecord['reception']
  receiver_id: string | null
  recorded_at: string
}

export interface ReceptionRow {
  client_id: string
  set_id: string
  receiver_id: string | null
  opp_server_id: string | null
  opp_serve_type: ReceptionRecord['oppServeType']
  opp_serve_speed: ReceptionRecord['oppServeSpeed']
  opp_serve_height: ReceptionRecord['oppServeHeight']
  at_x: number | null
  at_y: number | null
  result: ReceptionRecord['result']
  recorded_at: string
}

export interface AttackRow {
  client_id: string
  set_id: string
  attacker_id: string
  attack_type: AttackRecord['attackType']
  is_back: boolean
  from_x: number | null
  from_y: number | null
  to_x: number | null
  to_y: number | null
  speed: AttackRecord['speed']
  height: AttackRecord['height']
  result: AttackRecord['result']
  prev_reception: AttackRecord['prevReception']
  recorded_at: string
}

export interface OppAttackRow {
  client_id: string
  set_id: string
  hitter_id: string | null
  digger_id: string | null
  from_x: number | null
  from_y: number | null
  to_x: number | null
  to_y: number | null
  speed: OppAttackRecord['speed']
  result: OppAttackRecord['result']
  recorded_at: string
}

export interface PointRow {
  client_id: string
  set_id: string
  side: PointRecord['side']
  cause: PointRecord['cause']
  source_id: string | null
  our_score: number
  opp_score: number
  recorded_at: string
}

export type RecordRow = ServeRow | ReceptionRow | AttackRow | OppAttackRow | PointRow

/** 選ぶ列。行の型と同じ */
export const COLUMNS: Record<RecordTable, string> = {
  serves:
    'client_id,set_id,server_id,serve_type,from_x,to_x,to_y,target_zone,speed,height,result,miss_type,reception,receiver_id,recorded_at',
  receptions:
    'client_id,set_id,receiver_id,opp_server_id,opp_serve_type,opp_serve_speed,opp_serve_height,at_x,at_y,result,recorded_at',
  attacks:
    'client_id,set_id,attacker_id,attack_type,is_back,from_x,from_y,to_x,to_y,speed,height,result,prev_reception,recorded_at',
  opp_attacks:
    'client_id,set_id,hitter_id,digger_id,from_x,from_y,to_x,to_y,speed,result,recorded_at',
  points: 'client_id,set_id,side,cause,source_id,our_score,opp_score,recorded_at',
}

export function toRow(rec: AnyRecord): { table: RecordTable; row: RecordRow } {
  switch (rec.kind) {
    case 'serve':
      return {
        table: TABLES.serve,
        row: {
          client_id: rec.clientId,
          set_id: rec.setId,
          server_id: rec.serverId,
          serve_type: rec.serveType,
          from_x: rec.fromX,
          to_x: rec.toX,
          to_y: rec.toY,
          target_zone: rec.targetZone,
          speed: rec.speed ?? null,
          height: rec.height ?? null,
          result: rec.result,
          miss_type: rec.missType,
          reception: rec.reception,
          receiver_id: rec.receiverId,
          recorded_at: rec.recordedAt,
        },
      }
    case 'reception':
      return {
        table: TABLES.reception,
        row: {
          client_id: rec.clientId,
          set_id: rec.setId,
          receiver_id: rec.receiverId,
          opp_server_id: rec.oppServerId,
          opp_serve_type: rec.oppServeType,
          opp_serve_speed: rec.oppServeSpeed ?? null,
          opp_serve_height: rec.oppServeHeight ?? null,
          at_x: rec.atX,
          at_y: rec.atY,
          result: rec.result,
          recorded_at: rec.recordedAt,
        },
      }
    case 'attack':
      return {
        table: TABLES.attack,
        row: {
          client_id: rec.clientId,
          set_id: rec.setId,
          attacker_id: rec.attackerId,
          attack_type: rec.attackType,
          is_back: rec.isBack,
          from_x: rec.fromX ?? null,
          from_y: rec.fromY ?? null,
          to_x: rec.toX,
          to_y: rec.toY,
          speed: rec.speed ?? null,
          height: rec.height ?? null,
          result: rec.result,
          prev_reception: rec.prevReception,
          recorded_at: rec.recordedAt,
        },
      }
    case 'opp_attack':
      return {
        table: TABLES.oppAttack,
        row: {
          client_id: rec.clientId,
          set_id: rec.setId,
          hitter_id: rec.hitterId,
          digger_id: rec.diggerId,
          from_x: rec.fromX,
          from_y: rec.fromY,
          to_x: rec.toX,
          to_y: rec.toY,
          speed: rec.speed,
          result: rec.result,
          recorded_at: rec.recordedAt,
        },
      }
    case 'point':
      return {
        table: TABLES.point,
        row: {
          client_id: rec.clientId,
          set_id: rec.setId,
          side: rec.side,
          cause: rec.cause,
          source_id: rec.sourceId,
          our_score: rec.ourScore,
          opp_score: rec.oppScore,
          recorded_at: rec.recordedAt,
        },
      }
  }
}

/** 記録の項目の名前（oppServeType）を、列の名前（opp_serve_type）に直す */
const columnOf = (field: string) => field.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)

/** その係の項目だけの行。ほかの係の列には触れない（F-14、recordParts.ts） */
export function partRow(rec: AnyRecord, part: RecordPart): Record<string, unknown> {
  const values: Record<string, unknown> = { ...toRow(rec).row }
  if (!isSplitRecord(rec)) return values
  const columns = new Set(partFields(rec, part).map(columnOf))
  return Object.fromEntries(Object.entries(values).filter(([column]) => columns.has(column)))
}

/** Supabase は '2026-10-15T10:00:01+00:00' の形で返すので、端末で作る ISO 8601（…Z）にそろえる */
const iso = (t: string) => new Date(t).toISOString()

export function serveFromRow(r: ServeRow): ServeRecord {
  return {
    kind: 'serve',
    clientId: r.client_id,
    setId: r.set_id,
    serverId: r.server_id,
    serveType: r.serve_type,
    fromX: r.from_x,
    toX: r.to_x,
    toY: r.to_y,
    result: r.result,
    missType: r.miss_type,
    reception: r.reception,
    receiverId: r.receiver_id,
    targetZone: r.target_zone,
    speed: r.speed,
    height: r.height,
    recordedAt: iso(r.recorded_at),
  }
}

export function receptionFromRow(r: ReceptionRow): ReceptionRecord {
  return {
    kind: 'reception',
    clientId: r.client_id,
    setId: r.set_id,
    receiverId: r.receiver_id,
    oppServerId: r.opp_server_id,
    oppServeType: r.opp_serve_type,
    oppServeSpeed: r.opp_serve_speed,
    oppServeHeight: r.opp_serve_height,
    atX: r.at_x,
    atY: r.at_y,
    result: r.result,
    recordedAt: iso(r.recorded_at),
  }
}

export function attackFromRow(r: AttackRow): AttackRecord {
  return {
    kind: 'attack',
    clientId: r.client_id,
    setId: r.set_id,
    attackerId: r.attacker_id,
    attackType: r.attack_type,
    isBack: r.is_back,
    fromX: r.from_x,
    fromY: r.from_y,
    toX: r.to_x,
    toY: r.to_y,
    speed: r.speed,
    height: r.height,
    result: r.result,
    prevReception: r.prev_reception,
    recordedAt: iso(r.recorded_at),
  }
}

export function oppAttackFromRow(r: OppAttackRow): OppAttackRecord {
  return {
    kind: 'opp_attack',
    clientId: r.client_id,
    setId: r.set_id,
    hitterId: r.hitter_id,
    diggerId: r.digger_id,
    fromX: r.from_x,
    fromY: r.from_y,
    toX: r.to_x,
    toY: r.to_y,
    speed: r.speed,
    result: r.result,
    recordedAt: iso(r.recorded_at),
  }
}

export function pointFromRow(r: PointRow): PointRecord {
  return {
    kind: 'point',
    clientId: r.client_id,
    setId: r.set_id,
    side: r.side,
    cause: r.cause,
    sourceId: r.source_id,
    ourScore: r.our_score,
    oppScore: r.opp_score,
    recordedAt: iso(r.recorded_at),
  }
}

/** テーブルの行を記録に戻す（Realtime で届いた行に使う） */
export function recordFromRow(table: RecordTable, row: RecordRow): AnyRecord {
  switch (table) {
    case 'serves':
      return serveFromRow(row as ServeRow)
    case 'receptions':
      return receptionFromRow(row as ReceptionRow)
    case 'attacks':
      return attackFromRow(row as AttackRow)
    case 'opp_attacks':
      return oppAttackFromRow(row as OppAttackRow)
    case 'points':
      return pointFromRow(row as PointRow)
  }
}

export const emptySetRecords = (setId: string): SetRecords => ({
  setId,
  serves: [],
  receptions: [],
  attacks: [],
  oppAttacks: [],
  points: [],
})

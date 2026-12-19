-- T-58 矢印の記録（F-28、要件定義書 7 章）
-- ボールに触った1回を1行で残す表（touches）と、その得点の理由（touch・foul）を足す。
-- 既存の表の行は変えない・消さない。流すのは1回だけ（README）。途中で失敗したら、何も変わらない。

begin;

-- from・to はどちらのコートの座標か（side）と、その位置。座標は記録する側から見た向きで、アウトは範囲外の値。
-- action から後ろの列は詳細担当があとから入れるので、すべて空でよい
create table public.touches (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null unique,
  set_id      uuid not null references public.sets (id) on delete cascade,
  rally_id    uuid not null,
  no          smallint not null check (no >= 1),
  from_side   text not null check (from_side in ('us', 'opp')),
  from_x      public.coord not null,
  from_y      public.coord not null,
  to_side     text not null check (to_side in ('us', 'opp')),
  to_x        public.coord not null,
  to_y        public.coord not null,
  player_id   uuid references public.players (id) on delete set null,
  action      text check (action in ('serve', 'spike', 'feint', 'return', 'block', 'receive', 'dig', 'toss')),
  serve_type  text check (serve_type in ('float', 'jump_float', 'jump', 'other')),
  speed       text check (speed in ('fast', 'slow')),
  height      text check (height in ('high', 'low')),
  grade       text check (grade in ('A', 'B', 'C', 'D')),
  toss        text check (toss in ('good', 'bad')),
  recorded_at timestamptz not null,
  created_by  uuid default auth.uid() references auth.users (id) on delete set null,
  -- 相手が触った矢印では、選手を選ばない
  check (player_id is null or from_side = 'us')
);
create index touches_set_id_idx on public.touches (set_id);

alter table public.touches enable row level security;

-- ほかの記録と同じ：セットが自分のチームのもので、触った選手も同じチームの選手であること
create policy touches_all on public.touches for all to authenticated
  using (private.is_member(private.team_of_set(set_id)))
  with check (
    private.is_member(private.team_of_set(set_id))
    and (player_id is null or private.team_of_player(player_id) = private.team_of_set(set_id))
  );

-- ほかの端末に反映する（T-25 と同じ）
alter publication supabase_realtime add table public.touches;

-- 得点の理由：touch（最後の矢印から自動）と foul（反則のボタン）
alter table public.points drop constraint points_cause_check;
alter table public.points
  add constraint points_cause_check check (cause in (
    'ace', 'serve_miss', 'opp_miss', 'aced', 'kill', 'attack_error', 'blocked',
    'opp_kill', 'opp_attack_error', 'opp_blocked', 'touch', 'foul', 'manual'
  ));

commit;

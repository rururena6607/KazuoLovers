-- T-58 の確認：矢印（touches）の RLS と制約、得点の理由（touch・foul）
-- 20261219000000_touches.sql を流したあとに、Supabase の SQL Editor に貼って実行する。
-- 最後に rollback するので、データは残らない。成功すると「T-58 OK」と表示される。

begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'rls-test-a@example.invalid'),
  ('00000000-0000-0000-0000-00000000000b', 'rls-test-b@example.invalid');
insert into public.teams (id, name) values
  ('10000000-0000-0000-0000-00000000000a', 'チームA'),
  ('10000000-0000-0000-0000-00000000000b', 'チームB');
insert into public.team_members (team_id, user_id, role) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'admin'),
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 'admin');
insert into public.players (id, team_id, number, name) values
  ('20000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', 7, 'Aの選手'),
  ('20000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000b', 7, 'Bの選手');
insert into public.matches (id, team_id, kind) values
  ('30000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', 'match'),
  ('30000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000b', 'match');
insert into public.sets (id, match_id, set_no) values
  ('40000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-00000000000a', 1),
  ('40000000-0000-0000-0000-00000000000b', '30000000-0000-0000-0000-00000000000b', 1);
insert into public.touches (client_id, set_id, rally_id, no, from_side, from_x, from_y, to_side, to_x, to_y, recorded_at) values
  (gen_random_uuid(), '40000000-0000-0000-0000-00000000000b', gen_random_uuid(), 1, 'us', 0.5, 1.1, 'opp', 0.5, 0.5, now());

-- ここから部員Aとしてふるまう
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

do $$
declare n int;
begin
  select count(*) into n from public.touches;
  if n <> 0 then raise exception '確認1 失敗：チームBの矢印が見える'; end if;

  -- 矢印担当が始点・終点だけを作る（アウトは範囲外の値）
  insert into public.touches (client_id, set_id, rally_id, no, from_side, from_x, from_y, to_side, to_x, to_y, recorded_at)
  values ('70000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-00000000000a', '80000000-0000-0000-0000-00000000000a',
          1, 'us', 0.5, 1.25, 'opp', 1.25, 0.5, now());

  -- 詳細担当が足した項目は、矢印担当が送り直しても消えない
  update public.touches set player_id = '20000000-0000-0000-0000-00000000000a', action = 'serve', serve_type = 'float', speed = 'fast'
  where client_id = '70000000-0000-0000-0000-00000000000a';
  insert into public.touches (client_id, set_id, rally_id, no, from_side, from_x, from_y, to_side, to_x, to_y, recorded_at)
  values ('70000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-00000000000a', '80000000-0000-0000-0000-00000000000a',
          1, 'us', 0.5, 1.25, 'opp', 1.25, 0.5, now())
  on conflict (client_id) do nothing;
  select count(*) into n from public.touches where action = 'serve' and speed = 'fast' and player_id is not null;
  if n <> 1 then raise exception '確認2 失敗：詳細担当の項目が消えた'; end if;

  -- チームBのセットには書けない
  begin
    insert into public.touches (client_id, set_id, rally_id, no, from_side, from_x, from_y, to_side, to_x, to_y, recorded_at)
    values (gen_random_uuid(), '40000000-0000-0000-0000-00000000000b', gen_random_uuid(), 1, 'us', 0.5, 0.5, 'opp', 0.5, 0.5, now());
    raise exception '確認3 失敗：チームBのセットに書けてしまった';
  exception when insufficient_privilege then null;
  end;

  -- チームBの選手が触ったとは書けない
  begin
    update public.touches set player_id = '20000000-0000-0000-0000-00000000000b'
    where client_id = '70000000-0000-0000-0000-00000000000a';
    raise exception '確認4 失敗：チームBの選手にできてしまった';
  exception when insufficient_privilege then null;
  end;

  -- 相手が触った矢印に、選手は入れられない
  begin
    insert into public.touches (client_id, set_id, rally_id, no, from_side, from_x, from_y, to_side, to_x, to_y, player_id, recorded_at)
    values (gen_random_uuid(), '40000000-0000-0000-0000-00000000000a', gen_random_uuid(), 1, 'opp', 0.5, 0.5, 'us', 0.5, 0.5,
            '20000000-0000-0000-0000-00000000000a', now());
    raise exception '確認5 失敗：相手の矢印に選手を入れられた';
  exception when check_violation then null;
  end;

  begin
    update public.touches set action = 'unknown' where client_id = '70000000-0000-0000-0000-00000000000a';
    raise exception '確認6 失敗：決められていない動作を書けてしまった';
  exception when check_violation then null;
  end;

  -- 得点の理由
  insert into public.points (client_id, set_id, side, cause, source_id, our_score, opp_score, recorded_at) values
    (gen_random_uuid(), '40000000-0000-0000-0000-00000000000a', 'opp', 'touch', '70000000-0000-0000-0000-00000000000a', 0, 1, now()),
    (gen_random_uuid(), '40000000-0000-0000-0000-00000000000a', 'us', 'foul', null, 1, 1, now());
end;
$$;

-- セットを消すと、矢印もいっしょに消える
reset role;
do $$
declare n int;
begin
  delete from public.sets where id = '40000000-0000-0000-0000-00000000000a';
  select count(*) into n from public.touches where set_id = '40000000-0000-0000-0000-00000000000a';
  if n <> 0 then raise exception '確認7 失敗：セットを消しても矢印が残る'; end if;
end;
$$;

-- 未ログイン（anon）には何も見えない
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$
declare n int;
begin
  select count(*) into n from public.touches;
  if n <> 0 then raise exception '確認8 失敗：未ログインで矢印が見える'; end if;
end;
$$;

select 'T-58 OK' as result;

rollback;

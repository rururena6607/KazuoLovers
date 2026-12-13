-- T-52 相手のスパイクを自チームがブロックして得点したときの記録（F-25、要件定義書 7 章）
-- opp_attacks.result に blocked、points.cause に opp_blocked を足す。
-- 既存の行は変えない。流すのは1回だけ（README）。途中で失敗したら、何も変わらない。

begin;

alter table public.opp_attacks drop constraint opp_attacks_result_check;
alter table public.opp_attacks
  add constraint opp_attacks_result_check
  check (result in ('killed', 'A', 'B', 'C', 'D', 'blocked', 'opp_error'));

alter table public.points drop constraint points_cause_check;
alter table public.points
  add constraint points_cause_check check (cause in (
    'ace', 'serve_miss', 'opp_miss', 'aced', 'kill', 'attack_error', 'blocked',
    'opp_kill', 'opp_attack_error', 'opp_blocked', 'manual'
  ));

commit;

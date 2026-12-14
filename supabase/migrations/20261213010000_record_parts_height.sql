-- T-54 係の分担（レシーブ待ち）と高さ、相手のサーブの速さ（F-14・F-26、要件定義書 7 章）
-- receptions・opp_attacks の result に in（レシーブ待ち）を足し、高さと相手のサーブの速さの列を足す。
-- 先に 20261213000000_opp_attack_block.sql（T-52）を流しておく。
-- 既存の行は変えない（足す列はすべて空でよい）。流すのは1回だけ（README）。途中で失敗したら、何も変わらない。

begin;

-- ---------------------------------------------------------------------------
-- 高さ（F-26）と、相手のサーブの速さ。どれも任意
-- ---------------------------------------------------------------------------

alter table public.serves
  add column height text check (height in ('high', 'low'));

alter table public.attacks
  add column height text check (height in ('high', 'low'));

alter table public.receptions
  add column opp_serve_speed  text check (opp_serve_speed in ('fast', 'slow')),
  add column opp_serve_height text check (opp_serve_height in ('high', 'low'));

-- ---------------------------------------------------------------------------
-- レシーブ待ち（F-14、6 章「係の順番」）：サーブ係・スパイク係が先に作り、レシーブ係が結果を足す
-- ---------------------------------------------------------------------------

alter table public.receptions drop constraint receptions_result_check;
alter table public.receptions
  add constraint receptions_result_check
  check (result in ('ace', 'A', 'B', 'C', 'D', 'opp_miss', 'in'));

-- 相手ミスとレシーブ待ち以外は、受けた選手がいる
alter table public.receptions drop constraint receptions_check;
alter table public.receptions
  add constraint receptions_check check (result in ('opp_miss', 'in') or receiver_id is not null);

alter table public.opp_attacks drop constraint opp_attacks_result_check;
alter table public.opp_attacks
  add constraint opp_attacks_result_check
  check (result in ('killed', 'A', 'B', 'C', 'D', 'blocked', 'opp_error', 'in'));

commit;

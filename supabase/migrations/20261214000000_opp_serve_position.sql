-- T-54 監督の返事（2026-12-14）の反映（F-14・F-26、要件定義書 7 章）
-- 相手がサーブを打った位置の列を足す。サーブの高さは残さないことになったので、前の SQL で足した列を消す。
-- 先に 20261213010000_record_parts_height.sql を流しておく。流すのは1回だけ（README）。途中で失敗したら、何も変わらない。
-- 消す2つの列は、公開したアプリがまだ一度も書いていない（高さの入力は公開前に外した）ので、記録は失われない。

begin;

-- 相手コートのエンドライン上の横位置（記録する側から見て左端 0.0、右端 1.0）。任意
alter table public.receptions
  add column opp_serve_from_x public.coord;

alter table public.serves drop column height;
alter table public.receptions drop column opp_serve_height;

commit;

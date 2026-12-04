-- ベータ用のプロモコード。20261204_isl_codes.sql を適用したあとに流す（本番へは受付が流す）。
-- 報酬: c=アウルム（st.c）50000、fill=素材を倉庫の上限まで・エネルギーをエネルギーの上限まで満たす。回数無制限・期限なし
insert into isl_codes (code, reward, max_uses, expires_at, note) values
  ('TAKEMIN', '{"c":50000,"fill":true}', null, null, 'ベータ配布'),
  ('AWAJIN',  '{"c":50000,"fill":true}', null, null, 'ベータ配布')
on conflict (code) do nothing;

-- ボット島を消す。st に {"bot": true} のある行と、その行が攻め手・守り手の isl_battles と isl_raids の行だけを消す。
-- 本物のプレイヤーの行は消さない（ボットとの戦いの履歴は消える）。
begin;
delete from isl_battles where attacker in (select id from isl_players where st @> '{"bot": true}'::jsonb) or defender in (select id from isl_players where st @> '{"bot": true}'::jsonb);
delete from isl_raids where attacker in (select id from isl_players where st @> '{"bot": true}'::jsonb) or defender in (select id from isl_players where st @> '{"bot": true}'::jsonb);
delete from isl_players where st @> '{"bot": true}'::jsonb;
commit;

-- 固定の島（島の絵の 13×13。rules.js の ISLE）への移し替え。tools/fixed-island-sql.mjs が作る。直接は編集しない。本番に流すのは人がやる。
-- ボット以外の行の st.blds の k と st.t（採取の記録）だけを、rules.js の migrateBlds と同じ決まりで直す（建物は建てられる草地へ、記録は新しい地形に合わせる）。変わった行だけ ver を +1 する。
-- st のほかの値・power・トロフィー・保護・名前・パスワード代わりの値には触れない（建物の場所は総合力に入らない）。何回流しても同じ結果になる。
-- 先に新しい rules.js（固定の島）の関数をデプロイすること。ボット島は update_bots_fixed.sql で作り直す。
-- 流す前の確かめ（本番の SQL エディタで、この順に）：
--   1. 戦闘中の行が無いこと：select count(*) from isl_battles where done = false;  が 0 件のときだけ流す（戦闘中の島の建物を動かすと、戦闘の結果が古い配置に書き戻される）。
--   2. 建物が草地78マスより多い島が無いこと：select id, jsonb_array_length(st->'blds') from isl_players where jsonb_array_length(st->'blds') > 78;  が 0 件か確かめる（多い島は、入りきらない建物が絵の外に残る）。
begin;
create or replace function pg_temp.isl_fix_blds(s jsonb) returns jsonb language plpgsql immutable as $fn$
declare
  grass int[] := array[193, 194, 196, 218, 219, 220, 221, 222, 223, 244, 246, 247, 248, 249, 250, 269, 273, 274, 275, 276, 277, 295, 300, 301, 302, 303, 321, 325, 326, 327, 328, 329, 347, 348, 349, 350, 351, 352, 353, 354, 355, 356, 357, 373, 374, 375, 376, 377, 378, 379, 380, 381, 382, 400, 401, 402, 403, 404, 405, 406, 426, 427, 429, 431, 432, 435, 459, 460, 461, 482, 483, 484, 485, 486, 487, 508, 509, 510]::int[];
  arr jsonb := coalesce(s->'blds', '[]'::jsonb);
  used int[] := '{}'; mv int[] := '{}';
  cap_of jsonb := '{"189":5,"190":5,"191":5,"192":8,"195":6,"216":5,"217":5,"241":5,"242":8,"243":8,"267":5,"268":8,"293":5,"294":8,"299":5,"304":5,"319":8,"320":8,"330":5,"331":5,"345":5,"346":5,"371":5,"372":5,"383":8,"398":5,"399":5,"407":5,"408":5,"409":8,"425":5,"428":5,"430":5,"433":5,"434":5,"452":5,"453":5,"454":5,"455":5,"456":5,"457":5,"458":5,"479":5,"480":5,"481":5}'::jsonb;
  tin jsonb := s->'t'; tout jsonb := '{}'::jsonb; key text; f int;
  n int := jsonb_array_length(arr); i int; k int; g int; best int; bd int; d int;
begin
  -- 採取の記録 st.t：資源でなくなったマスは捨て、資源のマスは新しい上限に丸める
  if jsonb_typeof(tin) = 'object' then
    for key in select jsonb_object_keys(tin) loop
      f := (cap_of->>key)::int;
      if f is not null then tout := tout || jsonb_build_object(key, jsonb_build_array(least((tin->key->>0)::numeric, f), tin->key->1)); end if;
    end loop;
    s := jsonb_set(s, '{t}', tout);
  end if;
  for i in 0 .. n - 1 loop
    k := (arr->i->>'k')::int;
    if (k = any(grass) or (jsonb_typeof(tin) = 'object' and cap_of ? k::text and tout->k::text->>0 = '0' and coalesce((tout->k::text->>1)::numeric, 0) = 0)) and not (k = any(used)) then used := used || k; else mv := mv || i; end if;
  end loop;
  foreach i in array mv loop
    k := (arr->i->>'k')::int; best := -1; bd := 2147483647;
    foreach g in array grass loop
      if not (g = any(used)) then
        d := (g % 26 - k % 26) * (g % 26 - k % 26) + (g / 26 - k / 26) * (g / 26 - k / 26);
        if d < bd then bd := d; best := g; end if;
      end if;
    end loop;
    if best >= 0 then arr := jsonb_set(arr, array[i::text, 'k'], to_jsonb(best)); used := used || best; end if;
  end loop;
  return jsonb_set(s, '{blds}', arr);
end
$fn$;
update isl_players set st = pg_temp.isl_fix_blds(st), ver = ver + 1 where not (st @> '{"bot": true}'::jsonb) and pg_temp.isl_fix_blds(st) <> st;
commit;

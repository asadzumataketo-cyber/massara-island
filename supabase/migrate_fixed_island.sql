-- 固定の島（島の絵の 13×13。rules.js の ISLE）への移し替え。tools/fixed-island-sql.mjs が作る。直接は編集しない。本番に流すのは人がやる。
-- ボット以外の行の st.blds の k だけを、rules.js の migrateBlds と同じ決まりで、建てられる草地へ移す。動いた行だけ ver を +1 する。
-- st のほかの値・power・トロフィー・保護・名前・パスワード代わりの値には触れない（建物の場所は総合力に入らない）。何回流しても同じ結果になる。
-- 先に新しい rules.js（固定の島）の関数をデプロイすること。ボット島は update_bots_fixed.sql で作り直す。
begin;
create or replace function pg_temp.isl_fix_blds(s jsonb) returns jsonb language plpgsql immutable as $fn$
declare
  grass int[] := array[193, 194, 196, 218, 219, 220, 221, 222, 223, 244, 246, 247, 248, 249, 250, 269, 273, 274, 275, 276, 277, 295, 300, 301, 302, 303, 321, 325, 326, 327, 328, 329, 347, 348, 349, 350, 351, 352, 353, 354, 355, 356, 357, 373, 374, 375, 376, 377, 378, 379, 380, 381, 382, 400, 401, 402, 403, 404, 405, 406, 426, 427, 429, 431, 432, 435, 459, 460, 461, 482, 483, 484, 485, 486, 487, 508, 509, 510]::int[];
  arr jsonb := coalesce(s->'blds', '[]'::jsonb);
  used int[] := '{}'; mv int[] := '{}';
  n int := jsonb_array_length(arr); i int; k int; g int; best int; bd int; d int;
begin
  for i in 0 .. n - 1 loop
    k := (arr->i->>'k')::int;
    if k = any(grass) and not (k = any(used)) then used := used || k; else mv := mv || i; end if;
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

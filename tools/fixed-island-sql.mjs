// 本番の島（isl_players.st）の建物を、固定の島（rules.js の ISLE）の建てられる草地へ移す SQL を書き出す。
// 使い方：node tools/fixed-island-sql.mjs   → supabase/migrate_fixed_island.sql（このツールは流さない。本番に流すのは人がやる）
// 中身は rules.js の migrateBlds と同じ決まり（草地にあって重ならない建物はそのまま、ほかは並び順にいちばん近い空いた草地へ。同じ距離なら k の小さい方。空きが無ければそのまま）。
// サーバーも読み込みのたびに migrateBlds をかけるので、この SQL は「まだ一度も開いていない島」を先にそろえたい時だけ使う。
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import * as G from '../rules.js';

export function toMigrateSql() {
  const T = G.genIsland(), grass = T.map((ty, k) => ty === 'grass' ? k : -1).filter(k => k >= 0);
  return [
    '-- 固定の島（島の絵の 13×13。rules.js の ISLE）への移し替え。tools/fixed-island-sql.mjs が作る。直接は編集しない。本番に流すのは人がやる。',
    '-- ボット以外の行の st.blds の k だけを、rules.js の migrateBlds と同じ決まりで、建てられる草地へ移す。動いた行だけ ver を +1 する。',
    '-- st のほかの値・power・トロフィー・保護・名前・パスワード代わりの値には触れない（建物の場所は総合力に入らない）。何回流しても同じ結果になる。',
    '-- 先に新しい rules.js（固定の島）の関数をデプロイすること。ボット島は update_bots_fixed.sql で作り直す。',
    'begin;',
    'create or replace function pg_temp.isl_fix_blds(s jsonb) returns jsonb language plpgsql immutable as $fn$',
    'declare',
    `  grass int[] := array[${grass.join(', ')}]::int[];`,
    "  arr jsonb := coalesce(s->'blds', '[]'::jsonb);",
    "  used int[] := '{}'; mv int[] := '{}';",
    '  n int := jsonb_array_length(arr); i int; k int; g int; best int; bd int; d int;',
    'begin',
    '  for i in 0 .. n - 1 loop',
    "    k := (arr->i->>'k')::int;",
    '    if k = any(grass) and not (k = any(used)) then used := used || k; else mv := mv || i; end if;',
    '  end loop;',
    '  foreach i in array mv loop',
    "    k := (arr->i->>'k')::int; best := -1; bd := 2147483647;",
    '    foreach g in array grass loop',
    '      if not (g = any(used)) then',
    `        d := (g % ${G.N} - k % ${G.N}) * (g % ${G.N} - k % ${G.N}) + (g / ${G.N} - k / ${G.N}) * (g / ${G.N} - k / ${G.N});`,
    '        if d < bd then bd := d; best := g; end if;',
    '      end if;',
    '    end loop;',
    "    if best >= 0 then arr := jsonb_set(arr, array[i::text, 'k'], to_jsonb(best)); used := used || best; end if;",
    '  end loop;',
    "  return jsonb_set(s, '{blds}', arr);",
    'end',
    '$fn$;',
    `update isl_players set st = pg_temp.isl_fix_blds(st), ver = ver + 1 where not (st @> '{"bot": true}'::jsonb) and pg_temp.isl_fix_blds(st) <> st;`,
    'commit;',
    ''
  ].join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(join(dirname(fileURLToPath(import.meta.url)), '../supabase/migrate_fixed_island.sql'), toMigrateSql());
  console.log('書き出しました：supabase/migrate_fixed_island.sql');
}

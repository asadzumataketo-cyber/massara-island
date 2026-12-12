// 本番の島（isl_players.st）の建物を、固定の島（rules.js の ISLE）の建てられる草地へ移す SQL を書き出す。
// 使い方：node tools/fixed-island-sql.mjs   → supabase/migrate_fixed_island.sql（このツールは流さない。本番に流すのは人がやる）
// 中身は rules.js の migrateBlds と同じ決まり（採取の記録を新しい地形に合わせ、草地か切り終えたマスにあって重ならない建物はそのまま、ほかは並び順にいちばん近い空いた草地へ）。
// サーバーも読み込みのたびに migrateBlds をかけるので、この SQL は「まだ一度も開いていない島」を先にそろえたい時だけ使う。
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import * as G from '../rules.js';

export function toMigrateSql() {
  const T = G.genIsland(), grass = T.map((ty, k) => ty === 'grass' ? k : -1).filter(k => k >= 0);
  const FULL = { forest: 5, rock: 8, ore: 6 }, full = {}; T.forEach((ty, k) => { if (FULL[ty]) full[k] = FULL[ty]; }); // rules.js の FULL と同じ（テストで確かめる）
  return [
    '-- 固定の島（島の絵の 13×13。rules.js の ISLE）への移し替え。tools/fixed-island-sql.mjs が作る。直接は編集しない。本番に流すのは人がやる。',
    '-- ボット以外の行の st.blds の k と st.t（採取の記録）だけを、rules.js の migrateBlds と同じ決まりで直す（建物は建てられる草地へ、記録は新しい地形に合わせる）。変わった行だけ ver を +1 する。',
    '-- st のほかの値・power・トロフィー・保護・名前・パスワード代わりの値には触れない（建物の場所は総合力に入らない）。何回流しても同じ結果になる。',
    '-- 先に新しい rules.js（固定の島）の関数をデプロイすること。ボット島は update_bots_fixed.sql で作り直す。',
    '-- 流す前の確かめ（本番の SQL エディタで、この順に）：',
    '--   1. 戦闘中の行が無いこと：select count(*) from isl_battles where done = false;  が 0 件のときだけ流す（戦闘中の島の建物を動かすと、戦闘の結果が古い配置に書き戻される）。',
    '--   2. 建物が草地78マスより多い島が無いこと：select id, jsonb_array_length(st->\'blds\') from isl_players where jsonb_array_length(st->\'blds\') > 78;  が 0 件か確かめる（多い島は、入りきらない建物が絵の外に残る）。',
    'begin;',
    'create or replace function pg_temp.isl_fix_blds(s jsonb) returns jsonb language plpgsql immutable as $fn$',
    'declare',
    `  grass int[] := array[${grass.join(', ')}]::int[];`,
    "  arr jsonb := coalesce(s->'blds', '[]'::jsonb);",
    "  used int[] := '{}'; mv int[] := '{}';",
    `  cap_of jsonb := '${JSON.stringify(full)}'::jsonb;`,
    "  tin jsonb := s->'t'; tout jsonb := '{}'::jsonb; key text; f int;",
    '  n int := jsonb_array_length(arr); i int; k int; g int; best int; bd int; d int;',
    'begin',
    '  -- 採取の記録 st.t：資源でなくなったマスは捨て、資源のマスは新しい上限に丸める',
    "  if jsonb_typeof(tin) = 'object' then",
    '    for key in select jsonb_object_keys(tin) loop',
    '      f := (cap_of->>key)::int;',
    "      if f is not null then tout := tout || jsonb_build_object(key, jsonb_build_array(least((tin->key->>0)::numeric, f), tin->key->1)); end if;",
    '    end loop;',
    "    s := jsonb_set(s, '{t}', tout);",
    '  end if;',
    '  for i in 0 .. n - 1 loop',
    "    k := (arr->i->>'k')::int;",
    "    if (k = any(grass) or (jsonb_typeof(tin) = 'object' and cap_of ? k::text and tout->k::text->>0 = '0' and coalesce((tout->k::text->>1)::numeric, 0) = 0)) and not (k = any(used)) then used := used || k; else mv := mv || i; end if;",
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

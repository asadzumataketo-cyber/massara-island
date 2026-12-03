// まっさら島 サーバー。すべての判定はここで行う（画面側は表示だけ）。
import { createClient } from 'jsr:@supabase/supabase-js@2';
import * as G from './rules.js';

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const J = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } });
class Err extends Error { }
const fail = (m: string) => { throw new Err(m); };
const islands = new Map<number, string[]>();
const T = (seed: number) => { if (!islands.has(seed)) islands.set(seed, G.genIsland(seed)); return islands.get(seed)!; };
async function sha(s: string) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
const cleanName = (s: unknown) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 12);
const iso = (ms: number) => new Date(ms).toISOString();

type Row = { id: string; name: string; st: any; ver: number; trophies: number; shield_until: string; secret_hash?: string };
async function load(id: string): Promise<Row> {
  const { data, error } = await sb.from('isl_players').select('id,name,st,ver,trophies,shield_until,secret_hash').eq('id', id).maybeSingle();
  if (error) throw error; if (!data) fail('プレイヤーが見つかりません'); return data as Row;
}
async function saveRow(row: Row, extra: Record<string, unknown> = {}) {
  const { data, error } = await sb.from('isl_players').update({ st: row.st, ver: row.ver + 1, trophies: row.trophies, power: G.power(row.st), last_seen: iso(Date.now()), ...extra })
    .eq('id', row.id).eq('ver', row.ver).select('id');
  if (error) throw error; return (data || []).length === 1;
}
function view(row: Row) {
  const st = row.st, now = Date.now();
  return { id: row.id, name: row.name, st, now, rates: G.rates(st), cap: G.cap(st), homes: G.homes(st), def: G.defense(st), workers: G.workers(st), trophies: row.trophies, shield: Math.max(0, Date.parse(row.shield_until) - now) };
}
// 自分の島を読み込み→時間を進める→処理→保存（競合したらやり直し）
async function mine(id: string, secret: string, fn: (st: any, T: string[], now: number, row: Row) => unknown) {
  for (let i = 0; i < 4; i++) {
    const row = await load(id);
    if (row.secret_hash !== await sha(secret)) fail('ログイン情報が違います');
    const now = Date.now(), t = T(row.st.seed);
    G.settle(row.st, t, now, Math.random);
    const out = await fn(row.st, t, now, row);
    G.checkGoals(row.st);
    if (await saveRow(row)) return { ...view(row), out };
  }
  fail('混み合っています。もう一度どうぞ');
}
const roomFor = (st: any, r: string) => Math.max(0, G.cap(st) - st.r[r]);
function burn(st: any, rnd = Math.random) {
  const idx = st.blds.map((b: any, i: number) => i).filter((i: number) => !['hut', 'onsen'].includes(st.blds[i].t));
  if (!idx.length) return null;
  const i = idx[rnd() * idx.length | 0]; const b = st.blds.splice(i, 1)[0]; return G.BD[b.t].n;
}

// 対戦：相手と自分の両方を更新
async function attack(id: string, secret: string, to: string, kind: 'scout' | 'spy' | 'raid') {
  if (id === to) fail('自分の島は攻撃できません');
  for (let tries = 0; tries < 4; tries++) {
    const [a, d] = await Promise.all([load(id), load(to)]);
    if (a.secret_hash !== await sha(secret)) fail('ログイン情報が違います');
    const now = Date.now();
    G.settle(a.st, T(a.st.seed), now, Math.random); G.settle(d.st, T(d.st.seed), now, Math.random);
    if (Date.parse(d.shield_until) > now) fail('「' + d.name + '」は今、保護中です');
    const A = a.st, D = d.st, key = kind + ':' + to;
    const wait = (A.cd[key] || 0) - now; if (wait > 0) fail('あと' + Math.ceil(wait / 60000) + '分待ってください');
    let res: any = { kind };
    const dmsg: [string, boolean][] = [];
    if (kind === 'scout') {
      if (!G.can(A, G.COST.scout)) fail('食料が5必要です');
      G.pay(A, G.COST.scout); A.cd[key] = now + 60e3; A.scout[to] = now + 15 * 60e3;
      res = { kind, ok: true, name: d.name, r: Object.fromEntries(Object.entries(D.r).map(([k, v]) => [k, Math.floor(v as number)])), army: D.army || 0, towers: G.count(D, 'tower'), hideouts: G.count(D, 'hideout'), villagers: D.v.length, def: G.defense(D), blds: D.blds.length };
      if (G.count(D, 'tower') && Math.random() < .3) dmsg.push(['見張りが怪しい影を見た。' + a.name + 'に偵察されたかも', true]);
    }
    if (kind === 'spy') {
      const hide = G.count(A, 'hideout'); if (!hide) fail('スパイの隠れ家が必要です');
      if (!G.can(A, G.COST.spy)) fail('石10・食料10が必要です');
      G.pay(A, G.COST.spy); A.cd[key] = now + 5 * 60e3;
      const p = Math.max(.1, Math.min(.9, .55 + .1 * hide - .1 * G.count(D, 'tower')));
      const ok = Math.random() < p;
      if (ok) {
        const pick = (['w', 's', 'f', 'i'] as const).filter(r => D.r[r] >= 1).sort((x, y) => D.r[y] - D.r[x])[0];
        let n = 0; if (pick) { n = Math.max(1, Math.min(Math.floor(D.r[pick] * .25), 60, Math.floor(roomFor(A, pick)))); D.r[pick] -= n; A.r[pick] += n; }
        const burnt = Math.random() < .35 ? burn(D) : null;
        res = { kind, ok, stole: pick ? [pick, n] : null, burnt };
        dmsg.push([(a.name + 'のスパイに') + (pick ? G.RES[pick] + 'を' + n + '盗まれた' : '忍び込まれた') + (burnt ? '。さらに' + burnt + 'が燃やされた！' : ''), true]);
      } else {
        const traitor = A.v.length > 1 ? A.v.splice(A.v.length - 1, 1)[0] : null;
        const joined = traitor && D.v.length < G.homes(D);
        if (joined) D.v.push(traitor);
        res = { kind, ok, traitor, joined };
        dmsg.push([a.name + 'のスパイを捕まえた！' + (joined ? traitor + 'は寝返ってこの島の村人になった' : ''), false]);
      }
    }
    if (kind === 'raid') {
      const army = A.army || 0; if (army < 1) fail('兵がいません。兵舎で育てよう');
      A.cd[key] = now + 10 * 60e3;
      const pw = army * 2 + Math.random() * army, dv = G.count(D, 'tower') * 4 + (D.army || 0) * 1.5 + D.v.length * .3 + Math.random() * 3;
      const ok = pw > dv;
      if (ok) {
        const loot: Record<string, number> = {};
        for (const r of ['w', 's', 'f', 'i']) { const n = Math.floor(Math.min(D.r[r] * .3, roomFor(A, r))); if (n > 0) { D.r[r] -= n; A.r[r] += n; loot[r] = n; } }
        const burnt = burn(D);
        const lost = Math.ceil(army * .2); A.army = army - lost; D.army = Math.floor((D.army || 0) / 2);
        A.wins = (A.wins || 0) + 1; a.trophies += 10; d.trophies = Math.max(0, d.trophies - 8);
        res = { kind, ok, loot, burnt, lost, pw: Math.round(pw), dv: Math.round(dv) };
        dmsg.push([a.name + 'に略奪された！ ' + Object.entries(loot).map(([r, n]) => G.RES[r] + n).join('・') + (Object.keys(loot).length ? 'を奪われた' : '…何も取られなかった') + (burnt ? '。' + burnt + 'も壊された' : '') + '。1時間は保護されます', true]);
      } else {
        const lost = Math.ceil(army * .6); A.army = army - lost; D.army = Math.max(0, (D.army || 0) - Math.ceil((D.army || 0) * .2)); d.trophies += 5;
        res = { kind, ok, lost, pw: Math.round(pw), dv: Math.round(dv) };
        dmsg.push([a.name + 'の略奪を返り討ちにした！ トロフィー+5', false]);
      }
    }
    for (const [m, bad] of dmsg) G.addLog(D, m, bad, now);
    G.checkGoals(A);
    // 先に相手、次に自分を保存
    const dExtra: Record<string, unknown> = kind === 'raid' && res.ok ? { shield_until: iso(now + G.RAID_SHIELD_MIN * 60e3) } : {};
    if (!await saveRow(d, dExtra)) continue;
    const aExtra = kind === 'scout' ? {} : { shield_until: iso(now) };
    if (!await saveRow(a, aExtra)) { // まれな競合：相手側は確定済みなので自分側だけ反映し直す
      const a2 = await load(id); G.settle(a2.st, T(a2.st.seed), now, Math.random);
      Object.assign(a2.st, { r: A.r, army: A.army, v: A.v, cd: A.cd, scout: A.scout, wins: A.wins }); a2.trophies = a.trophies;
      await saveRow(a2, aExtra); a.st = a2.st;
    }
    if (kind !== 'scout') await sb.from('isl_raids').insert({ attacker: id, defender: to, kind, ok: !!res.ok, detail: res });
    const me = await load(id);
    return { ...view(me), out: res };
  }
  fail('混み合っています。もう一度どうぞ');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const b = await req.json();
    const act = String(b.act || '');
    if (act === 'join') {
      const name = cleanName(b.name); if (!name) fail('島の名前を入れてください');
      const secret = crypto.randomUUID() + crypto.randomUUID();
      const st = G.newState((Math.random() * 1e9) | 0, name);
      const { data, error } = await sb.from('isl_players').insert({ secret_hash: await sha(secret), name, st, power: G.power(st), shield_until: iso(Date.now() + G.NEW_SHIELD_MIN * 60e3) }).select('id,name,st,ver,trophies,shield_until').single();
      if (error) throw error;
      return J({ ...view(data as Row), secret });
    }
    if (act === 'ranking') {
      const { data } = await sb.from('isl_players').select('id,name,trophies,power').order('trophies', { ascending: false }).order('power', { ascending: false }).limit(20);
      return J({ list: data || [] });
    }
    const id = String(b.id || ''), secret = String(b.secret || '');
    if (!/^[0-9a-f-]{36}$/.test(id)) fail('ログイン情報がありません');
    if (act === 'state') return J(await mine(id, secret, () => null));
    if (act === 'gather') return J(await mine(id, secret, (st, t, now) => {
      const ks: number[] = (Array.isArray(b.ks) ? b.ks : []).slice(0, 20).map(Number);
      if (now - st.gq[0] > 10e3) st.gq = [now, 0];
      const got: Record<string, number> = { w: 0, s: 0, f: 0, i: 0 }; let miss = 0;
      for (const k of ks) {
        if (!(k >= 0 && k < G.N * G.N)) continue;
        if (st.gq[1] >= 40) break; st.gq[1]++;
        const ty = t[k], C = G.cap(st);
        if (G.fishable(st, t, k)) { if (Math.random() < .55 && st.r.f < C) { st.r.f++; got.f++; } else miss++; continue; }
        if (!G.isOpen(st, k) || st.blds.some((x: any) => x.k === k)) continue;
        const r = ty === 'forest' ? 'w' : ty === 'rock' ? 's' : ty === 'ore' ? 'i' : null; if (!r) continue;
        const a = G.amt(st, t, k, now); if (a <= 0 || st.r[r] >= C) continue;
        st.t[k] = [a - 1, a - 1 <= 0 ? now + G.REGROW_MS[ty as 'forest'] : 0]; st.r[r]++; got[r]++;
      }
      return { got, miss };
    }));
    if (act === 'build') return J(await mine(id, secret, (st, t, now) => {
      const k = Number(b.k), d = G.BD[b.t as keyof typeof G.BD];
      if (!d || (d as any).hide) fail('その建物はありません');
      if (!(k >= 0 && k < G.N * G.N) || !G.isOpen(st, k)) fail('霧の中には建てられません');
      if ((d as any).lv && st.lv < (d as any).lv) fail('開拓レベル' + (d as any).lv + 'で解放されます');
      if (st.blds.some((x: any) => x.k === k)) fail('もう建物があります');
      const ty = t[k];
      if (!G.isLand(ty)) fail('水の上には建てられません');
      if (ty !== 'grass') { if (G.amt(st, t, k, now) > 0) fail(ty === 'forest' ? '木を全部切ってから建てよう' : '岩を割ってからにしよう'); st.t[k] = [0, 0]; }
      if ((d as any).shore && !G.nb(k).some(j => !G.isLand(t[j]))) fail('水辺のとなりに建てよう');
      if (!G.can(st, d.cost)) fail('素材が足りません');
      G.pay(st, d.cost); st.blds.push({ t: b.t, k }); return { built: b.t };
    }));
    if (act === 'demolish') return J(await mine(id, secret, (st) => {
      const i = st.blds.findIndex((x: any) => x.k === Number(b.k)); if (i < 0) fail('建物がありません'); if (st.blds[i].t === 'hut') fail('はじまりの小屋は壊せません');
      const d = G.BD[st.blds[i].t as keyof typeof G.BD]; const C = G.cap(st);
      for (const [r, n] of Object.entries(d.cost)) st.r[r] = Math.min(C, st.r[r] + Math.floor((n as number) / 2));
      st.blds.splice(i, 1); return { removed: d.n };
    }));
    if (act === 'expand') return J(await mine(id, secret, (st) => {
      const nx = G.LV[st.lv + 1]; if (!nx) fail('島はすべて開拓済みです'); if (!G.can(st, nx.c!)) fail('素材が足りません');
      G.pay(st, nx.c!); st.lv++; return { lv: st.lv };
    }));
    if (act === 'scout' || act === 'spy' || act === 'raid') return J(await attack(id, secret, String(b.to || ''), act));
    if (act === 'targets') {
      const me = await load(id); if (me.secret_hash !== await sha(secret)) fail('ログイン情報が違います');
      const now = Date.now(), myP = G.power(me.st);
      const { data } = await sb.from('isl_players').select('id,name,trophies,power,shield_until,last_seen').neq('id', id).order('last_seen', { ascending: false }).limit(200);
      const { data: hits } = await sb.from('isl_raids').select('attacker,created_at').eq('defender', id).gte('created_at', iso(now - 24 * 3600e3));
      const revenge = new Set((hits || []).map(h => h.attacker));
      const list = (data || []).map(p => ({ id: p.id, name: p.name, trophies: p.trophies, power: p.power, shield: Math.max(0, Date.parse(p.shield_until) - now), revenge: revenge.has(p.id), scouted: (me.st.scout[p.id] || 0) > now }))
        .sort((x, y) => (Number(y.revenge) - Number(x.revenge)) || (Number(x.shield > 0) - Number(y.shield > 0)) || Math.abs(x.power - myP) - Math.abs(y.power - myP)).slice(0, 15);
      return J({ list });
    }
    if (act === 'history') {
      const me = await load(id); if (me.secret_hash !== await sha(secret)) fail('ログイン情報が違います');
      const { data } = await sb.from('isl_raids').select('attacker,defender,kind,ok,detail,created_at').or(`attacker.eq.${id},defender.eq.${id}`).order('created_at', { ascending: false }).limit(20);
      const ids = [...new Set((data || []).flatMap(r => [r.attacker, r.defender]))];
      const { data: ps } = ids.length ? await sb.from('isl_players').select('id,name').in('id', ids) : { data: [] };
      const nm = Object.fromEntries((ps || []).map(p => [p.id, p.name]));
      return J({ list: (data || []).map(r => ({ ...r, an: nm[r.attacker] || '？', dn: nm[r.defender] || '？', mine: r.attacker === id })) });
    }
    fail('不明な操作です');
  } catch (e) {
    if (e instanceof Err) return J({ error: e.message }, 400);
    console.error(e); return J({ error: 'サーバーでエラーが起きました' }, 500);
  }
});

// まっさら島 サーバー。すべての判定はここで行う（画面側は表示だけ）。
import { createClient } from 'jsr:@supabase/supabase-js@2';
import * as G from './rules.js';
import * as B from './battle.js';
import * as P from './promo.js';
import { notifySettings, notificationText, pushConfig, normalizeToken, sendNotification } from './push.js';
import { deletionProblem, DELETE_MESSAGES } from './account.js';
import { checkName } from './names.js';
import { UUID_RE, targetProblem, reportProblem, blockedTargets, hideBlocked } from './safety.js';

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const J = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } });
class Err extends Error { }
const fail = (m: string) => { throw new Err(m); };
const islands = new Map<number, string[]>();
const T = (seed: number) => { if (!islands.has(seed)) islands.set(seed, G.genIsland(seed)); return islands.get(seed)!; };
async function sha(s: string) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
const iso = (ms: number) => new Date(ms).toISOString();

type Row = { id: string; name: string; st: any; ver: number; trophies: number; shield_until: string; battle_until?: string | null; secret_hash?: string };
async function load(id: string): Promise<Row> {
  const { data, error } = await sb.from('isl_players').select('id,name,st,ver,trophies,shield_until,battle_until,secret_hash').eq('id', id).maybeSingle();
  if (error) throw error; if (!data) fail('プレイヤーが見つかりません');
  G.migrate((data as Row).st); // 古い保存データ（army など）を今の形に
  return data as Row;
}
async function saveRow(row: Row, extra: Record<string, unknown> = {}) {
  const { data, error } = await sb.from('isl_players').update({ st: row.st, ver: row.ver + 1, trophies: row.trophies, power: G.total(row.st), last_seen: iso(Date.now()), ...extra })
    .eq('id', row.id).eq('ver', row.ver).select('id');
  if (error) throw error; return (data || []).length === 1;
}
function view(row: Row) {
  const st = row.st, now = Date.now();
  // 古い画面との互換のため、返す st にだけ army を足す（保存データには書かない）。新しい画面に入れ替わったら外す
  return { id: row.id, name: row.name, st: { ...st, army: G.army(st) }, now, rates: G.rates(st), cap: G.cap(st), ecap: G.ecap(st), total: G.total(st), homes: G.homes(st), def: G.defense(st), workers: G.workers(st), trophies: row.trophies, shield: Math.max(0, Date.parse(row.shield_until) - now), troops: st.troops, captain: st.captain, caps: st.caps, notify: notifySettings(st.notify), capRest: st.capRest, g0: st.g0 };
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
// 兵を n 人減らす（mars → inf → diana の順）。古い raid 用
function lose(st: any, n: number) {
  for (const u of ['mars', 'inf', 'diana']) { const k = Math.min(n, st.troops[u]); st.troops[u] -= k; n -= k; }
}

// 通報・ブロックは必ず本人認証後に処理する。
async function authenticate(id: string, secret: string) {
  const me = await load(id);
  if (me.secret_hash !== await sha(secret)) fail('ログイン情報が違います');
  return me;
}
async function blockedIds(id: string) {
  const { data, error } = await sb.from('isl_blocks').select('player,target').or(`player.eq.${id},target.eq.${id}`);
  if (error) throw error;
  return blockedTargets(id, data || []);
}
async function checkOpponent(id: string, to: string) {
  const problem = targetProblem(id,to); if (problem) fail(problem);
  if ((await blockedIds(id)).has(to.toLowerCase())) fail('この島とは対戦できません');
}

// 通知は戦闘の精算成功後にだけ試す。失敗を戦闘の失敗にしない。
async function notifyPlayer(row: Row, kind: string, detail: Record<string, unknown> = {}) {
  try {
    const env = (key: string) => Deno.env.get(key);
    if (!pushConfig(env) || !notificationText(kind, detail) || !notifySettings(row.st.notify)[kind as 'attacked'|'troops'|'shield']) return;
    const { data,error } = await sb.from('isl_push').select('token,platform').eq('player',row.id).eq('platform','ios').limit(20);
    if (error) throw error;
    const result = await sendNotification({env,settings:row.st.notify,kind,detail,tokens:data||[]});
    if (result.failed) console.warn('push delivery failed',result.failed);
  } catch { console.warn('push delivery unavailable'); }
}

// 対戦：相手と自分の両方を更新
async function attack(id: string, secret: string, to: string, kind: 'scout' | 'spy' | 'raid') {
  await authenticate(id, secret);
  await checkOpponent(id, to);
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
      res = { kind, ok: true, name: d.name, r: Object.fromEntries(Object.entries(D.r).map(([k, v]) => [k, Math.floor(v as number)])), army: G.army(D), towers: G.count(D, 'tower'), hideouts: G.count(D, 'hideout'), villagers: D.v.length, def: G.defense(D), blds: D.blds.length };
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
      const army = G.army(A), dArmy = G.army(D); if (army < 1) fail('兵がいません。兵舎で育てよう');
      A.cd[key] = now + 10 * 60e3;
      const pw = army * 2 + Math.random() * army, dv = G.count(D, 'tower') * 4 + dArmy * 1.5 + D.v.length * .3 + Math.random() * 3;
      const ok = pw > dv;
      if (ok) {
        const loot: Record<string, number> = {};
        for (const r of ['w', 's', 'f', 'i']) { const n = Math.floor(Math.min(D.r[r] * .3, roomFor(A, r))); if (n > 0) { D.r[r] -= n; A.r[r] += n; loot[r] = n; } }
        const burnt = burn(D);
        const lost = Math.ceil(army * .2); lose(A, lost); lose(D, dArmy - Math.floor(dArmy / 2));
        A.wins = (A.wins || 0) + 1; a.trophies += 10; d.trophies = Math.max(0, d.trophies - 8);
        res = { kind, ok, loot, burnt, lost, pw: Math.round(pw), dv: Math.round(dv) };
        dmsg.push([a.name + 'に攻め込まれた！ ' + Object.entries(loot).map(([r, n]) => G.RES[r] + n).join('・') + (Object.keys(loot).length ? 'を奪われた' : '…何も取られなかった') + (burnt ? '。' + burnt + 'も壊された' : '') + '。1時間は保護されます', true]);
      } else {
        const lost = Math.ceil(army * .6); lose(A, lost); lose(D, Math.ceil(dArmy * .2)); d.trophies += 5;
        res = { kind, ok, lost, pw: Math.round(pw), dv: Math.round(dv) };
        dmsg.push([a.name + 'に攻め込まれたが、返り討ちにした！ トロフィー+5', false]);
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
      Object.assign(a2.st, { r: A.r, troops: A.troops, v: A.v, cd: A.cd, scout: A.scout, wins: A.wins }); a2.trophies = a.trophies;
      await saveRow(a2, aExtra); a.st = a2.st;
    }
    if (kind !== 'scout') await sb.from('isl_raids').insert({ attacker: id, defender: to, kind, ok: !!res.ok, detail: res });
    const me = await load(id);
    return { ...view(me), out: res };
  }
  fail('混み合っています。もう一度どうぞ');
}

// ---- 直接戦闘 ----
// 締めの時刻 ends_at は 開始＋偵察30秒＋戦闘90秒＋延長30秒の余地。締めの余裕は60秒
const BATTLE_MS = (B.SCOUT_TICKS + B.BATTLE_TICKS + B.EXT_TICKS) * 1000 / B.TICK_HZ, BATTLE_GRACE_MS = 60e3;
type BRow = { id: string; attacker: string; defender: string; seed: number; snap: any; army: any; ends_at: string; done: boolean; result: any };
const BCOLS = 'id,attacker,defender,seed,snap,army,ends_at,done,result';

// 戦闘を始める：守る側の写しと種を保存し、守る側を「戦闘中」にする
async function battleStart(id: string, secret: string, to: string) {
  if (id === to) fail('自分の島は攻撃できません');
  if (!/^[0-9a-f-]{36}$/.test(to)) fail('相手が見つかりません');
  const me = await load(id); if (me.secret_hash !== await sha(secret)) fail('ログイン情報が違います');
  await checkOpponent(id, to);
  await sweepExpired(id); // 断る判定の前に、自分の期限切れの戦闘を締める
  const { data: open, error: oe } = await sb.from('isl_battles').select('id').eq('attacker', id).eq('done', false).limit(1);
  if (oe) throw oe; if ((open || []).length) fail('戦闘の途中です。先にその戦闘を終わらせよう');
  for (let tries = 0; tries < 4; tries++) {
    const [a, d] = await Promise.all([load(id), load(to)]);
    if (a.secret_hash !== await sha(secret)) fail('ログイン情報が違います');
    const now = Date.now();
    G.settle(a.st, T(a.st.seed), now, Math.random); G.settle(d.st, T(d.st.seed), now, Math.random);
    if (Date.parse(d.shield_until) > now) fail('「' + d.name + '」は今、保護中です');
    if (d.battle_until && Date.parse(d.battle_until) > now) fail('「' + d.name + '」は今、ほかの島と戦闘中です');
    const A = a.st, key = 'battle:' + to;
    const wait = (A.cd[key] || 0) - now; if (wait > 0) fail('あと' + Math.ceil(wait / 60000) + '分待ってください');
    const cap = A.captain && A.capRest <= now ? A.captain : null;
    if (G.army(A) < 1 && !cap) fail('兵がいません。兵舎で育てよう');
    if (!G.can(A, { e: G.ENERGY.battle })) fail('エネルギーが足りません（フルメンで作れます）');
    G.pay(A, { e: G.ENERGY.battle });
    const army = { troops: { mars: A.troops.mars, diana: A.troops.diana, inf: A.troops.inf }, cap };
    const snap = B.snapshot(d.st, T(d.st.seed));
    const seed = crypto.getRandomValues(new Uint32Array(1))[0] | 0;
    const endsAt = now + BATTLE_MS;
    // 先に相手を「戦闘中」にする（ver の楽観ロックで、同時に始めた2人目は弾かれる）
    if (!await saveRow(d, { battle_until: iso(endsAt + BATTLE_GRACE_MS) })) continue; // 締めの猶予（60秒）まで「戦闘中」
    const { data: ins, error } = await sb.from('isl_battles').insert({ attacker: id, defender: to, seed, snap, army, ends_at: iso(endsAt) }).select('id').single();
    if (error) { await sb.from('isl_players').update({ battle_until: null }).eq('id', to); throw error; }
    A.cd[key] = now + 10 * 60e3;
    const aExtra = { shield_until: iso(now) };
    if (!await saveRow(a, aExtra)) { // まれな競合：自分側だけ読み直して反映（成功するまで数回）
      await retrySave(id, now, aExtra, st => { st.cd[key] = A.cd[key]; st.r.e = Math.max(0, st.r.e - G.ENERGY.battle); });
    }
    return { bid: (ins as any).id, seed, snap, army, endsAt };
  }
  fail('混み合っています。もう一度どうぞ');
}

// 読み直して fix を当てて保存する（楽観ロックの競合時用）。何度か失敗したらエラー
async function retrySave(id: string, now: number, extra: Record<string, unknown>, fix: (st: any, row: Row) => void) {
  for (let i = 0; i < 4; i++) {
    const r2 = await load(id); G.settle(r2.st, T(r2.st.seed), now, Math.random);
    fix(r2.st, r2);
    if (await saveRow(r2, extra)) return;
  }
  fail('混み合っています。もう一度どうぞ');
}
// 締め切り（ends_at + 60秒）を過ぎたか
const expired = (bt: BRow, now: number) => now > Date.parse(bt.ends_at) + BATTLE_GRACE_MS;

// 戦闘を締める：記録された指示で最後まで進め、結果を両方の最新の状態に当てる
async function finishBattle(bt: BRow, cmds: unknown) {
  // 先に done=true を取る（同じ戦闘を2回締めないため）
  const { data: claimed, error: ce } = await sb.from('isl_battles').update({ done: true }).eq('id', bt.id).eq('done', false).select('id');
  if (ce) throw ce;
  if ((claimed || []).length !== 1) {
    const { data } = await sb.from('isl_battles').select('result').eq('id', bt.id).maybeSingle();
    if (data && data.result) return data.result;
    fail('結果を計算中です。もう一度どうぞ');
  }
  let defSaved = false; // 守る側へ反映し終えたか（反映後は done=false に戻さない＝2回反映しない）
  try {
    const list = Array.isArray(cmds) ? cmds.slice(0, B.MAX_CMDS) : [];
    const full = B.summary(B.run(bt.snap, bt.seed, bt.army, list));
    let noExt: any = null; // 延長の分のエネルギーが足りない時の、ext を除いた再現
    for (let tries = 0; tries < 4; tries++) {
      const [a, d] = await Promise.all([load(bt.attacker), load(bt.defender)]);
      const now = Date.now();
      G.settle(a.st, T(a.st.seed), now, Math.random); G.settle(d.st, T(d.st.seed), now, Math.random);
      let sum = full;
      if (sum.ext && !G.can(a.st, { e: G.ENERGY.ext })) sum = noExt || (noExt = B.summary(B.run(bt.snap, bt.seed, bt.army, list.filter((c: any) => !c || c.a !== 'ext'))));
      if (sum.ext) G.pay(a.st, { e: G.ENERGY.ext }); // 締め切り後の増援（延長）の費用
      const r = B.applyResult(a.st, d.st, sum, Math.random, now, a.name);
      a.trophies = Math.max(0, a.trophies + r.trophies.att); d.trophies = Math.max(0, d.trophies + r.trophies.def);
      G.checkGoals(a.st);
      const result = { pct: sum.pct, loot: r.loot, burnt: r.burnt, lost: sum.lost, trophies: r.trophies, ext: sum.ext };
      // 先に相手、次に自分を保存
      const dExtra: Record<string, unknown> = {};
      // 守る側の「戦闘中」を消す。ただし後から別の戦闘が始まっていたら（印の期限がこの戦闘より後）残す
      if (d.battle_until && Date.parse(d.battle_until) <= Date.parse(bt.ends_at) + BATTLE_GRACE_MS) dExtra.battle_until = null;
      const sh = G.shieldMin(sum.pct); if (sh > 0) dExtra.shield_until = iso(now + sh * 60e3); // 攻められた側の保護（30〜49%は1時間、50%以上は3時間）
      if (!await saveRow(d, dExtra)) continue;
      defSaved = true;
      // 結果を先に書く（以後は2回目の battle_end もこの結果を返す）
      let saved = false;
      for (let i = 0; i < 3 && !saved; i++) {
        const { error } = await sb.from('isl_battles').update({ result }).eq('id', bt.id);
        saved = !error; if (error) console.error('result', bt.id, error);
      }
      if (!saved) fail('結果の保存に失敗しました。もう一度どうぞ');
      if (!await saveRow(a)) { // まれな競合：相手側は確定済みなので自分側だけ反映し直す
        const A = a.st;
        await retrySave(bt.attacker, now, {}, (st, row) => {
          Object.assign(st, { r: A.r, troops: A.troops, capRest: A.capRest, wins: A.wins }); row.trophies = a.trophies;
        });
      }
      await sb.from('isl_raids').insert({ attacker: bt.attacker, defender: bt.defender, kind: 'battle', ok: sum.pct >= 50, detail: result });
      await notifyPlayer(d, 'attacked', {name:a.name,pct:sum.pct});
      return result;
    }
    fail('混み合っています。もう一度どうぞ');
  } catch (e) {
    // 守る側へまだ何も反映していない時だけ、締め直せるように戻す
    if (!defSaved) await sb.from('isl_battles').update({ done: false }).eq('id', bt.id).is('result', null);
    throw e;
  }
}

// 期限（ends_at + 60秒）を過ぎても締められていない、自分が関わる戦闘を指示なしで締める
async function sweepExpired(id: string) {
  const { data, error } = await sb.from('isl_battles').select(BCOLS).eq('done', false).or(`attacker.eq.${id},defender.eq.${id}`).lt('ends_at', iso(Date.now() - BATTLE_GRACE_MS));
  if (error) throw error;
  for (const bt of (data || []) as BRow[]) {
    try { await finishBattle(bt, []); } catch (e) { console.error('sweep', bt.id, e); }
  }
}

// ---- プロモコード ----
const CODE_MSG: Record<string, string> = { none: 'コードが正しくありません', expired: 'このコードは期限が切れています', full: 'このコードは使える回数に達しました' };
const BAD_CODE = 'コードが正しくありません', USED_CODE = 'このコードはもう使っています';
async function redeem(id: string, secret: string, raw: unknown) {
  // 連打対策（1分に10回まで）。数えた分は、コードが間違いでも保存する
  await mine(id, secret, (st, _t, now) => { const w = P.takeToken(st.rq, now); if (!w) fail('操作が多すぎます。1分ほど待ってください'); st.rq = w; });
  const code = P.normalizeCode(raw); if (!code) fail(BAD_CODE);
  const readCode = async () => {
    const { data, error } = await sb.from('isl_codes').select('code,reward,max_uses,uses,expires_at').eq('code', code).maybeSingle();
    if (error) throw error; return data as any;
  };
  const row = await readCode();
  const p0 = P.codeProblem(row, Date.now()); if (p0) fail(CODE_MSG[p0]);
  if (!P.validReward(row.reward)) { console.error('bad reward', code); fail('このコードは今は使えません'); }
  // 1) 使用記録（主キー (player, code) が二重取りを防ぐ）
  const { error: ue } = await sb.from('isl_code_uses').insert({ player: id, code });
  if (ue) { if ((ue as any).code === '23505') fail(USED_CODE); throw ue; }
  const undoUse = () => sb.from('isl_code_uses').delete().eq('player', id).eq('code', code);
  let outGot: Record<string, number> = {};
  let bumped = false, saved = false; // saved: 素材の保存が成功した印。立った後は絶対に巻き戻さない
  try {
    // 2) uses を条件付きで+1（読んだ時の値のままなら更新。上限・期限は読み直して確かめる）
    let cur = row;
    for (let i = 0; i < 6 && !bumped; i++) {
      const pr = P.codeProblem(cur, Date.now()); if (pr) fail(CODE_MSG[pr]);
      const { data, error } = await sb.from('isl_codes').update({ uses: cur.uses + 1 }).eq('code', code).eq('uses', cur.uses).select('code');
      if (error) throw error;
      if ((data || []).length === 1) bumped = true; else cur = await readCode();
    }
    // 無制限のコードの uses は数えるだけなので、競合で+1できなくても受け付ける（上限のあるコードは失敗にする）
    if (!bumped && row.max_uses != null) fail('混み合っています。もう一度どうぞ');
    // 3) 素材とアウルムを保存（競合したら読み直して当て直す）
    let got: Record<string, number> = {};
    await retrySave(id, Date.now(), {}, (st) => {
      got = P.clipReward(st.r, row.reward, G.cap(st), G.ecap(st), st.c || 0);
      for (const [k, n] of Object.entries(got)) { if (k === 'c') st.c = (st.c || 0) + n; else st.r[k] += n; }
      G.addLog(st, P.logText(code, got, row.reward), false, Date.now());
    });
    saved = true;
    outGot = got;
  } catch (e) {
    // 保存が成功した後は巻き戻さない（報酬は付与済み）。保存前の失敗だけ、使用記録を消し、加算した uses も戻す
    if (saved) throw e;
    try { await undoUse(); } catch (e2) { console.error('undoUse', code, e2); }
    if (bumped) try {
      for (let i = 0; i < 6; i++) {
        const c2 = await readCode(); if (!c2) break;
        const { data } = await sb.from('isl_codes').update({ uses: Math.max(0, c2.uses - 1) }).eq('code', code).eq('uses', c2.uses).select('code');
        if ((data || []).length === 1) break;
      }
    } catch (e3) { console.error('undoUses', code, e3); }
    throw e;
  }
  // 返す状態の読み直し。失敗しても報酬は付与済みなので巻き戻さない（画面は再読み込みで確認できる）
  return { ...view(await load(id)), out: { got: outGot } };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const b = await req.json();
    const act = String(b.act || '');
    if (act === 'join') {
      const checked = checkName(b.name); if (!checked.ok) fail(checked.reason!);
      const name = b.name.trim();
      const secret = crypto.randomUUID() + crypto.randomUUID();
      const st = G.migrate(G.newState((Math.random() * 1e9) | 0, name));
      const { data, error } = await sb.from('isl_players').insert({ secret_hash: await sha(secret), name, st, power: G.total(st), shield_until: iso(Date.now() + G.NEW_SHIELD_MIN * 60e3) }).select('id,name,st,ver,trophies,shield_until').single();
      if (error) throw error;
      return J({ ...view(data as Row), secret });
    }
    if (act === 'ranking') {
      const { data, error } = await sb.from('isl_players').select('id,name,trophies,power').order('power', { ascending: false }).order('trophies', { ascending: false }).limit(20);
      if (error) throw error;
      if (b.id || b.secret) {
        const rid = String(b.id || '').toLowerCase(), sec = String(b.secret || '');
        if (!UUID_RE.test(rid)) fail('ログイン情報がありません');
        await authenticate(rid, sec);
        return J({ list: hideBlocked(data || [], await blockedIds(rid)) });
      }
      // 古い画面向けの公開ランキング。ブロックの個人化には認証情報が必要。
      return J({ list: data || [] });
    }
    const id = String(b.id || '').toLowerCase(), secret = String(b.secret || '');
    if (!UUID_RE.test(id)) fail('ログイン情報がありません');
    if (act === 'delete_account') {
      const row = await load(id), hash = await sha(secret);
      const problem = deletionProblem(row, hash, b.confirm, Date.now());
      if (problem) fail(DELETE_MESSAGES[problem]);
      // 期限切れの戦闘を通常の処理で精算してから、DB側でも再度確認する。
      await sweepExpired(id);
      const { data, error } = await sb.rpc('isl_delete_account', { p_id: id, p_secret_hash: hash, p_confirm: b.confirm });
      if (error) throw error;
      if (data !== 'ok') fail(DELETE_MESSAGES[data as keyof typeof DELETE_MESSAGES] || '島を削除できませんでした');
      return J({ ok: true });
    }
    if (act === 'report') {
      await authenticate(id, secret);
      const target = typeof b.target === 'string' ? b.target.toLowerCase() : b.target;
      const note = b.note === undefined ? '' : b.note;
      const problem = reportProblem(id, target, b.reason, note); if (problem) fail(problem);
      await load(target);
      const { error } = await sb.from('isl_reports').insert({ reporter:id, target, reason:b.reason, note:note.trim() });
      if (error) { if (error.code === '23505') fail('この島は今日は通報済みです'); throw error; }
      return J({ ok:true });
    }
    if (act === 'block' || act === 'unblock') {
      await authenticate(id, secret);
      const target = typeof b.target === 'string' ? b.target.toLowerCase() : b.target;
      const problem = targetProblem(id, target); if (problem) fail(problem);
      if (act === 'block') {
        await load(target);
        const { error } = await sb.from('isl_blocks').upsert({player:id,target},{onConflict:'player,target',ignoreDuplicates:true});
        if (error) throw error;
      } else {
        const { error } = await sb.from('isl_blocks').delete().eq('player',id).eq('target',target);
        if (error) throw error;
      }
      return J({ok:true});
    }
    if (act === 'blocks') {
      await authenticate(id,secret);
      const { data,error } = await sb.from('isl_blocks').select('target,created_at').eq('player',id).order('created_at',{ascending:false});
      if (error) throw error;
      return J({list:data||[]});
    }
    if (act === 'push_register') {
      await authenticate(id,secret);
      const token=normalizeToken(b.token,b.platform);
      if(!token) fail('通知用の端末情報が正しくありません');
      const {error}=await sb.from('isl_push').upsert({player:id,token,platform:b.platform,created_at:iso(Date.now())},{onConflict:'token'});
      if(error) throw error;
      return J({ok:true});
    }
    if (act === 'push_unregister') {
      await authenticate(id,secret);
      const token=normalizeToken(b.token,b.platform);
      if(!token) fail('通知用の端末情報が正しくありません');
      const {error}=await sb.from('isl_push').delete().eq('player',id).eq('token',token);
      if(error) throw error;
      return J({ok:true});
    }
    if (act === 'notify_set') return J(await mine(id,secret,(st)=>{
      const patch=b.notify;
      if(!patch||typeof patch!=='object'||Array.isArray(patch)||!Object.keys(patch).length||Object.entries(patch).some(([k,v])=>!['attacked','troops','shield'].includes(k)||typeof v!=='boolean')) fail('通知設定が正しくありません');
      st.notify=notifySettings({...notifySettings(st.notify),...patch});
      return {notify:st.notify};
    }));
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
    if (act === 'gacha') return J(await mine(id, secret, (st, _t, now) => {
      const w = P.takeToken(st.gachaRq, now);
      if (!w) fail('召喚は1分に10回までです');
      // 楽観ロックで支払い・報酬・回数をまとめて保存。乱数はサーバーで決める。
      const rnd = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
      try { const out = G.gachaRoll(st, rnd, b.pay); st.gachaRq = w; return out; }
      catch (e) { fail((e as Error).message); }
    }));
    if (act === 'gacha0') return J(await mine(id, secret, (st) => {
      try { return G.firstGacha(st, Math.random); } catch (e) { fail((e as Error).message); }
    }));
    if (act === 'train') return J(await mine(id, secret, (st) => {
      const u = String(b.u || ''); if (!Object.hasOwn(G.TROOPS, u)) fail('その兵はいません');
      const bl = st.blds.find((x: any) => x.k === Number(b.k) && x.t === 'barracks'); if (!bl) fail('兵舎がありません');
      bl.train = u; return { k: bl.k, train: u };
    }));
    if (act === 'battle_start') return J(await battleStart(id, secret, String(b.to || '')));
    if (act === 'battle_end') {
      const me = await load(id); if (me.secret_hash !== await sha(secret)) fail('ログイン情報が違います');
      const bid = String(b.bid || ''); if (!/^[0-9a-f-]{36}$/.test(bid)) fail('戦闘が見つかりません');
      const { data: bt, error } = await sb.from('isl_battles').select(BCOLS).eq('id', bid).maybeSingle();
      if (error) throw error; if (!bt) fail('戦闘が見つかりません');
      // 本人の戦闘でない・締め済みなら、保存済みの結果をそのまま返す（2回目でも結果は変わらない）
      const out = (bt as BRow).attacker !== id || (bt as BRow).done ? (bt as BRow).result : await finishBattle(bt as BRow, expired(bt as BRow, Date.now()) ? [] : b.cmds); // 締め切り後に届いた指示は使わない
      return J({ ...view(await load(id)), out });
    }
    if (act === 'redeem') return J(await redeem(id, secret, b.code));
    if (act === 'scout' || act === 'spy' || act === 'raid') return J(await attack(id, secret, String(b.to || ''), act));
    if (act === 'targets' || act === 'list') {
      if ((await load(id)).secret_hash !== await sha(secret)) fail('ログイン情報が違います');
      await sweepExpired(id);
      const me = await load(id);
      const now = Date.now(), myP = G.total(me.st);
      const { data } = await sb.from('isl_players').select('id,name,trophies,power,shield_until,last_seen').neq('id', id).order('last_seen', { ascending: false }).limit(200);
      const { data: hits } = await sb.from('isl_raids').select('attacker,created_at').eq('defender', id).gte('created_at', iso(now - 24 * 3600e3));
      const revenge = new Set((hits || []).map(h => h.attacker));
      const blocked = await blockedIds(id);
      const list = (data || []).filter(p=>!blocked.has(p.id)).map(p => ({ id: p.id, name: p.name, trophies: p.trophies, power: p.power, shield: Math.max(0, Date.parse(p.shield_until) - now), revenge: revenge.has(p.id), scouted: (me.st.scout[p.id] || 0) > now }))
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

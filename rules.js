// まっさら島：サーバーと画面で共有するルール。数値を変えるときはここだけ直す。
export const N = 26, C0 = (N - 1) / 2;
export const RES = { w: '木', s: '石', f: '食料', i: '鉄', e: 'エネルギー' };
export const BD = {
  hut:      { n: '小屋', d: 'はじまりの小屋。2人住める', cost: {}, cap: 2, hide: 1 },
  house:    { n: '家', d: '村人が2人住める', cost: { w: 10, s: 4 }, cap: 2 },
  lumber:   { n: '木こり小屋', d: '村人が木を切ってくる（木10/分）', cost: { w: 12, s: 2 }, job: 'w', rate: 10 },
  quarry:   { n: '石切り場', d: '村人が岩を割ってくる（石8/分）', cost: { w: 14 }, job: 's', rate: 8 },
  farm:     { n: '畑', d: '村人が耕して食料を作る（食料8/分）', cost: { w: 6 }, job: 'f', rate: 8 },
  fisher:   { n: '漁師小屋', d: '水辺に建てる。魚をとる（食料10/分）', cost: { w: 8, s: 2 }, job: 'f', rate: 10, shore: 1 },
  store:    { n: '倉庫', d: '素材の上限 +100', cost: { w: 20, s: 10 }, store: 100 },
  well:     { n: '井戸', d: '村人の機嫌がよくなり家出しにくい', cost: { s: 12, i: 2 }, happy: 1 },
  tower:    { n: 'スペクラ', d: '防衛+4。スパイを見つけやすくなる', cost: { w: 15, s: 15 }, def: 4 },
  hideout:  { n: 'スパイの隠れ家', d: 'スパイを送れるようになる。1軒ごとに成功率+10%', cost: { w: 20, s: 10 }, spy: 1 },
  mine:     { n: '鉱山', d: '鉄を掘る（鉄3/分）', cost: { w: 20, s: 15 }, job: 'i', rate: 3, lv: 1 },
  barracks: { n: '兵舎', d: '村人1人が兵を育てる（育てる兵の種類を選べる）', cost: { w: 25, s: 20, i: 5 }, job: 'army', lv: 1 },
  wall:     { n: 'ムールス', d: '兵の進路をふさぐ', cost: { s: 6 }, wall: 1 },
  fulmen:   { n: 'フルメン', d: '戦いに使うエネルギーを作る', cost: { w: 20, s: 20, i: 5 }, energy: 1 },
  onsen:    { n: '温泉', d: '掘ったら湧いた。家出しなくなる', cost: {}, hide: 1, happy: 1 }
};
export const LV = [{ r: 5.6 }, { r: 7.8, c: { w: 30, s: 20, f: 10 } }, { r: 10, c: { w: 80, s: 60, f: 40 } }, { r: 13, c: { w: 150, s: 120, f: 80, i: 15 } }];
export const EAT = 0.4;            // 村人1人の食料/分
export const OFFLINE_MAX = 8 * 60; // 留守中に進む最大分数
export const NEW_SHIELD_MIN = 120; // 新規プレイヤーの保護（分）
export const RAID_SHIELD_MIN = 60; // 攻め込まれた後の保護（分）。古い raid 用
// 直接戦闘で攻められた側の保護（分）：壊された割合で段階を付ける
export const shieldMin = pct => pct >= 50 ? 180 : pct >= 30 ? 60 : 0;
// エネルギー：直接戦闘の開始と、締め切り後の増援（延長）に使う
export const ENERGY = { battle: 10, ext: 15 };
export const E0 = 20; // 最初のエネルギー
export const CUR = { c: 'アウルム' }; // ゲームだけの通貨 st.c の表示名
export const COIN_MAX = 9999999; // アウルム（st.c）の上限。RES とは別の通貨（鍵は c）で、総合力には入れない
export const NAMES = ['たけし','ゆうと','はると','さくら','ひなた','そうた','みお','けんじ','あおい','りく','ゆい','だいち','こはる','しょう','まな','げんさん','とめ','ポチ','ジョン','かつお','まさる','のぞみ','ごんた','すずめ','てつ','ひろし','ちよ','ぼんじり','ゆきち','まめ'];
// 兵の種類。cost は1人ぶんの素材、mins は1人育つのにかかる分数（表示名は仮）
export const TROOPS = {
  mars:  { n: 'レギオナリウス', cost: { f: 8, i: 1 }, mins: 1 },
  diana: { n: 'サギッタリウス', cost: { f: 6, w: 4, i: 1 }, mins: 1 },
  inf:   { n: 'ペデス', cost: { f: 5 }, mins: 0.5 }
};
// 隊長（初回ガチャで1人もらう）
export const CAPTAINS = {
  jupiter:  { n: 'ユピテル・トナンス', who: 'げんさん', kind: 'land', good: '雷で周りの兵を強くする。空の敵を落とせる', quirk: '雷がたまに自分に落ちる' },
  neptune:  { n: 'ネプトゥヌス・アエクオレウス', who: 'ぼんじり', kind: 'sea', good: '海から上陸し、守りの手薄な裏側を突く', quirk: '陸に上がると遅い' },
  hayabusa: { n: 'アッキピテル', who: 'とめ', kind: 'air', good: '空から攻撃し、城壁を越える', quirk: '燃料切れで勝手に帰る' }
};
export const STARTER_TROOPS = { mars: 3 };
// 兵の所持上限と追加召喚。既存の上限が未定義だったため暫定100人。
export const TROOP_MAX = 100;
export const GACHA_REFUND = 50;
export const GACHA_COIN = 500;
export const GACHA_MAT = Object.freeze({ w:30, s:30, i:10, f:30 });
export const GACHA_CAPTAIN_RATE = .1;
export const GACHA_FAVOR = Object.freeze({ jupiter:'mars', neptune:'inf', hayabusa:'diana' });

export const COST = { scout: { f: 5 }, spy: { s: 10, f: 10 } };

export function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const FULL = { forest: 5, rock: 8, ore: 6 };
export const REGROW_MS = { forest: 45e3, rock: 90e3, ore: 150e3 };

export function genIsland(seed) {
  const R = rng(seed), o = [R() * 9, R() * 9, R() * 9, R() * 9];
  const nz = (x, z) => Math.sin(x * .55 + o[0]) * Math.cos(z * .5 + o[1]) + Math.sin((x - z) * .33 + o[2]) * .6 + Math.cos((x + z) * .8 + o[3]) * .3;
  const t = [], px = C0 + 3, pz = C0 - 2.5;
  for (let k = 0; k < N * N; k++) {
    const x = k % N, z = k / N | 0, dx = x - C0, dz = z - C0, d = Math.hypot(dx, dz), a = Math.atan2(dz, dx);
    const edge = 11.3 + Math.sin(a * 3 + o[0]) * 1.1 + Math.cos(a * 5 + o[1]) * .7;
    let ty = 'sea';
    if (d < edge) {
      ty = 'grass'; const n = nz(x, z);
      if (Math.hypot(x - px, z - pz) < 1.6) ty = 'water';
      else if (d < 2.2) { }
      else if (n > .55) ty = 'forest';
      else if (n < -.85) ty = d > 8 ? 'ore' : 'rock';
      else if (R() < .06) ty = 'forest';
      else if (R() < .035) ty = d > 8.5 && R() < .5 ? 'ore' : 'rock';
    }
    t.push(ty);
  }
  [[2, 2, 'forest'], [3, 1, 'forest'], [-3, 2, 'forest'], [-2, -3, 'rock'], [1, -3, 'rock']].forEach(([x, z, ty]) => { t[Math.round(C0 + z) * N + Math.round(C0 + x)] = ty; });
  t[Math.round(C0) * N + Math.round(C0)] = 'grass';
  return t;
}
export const HOME = Math.round(C0) * N + Math.round(C0);
export const dist = k => Math.hypot(k % N - C0, (k / N | 0) - C0);
export const isOpen = (st, k) => dist(k) < LV[st.lv].r;
export const nb = k => { const x = k % N, z = k / N | 0, r = []; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Z = z + b; if (X >= 0 && Z >= 0 && X < N && Z < N) r.push(Z * N + X); } return r; };
export const isLand = ty => ty !== 'sea' && ty !== 'water';
export function amt(st, T, k, now) { // 資源の残り
  const ty = T[k]; if (!FULL[ty]) return 0;
  const o = st.t[k]; if (!o) return FULL[ty];
  if (o[1] && now >= o[1]) return FULL[ty];
  return o[0];
}
export function fishable(st, T, k) { return (T[k] === 'water' || T[k] === 'sea') && nb(k).some(j => isLand(T[j]) && isOpen(st, j)); }
export const cap = st => 50 + st.blds.reduce((a, b) => a + (BD[b.t].store || 0), 0);
export const ecap = st => 60 + 40 * count(st, 'fulmen'); // エネルギーの上限
export const homes = st => st.blds.reduce((a, b) => a + (BD[b.t].cap || 0), 0);
export const count = (st, t) => st.blds.filter(b => b.t === t).length;
export const army = st => Object.values(st.troops).reduce((a, n) => a + n, 0);
export const defense = st => count(st, 'tower') * 4 + Math.floor(army(st) * 1.5) + Math.floor(st.v.length * .3);
// 仕事：建物の並び順に、村人の数だけ働く
export function workers(st) { const jobs = []; st.blds.forEach((b, i) => { if (BD[b.t].job) jobs.push(i); }); return jobs.slice(0, st.v.length); }
export function rates(st) { // 1分あたり
  const r = { w: 0, s: 0, f: -st.v.length * EAT, i: 0, e: count(st, 'fulmen') * BD.fulmen.energy, army: 0 };
  for (const i of workers(st)) { const b = st.blds[i], d = BD[b.t]; if (d.job === 'army') r.army += 1 / TROOPS[b.train || 'mars'].mins; else r[d.job] += d.rate; }
  return r;
}
export const can = (st, c) => Object.entries(c).every(([r, n]) => (st.r[r] || 0) >= n);
export const pay = (st, c) => Object.entries(c).forEach(([r, n]) => { st.r[r] -= n; });
// 旧形式の生成器との互換性を保つ。実プレイヤーはmigrateで所有一覧を初期化する。
export function newState(seed, name) {
  return { seed, name, r: { w: 5, s: 0, f: 20, i: 0, e: E0 }, c: 0, blds: [{ t: 'hut', k: HOME }], v: ['たけし', 'さくら'], troops: { mars: 0, diana: 0, inf: 0 }, captain: null, capRest: 0, g0: 0, lv: 0, t: {}, last: Date.now(), acc: { grow: 0, starve: 0, inc: 0 }, log: [], g: 0, gq: [0, 0], cd: {}, scout: {} };
}
// 古い保存データを今の形にする（その場で書き換えて返す。何度かけても同じ）
export function migrate(st) {
  if (!st.troops) st.troops = { mars: 0, diana: 0, inf: 0 };
  if ('army' in st) { st.troops.mars += st.army || 0; delete st.army; }
  if (st.captain === undefined) st.captain = null;
  // ボットはログインできない固定の旧形式。生成済みのデータを変えない。
  if (st.bot !== true || Array.isArray(st.caps)) {
    const owned = Array.isArray(st.caps) ? st.caps : [];
    st.caps = [...new Set([...owned, st.captain].filter(k => Object.hasOwn(CAPTAINS, k)))];
  }
  if (st.capRest === undefined) st.capRest = 0;
  if (st.g0 === undefined) st.g0 = 0;
  if (st.r.e === undefined) st.r.e = E0;
  if (st.c === undefined) st.c = 0;
  for (const b of st.blds) if (b.t === 'barracks' && !b.train) b.train = 'mars';
  return st;
}
// 初回ガチャ：隊長を3人から等確率で1人。見習い兵もつく。rnd は乱数関数
export function firstGacha(st, rnd) {
  if (st.captain || st.g0) throw new Error('初回ガチャは引き済みです');
  if (army(st) > TROOP_MAX - STARTER_TROOPS.mars) throw new Error('兵の空きが3人必要です');
  const keys = Object.keys(CAPTAINS), captain = keys[Math.floor(rnd() * keys.length)];
  st.captain = captain; if (Array.isArray(st.caps)) st.caps = [captain]; st.g0 = 1;
  for (const k in STARTER_TROOPS) st.troops[k] += STARTER_TROOPS[k];
  return { captain };
}
// 支払いと結果を同じ保存状態に反映する。クライアントから結果は受け取らない。
export function gachaRoll(st,rnd,payment) {
  if (!st.g0 || !st.captain) throw new Error('先に初回の神託召喚を行ってください');
  if (payment !== 'c' && payment !== 'mat') throw new Error('支払い方法を選んでください');
  if (payment === 'c' ? (st.c || 0) < GACHA_COIN : !can(st,GACHA_MAT)) throw new Error('召喚に必要な素材またはアウルムが足りません');
  const caps = [...new Set([...(Array.isArray(st.caps)?st.caps:[]),st.captain].filter(k=>Object.hasOwn(CAPTAINS,k)))];
  const choose = keys => keys[Math.floor(rnd()*keys.length)];
  let kind, key, n=0, refund=0;
  if (rnd()<GACHA_CAPTAIN_RATE) {
    key=choose(Object.keys(CAPTAINS));
    if (!caps.includes(key)) { kind='captain'; caps.push(key); n=1; }
    else { kind='troops'; key=GACHA_FAVOR[key]; n=5; }
  } else { kind='troops'; key=choose(Object.keys(TROOPS)); n=1+Math.floor(rnd()*3); }
  if (payment==='c') st.c-=GACHA_COIN; else pay(st,GACHA_MAT);
  st.caps=caps;
  if (kind==='troops') {
    const got=Math.max(0,Math.min(n,TROOP_MAX-army(st)));
    st.troops[key]+=got;
    refund=Math.min((n-got)*GACHA_REFUND,Math.max(0,COIN_MAX-st.c));
    st.c+=refund; n=got;
  }
  return {kind,key,n,refund};
}
export function addLog(st, m, bad, now) { st.log.push({ at: now || Date.now(), m, bad: bad ? 1 : 0 }); if (st.log.length > 30) st.log.splice(0, st.log.length - 30); }
export function freeName(st) { const used = new Set(st.v); return NAMES.find(n => !used.has(n)) || ('ななし' + st.v.length); }

// 時間を進める（サーバーで実行）。rnd は乱数関数
export function settle(st, T, now, rnd) {
  let mins = Math.min(OFFLINE_MAX, Math.max(0, (now - st.last) / 60000));
  st.last = now;
  let events = 0;
  const C = cap(st), EC = ecap(st), eRate = count(st, 'fulmen') * BD.fulmen.energy;
  while (mins > 1e-6) {
    const m = Math.min(1, mins); mins -= m;
    const ws = workers(st);
    for (const i of ws) {
      const d = BD[st.blds[i].t];
      if (d.job === 'army') { // ボット島（st.bot）は兵を増やさない。兵舎ごとに育ち具合 b.p を持ち、b.train の兵を育てる
        const b = st.blds[i], tr = TROOPS[b.train] || TROOPS.mars, key = TROOPS[b.train] ? b.train : 'mars';
        if (st.bot) continue;
        b.p = (b.p || 0) + m / tr.mins;
        while (b.p >= 1 - 1e-9) { b.p -= 1; if (army(st) < TROOP_MAX && can(st, tr.cost)) { pay(st, tr.cost); st.troops[key]++; } }
      } else st.r[d.job] = Math.min(C, st.r[d.job] + d.rate * m);
    }
    if (eRate) st.r.e = Math.min(EC, (st.r.e || 0) + eRate * m); // フルメンは村人がいなくても動く
    st.r.f -= st.v.length * EAT * m;
    const happy = st.blds.some(b => BD[b.t].happy);
    if (st.r.f < 0) {
      st.r.f = 0; st.acc.starve += m;
      if (st.acc.starve >= 3 && st.v.length > 2) { st.acc.starve = 0; const n = st.v.pop(); addLog(st, n + 'が「おなかすいた」と言って家出した', 1, now); }
    } else st.acc.starve = 0;
    if (st.v.length < homes(st) && st.r.f > 5) { st.acc.grow += m; if (st.acc.grow >= .5) { st.acc.grow = 0; const n = freeName(st); st.v.push(n); addLog(st, n + 'が島に引っ越してきた！', 0, now); } }
    st.acc.inc += m;
    if (st.acc.inc >= 4) { st.acc.inc = 0; if (events < 3) { events++; incident(st, T, now, rnd, happy); } }
  }
  for (const r in st.r) st.r[r] = Math.max(0, Math.min(r === 'e' ? EC : C, st.r[r]));
}
function incident(st, T, now, rnd, happy) {
  const r = rnd(), C = cap(st);
  if (r < .2 && st.r.w > 10) { const n = Math.ceil(st.r.w * .2); st.r.w -= n; addLog(st, 'カラスが木材を' + n + '本くわえて飛んでいった', 1, now); }
  else if (r < .3 && st.v.length > 3 && !happy) { const n = st.v.pop(); addLog(st, n + 'が「もうやってられん」と家出した', 1, now); }
  else if (r < .48) { const k = ['w', 's', 'f'][rnd() * 3 | 0], n = 8 + (rnd() * 12 | 0); st.r[k] = Math.min(C, st.r[k] + n); addLog(st, '浜に宝箱が流れ着いた！ ' + RES[k] + '+' + n, 0, now); }
  else if (r < .6 && count(st, 'mine') && !count(st, 'onsen')) {
    const k = T.findIndex((ty, i) => ty === 'grass' && isOpen(st, i) && !st.blds.some(b => b.k === i) && dist(i) > 3);
    if (k >= 0) { st.blds.push({ t: 'onsen', k }); addLog(st, '鉄を掘ってたら温泉が湧いた！ もう誰も家出しない', 0, now); }
  }
  else if (r < .72) { st.r.f = Math.min(C, st.r.f + 15); addLog(st, '大漁！ 食料+15', 0, now); }
  else if (r < .8 && st.r.s > 8) { const n = Math.ceil(st.r.s * .15); st.r.s -= n; addLog(st, '村人が石で水切り遊びをして、石が' + n + '個沈んだ', 1, now); }
}
export const GOALS = [
  ['木を10本集めよう（木をタップ）', st => st.r.w >= 10 || st.blds.length > 1],
  ['家を建てよう', st => count(st, 'house') > 0],
  ['木こり小屋を建てて村人に働いてもらおう', st => count(st, 'lumber') > 0],
  ['畑か漁師小屋で食料を確保しよう', st => count(st, 'farm') + count(st, 'fisher') > 0],
  ['村人を5人にしよう', st => st.v.length >= 5],
  ['スペクラを建てて守りを固めよう', st => count(st, 'tower') > 0],
  ['島を開拓しよう', st => st.lv >= 1],
  ['兵舎を建てて兵を育てよう', st => army(st) >= 3],
  ['どこかの島に攻め込もう', st => (st.wins || 0) >= 1],
  ['村人を15人にしよう', st => st.v.length >= 15]
];
export function checkGoals(st) { let n = 0; while (GOALS[st.g] && GOALS[st.g][1](st)) { st.g++; n++; const C = cap(st); st.r.w = Math.min(C, st.r.w + 10); st.r.f = Math.min(C, st.r.f + 10); addLog(st, '目標クリア！ ごほうびに木10・食料10'); } return n; }
export const power = st => army(st) * 2 + st.v.length + st.blds.length;
// 総合力（ランキングと相手選び）：城壁を除く建物ごとにレベル×10（レベルの無い建物は1）、島民1人5、兵1人2、防衛値、隊長30
export const total = st => st.blds.reduce((a, b) => a + (b.t !== 'wall' ? (b.lv || 1) * 10 : 0), 0) + st.v.length * 5 + army(st) * 2 + defense(st) + (st.captain ? 30 : 0);

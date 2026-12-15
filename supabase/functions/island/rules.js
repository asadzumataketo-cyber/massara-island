// まっさら島：サーバーと画面で共有するルール。数値を変えるときはここだけ直す。
export const N = 26, C0 = (N - 1) / 2;
export const RES = { w: '木', s: '石', f: '食料', i: '鉄', e: 'エネルギー' };
export const BD = {
  hut:      { n: '小屋', d: 'はじまりの小屋。2人住める', cost: {}, cap: 2, hide: 1 },
  house:    { n: '家', d: '村人が2人住める', cost: { w: 10, s: 4 }, cap: 2 },
  lumber:   { n: '木こり小屋', d: '村人が木を切ってくる（木2/分）', cost: { w: 10 }, job: 'w', rate: 2 },
  quarry:   { n: '石切り場', d: '村人が岩を割ってくる（石1.5/分）', cost: { w: 10 }, job: 's', rate: 1.5 },
  farm:     { n: '畑', d: '村人が耕して食料を作る（食料4/分）', cost: { w: 6 }, job: 'f', rate: 4 },
  fisher:   { n: '漁師小屋', d: '水辺に建てる。魚をとる（食料5/分）', cost: { w: 8, s: 2 }, job: 'f', rate: 5, shore: 1 },
  store:    { n: '倉庫', d: '素材の上限 +100', cost: { w: 20, s: 10 }, store: 100 },
  well:     { n: '井戸', d: '村人の機嫌がよくなり家出しにくい', cost: { s: 12, i: 2 }, happy: 1 },
  tower:    { n: 'スペクラ', d: '防衛+4。スパイを見つけやすくなる', cost: { w: 15, s: 15 }, def: 4 },
  hideout:  { n: 'スパイの隠れ家', d: 'スパイを送れるようになる。1軒ごとに成功率+10%', cost: { w: 20, s: 10 }, spy: 1 },
  mine:     { n: '鉱山', d: '鉄を掘る（鉄0.5/分）', cost: { w: 20, s: 15 }, job: 'i', rate: 0.5, lv: 1 },
  barracks: { n: '兵舎', d: '村人1人が兵を育てる（育てる兵の種類を選べる）', cost: { w: 25, s: 20, i: 5 }, job: 'army', lv: 1 },
  wall:     { n: 'ムールス', d: '兵の進路をふさぐ', cost: { s: 6 }, wall: 1 },
  fulmen:   { n: 'フルメン', d: '戦いに使うエネルギーを作る', cost: { w: 20, s: 20, i: 5 }, energy: 0.1 },
  onsen:    { n: '温泉', d: '掘ったら湧いた。家出しなくなる', cost: {}, hide: 1, happy: 1 }
};
// 開拓レベルごとの開放範囲 r：島の絵の中心（HOME）からの距離。Lv1 は真ん中の草地20マス、最後は絵の草地すべて
export const LV = [{ r: 3 }, { r: 4.5, c: { w: 30, s: 20, f: 10 } }, { r: 6.1, c: { w: 80, s: 60, f: 40 } }, { r: 8, c: { w: 150, s: 120, f: 80, i: 15 } }];
export const EAT = 0.2;            // 村人1人の食料/分
export const OFFLINE_MAX = 8 * 60; // 留守中に進む最大分数
export const NEW_SHIELD_MIN = 480; // 新規プレイヤーの保護（分）
export const RAID_SHIELD_MIN = 60; // 攻め込まれた後の保護（分）。古い raid 用
// 直接戦闘で攻められた側の保護（分）：壊された割合で段階を付ける
export const shieldMin = pct => pct >= 50 ? 360 : pct >= 30 ? 120 : 0;
// エネルギー：直接戦闘の開始と、締め切り後の増援（延長）に使う
export const ENERGY = { battle: 10, ext: 10 };
export const E0 = 30; // 最初のエネルギー
export const CUR = { c: 'アウルム' }; // ゲームだけの通貨 st.c の表示名
export const COIN_MAX = 9999999; // アウルム（st.c）の上限。RES とは別の通貨（鍵は c）で、総合力には入れない
// ジュエル（st.j）：有償通貨。アウルムとは別の残高で、買った時（creditPurchase）にしか増えない。
// 日次ボーナス・目標・プロモコード・ガチャの排出では増やさない（資金決済法の残高管理と返金の巻き戻しを楽にするため）
export const JEWEL_MAX = 9999999;
export const JEWEL_COST = 30; // ジュエル召喚1回の費用（仮の値。ここ1か所だけ直す）
// 商品表：productId → ジュエル数。価格はここに書かない（App Store Connect 側で決める）。商品IDは仮
export const PRODUCTS = { jewel_60: 60, jewel_300: 300, jewel_980: 980 };
export const TX_KEEP = 50; // st に持つ処理済み txId の件数（購入・返金それぞれ）
export const NAMES = ['たけし','ゆうと','はると','さくら','ひなた','そうた','みお','けんじ','あおい','りく','ゆい','だいち','こはる','しょう','まな','げんさん','とめ','ポチ','ジョン','かつお','まさる','のぞみ','ごんた','すずめ','てつ','ひろし','ちよ','ぼんじり','ゆきち','まめ'];
// 兵の種類。cost は1人ぶんの素材、mins は1人育つのにかかる分数（表示名は仮）
export const TROOPS = {
  mars:  { n: 'レギオナリウス', cost: { f: 8, i: 1 }, mins: 12 },
  diana: { n: 'サギッタリウス', cost: { f: 6, w: 4, i: 1 }, mins: 12 },
  inf:   { n: 'ペデス', cost: { f: 5 }, mins: 8 }
};
// 隊長（初回ガチャで1人もらう）
export const CAPTAINS = {
  jupiter:  { n: 'ユピテル・トナンス', who: 'げんさん', kind: 'land', good: '雷で周りの兵を強くする。空の敵を落とせる', quirk: '雷がたまに自分に落ちる' },
  neptune:  { n: 'ネプトゥヌス・アエクオレウス', who: 'ぼんじり', kind: 'sea', good: '海から上陸し、守りの手薄な裏側を突く', quirk: '陸に上がると遅い' },
  hayabusa: { n: 'アッキピテル', who: 'とめ', kind: 'air', good: '空から攻撃し、城壁を越える', quirk: '燃料切れで勝手に帰る' }
};
export const STARTER_TROOPS = { mars: 3 };
export const COST = { scout: { f: 5 }, spy: { s: 10, f: 10 } };

export function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const FULL = { forest: 5, rock: 8, ore: 6 };
export const REGROW_MS = { forest: 45e3, rock: 90e3, ore: 150e3 };

// 固定の島（全員同じ形）：島の絵（assets/base/island_empty.jpg）の格子 13×13 を、HOME を真ん中にして置く。格子の外はすべて海。
// 1文字1マス（行＝Z、列＝X）。# 草地（建てられる。fixed.js のマスクもここから作る） F 絵の木 R 絵の岩 O 絵の金の鉱石 W 池 S 崖・浜・絵の外
export const ISLE = {
  cols: 13, rows: 13,
  map: [
    'FFFR##O#SSSSS',
    'SFF######SSSS',
    'FRR#W#####SSS',
    'FR#WWW#####SS',
    'FR#WWWF####FS',
    'RR#WWW#####FF',
    'FF###########',
    'FF##########R',
    'SFF#######FFR',
    'SSF##F#F##FF#',
    'SSSFFFFFFF###',
    'SSSSFFF######',
    'SSSSSSS###SSS'
  ]
};
const ISLE_TY = { '#': 'grass', F: 'forest', R: 'rock', O: 'ore', W: 'water', S: 'sea' };
export function genIsland(seed) { // seed は昔の島（種ごとに違う形）の名残。今は使わない
  const t = new Array(N * N).fill('sea'), h = Math.round(C0), x0 = h - (ISLE.cols >> 1), z0 = h - (ISLE.rows >> 1);
  ISLE.map.forEach((row, r) => { for (let c = 0; c < ISLE.cols; c++) t[(z0 + r) * N + x0 + c] = ISLE_TY[row[c]]; });
  return t;
}
export const HOME = Math.round(C0) * N + Math.round(C0);
export const dist = k => Math.hypot(k % N - HOME % N, (k / N | 0) - (HOME / N | 0)); // HOME（絵の中心）からの距離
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
export function newState(seed, name) {
  return { seed, name, r: { w: 10, s: 0, f: 20, i: 0, e: E0 }, c: 0, j: 0, jDebt: 0, tx: [], rf: [], blds: [{ t: 'hut', k: HOME }], v: ['たけし', 'さくら'], troops: { mars: 0, diana: 0, inf: 0 }, captain: null, owned: [], pity: 0, day: { v: '', b: '' }, capRest: 0, g0: 0, lv: 0, t: {}, last: Date.now(), acc: { grow: 0, starve: 0, inc: 0 }, log: [], g: 0, gq: [0, 0], cd: {}, scout: {}, mig: 1 };
}
// 古い保存データを今の形にする（その場で書き換えて返す。何度かけても同じ）
export function migrate(st) {
  if (!st.troops) st.troops = { mars: 0, diana: 0, inf: 0 };
  if ('army' in st) { st.troops.mars += st.army || 0; delete st.army; }
  if (st.captain === undefined) st.captain = null;
  // 段階2：所持隊長 owned（captain は「出撃中の隊長」として残す）・天井 pity・日次受取 day
  if (!Array.isArray(st.owned)) st.owned = [];
  if (st.captain && !st.owned.includes(st.captain)) st.owned.push(st.captain);
  if (!(st.pity >= 0)) st.pity = 0;
  if (!st.day) st.day = { v: '', b: '' };
  if (st.capRest === undefined) st.capRest = 0;
  if (st.g0 === undefined) st.g0 = 0;
  if (st.r.e === undefined) st.r.e = E0;
  if (st.c === undefined) st.c = 0;
  // ジュエル：残高 j・返金で足りなかった不足分 jDebt・処理済みの購入 tx / 返金 rf の txId（直近）
  if (!(st.j >= 0)) st.j = 0;
  if (!(st.jDebt >= 0)) st.jDebt = 0;
  if (!Array.isArray(st.tx)) st.tx = [];
  if (!Array.isArray(st.rf)) st.rf = [];
  for (const b of st.blds) if (b.t === 'barracks' && !b.train) b.train = 'mars';
  // 段階1の目標の入れ替え：旧目標の数 st.g は維持。通過済みの新目標5・8・10のアウルムだけ、初回の1回だけ補填する（素材は配らない）
  if (!st.mig) { st.mig = 1; for (const n of [5, 8, 10]) if ((st.g || 0) >= n) st.c = Math.min(COIN_MAX, st.c + GOALS[n - 1][2].c); }
  return st;
}
// 古い島（種ごとに違う形だった頃）の建物と採取の記録を、固定の島に合わせる。元の st は変えず、新しい st を返す（何度かけても同じ）。
// 採取の記録 st.t：資源でなくなったマスの記録は捨て、資源のマスは新しい上限（FULL）に丸める。
// 建物：建てられるマス（草地、またはサーバーの build と同じく切り終えて [0,0] になった木・岩・鉱石のマス）にあって重ならない物はそのまま。
// それ以外は並び順に、いちばん近い空いた草地へ（距離が同じなら k の小さい方）。空きが無ければそのまま残す
export function migrateBlds(st) {
  const T = genIsland(), used = new Set(), blds = st.blds.map(b => ({ ...b })), move = [];
  let t = st.t;
  if (t) { t = {}; for (const k in st.t) { const f = FULL[T[k]]; if (f) t[k] = [Math.min(st.t[k][0], f), st.t[k][1]]; } }
  const cut = k => FULL[T[k]] && t && t[k] && t[k][0] === 0 && !t[k][1];
  for (const b of blds) { if ((T[b.k] === 'grass' || cut(b.k)) && !used.has(b.k)) used.add(b.k); else move.push(b); }
  for (const b of move) {
    const x = b.k % N, z = b.k / N | 0; let best = -1, bd = Infinity;
    for (let k = 0; k < N * N; k++) {
      if (T[k] !== 'grass' || used.has(k)) continue;
      const d = (k % N - x) ** 2 + ((k / N | 0) - z) ** 2; if (d < bd) { bd = d; best = k; }
    }
    if (best >= 0) { b.k = best; used.add(best); }
  }
  return t ? { ...st, blds, t } : { ...st, blds };
}
// 初回ガチャ：隊長を3人から等確率で1人。見習い兵もつく。rnd は乱数関数
export function firstGacha(st, rnd) {
  if (st.captain) throw new Error('初回ガチャは引き済みです');
  const keys = Object.keys(CAPTAINS), captain = keys[Math.floor(rnd() * keys.length)];
  st.captain = captain; st.g0 = 1; st.owned = [captain];
  for (const k in STARTER_TROOPS) st.troops[k] += STARTER_TROOPS[k];
  return { captain };
}
// ---- 段階2：無料召喚 ----
export const GACHA_COST = 100; // 1回の費用（アウルム st.c）。ジュエルで引く時の費用は JEWEL_COST
export const PITY_AT = 9;      // 未所持隊長が9回連続で出なければ、10回目は確定
export const DAILY = { v: { n: 100, m: 'きょうの最初の訪問ボーナス' }, b: { n: 50, m: 'きょうの最初の戦闘ボーナス' } };
// 排出枠の確率（アウルムでもジュエルでも同じ）。画面の確率表もここから作る。兵枠は兵の種類ごと、素材枠は素材ごとに等分
export const GACHA_SLOTS = { cap: .1, troop: .3, mat: .4, energy: .2 };
export const GACHA_MAT = [['w', 20], ['s', 15], ['f', 20], ['i', 3]]; // 素材枠：各10%
export const GACHA_ENERGY = 10;
// 日本時間（UTC+9）の日付 'YYYY-MM-DD'。now はミリ秒
export const jstDate = now => new Date(now + 9 * 3600e3).toISOString().slice(0, 10);
// 1日1回の受取（kind：'v' 訪問 / 'b' 戦闘）。受け取った量を返す（受取済みなら0で何も変えない）
export function claimDaily(st, kind, now) {
  const d = jstDate(now); if (!st.day) st.day = { v: '', b: '' };
  if (st.day[kind] === d) return 0;
  st.day[kind] = d; st.c = Math.min(COIN_MAX, (st.c || 0) + DAILY[kind].n);
  addLog(st, DAILY[kind].m + '：' + CUR.c + DAILY[kind].n, 0, now);
  return DAILY[kind].n;
}
// 戦闘に兵か隊長を1体でも出したか（B.summary の used）
export const battleUsed = u => !!u && (u.cap != null || (u.mars || 0) + (u.diana || 0) + (u.inf || 0) > 0);
const unowned = st => Object.keys(CAPTAINS).filter(k => !st.owned.includes(k));
// 隊長が確定するまで何回か（1＝次の1回で確定）。全員加入後は null
export const pullsToPity = st => unowned(st).length ? PITY_AT + 1 - (st.pity || 0) : null;
// 無料召喚1回。全部成功するか、何も変えずに失敗するかのどちらか（保存は呼び出し側が1回で行う）。
// rnd：乱数関数（2回だけ使う：枠・枠の中の選択）。opts.rid：再送判別（同じ値なら前回の結果を返す）／opts.pick：全員加入後の「好きな兵」
export function gachaPull(st, rnd, now, opts = {}) {
  const { rid, pick } = opts, pay = opts.pay || 'c';
  if (rid && st.gr && st.gr.rid === rid) return { ...st.gr.res, dup: true };
  if (!st.g0 || !st.captain) throw new Error('初回の召喚を先に済ませてください');
  if (pay !== 'c' && pay !== 'j') throw new Error('支払い方法が正しくありません');
  const cost = pay === 'j' ? JEWEL_COST : GACHA_COST, bal = pay === 'j' ? st.j || 0 : st.c || 0;
  if (bal < cost) throw new Error((pay === 'j' ? 'ジュエル' : CUR.c) + 'が足りません（' + cost + '必要）'); // 乱数も天井も触る前に断る
  const room = unowned(st), roll = rnd(), sub = rnd();
  const pity = room.length > 0 && (st.pity || 0) >= PITY_AT;
  const t1 = GACHA_SLOTS.cap, t2 = t1 + GACHA_SLOTS.troop, t3 = t2 + GACHA_SLOTS.mat;
  const slot = pity || roll < t1 ? 'cap' : roll < t2 ? 'troop' : roll < t3 ? 'mat' : 'energy';
  const pickIn = (a, u) => a[Math.min(a.length - 1, Math.floor(u * a.length))];
  const tk = Object.keys(TROOPS);
  let res;
  if (slot === 'cap') {
    res = room.length ? { type: 'captain', key: pickIn(room, sub) } : { type: 'troop', key: Object.hasOwn(TROOPS, pick) ? pick : 'mars', n: 1 };
  } else if (slot === 'troop') res = { type: 'troop', key: pickIn(tk, sub), n: 1 };
  else if (slot === 'mat') { const [key, n] = pickIn(GACHA_MAT, sub); res = { type: 'res', key, n }; }
  else res = { type: 'energy', key: 'e', n: GACHA_ENERGY };
  // 入りきらない素材・エネルギーは、丸ごとペデス1人に置換（部分付与・再抽選・払い戻しなし）
  if ((res.type === 'res' && st.r[res.key] + res.n > cap(st)) || (res.type === 'energy' && st.r.e + res.n > ecap(st))) res = { type: 'troop', key: 'inf', n: 1, replaced: true };
  if (pay === 'j') st.j -= cost; else st.c -= cost;
  if (res.type === 'captain') { st.owned.push(res.key); st.pity = 0; }
  else { st.pity = room.length ? (st.pity || 0) + 1 : 0; if (res.type === 'troop') st.troops[res.key] += res.n; else st.r[res.type === 'energy' ? 'e' : res.key] += res.n; }
  res.cost = cost; res.pay = pay;
  addLog(st, '召喚（' + (pay === 'j' ? 'ジュエル' : CUR.c) + cost + '）：' + gachaText(res), 0, now);
  if (rid) st.gr = { rid, res: { ...res } };
  return res;
}
export const gachaText = r => r.type === 'captain' ? '隊長「' + CAPTAINS[r.key].n + '」が仲間になった' : r.type === 'troop' ? TROOPS[r.key].n + 'が1人' + (r.replaced ? '（上限のため置き換え）' : '') + '加わった' : (r.type === 'energy' ? RES.e : RES[r.key]) + 'が' + r.n + '届いた';
// ---- ジュエルの購入と返金（サーバーが検証した後にだけ呼ぶ。検証前のクライアント申告では呼ばない） ----
// 二重付与の防止は2段：①ここ（st.tx：直近 TX_KEEP 件の処理済み txId。st と同じ1回の保存で確定するので、同時に2通来ても1回だけ）
// ②DB の isl_purchases.tx_id の一意制約（永久。st.tx から押し出された古い購入の再送を止める）。st だけでは古い txId を忘れ、DB だけでは st の保存と別になるため、両方使う。
const keep = (a, id) => { a.push(id); if (a.length > TX_KEEP) a.splice(0, a.length - TX_KEEP); };
function checkPurchase(p) {
  if (!p || typeof p.txId !== 'string' || !p.txId) throw new Error('購入IDがありません');
  if (!Object.hasOwn(PRODUCTS, p.productId)) throw new Error('その商品はありません');
  if (PRODUCTS[p.productId] !== p.jewels) throw new Error('ジュエル数が商品表と合いません');
}
// 購入の付与。同じ txId は二度付与しない。不足分 jDebt があれば先に相殺。上限 JEWEL_MAX を超える分は切り捨て
export function creditPurchase(st, p) {
  checkPurchase(p);
  if (st.tx.includes(p.txId) || st.rf.includes(p.txId)) return { dup: true, credited: 0 };
  const off = Math.min(st.jDebt || 0, p.jewels), net = p.jewels - off, before = st.j || 0;
  st.jDebt = (st.jDebt || 0) - off; st.j = Math.min(JEWEL_MAX, before + net); keep(st.tx, p.txId);
  addLog(st, 'ジュエル' + p.jewels + 'を受け取った' + (off ? '（返金の不足分' + off + 'を差し引き）' : ''), 0, Date.now());
  return { dup: false, credited: st.j - before, offset: off };
}
// 返金：付与したジュエルを取り戻す。足りなければ 0 にして、不足分を jDebt に記録（次の付与で相殺）。同じ返金は二度取らない
export function refundPurchase(st, p) {
  checkPurchase(p);
  if (st.rf.includes(p.txId)) return { dup: true, taken: 0, shortfall: 0 };
  const taken = Math.min(st.j || 0, p.jewels), shortfall = p.jewels - taken;
  st.j = (st.j || 0) - taken; st.jDebt = (st.jDebt || 0) + shortfall; keep(st.rf, p.txId);
  addLog(st, 'ジュエル' + p.jewels + 'が返金で取り消された' + (shortfall ? '（不足' + shortfall + 'は次回の購入分から差し引き）' : ''), 1, Date.now());
  return { dup: false, taken, shortfall };
}
// 戦闘結果の当て直し用：攻撃側の変わりうる項目の写し。戦闘の前後で取り、差分だけを最新の行に足す
export const attackerSnap = st => ({ r: { ...st.r }, troops: { ...st.troops }, capRest: st.capRest || 0, wins: st.wins || 0 });
// 保存が競合して読み直した最新の st に、戦闘で変わった差分（s0→s1）だけを当てる（その間の召喚などの保存は消さない）
export function applyAttackerDelta(st, s0, s1) {
  for (const k of Object.keys(s1.r)) {
    const d = s1.r[k] - (s0.r[k] || 0); if (!d) continue;
    const lim = k === 'e' ? ecap(st) : cap(st), now = st.r[k] || 0;
    st.r[k] = d > 0 ? Math.max(now, Math.min(lim, now + d)) : Math.max(0, now + d);
  }
  for (const k of Object.keys(s1.troops)) { const d = s1.troops[k] - (s0.troops[k] || 0); if (d) st.troops[k] = Math.max(0, (st.troops[k] || 0) + d); }
  if (s1.capRest !== s0.capRest) st.capRest = s1.capRest;
  if (s1.wins !== s0.wins) st.wins = (st.wins || 0) + (s1.wins - s0.wins);
  return st;
}
// 出撃隊長を選ぶ（所持している隊長だけ。戦闘中の島では変えられない）。休息 capRest は全隊長で共有なので触らない
export function setCaptain(st, key, inBattle) {
  if (inBattle) throw new Error('戦闘中は隊長を変えられません');
  if (!st.owned.includes(key)) throw new Error('その隊長はまだ持っていません');
  st.captain = key;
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
        while (b.p >= 1 - 1e-9) { b.p -= 1; if (can(st, tr.cost)) { pay(st, tr.cost); st.troops[key]++; } }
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
// 序盤の目標10個：[文, 条件（所有で判定）, 報酬]。報酬の素材は上限まで、c（アウルム）は素材枠の外で COIN_MAX まで
export const GOALS = [
  ['木こり小屋か畑を建てよう（どちらか1棟）', st => count(st, 'lumber') + count(st, 'farm') > 0, { w: 10, s: 4 }],
  ['家を建てて仲間を迎えよう', st => count(st, 'house') > 0, { w: 6, f: 10 }],
  ['木と食料を自動で集めよう（木こり小屋と、畑か漁師小屋）', st => count(st, 'lumber') > 0 && count(st, 'farm') + count(st, 'fisher') > 0, { w: 10 }],
  ['石切り場を建てよう', st => count(st, 'quarry') > 0, { w: 10, s: 5, f: 10 }],
  ['島をLv2に広げよう', st => st.lv >= 1, { w: 20, s: 15, c: 100 }],
  ['鉱山で鉄を作ろう', st => count(st, 'mine') > 0, { w: 25, s: 20, i: 5 }],
  ['兵舎を建てよう', st => count(st, 'barracks') > 0, { w: 20, s: 20, i: 5 }],
  ['フルメンを建てよう', st => count(st, 'fulmen') > 0, { w: 10, s: 4, c: 100 }],
  ['倉庫で素材の上限を増やそう', st => count(st, 'store') > 0, { w: 20, s: 10, f: 10 }],
  ['島をLv3に広げよう', st => st.lv >= 2, { c: 100, f: 20 }]
];
export const rewardText = r => Object.entries(r).map(([k, n]) => (k === 'c' ? CUR.c : RES[k]) + n).join('・');
export function checkGoals(st) {
  let n = 0;
  while (GOALS[st.g] && GOALS[st.g][1](st)) {
    const rw = GOALS[st.g][2]; st.g++; n++; const C = cap(st);
    for (const [k, v] of Object.entries(rw)) { if (k === 'c') st.c = Math.min(COIN_MAX, (st.c || 0) + v); else st.r[k] = Math.min(C, (st.r[k] || 0) + v); }
    addLog(st, '目標クリア！ ごほうびに' + rewardText(rw));
  }
  return n;
}
export const power = st => army(st) * 2 + st.v.length + st.blds.length;
// 総合力（ランキングと相手選び）：城壁を除く建物ごとにレベル×10（レベルの無い建物は1）、島民1人5、兵1人2、防衛値、隊長30
export const total = st => st.blds.reduce((a, b) => a + (b.t !== 'wall' ? (b.lv || 1) * 10 : 0), 0) + st.v.length * 5 + army(st) * 2 + defense(st) + (st.captain ? 30 : 0);

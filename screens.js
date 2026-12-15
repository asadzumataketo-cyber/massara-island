// 画面の決まりごと（three と DOM を使わない部分）。表示の文言・押せるかの判定・画面の切り替え。
// 描くのは ui.js。ここは Node のテスト（tests/screens.test.js）で確かめる。
import { BD, RES, CUR, TROOPS, CAPTAINS, ENERGY, GACHA_COST, JEWEL_COST, GACHA_SLOTS, pullsToPity, gachaText, army, isOpen, isLand, amt, nb } from './rules.js';
import { UNIT } from './battle.js';

const NAME = { ...RES, ...CUR };

export const fmt = n => Math.floor(Number(n) || 0).toLocaleString('en-US');

// 残り時間（分は切り上げ）。0以下は空
export function fmtLeft(ms) {
  if (!(ms > 0)) return '';
  const m = Math.ceil(ms / 60000), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60), mm = m % 60;
  if (d) return d + '日' + (h ? h + '時間' : '');
  if (h) return h + '時間' + (mm ? mm + '分' : '');
  return mm + '分';
}

// 画面に出る開拓レベルは st.lv + 1（HUD の Lv と同じ）。rules の lv:1 は「Lv2」
export const unlockText = lv => '開拓レベル' + (lv + 1);

// HUD の狭い枠用：1時間59分 → 1:59
export function fmtLeftShort(ms) {
  if (!(ms > 0)) return '';
  const m = Math.ceil(ms / 60000), d = Math.floor(m / 1440), h = Math.floor(m / 60);
  if (d) return d + '日';
  if (h) return h + ':' + String(m % 60).padStart(2, '0');
  return m + '分';
}

export const armyTotal = v => army(v.st);
export const troopRows = v => Object.entries(TROOPS).map(([k, t]) => ({ k, n: t.n, count: v.st.troops[k] || 0 }));

export function capStatus(v, now) {
  const k = v.st.captain;
  if (!k) return { key: null, ok: false, text: '隊長なし' };
  const left = (v.st.capRest || 0) - now;
  return left > 0 ? { key: k, ok: false, text: '休み中 残り' + fmtLeft(left) } : { key: k, ok: true, text: '出せる' };
}

// 攻め込むボタンを押せるか。t は対戦の一覧の1行（shield：保護の残りミリ秒）
export function attackGate(v, t, now) {
  if (t && t.shield > 0) return { ok: false, why: '保護中' };
  if (armyTotal(v) < 1 && !capStatus(v, now).ok) return { ok: false, why: '兵がいない' };
  if ((v.st.r.e || 0) < ENERGY.battle) return { ok: false, why: 'エネルギーが足りない' };
  return { ok: true, why: '' };
}

export const needGacha = v => !v.st.captain && !v.st.g0;

// 起動した時の行き先。error：'net' つながらない / 'auth' 資格情報が使えない
export function bootRoute({ cred, loading, error, v }) {
  if (!cred || error === 'auth') return 'title';
  if (loading) return 'loading';
  if (error) return 'offline';
  return v && needGacha(v) ? 'onboard' : 'home';
}

// 画面の積み上げ。home がいちばん下
export function createNav() {
  let s = ['home'];
  return {
    cur: () => s[s.length - 1],
    stack: () => s.slice(),
    open(id) { if (s[s.length - 1] !== id) s.push(id); return id; },
    back() { if (s.length > 1) s.pop(); return s[s.length - 1]; },
    home() { s = ['home']; return 'home'; }
  };
}

// はじめの案内（ミネルヴァ）
export const ONBOARD = [
  { title: 'ようこそ、レギオニス・アイランドへ！', text: 'わたくしは、この島であなたをご案内する女神、ミネルヴァです。\nさあ、いっしょにあなただけの島を作りましょう！' },
  { title: 'まずは素材を集めて、島を育てましょう', text: '木や岩、水辺をタップすると素材が手に入ります。\n家や畑を建てると、村人が勝手に働いてくれます。' },
  { title: '島が育ったら、ほかの島へ攻め込みましょう', text: '兵と隊長を率いて、攻め込んだ島から素材を持ち帰りましょう。\nその前に、神託であなたの隊長を呼びます！' }
];
export const FOLLOWERS = 'レギオナリウス3人がついてきた';
// 追加召喚の画面の中身（初回召喚の後だけ出す）。toPity：確定まで何回か（1＝次で確定）。全員加入後は天井なし
export function summonPanel(v) {
  const st = v.st;
  if (!st.g0 || !st.captain) return { show: false };
  const toPity = pullsToPity(st), owned = (st.owned || []).map(k => ({ ...captainCard(k), active: st.captain === k }));
  const j = st.j || 0; // ジュエルは今は買えない（購入の画面はまだ無い）。0の間は「準備中」で押せない
  return { show: true, coins: st.c || 0, cost: GACHA_COST, canPull: (st.c || 0) >= GACHA_COST, toPity, allOwned: toPity === null, owned,
    jewels: j, jCost: JEWEL_COST, canPullJ: j >= JEWEL_COST, jLabel: j >= JEWEL_COST ? 'ジュエル' + JEWEL_COST : j > 0 ? 'ジュエルが足りない' : 'ジュエルは準備中',
    rates: rateRows(), rateNote: 'アウルムでもジュエルでも、確率は同じです。',
    pityNote: '隊長をまだ持っていない間は、9回続けて隊長が出なければ、10回目は必ず隊長が出ます（アウルムとジュエルを合わせて数えます）。隊長が全員そろったあとの隊長枠は、好きな兵1人になります。',
    pityText: toPity === null ? '' : toPity <= 1 ? '次の1回で隊長が確定します' : 'あと' + toPity + '回で隊長が確定します' };
}
// 確率表（App Store の表示要件）。rules.js の GACHA_SLOTS から作る。兵枠は兵の種類ごと・素材枠は素材ごとに等分
export function rateRows() {
  const pct = x => Math.round(x * 1000) / 10, tk = Object.keys(TROOPS), mats = ['w', 's', 'f', 'i'];
  return [
    { group: 'cap', n: '隊長（3人のどれか）', pct: pct(GACHA_SLOTS.cap) },
    ...tk.map(k => ({ group: 'troop', n: TROOPS[k].n, pct: pct(GACHA_SLOTS.troop / tk.length) })),
    ...mats.map(k => ({ group: 'mat', n: RES[k], pct: pct(GACHA_SLOTS.mat / mats.length) })),
    { group: 'energy', n: RES.e, pct: pct(GACHA_SLOTS.energy) }
  ];
}
export const summonResultText = r => gachaText(r);
export const captainCard = k => { const c = CAPTAINS[k]; return { k, n: c.n, who: c.who, good: c.good, quirk: c.quirk }; };

// 兵の札の中身
const ROLE = { mars: '近接・前衛', diana: '遠距離・支援', inf: '汎用・安い' };
export const costText = c => Object.entries(c).map(([r, n]) => (NAME[r] || r) + n).join('・') || 'なし';
export const troopInfo = k => { const t = TROOPS[k], u = UNIT[k]; return { k, n: t.n, role: ROLE[k], hp: u.hp, dmg: u.dmg, range: u.range, cost: costText(t.cost), mins: t.mins }; };

// プロモコード：前後の空白を除き、4〜20字の英数字とハイフンだけ
export function validCode(s) { const c = String(s || '').trim(); return /^[A-Za-z0-9-]{4,20}$/.test(c) ? c : null; }
export function gotText(got) {
  const t = Object.entries(got || {}).filter(([, n]) => n > 0).map(([k, n]) => (NAME[k] || k) + '+' + fmt(n)).join('・');
  return t || '受け取れる物はありませんでした（上限です）';
}

export const lootText = loot => Object.entries(loot || {}).filter(([, n]) => n > 0).map(([r, n]) => (NAME[r] || r) + fmt(n)).join('・');
// history の一覧から、攻められた戦いだけ
export const defenseRecords = list => (list || []).filter(h => !h.mine && h.kind === 'battle')
  .map(h => ({ who: h.an, pct: (h.detail && h.detail.pct) || 0, loot: lootText(h.detail && h.detail.loot), at: Date.parse(h.created_at) }));

export const rankRows = (list, me, key) => (list || []).slice().sort((a, b) => (b[key] || 0) - (a[key] || 0))
  .map((p, i) => ({ ...p, rank: i + 1, mine: p.id === me }));

// 建設の札：15種すべて。cat は建物(bld)／防衛(def)
const DEF = new Set(['tower', 'wall', 'hideout', 'barracks', 'fulmen']);
const NOTE = { hut: 'はじまりの小屋（建てられない）', onsen: '鉱山で掘ると湧くことがある' };
export const buildCatalog = v => Object.entries(BD).map(([k, d]) => ({
  k, n: d.n, d: d.d, cost: d.cost, cat: DEF.has(k) ? 'def' : 'bld',
  can: !d.hide, note: NOTE[k] || '', lock: d.lv && v.st.lv < d.lv ? unlockText(d.lv) + 'で解放' : ''
}));
export const shortage = (cost, r) => Object.entries(cost).filter(([k, n]) => (r[k] || 0) < n).map(([k, n]) => ({ r: k, n: NAME[k], have: Math.floor(r[k] || 0), need: n }));

// 図鑑：隊長3・兵3・建物。own＝持っている（いない物は影）
export function codexEntries(v) {
  const st = v.st, has = t => st.blds.some(b => b.t === t);
  return [
    ...Object.entries(CAPTAINS).map(([k, c]) => ({ k, kind: 'cap', n: c.n, own: st.captain === k })),
    ...Object.entries(TROOPS).map(([k, t]) => ({ k, kind: 'troop', n: t.n, own: (st.troops[k] || 0) > 0 })),
    ...Object.entries(BD).filter(([k]) => k !== 'hut').map(([k, d]) => ({ k, kind: 'bld', n: d.n, own: has(k) }))
  ];
}

// 置けるか（画面の色分け用。最後の判定はサーバーの build）
export function canPlace(st, T, k, kind, now) {
  const no = why => ({ ok: false, why }), ty = T[k];
  if (k < 0 || !isOpen(st, k)) return no('霧の中には建てられません');
  if (st.blds.some(b => b.k === k)) return no('もう建物があります');
  if (!isLand(ty)) return no('水の上には建てられません');
  if (ty !== 'grass' && amt(st, T, k, now) > 0) return no(ty === 'forest' ? '木を全部切ってから建てよう' : '岩を割ってからにしよう');
  if (BD[kind].shore && !nb(k).some(j => !isLand(T[j]))) return no('水辺のとなりに建てよう');
  return { ok: true, why: '' };
}

// Esc キーの扱い。page：{ id, back, acts }。案内は飛ばして召喚へ進む。もどれない画面（神託召喚など）では何もしない
export function escAction(page) {
  if (!page || page.id === 'title') return 'none';
  if (page.back === false) return page.acts && page.acts.skip ? 'skip' : 'none';
  return 'back';
}

// データ連携で別の島に切り替わったか（地形を作り直す目安）
export const islandSwitched = (prev, next) => !!prev && prev.st.seed !== next.st.seed;

// 合言葉「id.secret」を分ける。形が違えば null
export function parsePass(s) {
  const v = String(s || '').trim(), i = v.indexOf('.');
  return i > 0 && i < v.length - 1 ? { id: v.slice(0, i), secret: v.slice(i + 1) } : null;
}

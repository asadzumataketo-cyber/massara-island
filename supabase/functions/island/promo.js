// プロモコードの判定（純粋な部分）。サーバー専用。素材の鍵は rules.js の RES と同じ
import { RES, CUR, COIN_MAX } from './rules.js';

const KEYS = [...Object.keys(RES), 'c']; // w s f i e と アウルム c
const MAX_AMOUNT = 9999999;

// 前後の空白を取り大文字にする。4〜20文字の英数字とハイフン以外は null
export function normalizeCode(s) {
  if (typeof s !== 'string') return null;
  const c = s.trim().toUpperCase();
  return /^[A-Z0-9-]{4,20}$/.test(c) ? c : null;
}

// 報酬の形：鍵は w s f i e c と fill:true だけ。量は正の整数
export function validReward(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return false;
  const ks = Object.keys(r);
  if (!ks.length) return false;
  for (const k of ks) {
    if (k === 'fill') { if (r.fill !== true) return false; continue; }
    if (!KEYS.includes(k)) return false;
    if (!Number.isInteger(r[k]) || r[k] < 1 || r[k] > MAX_AMOUNT) return false;
  }
  return true;
}

// 実際に増える量。素材は cap、エネルギーは ecap、アウルムは COIN_MAX で切る。0 の種類は含めない。
// fill:true は 木石食料鉄を cap まで・エネルギーを ecap まで満たす（個別量との大きい方＝結局 room）
export function clipReward(r, reward, cap, ecap, coin = 0) {
  const got = {};
  for (const k of Object.keys(RES)) {
    const lim = k === 'e' ? ecap : cap, room = Math.max(0, lim - (r[k] || 0));
    const want = reward.fill ? Math.max(reward[k] || 0, room) : (reward[k] || 0);
    const n = Math.floor(Math.min(want, room));
    if (n > 0) got[k] = n;
  }
  if (reward.c) { const n = Math.min(reward.c, Math.max(0, COIN_MAX - coin)); if (n > 0) got.c = n; }
  return got;
}

// コードの行の状態：null=使える / 'none' / 'expired' / 'full'
export function codeProblem(row, now) {
  if (!row) return 'none';
  if (row.expires_at && Date.parse(row.expires_at) <= now) return 'expired';
  if (row.max_uses != null && row.uses >= row.max_uses) return 'full';
  return null;
}

// 連打対策：[窓の始まり, 回数]。1分に10回まで。通れば新しい値、止めるなら null
export function takeToken(win, now, max = 10, ms = 60e3) {
  if (!Array.isArray(win) || !(now - win[0] < ms) || now < win[0]) return [now, 1];
  return win[1] >= max ? null : [win[0], win[1] + 1];
}

// 島の記録の文。reward に fill があれば素材は「倉庫いっぱいの素材」とまとめて書く
export function logText(code, got, reward = {}) {
  const parts = [];
  if (reward.fill) { if (Object.keys(RES).some(k => got[k] > 0)) parts.push('倉庫いっぱいの素材'); }
  else for (const k of Object.keys(RES)) if (got[k] > 0) parts.push(RES[k] + '+' + got[k]);
  if (got.c > 0) parts.splice(reward.fill ? 0 : parts.length, 0, got.c + CUR.c);
  return parts.length ? 'プロモコード ' + code + ' で ' + parts.join('・') : 'プロモコード ' + code + ' を使った（増えるものがありませんでした）';
}

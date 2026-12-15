// 戦闘画面の、3D（battle-view.js）にも絵の島（battle-fixed.js）にも共通の部品：札の絵・名前・結果の画面。DOM だけを使う（three を使わない）。
import { TROOPS, CAPTAINS, RES, ENERGY } from './rules.js';
import { countUp } from './gfx.js';
import { resultKind } from './battle-flow.js';

export const TROOP = ['mars', 'diana', 'inf'];
export const $ = id => document.getElementById(id);
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const capName = c => CAPTAINS[c].n.split('・')[0];
export const uName = u => TROOPS[u] ? TROOPS[u].n : capName(u);

// 手持ちの札の絵（一つの線の太さでそろえる）
export const ICON = {
  mars: '<path d="M8 20c0-6 3.5-10 8-10s8 4 8 10v3H8z" fill="#c9a75c" stroke="#7a5a22" stroke-width="1.4"/><path d="M10 11c2-6 10-6 12 0" fill="#b83a3a" stroke="#8e2a2a" stroke-width="1.2"/><path d="M12 19h8v4h-8z" fill="#1f2d52"/>',
  diana: '<path d="M10 5c9 4 9 18 0 22" fill="none" stroke="#7a5233" stroke-width="2.4" stroke-linecap="round"/><path d="M10 5v22" stroke="#e9dcbc" stroke-width="1"/><path d="M6 16h20" stroke="#3e6e2e" stroke-width="2" stroke-linecap="round"/><path d="M26 16l-4-3v6z" fill="#9a9e9f"/>',
  inf: '<path d="M9 25L20 12" stroke="#7a5233" stroke-width="2.6" stroke-linecap="round"/><path d="M18 9l7-2-2 7-3 2-4-4z" fill="#9a9e9f" stroke="#5a5f66" stroke-width="1.2" stroke-linejoin="round"/>',
  jupiter: '<path d="M18 3L8 18h7l-3 11 12-16h-7l3-10z" fill="#f0d98c" stroke="#a9883f" stroke-width="1.4" stroke-linejoin="round"/>',
  neptune: '<path d="M16 29V9M10 6v6c0 3 3 4 6 4s6-1 6-4V6M16 4v5" fill="none" stroke="#c9a75c" stroke-width="2.4" stroke-linecap="round"/>',
  hayabusa: '<path d="M4 18c6-1 9-6 12-6s7 2 12 1c-3 4-8 6-12 6-5 0-8-1-12-1z" fill="#9a9e9f" stroke="#5a5f66" stroke-width="1.2"/><circle cx="17" cy="15" r="3" fill="#bfefff" stroke="#5a5f66"/><path d="M24 13l3-3" stroke="#b83a3a" stroke-width="2" stroke-linecap="round"/>'
};


// 結果の数字を0から数え上げる（行は CSS で順に出る）。budget.shake が 0（動きを減らす設定）ならそのまま出す
export function rollNumbers(root, budget) {
  root.querySelectorAll('.kv').forEach((r, i) => r.style.setProperty('--i', i));
  if (!budget.shake) return;
  root.querySelectorAll('b.num').forEach((el, i) => {
    const m = /^([+−]?)(\d+)(\D*)$/.exec(el.textContent); if (!m) return;
    const n = +m[2], t0 = performance.now() + 180 + i * 70, dur = 650;
    el.textContent = m[1] + '0' + m[3];
    const step = now => { const t = (now - t0) / dur; el.textContent = m[1] + countUp(n, t) + m[3]; if (t < 1 && el.isConnected) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
}

// 結果の画面を埋めて出す。題字（勝ち・撤退した・時間切れ・通信エラー）を返す。out：battle_end の結果（届かなければ null）、local：手元の summary
export function showResult({ b, out, local, capKey, name, budget }) {
  const pct = out ? out.pct : local.pct, kind = resultKind({ quit: b.quit, pct, sent: !!out });
  $('btResT').textContent = kind;
  $('btResBox').className = 'res parch' + (kind === '勝ち' ? '' : kind === '通信エラー' ? ' err' : ' lose');
  const lost = out ? out.lost : local.lost, rows = [];
  const list = (o, f) => Object.entries(o || {}).filter(([, n]) => n > 0).map(f).join('・');
  const row = (img, k, v, cls = '', sub = '') => `<div class="kv"><img src="assets/ui/${img}.webp" alt=""><span>${esc(k)}${sub ? `<small class="sub">${esc(sub)}</small>` : ''}</span><b class="num ${cls}">${esc(v)}</b></div>`;
  rows.push(row('power', '壊した割合', pct + '%'));
  if (out) { const loot = list(out.loot, ([r, n]) => RES[r] + n) || 'なし'; rows.push(row('res-w', '奪った素材', loot, loot.length > 8 ? 'long' : '')); }
  const lostN = Object.values(lost || {}).reduce((a, n) => a + n, 0);
  rows.push(row('troop-mars', '失った兵', lostN + '人', '', (list(lost, ([u, n]) => uName(u) + n) || '') + (local.capDown ? (lostN ? '。' : '') + capName(capKey) + 'は倒れた（しばらく休む）' : '')));
  if (out) rows.push(row('shield', '燃え落ちた建物', out.burnt ? '1棟' : '0棟', '', out.burnt ? '「' + name + '」の' + out.burnt : ''));
  if (out && out.trophies) { const t = out.trophies.att; rows.push(row('trophy', 'トロフィー', (t > 0 ? '+' : t < 0 ? '−' : '±') + Math.abs(t), t > 0 ? 'up' : t < 0 ? 'down' : '')); }
  if (out && out.ext) rows.push(row('res-e', '増援', '30秒延長', '', 'エネルギー' + ENERGY.ext + 'を使った'));
  else if (local.ext && out && !out.ext) rows.push(row('res-e', '増援', 'なし', '', '締めた時にエネルギーが足りず、延長は無しで数えた'));
  $('btResList').innerHTML = rows.join('');
  rollNumbers($('btResList'), budget);
  const note = $('btResNote');
  note.hidden = !!out; note.textContent = out ? '' : '戦闘の通信に失敗しました。電波を確かめて「再試行」を押してください。送れないまま時間がたつと、兵を置かなかった戦いとして締められます。';
  $('btRetry').hidden = !!out;
  $('btRes').hidden = false; $('btBack').focus({ preventScroll: true });
  return kind;
}

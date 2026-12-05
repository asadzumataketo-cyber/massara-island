import { NG_JA, NG_EN } from './names-ng.js';
// 表示名は既存仕様の12 UTF-16単位を上限とする。比較だけ正規化する。
export const NAME_LIMIT = 12;
export function foldName(s) {
  return s.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0)-0x60));
}
export function checkName(value) {
  const bad = reason => ({ok:false, reason});
  if (typeof value !== 'string') return bad('島の名前を入れてください');
  if (/[\p{Cc}\p{Cf}<>]/u.test(value)) return bad('使えない文字が含まれています');
  const name=value.trim();
  if (!name || name.length>NAME_LIMIT) return bad('島の名前は1〜12文字で入力してください');
  const folded=foldName(name);
  if (/[\p{Cc}\p{Cf}<>]/u.test(folded)) return bad('使えない文字が含まれています');
  if (/(?:https?:|www\.|@|[a-z0-9-]+\.(?:com|net|org|jp|io|co|me|xyz)(?:$|[/:?]))/i.test(folded)) return bad('URLやメールアドレスは使えません');
  if (/(?:\+?\d[\s().-]*){7,}/u.test(folded)) return bad('電話番号は使えません');
  const compact=folded.replace(/[\p{P}\p{Z}\p{S}]/gu,'');
  if (NG_JA.some(word=>compact.includes(word))) return bad('不適切な名前は使えません');
  const words=folded.split(/[^a-z0-9]+/).filter(Boolean);
  if (NG_EN.some(word=>words.includes(word)||compact===word)) return bad('不適切な名前は使えません');
  return {ok:true,reason:null};
}

// 通報とブロックの入力判定、表示整形。
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const REPORT_REASONS = Object.freeze(['name','cheat','other']);
export const NOTE_MAX = 300;
export function targetProblem(id,target) {
  if (typeof target!=='string'||!UUID_RE.test(target)) return '相手の島が見つかりません';
  if (id.toLowerCase()===target.toLowerCase()) return '自分の島は指定できません';
  return null;
}
export function reportProblem(id,target,reason,note) {
  return targetProblem(id,target) || (!REPORT_REASONS.includes(reason)?'通報理由を選んでください':null)
    || (typeof note!=='string'||note.length>NOTE_MAX||/[\p{Cc}\p{Cf}]/u.test(note.replace(/\n/g,''))?'通報内容は300文字以内で入力してください':null);
}
export function blockedTargets(id,rows) {
  return new Set(rows.flatMap(r=>r.player===id?[r.target]:r.target===id?[r.player]:[]));
}
export function hideBlocked(rows,ids) {
  return rows.map(r=>ids.has(r.id)?{...r,name:'（ブロック中）'}:r);
}

// 島削除の事前判定。最終判定はDBの同一トランザクションでも行う。
export const DELETE_TABLES = Object.freeze(['isl_battles', 'isl_raids', 'isl_code_uses', 'isl_players']);
export const DELETE_MESSAGES = Object.freeze({
  auth: 'ログイン情報が違います',
  confirm: '島の名前を正しく入力してください',
  battle: '戦闘が終わってから削除してください',
});
export function deletionProblem(row, secretHash, confirm, now, openBattle = false) {
  if (!row || row.secret_hash !== secretHash) return 'auth';
  if (typeof confirm !== 'string' || confirm !== row.name) return 'confirm';
  if (openBattle || (row.battle_until && Date.parse(row.battle_until) > now)) return 'battle';
  return null;
}

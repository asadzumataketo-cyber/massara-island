// 非表示タブでは3D描画のみ止める。ネットワーク処理やゲームの時間計算とは分離する。
export function shouldRender(doc=globalThis.document) { return !doc?.hidden; }

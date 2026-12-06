// 質感タイル（assets/tex/*.jpg）の読み込みと、材質への貼り付け。three r128（index.html が CDN の通常スクリプトで読む）を使う。
// 貼り先の決め方は look.js（three を使わない・テストは tests/look.test.js）。
// 貼り方：glb や地形の形・頂点の色・光と影は今のまま。頂点の色に「タイルの模様（タイル÷タイルの平均色）」を掛けて質感だけ乗せる。
// タイルは UV を持たない形に、世界の座標（地形）か物の座標（建物）で、面の向きに合わせて斜めにならない平面から貼る。
// 読めなかったタイルは貼らない（今の色のまま）。呼ぶ側は何も気にしなくてよい。
import { N, C0 } from './rules.js';
import { TILES } from './look.js';
const T = globalThis.THREE;

/* ---------- 読み込み ---------- */
export const TEX = {}; // 名前 → { map: Texture, avg: [r,g,b]（線形の平均色） }
let P = null;
const G = 2.2; // 見た目の色（sRGB）→ 線形はこの近似で足りる（模様の比を取るだけなので、平均も同じ式で出す）

// 8×8に縮めて平均色を出す（模様÷平均で、タイルを貼っても全体の明るさ・色味が変わらないようにする）
function avgOf(img) {
  const c = document.createElement('canvas'); c.width = c.height = 8;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0, 8, 8);
  const d = x.getImageData(0, 0, 8, 8).data, a = [0, 0, 0];
  for (let i = 0; i < 64; i++) for (let j = 0; j < 3; j++) a[j] += (d[i * 4 + j] / 255) ** G / 64;
  return a;
}
// タイルを全部読む。1枚ずつ失敗しても止まらない（その1枚だけ貼らない）。必ず解決する（拒否しない）
export function loadTex() {
  if (!P) P = Promise.all(Object.entries(TILES).map(([name, url]) => new Promise(res => {
    if (!T || !T.TextureLoader) return res();
    new T.TextureLoader().load(url, map => {
      map.encoding = T.sRGBEncoding; map.wrapS = map.wrapT = T.RepeatWrapping; map.anisotropy = 8;
      try { TEX[name] = { map, avg: avgOf(map.image) }; } catch (e) { console.warn('質感タイルの平均色を出せませんでした', name, e); }
      res();
    }, undefined, e => { console.warn('質感タイルを読めませんでした（今の色のまま）', url, e); res(); });
  }))).then(() => Object.keys(TEX).length > 0);
  return P;
}

const WHITE = T && T.DataTexture ? new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, T.RGBAFormat) : null;
if (WHITE) WHITE.needsUpdate = true;
const AVG1 = () => new T.Vector3(1, 1, 1);
const tex = n => TEX[n] ? TEX[n].map : WHITE;
const avg = n => TEX[n] ? new T.Vector3(...TEX[n].avg) : AVG1();
const has = n => TEX[n] ? 1 : 0;

/* ---------- シェーダー ---------- */
// 面の向きがいちばん強い軸に垂直な平面から貼る（ローポリの面はどれも平ら。UV が無くても斜めに伸びない）
const GLSL_COMMON = `
vec3 tp(sampler2D s, vec3 p, vec3 n, float sc, vec2 off){
  vec3 a = abs(n); vec2 uv = (a.y >= a.x && a.y >= a.z) ? p.xz : (a.x >= a.z ? p.zy : p.xy);
  return pow(texture2D(s, uv * sc + off).rgb, vec3(${G.toFixed(1)}));
}
// 模様（タイル÷平均色）。大きさの違う2枚を重ね、繰り返しの模様が目立たないようにする
vec3 dt2(sampler2D s, vec3 av, vec3 p, vec3 n, float sc){
  vec3 a = tp(s, p, n, sc, vec2(0.)) / av, b = tp(s, p, n, sc * .37, vec2(.31, .17)) / av;
  return clamp(a * pow(b, vec3(.6)), .3, 2.2);
}
vec3 dt1(sampler2D s, vec3 av, vec3 p, vec3 n, float sc){ return clamp(tp(s, p, n, sc, vec2(0.)) / av, .3, 2.2); }
`;

// 材質（MeshLambertMaterial＝今と同じ光と影）に、頂点の属性 kind の重みで質感を乗せる。
// vert：頂点シェーダーに足す宣言と代入、frag：色（diffuseColor.rgb）を変える処理。uniforms は {名前: {value}}
function patch(mat, key, uniforms, decl, fragDecl, frag) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute ${decl.attr} kind;\nvarying ${decl.attr} vKind; varying vec3 vWP, vLP, vNo;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvKind = kind; vLP = position; vNo = normal; vWP = (modelMatrix * vec4(position, 1.0)).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying ${decl.attr} vKind; varying vec3 vWP, vLP, vNo;\n${fragDecl}\n${GLSL_COMMON}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n{ vec3 n = normalize(vNo);\n${frag}\n}`);
  };
  mat.customProgramCacheKey = () => key;
  mat.userData.keep = 1;
  return mat;
}

/* ---------- 地面：島の上面と岸の部品。草・砂・岩（頂点の kind は vec3 の重み）と、土の道 ---------- */
// 模様の強さと大きさ（1マス＝1）。繰り返しが目立たないよう、大きなタイルを広めに貼る
// k：模様の強さ、h：タイルの色味へ寄せる強さ（頂点の色の明るさは保つ）、sc：大きさ
const GROUND = { grass: { k: .9, h: .75, sc: .3 }, sand: { k: .75, h: .35, sc: .34 }, rock: { k: .5, h: .2, sc: .5 }, water: { k: .8, h: .55, sc: .5 } };
// 道の材質。roadTex：N×N の道の濃さ（look.js の roadMask）。タイルが1枚も読めていなければ null（今の色のまま）
// calm：戦闘画面用。兵や建物が読めるよう、草と砂の模様を弱める、土の道は敷かない（岩・池はそのまま）
export function groundMaterial(roadTex, calm = false) {
  if (!T || !(has('grass') || has('sand') || has('rock'))) return null;
  const u = {
    tGrass: { value: tex('grass') }, tSand: { value: tex('sand') }, tRock: { value: tex('rock') }, tDirt: { value: tex('dirt') }, tWater: { value: tex('water') }, tRoad: { value: roadTex },
    aGrass: { value: avg('grass') }, aSand: { value: avg('sand') }, aRock: { value: avg('rock') }, aWater: { value: avg('water') },
    // 強さ：草・砂・岩・道（読めていないタイルは 0）
    uK: { value: new T.Vector4(has('grass') * GROUND.grass.k * (calm ? .3 : 1), has('sand') * GROUND.sand.k * (calm ? .45 : 1), has('rock') * GROUND.rock.k, has('dirt') * (calm ? 0 : 1)) },
    uH: { value: new T.Vector4(has('grass') * GROUND.grass.h, has('sand') * GROUND.sand.h, has('rock') * GROUND.rock.h, has('water') * GROUND.water.h) },
    uW: { value: has('water') * GROUND.water.k },
  };
  const m = new T.MeshLambertMaterial({ vertexColors: true });
  return patch(m, 'massara-ground', u, { attr: 'vec4' },
    `uniform sampler2D tGrass, tSand, tRock, tDirt, tWater, tRoad; uniform vec3 aGrass, aSand, aRock, aWater; uniform vec4 uK, uH; uniform float uW;`,
    `vec4 w = vKind;
    vec3 dG = dt2(tGrass, aGrass, vWP, n, ${GROUND.grass.sc.toFixed(2)}), dS = dt2(tSand, aSand, vWP, n, ${GROUND.sand.sc.toFixed(2)}), dR = dt2(tRock, aRock, vWP, n, ${GROUND.rock.sc.toFixed(2)});
    vec3 dW = dt2(tWater, aWater, vWP, n, ${GROUND.water.sc.toFixed(2)});
    vec3 d = vec3(1.) + (dG - 1.) * w.x * uK.x + (dS - 1.) * w.y * uK.y + (dR - 1.) * w.z * uK.z + (dW - 1.) * w.w * uW;
    // 色味：頂点の色を、タイルの平均色の方へ寄せる（明るさは頂点の色のまま）。そのうえで模様を掛ける
    vec3 base = diffuseColor.rgb; float lb = dot(base, vec3(.2126, .7152, .0722));
    vec3 av = aGrass * w.x * uH.x + aSand * w.y * uH.y + aRock * w.z * uH.z + aWater * w.w * uH.w;
    float hk = w.x * uH.x + w.y * uH.y + w.z * uH.z + w.w * uH.w;
    vec3 tint = hk > 0. ? av / hk : base; tint *= lb / max(dot(tint, vec3(.2126, .7152, .0722)), 1e-4);
    vec3 c = mix(base, tint, hk) * d;
    // 土の道：マスの濃さをなだらかに引き、草の模様でふちを崩す。草の上面だけ
    float rm = texture2D(tRoad, (vWP.xz + vec2(${(C0 + .5).toFixed(2)})) / ${N.toFixed(1)}).r;
    float rd = smoothstep(.42, .66, rm + (dG.g - 1.) * .45) * w.x * step(.7, n.y) * uK.w;
    c = mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, 1. + .08 * w.x) * (1. - .1 * w.x); // 草は濃い黄緑に（少し暗く）
    c = mix(c, tp(tDirt, vWP, n, .42, vec2(0.)) * vec3(.9, .86, .8) * (.55 + .45 * dG.g), rd * .9);
    diffuseColor.rgb = c;`);
}

/* ---------- 建物：赤い瓦の屋根・漆喰・木・石（頂点の kind は vec4 の重み。物の座標で貼る） ---------- */
const BLD = { roof: { k: .8, h: .25, sc: 2.4 }, plaster: { k: .8, h: .3, sc: 1.6 }, wood: { k: .8, h: .3, sc: 2.2 }, stone: { k: .8, h: .3, sc: 2.0 } };
let BLDMAT = null;
// 建物の glb 全部で1つの材質を共有する（models.js の BAKED と同じく、捨てない）。タイルが1枚も読めていなければ null
export function buildingMaterial() {
  if (!T || !['roof', 'plaster', 'wood', 'stone'].some(has)) return null;
  if (BLDMAT) return BLDMAT;
  const u = {
    tRoof: { value: tex('roof') }, tPlaster: { value: tex('plaster') }, tWood: { value: tex('wood') }, tStone: { value: tex('stone') },
    aRoof: { value: avg('roof') }, aPlaster: { value: avg('plaster') }, aWood: { value: avg('wood') }, aStone: { value: avg('stone') },
    uK: { value: new T.Vector4(has('roof') * BLD.roof.k, has('plaster') * BLD.plaster.k, has('wood') * BLD.wood.k, has('stone') * BLD.stone.k) },
    uH: { value: new T.Vector4(has('roof') * BLD.roof.h, has('plaster') * BLD.plaster.h, has('wood') * BLD.wood.h, has('stone') * BLD.stone.h) },
  };
  BLDMAT = patch(new T.MeshLambertMaterial({ vertexColors: true }), 'massara-bld', u, { attr: 'vec4' },
    `uniform sampler2D tRoof, tPlaster, tWood, tStone; uniform vec3 aRoof, aPlaster, aWood, aStone; uniform vec4 uK, uH;`,
    `vec4 w = vKind;
    vec3 d = vec3(1.) + (dt1(tRoof, aRoof, vLP, n, ${BLD.roof.sc.toFixed(2)}) - 1.) * w.x * uK.x + (dt1(tPlaster, aPlaster, vLP, n, ${BLD.plaster.sc.toFixed(2)}) - 1.) * w.y * uK.y
      + (dt1(tWood, aWood, vLP, n, ${BLD.wood.sc.toFixed(2)}) - 1.) * w.z * uK.z + (dt1(tStone, aStone, vLP, n, ${BLD.stone.sc.toFixed(2)}) - 1.) * w.w * uK.w;
    vec3 base = diffuseColor.rgb; float lb = dot(base, vec3(.2126, .7152, .0722));
    vec3 av = aRoof * w.x * uH.x + aPlaster * w.y * uH.y + aWood * w.z * uH.z + aStone * w.w * uH.w;
    float hk = w.x * uH.x + w.y * uH.y + w.z * uH.z + w.w * uH.w;
    vec3 tint = hk > 0. ? av / hk : base; tint *= lb / max(dot(tint, vec3(.2126, .7152, .0722)), 1e-4);
    diffuseColor.rgb = mix(base, tint, hk) * d;`);
  return BLDMAT;
}

/* ---------- 海：浅瀬のタイルを、動く波の上にうっすら重ねる（岸の近さによる青緑→濃い青の変化は makeSea のまま） ---------- */
// uniforms：makeSea の uniforms。タイルが読めたら wt・wa・wk を入れる
export function seaTexture(u) {
  loadTex().then(() => {
    if (!TEX.water) return;
    u.wt.value = TEX.water.map; u.wa.value.set(...TEX.water.avg); u.wk.value = .3;
  });
}

// 島の並び（rules.js の genIsland）を Blender に渡す JSON に書き出す。使い方：node tools/blender/layout.mjs 660186223
// Blender の Python は rules.js を読めないので、ここで地形の配列と署名（glb.js の islandSig）を渡す。
import fs from 'node:fs';
import { genIsland, N, C0 } from '../../rules.js';
import { islandSig } from '../../glb.js';

const seed = +process.argv[2];
if (!Number.isInteger(seed)) { console.error('種（整数）を渡してください'); process.exit(1); }
const T = genIsland(seed), out = new URL(`island-${seed}.json`, import.meta.url);
fs.writeFileSync(out, JSON.stringify({ seed, N, C0, sig: islandSig(T), T }) + '\n');
console.log('書き出し', out.pathname);

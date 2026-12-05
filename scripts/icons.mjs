// 元絵からPWA向けPNGを生成する。Node 22 + sharpを使う。元絵は変更しない。
// npm install --no-save --package-lock=false sharp@0.34.5
// node scripts/icons.mjs
import {access} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import sharp from 'sharp';
const root=fileURLToPath(new URL('../',import.meta.url)), dir=join(root,'assets','ui');
const source=join(dir,'app-icon.webp');
await access(source);
const background='#14213d';
for (const n of [192,512]) {
  await sharp(source).resize(n,n,{fit:'contain',background}).flatten({background}).png().toFile(join(dir,'pwa-'+n+'.png'));
}
// マスク時に重要な絵が切れないよう、中心の直径80%の円に収まる正方形56%に縮小する。
const inner=await sharp(source).resize(286,286,{fit:'contain',background}).flatten({background}).png().toBuffer();
await sharp({create:{width:512,height:512,channels:3,background}}).composite([{input:inner,gravity:'centre'}]).png().toFile(join(dir,'pwa-maskable-512.png'));
console.log('PWA用のPNG 3点を生成しました');

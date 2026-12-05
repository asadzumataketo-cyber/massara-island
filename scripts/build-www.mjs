// iOSに同梱する公開ファイルだけをコピーする。元の画面ファイルは変更しない。
import {cp,rm,mkdir,readFile,writeFile,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {build} from 'esbuild';
const root=fileURLToPath(new URL('../',import.meta.url)), dest=join(root,'www');
const files=['game.js','rules.js','battle.js','battle-flow.js','battle-view.js','models.js','screens.js','ui.js','names.js','names-ng.js','power.js'];
const has=async p=>{try{await stat(p);return true;}catch(e){if(e.code==='ENOENT')return false;throw e;}};
await rm(dest,{recursive:true,force:true}); await mkdir(dest,{recursive:true});
for(const f of files) if(await has(join(root,f)))await cp(join(root,f),join(dest,f));
for(const dir of ['assets','legal'])if(await has(join(root,dir)))await cp(join(root,dir),join(dest,dir),{recursive:true});
const vendor=join(dest,'assets','vendor'); await mkdir(vendor,{recursive:true});
await cp(join(root,'node_modules/three/build/three.min.js'),join(vendor,'three.min.js'));
await cp(join(root,'node_modules/three/examples/js/controls/OrbitControls.js'),join(vendor,'OrbitControls.js'));
await cp(join(root,'node_modules/three/LICENSE'),join(vendor,'three-LICENSE.txt'));
let html=await readFile(join(root,'index.html'),'utf8');
const cdns=[['https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js','assets/vendor/three.min.js'],['https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js','assets/vendor/OrbitControls.js']];
for(const [from,to] of cdns){if(!html.includes(from)&&!html.includes(to))throw Error('3Dライブラリの参照先が変わりました: '+from);html=html.replaceAll(from,to);}
html=html.replace(/<link\b[^>]*https:\/\/fonts\.(?:googleapis|gstatic)\.com[^>]*>/gi,'');
// アプリ版では準備中ショップを隠し、外部SWを登録しない。ブラウザ版は変更しない。
html=html.replace(/<script\b[^>]*src=["'](?:\.\/)?pwa-register\.js["'][^>]*>\s*<\/script>/gi,'');
html=html.replace('</head>','<style>button[data-go="shop"]{display:none!important}html,body{background:#14213d}</style>\n</head>');
html=html.replace('</body>','<script type="module" src="native.js"></script>\n</body>');
await writeFile(join(dest,'index.html'),html);
await build({entryPoints:[join(root,'native/bridge.js')],bundle:true,format:'esm',platform:'browser',outfile:join(dest,'native.js'),logLevel:'info'});
console.log('www/ を生成しました。');

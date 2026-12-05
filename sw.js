// 更新時はCACHE_VERSIONを変更。APIや第三者サイトはキャッシュしない。
const CACHE_VERSION = '2026-12-05-v1';
const PREFIX = 'legionis-pwa-';
const CACHE = PREFIX + CACHE_VERSION;
const PRECACHE = [
  "./",
  "./index.html",
  "./game.js",
  "./rules.js",
  "./battle.js",
  "./battle-flow.js",
  "./battle-view.js",
  "./models.js",
  "./screens.js",
  "./ui.js",
  "./power.js",
  "./pwa-register.js",
  "./manifest.webmanifest",
  "./assets/ui/app-icon.webp",
  "./assets/ui/cap-hayabusa.webp",
  "./assets/ui/cap-jupiter.webp",
  "./assets/ui/cap-neptune.webp",
  "./assets/ui/minerva.webp",
  "./assets/ui/nav-build.webp",
  "./assets/ui/nav-codex.webp",
  "./assets/ui/nav-shop.webp",
  "./assets/ui/nav-sortie.webp",
  "./assets/ui/nav-train.webp",
  "./assets/ui/power.webp",
  "./assets/ui/res-c.webp",
  "./assets/ui/res-e.webp",
  "./assets/ui/res-f.webp",
  "./assets/ui/res-i.webp",
  "./assets/ui/res-s.webp",
  "./assets/ui/res-w.webp",
  "./assets/ui/shield.webp",
  "./assets/ui/splash.webp",
  "./assets/ui/title-art.webp",
  "./assets/ui/troop-diana.webp",
  "./assets/ui/troop-inf.webp",
  "./assets/ui/troop-mars.webp",
  "./assets/ui/trophy.webp"
];
const OPTIONAL = ['./assets/ui/pwa-192.png','./assets/ui/pwa-512.png','./assets/ui/pwa-maskable-512.png'];
const absolute = p => new URL(p,self.registration.scope).href;
const staticURLs = new Set([...PRECACHE,...OPTIONAL].map(absolute));
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE);
    await cache.addAll(PRECACHE);
    await Promise.allSettled(OPTIONAL.map(path=>cache.add(path)));
    // 戦闘中に古い版を強制更新しない。既存ページが閉じてから有効化する。
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const key of await caches.keys()) if(key.startsWith(PREFIX)&&key!==CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET')return;
  const url=new URL(req.url);
  if(url.origin!==self.location.origin||url.search||!url.href.startsWith(self.registration.scope))return;
  // API・個人データ・未知のURLは常に通常通信。静的資産だけを明示的に許可する。
  if(req.mode==='navigate'&&(url.href===absolute('./')||url.href===absolute('./index.html'))) {
    event.respondWith((async()=>{
      const cache=await caches.open(CACHE);
      return (await cache.match(absolute('./index.html')))||fetch(req);
    })());
    return;
  }
  if(!staticURLs.has(url.href))return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    const saved=await cache.match(req);
    if(saved)return saved;
    const res=await fetch(req);
    if(res.ok&&res.type==='basic')await cache.put(req,res.clone());
    return res;
  })());
});

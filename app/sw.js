const C='pa-web-v1';
const CORE=['./','index.html','sa.html','eg.html','manifest.webmanifest','icon.png','zxing.min.js','drugs_full.json','briefs.json','cosmetics.json','dosing.json','egypt.json','egypt-cosmetics.json','gtin.json','interactions.json','photos.json','pregnancy.json'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  // live data updates: network first, fall back to cache
  if(u.hostname==='raw.githubusercontent.com'){e.respondWith(fetch(e.request).then(r=>{const cl=r.clone();caches.open(C).then(c=>c.put(e.request,cl));return r}).catch(()=>caches.match(e.request)));return}
  if(u.origin===location.origin){e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(m=>m||fetch(e.request).then(r=>{const cl=r.clone();caches.open(C).then(c=>c.put(e.request,cl));return r})))}
});

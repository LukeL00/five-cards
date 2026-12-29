// Opens instantly from the cache, then fetches any newer version for next time.
const CACHE='five-cards-v10',FILES=['./','store.js?v=4','sound.js?v=4','bank.js?v=2','manifest.webmanifest','fonts/gabarito-500.woff2','fonts/gabarito-700.woff2','fonts/gabarito-ext-500.woff2','fonts/gabarito-ext-700.woff2','icons/icon-192.png','icons/icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('five-cards-')&&x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return;
  const key=e.request.mode==='navigate'?'./':e.request;
  const fresh=fetch(e.request,{cache:'no-cache'}).then(async r=>{if(r.ok){const c=await caches.open(CACHE);await c.put(key,r.clone())}return r});
  e.waitUntil(fresh.catch(()=>{}));
  e.respondWith(caches.match(key).then(hit=>hit||fresh));
});

const C='ncs-v184',A=['./','index.html','config.js','diag.js','sync.js','manifest.webmanifest','nasirpintu.jpg','icon-192.png','icon-512.png','icon-192-dark.png','icon-512-dark.png','icon-maskable-512.png','icon.ico','logo-icon-black.png','logo-icon-white.png','logo-full-black.png','logo-full-white.png','Lora.woff2','SolaimanLipi.ttf'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(A)).then(()=>self.clients.matchAll({type:'window',includeUncontrolled:true})).then(cs=>cs.forEach(c=>c.postMessage({type:'UPDATE_READY'}))))});
self.addEventListener('message',e=>{if(e.data&&e.data.type==='SKIP_WAITING')self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
const r=e.request;
if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
e.respondWith(fetch(r).then(res=>{const cp=res.clone();caches.open(C).then(c=>c.put(r,cp));return res}).catch(()=>caches.match(r).then(m=>m||caches.match('./'))));
});

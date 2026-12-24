/* Asset list is injected by scripts/build-sw.mjs. */
const VERSION='dumpmaker-v1';
const ASSETS=['/','/index.html','/icon.svg','/icon-192.png','/icon-512.png','/manifest.webmanifest'];
// skipWaiting: a new deploy takes over on the next load instead of waiting for every tab to close.
self.addEventListener('install',event=>{event.waitUntil(caches.open(VERSION).then(cache=>cache.addAll(ASSETS)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',event=>{event.waitUntil(Promise.all([caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('dumpmaker-')&&k!==VERSION).map(k=>caches.delete(k)))),self.clients.claim()]));});
function storeFiles(files){return new Promise((resolve,reject)=>{const request=indexedDB.open('dumpmaker3000',1);request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains('library'))db.createObjectStore('library');if(!db.objectStoreNames.contains('incoming'))db.createObjectStore('incoming',{autoIncrement:true});};request.onerror=()=>reject(request.error);request.onsuccess=()=>{const db=request.result;const tx=db.transaction('incoming','readwrite');files.forEach(f=>tx.objectStore('incoming').add(f));tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>reject(tx.error);};});}
self.addEventListener('fetch',event=>{const url=new URL(event.request.url);if(url.origin!==self.location.origin)return;
 if(url.pathname==='/share-target'&&event.request.method==='POST'){event.respondWith((async()=>{try{const data=await event.request.formData();const files=data.getAll('photos').filter(f=>f instanceof File&&f.type.startsWith('image/'));await storeFiles(files);return Response.redirect('/?shared=1',303);}catch{return new Response('Could not save shared photos. Open Dump Maker and add photos with the picker.',{status:507});}})());return;}
 if(event.request.method!=='GET'||url.pathname.startsWith('/api/'))return;
 // Pages: network first so the newest deploy shows right away; the cached copy is only for offline.
 if(event.request.mode==='navigate'){event.respondWith(fetch(event.request).catch(()=>caches.open(VERSION).then(cache=>cache.match('/index.html',{ignoreVary:true})).then(cached=>cached||Response.error())));return;}
 event.respondWith(caches.open(VERSION).then(cache=>cache.match(event.request,{ignoreVary:true})).then(cached=>cached||fetch(event.request)));
});

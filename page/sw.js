// Lets the online page open without internet: always the newest files when there is a connection, the kept ones when there is not.
addEventListener('install',e=>{skipWaiting();e.waitUntil(caches.open('page').then(c=>c.addAll(['./','help.html','style.css','sync.js','land.js','draw.js','live.js','file.js','compare.js','view3d.js','app.js'])))});addEventListener('activate',e=>e.waitUntil(clients.claim()))
addEventListener('fetch',e=>{const q=e.request;if(q.method!='GET'||new URL(q.url).origin!=location.origin)return
 e.respondWith(caches.open('page').then(c=>fetch(q).then(r=>{if(r.ok)e.waitUntil(c.put(q,r.clone()));return r}).catch(async()=>await c.match(q,{ignoreSearch:true})||Response.error())))})

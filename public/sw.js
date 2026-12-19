// Never cache private records, sessions, documents or API responses.
self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", event => {
 if(event.request.mode !== "navigate" || event.request.method !== "GET")return;
 event.respondWith(fetch(event.request).catch(()=>new Response(
 '<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Project Compass offline</title><main><h1>Project Compass is offline</h1><p>Reconnect to see current project files. No private data is stored on this screen.</p><a href="/files">Retry</a></main></html>',
 {status:503,headers:{"content-type":"text/html;charset=UTF-8","cache-control":"no-store"}}
 )))
})

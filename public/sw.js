// Private project files and API responses must stay outside Cache Storage.
self.addEventListener("install", (event) =>
  event.waitUntil(self.skipWaiting()),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (
    request.mode !== "navigate" ||
    request.method !== "GET" ||
    new URL(request.url).origin !== self.location.origin
  )
    return;
  event.respondWith(
    fetch(request).catch(
      () =>
        new Response(
          `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Project Compass offline</title>
    <style>body{margin:0;padding:24px;min-height:85vh;display:grid;place-items:center;background:#080f20;color:#f8fafc;font:16px/1.6 system-ui}main{max-width:26rem;background:#12223a;border:1px solid #304360;padding:24px;border-radius:18px}h1{font-size:24px}p{color:#c3d1e5}button{font:inherit;background:#ffd369;border:0;color:#111827;padding:12px 24px;border-radius:12px}</style>
    <main><strong>Project Compass</strong><h1>Connection lost</h1><p>Reconnect to open this page. Private records are unavailable offline.</p><button onclick="location.reload()">Retry this page</button></main></html>`,
          {
            status: 503,
            headers: {
              "Content-Type": "text/html;charset=UTF-8",
              "Cache-Control": "no-store",
            },
          },
        ),
    ),
  );
});

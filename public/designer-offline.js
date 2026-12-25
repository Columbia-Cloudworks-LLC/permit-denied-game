// No editor objects or documents enter the game cache. Give offline navigation a clear destination.
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (
    url.origin !== self.location.origin ||
    event.request.mode !== 'navigate' ||
    !/^\/designer(?:\/|$)/.test(url.pathname)
  )
    return;
  event.respondWith(
    fetch(event.request).catch(
      () =>
        new Response(
          '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Designer offline</title>' +
            '<main style="background:#142421;color:white;padding:10%;font:18px system-ui"><h1>Designer needs a connection</h1>' +
            '<p>Reconnect to open the editors. Drafts saved in this browser will still be here.</p><a style="color:#ffc04b" href="/">Back to the game</a></main>',
          { headers: { 'Content-Type': 'text/html; charset=UTF-8' }, status: 503 },
        ),
    ),
  );
});

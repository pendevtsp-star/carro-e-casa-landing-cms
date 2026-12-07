self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", event => {
  if (event.request.mode !== "navigate" || event.request.method !== "GET") return;
  event.respondWith(fetch(event.request).catch(() => new Response(`<!doctype html>
<html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Balcão Carro &amp; Casa</title>
<body style="font:16px system-ui;padding:2rem;background:#fffdf4;color:#05080a">
<h1>Sem conexão</h1><p>O balcão precisa estar conectado para conferir o estoque e registrar vendas.</p>
<a href="/admin/abrir-balcao">Tentar novamente</a></body></html>`, {
    status: 503,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  })));
});

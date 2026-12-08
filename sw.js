// Cache do app para abrir sem internet. Os dados não passam por aqui:
// ficam no cofre criptografado (localStorage) do próprio navegador.
const CACHE = 'consultorio-v10';
const ARQUIVOS = ['./', 'index.html', 'style.css', 'crypto.js', 'manifest.json',
  'js/marca.js', 'js/core.js', 'js/ui.js', 'js/painel.js', 'js/clientes.js', 'js/sessao.js', 'js/agenda.js',
  'js/financeiro.js', 'js/modelos-doc.js', 'js/documentos.js', 'js/gerar.js', 'js/relatorios.js', 'js/backup.js', 'js/config.js', 'js/importar.js', 'js/main.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png'];

self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('consultorio-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
// Rede primeiro (pega atualizações); cache se estiver offline
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { const copia = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copia)); return r; }).catch(() => caches.match(e.request)));
});

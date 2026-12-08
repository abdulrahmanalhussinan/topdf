// حوّل: يشتغل بدون نت بعد أول فتحة، ويستقبل الملفات من «مشاركة» في أندرويد
const CACHE = 'topdf-v1';
const SHELL = ['./', 'index.html', 'styles.css', 'js/app.js', 'js/engine.js', 'manifest.webmanifest',
  'fonts/fonts.css', 'fonts/Alexandria-arabic.woff2', 'fonts/Alexandria-latin.woff2',
  'fonts/IBMPlexSansArabic-400-arabic.woff2', 'fonts/IBMPlexSansArabic-400-latin.woff2',
  'fonts/IBMPlexSansArabic-500-arabic.woff2', 'fonts/IBMPlexSansArabic-500-latin.woff2',
  'fonts/IBMPlexSansArabic-600-arabic.woff2', 'fonts/IBMPlexSansArabic-600-latin.woff2',
  'fonts/IBMPlexSansArabic-700-arabic.woff2', 'fonts/IBMPlexSansArabic-700-latin.woff2',
  'vendor/pdf-lib.min.js', 'vendor/jszip.min.js', 'vendor/docx-preview.min.js', 'vendor/xlsx.full.min.js',
  'vendor/modern-screenshot.js', 'vendor/marked.umd.js', 'vendor/heic2any.min.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-64.png'];
const CDN = 'https://cdn.jsdelivr.net/npm/pptx-preview@1.0.7/dist/pptx-preview.umd.js';

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(async c => {
    await c.addAll(SHELL);
    try { await c.add(new Request(CDN, { mode: 'cors' })); } catch (err) { /* ينحفظ أول ما ينفتح عرض */ }
  }).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE && k.startsWith('topdf-v')).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method === 'POST' && url.pathname.endsWith('/share-target')) {
    e.respondWith((async () => {
      try {
        const fd = await req.formData();
        const box = await caches.open('topdf-inbox');
        const base = new URL('./__inbox/', self.registration.scope).href;
        let i = Date.now();
        for (const f of fd.getAll('files')) {
          if (!f || typeof f === 'string') continue;
          await box.put(base + (i++), new Response(f, { headers: { 'content-type': f.type || 'application/octet-stream', 'x-name': encodeURIComponent(f.name || 'ملف') } }));
        }
      } catch (err) { /* نكمل للصفحة */ }
      return Response.redirect(new URL('./?share=1', self.registration.scope).href, 303);
    })());
    return;
  }
  if (req.method !== 'GET') return;
  if (url.href === CDN) {
    e.respondWith(caches.open(CACHE).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone());
      return res;
    }));
    return;
  }
  if (url.origin !== location.origin) return;
  // ملفات الموقع: من الكاش فوراً، ونحدّث بالخلفية
  e.respondWith(caches.open(CACHE).then(async c => {
    const key = req.mode === 'navigate' ? 'index.html' : req;
    const hit = await c.match(key, { ignoreSearch: true });
    const net = fetch(req).then(res => { if (res.ok && res.type === 'basic') c.put(key, res.clone()); return res; }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    return (await net) || new Response('غير متصل', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  }));
});

'use strict';
/*
 * Service worker of the Tally Report app. Written into sw.js by vite.config.ts, which fills in VERSION and SHELL_FILES.
 *  - /assets/**: the name contains a hash of the content, so a saved copy is always right: cache first.
 *  - page and other files: network first (4 s), the saved copy offline.
 *  - GET /api/**: network first, the last copy offline. Sign-in and users are never saved.
 *  - POST/PUT/DELETE: network only; the app keeps unsent counts on the device itself.
 */
const VERSION = '__VERSION__';
const SHELL = `sclad-shell-${VERSION}`;
const API = `sclad-api-${VERSION}`;
const FONTS = 'sclad-fonts';
const SHELL_FILES = ['__FILES__'];

self.addEventListener('install', e => {
    // cache: 'reload' - never fill the new cache from the browser's HTTP cache (could be the previous release)
    e.waitUntil(caches.open(SHELL)
        .then(c => c.addAll(SHELL_FILES.map(u => new Request(u, {cache: 'reload'}))))
        .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
    e.waitUntil(caches.keys()
        .then(keys => Promise.all(keys.filter(k => ![SHELL, API, FONTS].includes(k)).map(k => caches.delete(k))))
        .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
    const req = e.request;
    const url = new URL(req.url);
    if (url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com') {
        e.respondWith(cacheFirst(req, FONTS));
        return;
    }
    if (url.origin !== self.location.origin || req.method !== 'GET') return;
    if (/^\/(actuator|swagger|v3\/api-docs|api\/auth\/|api\/v1\/users)/.test(url.pathname)) return;
    if (url.pathname.startsWith('/api/')) e.respondWith(networkFirst(req, API));
    else if (url.pathname.startsWith('/assets/')) e.respondWith(cacheFirst(req, SHELL));
    else if (req.mode === 'navigate') e.respondWith(fetch(req, {cache: 'no-cache'}).catch(() => caches.match('/index.html')));
    else e.respondWith(networkFirst(req, SHELL, 4000));
});

async function cacheFirst(req, name) {
    const hit = await caches.match(req);
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok || res.type === 'opaque') (await caches.open(name)).put(req, res.clone());
    return res;
}

/** Network first; the saved copy when offline, on an error, or (timeoutMs) when the network is too slow. */
async function networkFirst(req, name, timeoutMs = 0) {
    const cache = await caches.open(name);
    const network = fetch(req, {cache: 'no-cache'}).then(res => {
        if (res.ok) cache.put(req, res.clone());
        return res;
    });
    const slow = new Promise((_, no) => timeoutMs && setTimeout(() => no(new Error('slow')), timeoutMs));
    try {
        return await Promise.race([network, slow]);
    } catch (err) {
        return await cache.match(req) ?? network;
    }
}

self.addEventListener('message', e => {
    if (e.data === 'skipWaiting') self.skipWaiting();
    if (e.data === 'clearApi') caches.delete(API);   // on sign-out: no reports left on the device
});

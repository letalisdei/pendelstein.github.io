// Startet die App sofort aus dem Cache, auch ohne Netz. Eine neue Version wird im Hintergrund
// geladen und gilt ab dem nächsten Start: Seite und Suche wechseln immer gemeinsam.
// Die Haltestellenliste speichert search.worker.js selbst.
const SHELL = ["./", "search.worker.js"];
const CURRENT = "pendelstein-app";
const NEXT = "pendelstein-app-next";

const urls = SHELL.map(path => new URL(path, self.registration.scope).href);
const load = async name => (await caches.open(name)).addAll(urls.map(url => new Request(url, { cache: "no-cache" })));

async function promote() {
    const next = await caches.open(NEXT);
    const responses = await Promise.all(urls.map(url => next.match(url)));
    if (!responses.every(Boolean)) return;
    const current = await caches.open(CURRENT);
    await Promise.all(urls.map((url, i) => current.put(url, responses[i])));
    await caches.delete(NEXT);
}

async function respond(request, url, isPage) {
    try {
        if (isPage) await promote();
        const hit = await (await caches.open(CURRENT)).match(url);
        if (hit) return hit;
    } catch { /* Cache nicht verfügbar: aus dem Netz laden */ }
    return fetch(request);
}

self.addEventListener("install", event => event.waitUntil(load(CURRENT)));

self.addEventListener("fetch", event => {
    const { request } = event;
    const url = request.url.split(/[?#]/)[0].replace(/\/index\.html$/, "/");
    if (request.method !== "GET" || !urls.includes(url)) return;
    const isPage = request.mode === "navigate";
    const response = respond(request, url, isPage);
    event.respondWith(response);
    if (isPage) event.waitUntil(response.then(() => load(NEXT)).catch(() => {})); // ohne Netz bleibt die alte Version
});

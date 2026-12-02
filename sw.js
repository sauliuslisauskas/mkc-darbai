/* MKC darbai — service worker.
   Programėlės kiautas laikomas atmintyje, kad atsidarytų iškart ir be ryšio;
   duomenys VISADA imami iš tinklo, kad nematytum pasenusio sąrašo. */
const CACHE = "mkc-darbai-v5";
const SHELL = ["./", "./index.html", "./styles.css", "./app.js", "./config.js",
               "./manifest.webmanifest", "./icon-192.png", "./icon-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
  ).then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (url.origin !== self.location.origin) return;            // Supabase — visada tinklas
  e.respondWith(
    fetch(e.request, { cache: "no-store" }).then(r => {
      const copy = r.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy));
      return r;
    }).catch(() => caches.match(e.request).then(r => r || caches.match("./index.html")))
  );
});

/* ---------- pranešimai į telefoną ---------- */
self.addEventListener("push", e => {
  let d = { title: "MKC darbai", body: "Naujas pranešimas" };
  try { if (e.data) d = { ...d, ...e.data.json() }; } catch (err) {}
  e.waitUntil(self.registration.showNotification(d.title, {
    body: d.body,
    icon: "./icon-192.png",
    badge: "./icon-192.png",
    tag: d.tag || "mkc-darbai",
    renotify: true,
    silent: false,                       // skamba įprastu telefono pranešimo garsu
    vibrate: [200, 100, 200],
    requireInteraction: !!d.svarbu,      // svarbūs lieka ekrane, kol paliečiamas
    data: { url: d.url || "./index.html" }
  }));
});

self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "./index.html";
  e.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(l => {
    for (const c of l) if ("focus" in c) return c.focus();
    return clients.openWindow(url);
  }));
});

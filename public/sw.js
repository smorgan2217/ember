/*
 * Ember's service worker (Sprint 2.3). It keeps a local copy so the Home Screen app opens fast.
 *  - App files under /_next/static/ and icons: kept and served from this device.
 *  - Pages (Today, Week, Settings): always asked from the server first. Only if the server hasn't
 *    answered in 4 seconds, or the device is offline, is the last copy of that page shown.
 *  - Nothing else (data, sign-in, saving) is touched.
 * Each deploy registers this file as /sw.js?v=<version>, so a new version installs and removes the
 * old copies. Page copies belong to one person: they are deleted when someone else signs in on
 * this device, when the server sends a page to sign-in (signed out or expired), when /sign-in
 * opens, and on Sign out.
 */
const VERSION = new URL(self.location.href).searchParams.get("v") || "0";
const STATIC = `ember-static-${VERSION}`;
const PAGES = `ember-pages-${VERSION}`;
const META = "ember-meta";
const PAGE_PATHS = ["/", "/week", "/settings"];

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("ember-") && k !== STATIC && k !== PAGES && k !== META).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const clearPages = () => caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("ember-pages-") || k === META).map((k) => caches.delete(k))));

/** The person whose pages are saved, kept beside them. */
async function savedUser() {
  const res = await (await caches.open(META)).match("/__user");
  return res ? res.text() : null;
}

self.addEventListener("message", (event) => {
  const msg = event.data;
  if (msg === "clear") {
    event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("ember-")).map((k) => caches.delete(k)))));
  } else if (msg && msg.type === "user" && typeof msg.id === "string") {
    event.waitUntil(
      (async () => {
        if ((await savedUser()) !== msg.id) {
          await clearPages();
          await (await caches.open(META)).put("/__user", new Response(msg.id));
        }
      })(),
    );
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.open(STATIC).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      }),
    );
    return;
  }

  if (req.mode === "navigate" && url.pathname === "/sign-in") {
    event.waitUntil(clearPages());
    return;
  }

  if (req.mode === "navigate" && PAGE_PATHS.includes(url.pathname)) {
    event.respondWith(pageFirstFromServer(event, req, url));
  }
});

async function pageFirstFromServer(event, req, url) {
  const cache = await caches.open(PAGES);
  const key = url.pathname; // one copy per page; the week shown is chosen again once it opens
  const network = fetch(req).then(async (res) => {
    if (res.ok && !res.redirected && res.type === "basic") {
      // Only keep it if it is for the person the pages belong to.
      if (await savedUser()) await cache.put(key, res.clone());
    } else if (res.type === "opaqueredirect" || res.redirected || res.status === 401 || res.status === 403) {
      await clearPages(); // signed out or expired: nobody's copy should show here
    }
    return res;
  });
  event.waitUntil(network.catch(() => undefined));
  const saved = (await savedUser()) ? await cache.match(key) : undefined;
  if (!saved) return network;
  const timeout = new Promise((resolve) => setTimeout(() => resolve(saved), 4000));
  return Promise.race([network.catch(() => saved), timeout]);
}

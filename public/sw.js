/**
 * Opens the app without waiting for the network, and without one. Only the empty screens and their
 * scripts are kept here. What is in them comes from IndexedDB, see lib/local.
 */
const PAGES = "mewcro-pages"; // Also deleted by settings/sign-out.tsx.
const ASSETS = "mewcro-assets";
const SCREENS = ["/", "/progress", "/trends", "/foods", "/settings"];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(refresh().catch(() => {}));
});

self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  // The names of these change with their contents, so a copy is never out of date.
  if (url.pathname.startsWith("/_next/static/")) return event.respondWith(asset(request));
  if (request.mode === "navigate" && SCREENS.includes(url.pathname)) {
    event.respondWith(screen(request, url.pathname));
    // The next time it opens, it's the latest version.
    event.waitUntil(refresh().catch(() => {}));
  }
});

async function screen(request, path) {
  const pages = await caches.open(PAGES);
  return (await pages.match(path)) ?? fetch(request);
}

async function asset(request) {
  const assets = await caches.open(ASSETS);
  return (await assets.match(request.url)) ?? fetch(request);
}

let refreshing = null;
const refresh = () => (refreshing ??= loadScreens().finally(() => (refreshing = null)));

/** Swaps in the latest screens once all of their files are here, so there is never half a version. */
async function loadScreens() {
  const [pages, assets] = await Promise.all([caches.open(PAGES), caches.open(ASSETS)]);
  const before = await Promise.all((await pages.matchAll()).map((page) => page.text()));
  const latest = await Promise.all(
    SCREENS.map(async (path) => {
      const response = await fetch(path, { cache: "no-store" });
      // Signed out, it's the login page.
      if (!response.ok || response.redirected) throw new Error(`Couldn't load ${path}`);
      return { path, response, html: await response.clone().text() };
    })
  );

  const files = filesIn(latest.map(({ html }) => html));
  const fonts = await Promise.all([...files].map((file) => load(assets, file)));
  await Promise.all(fonts.flat().map((file) => load(assets, file)));
  await Promise.all(latest.map(({ path, response }) => pages.put(path, response)));

  // The version before stays, because it can still be open.
  const keep = new Set([...files, ...filesIn(before)].map((file) => new URL(file, self.location.origin).href));
  const stylesheets = [...keep].filter((file) => new URL(file).pathname.endsWith(".css"));
  for (const file of stylesheets) {
    const css = await assets.match(file);
    if (css) for (const font of fontsIn(await css.text(), file)) keep.add(font);
  }
  for (const request of await assets.keys()) if (!keep.has(request.url)) await assets.delete(request);
}

const filesIn = (pages) => new Set(pages.flatMap((html) => html.match(/\/_next\/static\/[^"'\\\s<>)]+/g) ?? []));

const fontsIn = (css, base) => [...css.matchAll(/url\(["']?([^"')]+)["']?\)/g)].flatMap(([, url]) => {
  const file = new URL(url, new URL(base, self.location.origin));
  return file.pathname.startsWith("/_next/static/") ? [file.href] : [];
});

/** Makes sure a file is here. Gives back the fonts a stylesheet asks for. */
async function load(assets, file) {
  let response = await assets.match(file);
  if (!response) {
    response = await fetch(file);
    if (!response.ok) throw new Error(`Couldn't load ${file}`);
    await assets.put(file, response.clone());
  }
  return new URL(file, self.location.origin).pathname.endsWith(".css") ? fontsIn(await response.text(), file) : [];
}

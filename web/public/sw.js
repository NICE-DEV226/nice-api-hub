// Minimal service worker: its presence is what makes the site installable.
// It deliberately caches nothing — a downloader must never serve stale media
// pages or API responses.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});

"use strict";
const release = {"version":"619c28e19e900a2001eb","files":[["index.html","sha256-95Xy72oOtk4FQDL46aVoUXObSDBnd2OqSAMXv4/BpwM="],["library.html","sha256-Mre7BdbFSsYtD5og9Hpy+ehCztVNagWHs9W5Ym6TH1o="],["app/audio-analysis.js","sha256-AwgQRyY+CPmCqTz7HPC3lu6NaOMlEbKFFnv9TEGFEM4="],["app/audio-workshop-sync.css","sha256-68FwGQ+UMY9XVqGtVrp2Vd+aamqCvjXaKTEmRJDgzY0="],["app/audio-workshop.js","sha256-4WjALO5kuB5sL84hqD9JHdFl70AVH4j0+y3P2HKlfl4="],["app/curriculum.js","sha256-Dyt4dLQklaPdmeHMNiDrtxzixC9SUCcS6fn3MLgR4HI="],["app/expanded-curriculum.js","sha256-4gF4Zb6KGaLk1+YlcISX4ha3DRtcw5EIWr5FOybwHCU="],["app/lesson-cues.css","sha256-BxDUXGRNTOIttVgoQsmp+zlDtqj5s5yFkT2sWcP9MSQ="],["app/lesson-cues.js","sha256-BxfwJ4dEO6C0HQ63QnmBawCBzFnnrShA6ENw6XDjcQs="],["app/library.js","sha256-1GQbvtU/M56vx96x+/dgTaF5LDMuszd3jWkY2uLlzCc="],["app/listening-drill.css","sha256-kKLktFN0d4tSnSBf/svbWTetu8SK5A4RP8mfYMf3vTI="],["app/listening-drill.js","sha256-j80Zas/0UOHhIVfsyVjhQx7MTG3YWsxVzh9NS9eJHh8="],["app/offline.js","sha256-DR5rsaAU3jHWAFJ1p3+sYBUXo09NaR1huuBcJAbf5Qo="],["app/onboarding.css","sha256-kb01A2okjX8AC31AVhNQhk6Sx3RxuA7p1aQFkDRWE24="],["app/onboarding.js","sha256-7IIL877uH8Gogcs95wXekeEF8Lvd0fQiOBDI+h+DAis="],["app/playback.js","sha256-2aDv+hCGsXetv3Z9q0Kpug/quELYlecmZseMc60vDLA="],["app/shell.js","sha256-/558wcJd7e1sp/M/YgyY7S+5wvjWyHNhgStv1xVL4QQ="],["app/songbook.css","sha256-XsbtUVRMUCNOV5rCW45ypC5SXUZaaKkusNeuM0MRIlI="],["app/songbook.js","sha256-i2eMnmjmxrIT8sSsgJfoz1woBnAfDR4GU7HXU3E63LM="],["app/studio.css","sha256-81CJl4TmTgXp8TEepBF3Z22EqAJLV47aMeSTMbDnGzA="],["app/studio.js","sha256-zwpi2Gld0PNfYJlMfAe5sU6Rf73Uxi7GXfxtLqX0NUo="],["manifest.webmanifest","sha256-gflwH1VKS3Su/aNp7oK+Tx4AjHeA4aWPWXWTIxV6crI="],["icons/harp-180.png","sha256-/NUyRylOBPG2cfwi3NyRM3X/V1n1TKKV37BjgBfIMKg="],["icons/harp-192.png","sha256-ns2or/bcL7ljT71/TCks1lCiA6V2vyR6OnsmGV3Wi+w="],["icons/harp-512.png","sha256-GmN3tmSpQr6lEYgZ2KVpmadDZE2SQH/o9gfjuiGqtWE="]]};
const scope = self.registration.scope;
const prefix = `harmonica-studio:${scope}:`;
const cacheName = prefix + release.version;
const assets = new Map(release.files.map(([file, integrity]) => {
  const url = new URL(file, scope);
  const original = url.href;
  url.searchParams.set("v", release.version);
  return [original, new Request(url, { cache: "reload", integrity })];
}));

self.addEventListener("install", (event) => {
  // Keep the old release active until the new copy is ready and old tabs close.
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll([...assets.values()])));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(prefix) && key !== cacheName)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  url.search = "";
  url.hash = "";
  const asset = assets.get(url.href === scope ? new URL("index.html", scope).href : url.href);
  if (!asset) return;
  event.respondWith(caches.open(cacheName).then((cache) => cache.match(asset))
    .catch(() => undefined).then((response) => response || fetch(event.request)));
});

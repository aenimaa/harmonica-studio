"use strict";
const release = {"version":"5c53daa1a8631e5c129e","files":[["index.html","sha256-y92pCQFu6rFJxeL5qp/WAQg9Iv24y5lhGjlsQPjxRqU="],["library.html","sha256-KS8mmrkYzvcb/FeI9LXrarMpZT8r702Q1KA4/3v0LgA="],["app/audio-analysis.js","sha256-nLC7/dtAlGtuiEgZYYB/nTd1BzBk5Met8vSTg6LvSLU="],["app/audio-workshop-sync.css","sha256-68FwGQ+UMY9XVqGtVrp2Vd+aamqCvjXaKTEmRJDgzY0="],["app/audio-workshop.js","sha256-7BooZlx2oKoviorE2YPFHevUD+VDs7LKCBK9D/C9AQ8="],["app/checks.js","sha256-8aaOKwOYt1gmtweJmuAKNdJ8E16o0UZbBK/BD6SLQOs="],["app/curriculum.js","sha256-6btd8ORdXbCTvsD3fVs4ih1+XkkWVjJ6Yq/j8f/F/Us="],["app/ear-drill.js","sha256-zEbK/tzNmuTJRc8JbL0FwYdibh7OjcALYIE0UEfEm38="],["app/expanded-curriculum.js","sha256-mW/y22c9Jd1Yfjq8T2R/s4YwR/IXl8NW8bKRZ0Hgf+M="],["app/focus-player.css","sha256-GB2IjzoRa5FV+uBgayCrgAPHLIFjYBAfPaVaRsimg/o="],["app/focus-player.js","sha256-Qm2uZshRLUseGkJBMNH7gaYJXrzDypiBdtj1ZKn2GEw="],["app/lesson-cues.css","sha256-P6hk4pWsykyO/Ap/fhdIg2WtIkZj75whooHz6KjLYUA="],["app/lesson-cues.js","sha256-4URV+ICesJSe25DtKDBTbkE9qyrudERCnf2G6DWX7mU="],["app/library.js","sha256-0j7zCraN6ZOstQ8PJ+Pelo3yOyeliTApOGttknoOJd0="],["app/listening-drill.css","sha256-E1snlXLfcowZfiXYqCuC0mUtuSCozo4EjBI9iJJmxAE="],["app/listening-drill.js","sha256-j80Zas/0UOHhIVfsyVjhQx7MTG3YWsxVzh9NS9eJHh8="],["app/midi.js","sha256-plRKU6y0w7An/GN9ETvUKJB4W3X4xbbQmMax2TpiXSc="],["app/offline.js","sha256-3NiRNGnVbUqCtxiF8DblQ5UxcUQdbJB0+7zICtpqAaU="],["app/onboarding.css","sha256-kb01A2okjX8AC31AVhNQhk6Sx3RxuA7p1aQFkDRWE24="],["app/onboarding.js","sha256-7IIL877uH8Gogcs95wXekeEF8Lvd0fQiOBDI+h+DAis="],["app/playback.js","sha256-0VY/gxbRg/OakKQoyCHcYdlFL04b3WEwR2GL/JFxlWw="],["app/progress.js","sha256-ZGj/lRC12anXEdYBeTj4liHeIPQ/51Kd3/qcNwKVjXM="],["app/setlist.js","sha256-UrNHO10UGcAr2pEO0cx3N16xwIVc4vrmazqvpz30nFg="],["app/shell.js","sha256-c/bZl5I8qhrUCinJxq35DcSiyW+trTI0bf1Tt0YwSPA="],["app/song-recall.js","sha256-NgP4sdok+lyQ30YMqCz/yFOcERmk0la7vNWdudcwUa0="],["app/songbook.css","sha256-U87H3ug6IdofoaxbA5utM6B65wT+Njpe32GVntcZaOY="],["app/songbook.js","sha256-DIPcfWtO428sv12lerGtlYkghqOarJOxcZ1qf8JmQNg="],["app/studio.css","sha256-JIt0ThnplWHy97Q76F6kR+Zs7MoSQ0W3Loah7/VO4Yw="],["app/studio.js","sha256-ux53dmdPqW8pSQwO9KQ1EQ2TZUHkCRmA9oO/bAO6L1w="],["app/study-search.js","sha256-Dy1lcKVlDBfQi+QN5gc0to6YVjGATPT4QB+oAxG2YI8="],["app/tone-midi.vendor.js","sha256-P3bXf7dCXjAYWtRZckUxDXnCdDewyAZfzLtHyh6quG4="],["manifest.webmanifest","sha256-gflwH1VKS3Su/aNp7oK+Tx4AjHeA4aWPWXWTIxV6crI="],["icons/harp-180.png","sha256-/NUyRylOBPG2cfwi3NyRM3X/V1n1TKKV37BjgBfIMKg="],["icons/harp-192.png","sha256-ns2or/bcL7ljT71/TCks1lCiA6V2vyR6OnsmGV3Wi+w="],["icons/harp-512.png","sha256-GmN3tmSpQr6lEYgZ2KVpmadDZE2SQH/o9gfjuiGqtWE="]]};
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
  event.waitUntil((async () => {
    const existed = await caches.has(cacheName);
    const cache = await caches.open(cacheName);
    try {
      await cache.addAll([...assets.values()]);
    } catch (error) {
      // addAll is atomic. Discard only the empty cache this install created.
      if (!existed) await caches.delete(cacheName);
      throw error;
    }
  })());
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

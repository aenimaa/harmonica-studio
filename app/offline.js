"use strict";

globalThis.HarpOffline = (() => {
  const available = Boolean(document.querySelector('link[rel="manifest"]')
    && window.isSecureContext && "serviceWorker" in navigator);
  let prompt;
  let registration;
  let checking = false;
  let failed = false;
  let checked = false;
  const watched = new WeakSet();
  let installed = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const worker = new URL("sw.js", document.baseURI);
  const ready = () => navigator.serviceWorker.controller?.scriptURL === worker.href;
  // An activated worker can have a complete cache without controlling the
  // original Android tab. Let the learner choose when to reload that tab.
  const needsReload = () => !ready() && registration?.active?.scriptURL === worker.href
    && registration.active.state === "activated";

  function showState() {
    const status = document.getElementById("offline-status");
    if (!status) return;
    const saved = ready();
    const reload = needsReload();
    status.dataset.ready = String(saved);
    status.textContent = saved ? "Offline ready" : reload ? "Saved. Reload to finish setup." :
      failed ? "Couldn’t save the app. Retry while online." : "Saving the app on this device…";
    document.getElementById("offline-reload").hidden = !reload;
    document.getElementById("offline-install").hidden = !prompt || installed;
    const button = document.getElementById("offline-retry");
    const detail = document.getElementById("offline-update");
    const pending = registration?.waiting && registration.active;
    const busy = checking || registration?.installing;
    const update = pending ? "waiting" : busy ? "checking" : failed ? "failed" : checked ? "current" : "idle";
    detail.dataset.state = update;
    const messages = {
      waiting: "Update saved. Close all Harmonica Studio tabs and windows, then reopen to use it.",
      checking: "Checking for updates…",
      failed: "Update interrupted. Your saved version still works. Retry when online.",
      current: "You’re up to date.",
      idle: navigator.onLine ? "" : "Using the saved version."
    };
    detail.textContent = saved ? messages[update] : "";
    button.hidden = Boolean(reload || pending || (!saved && !failed));
    button.disabled = Boolean(busy || !navigator.onLine);
    button.textContent = saved ? (failed ? "Retry update" : "Check for updates") : "Retry saving";
    document.getElementById("offline-instructions").hidden = installed;
  }

  function watchInstall() {
    const pending = registration.installing;
    if (!pending || watched.has(pending)) return;
    watched.add(pending);
    failed = false;
    checked = false;
    pending.addEventListener("statechange", () => {
      if (pending.state === "redundant" && !registration.waiting && !registration.installing) {
        failed = true;
      }
      showState();
    });
    showState();
  }

  async function prepare(manual = false) {
    if (checking) return;
    checking = true;
    failed = checked = false;
    showState();
    try {
      if (manual && registration?.active) {
        await registration.update();
        checked = !registration.installing && !registration.waiting;
      } else {
        const next = await navigator.serviceWorker.register(worker, { updateViaCache: "none" });
        if (registration !== next) {
          registration?.removeEventListener("updatefound", watchInstall);
          registration = next;
          registration.addEventListener("updatefound", watchInstall);
        }
      }
      watchInstall();
      const active = registration.active;
      if (active && active.state === "activating" && !watched.has(active)) {
        watched.add(active);
        active.addEventListener("statechange", showState, { once:true });
      }
      if (!registration.active && !registration.installing && !registration.waiting) failed = true;
    } catch {
      failed = true;
    } finally {
      checking = false;
      showState();
    }
  }

  if (available) {
    navigator.serviceWorker.addEventListener("controllerchange", showState);
    window.addEventListener("online", showState);
    window.addEventListener("offline", () => {
      checked = false;
      showState();
    });
    window.addEventListener("beforeinstallprompt", (event) => {
      event.preventDefault();
      prompt = event;
      showState();
    });
    window.addEventListener("appinstalled", () => {
      installed = true;
      prompt = undefined;
      showState();
    });
    prepare();
  }

  function render(container) {
    container.innerHTML = `<header class="page-intro"><h1>Install &amp; offline</h1></header>
      <section class="content-panel offline-card">
        <h2 id="offline-status" class="offline-status" role="status"></h2>
        <p>Practice, songs, cues and imports work offline once saved. Only links marked Online need a connection.</p>
        <p class="message" id="offline-update" role="status"></p>
        <button class="button primary" type="button" id="offline-reload" hidden>Reload app</button>
        <button class="button primary" type="button" id="offline-install" hidden>Install app</button>
        <button class="button" type="button" id="offline-retry" hidden>Retry saving</button>
        <div id="offline-instructions">
          <dl><dt>iPhone · Safari</dt><dd>Share → Add to Home Screen. Turn on Open as Web App if shown, then tap Add.</dd>
            <dt>Android · Chrome</dt><dd>Menu ⋮ → Install app or Add to Home screen.</dd></dl>
          <p>Open the home-screen app once while online. Check this screen for <strong>Offline ready</strong> before disconnecting.</p>
        </div>
        <div class="page-actions"><a class="button" href="#practice">Back to practice</a></div>
      </section>`;
    container.querySelector("#offline-install").addEventListener("click", async () => {
      const request = prompt;
      if (!request) return;
      prompt = undefined;
      try { await request.prompt(); } catch { /* The browser menu remains available. */ }
      showState();
    });
    container.querySelector("#offline-retry").addEventListener("click", () => prepare(true));
    container.querySelector("#offline-reload").addEventListener("click", () => location.reload());
    showState();
  }

  return { available, render };
})();

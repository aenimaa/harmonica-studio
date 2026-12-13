"use strict";

globalThis.HarpOffline = (() => {
  const available = Boolean(document.querySelector('link[rel="manifest"]')
    && window.isSecureContext && "serviceWorker" in navigator);
  let prompt;
  let failed = false;
  let installed = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const worker = new URL("sw.js", document.baseURI);
  const ready = () => navigator.serviceWorker.controller?.scriptURL === worker.href;

  function showState() {
    const status = document.getElementById("offline-status");
    if (!status) return;
    const saved = ready();
    status.dataset.ready = String(saved);
    status.textContent = saved ? "Offline ready" : failed ? "Couldn’t save the app. Retry while online." : "Saving the app on this device…";
    document.getElementById("offline-install").hidden = !prompt || installed;
    document.getElementById("offline-retry").hidden = saved || !failed;
    document.getElementById("offline-instructions").hidden = installed;
  }

  async function prepare() {
    failed = false;
    showState();
    try {
      const registration = await navigator.serviceWorker.register(worker, { updateViaCache: "none" });
      const watchInstall = () => {
        const pending = registration.installing;
        pending?.addEventListener("statechange", () => {
          if (pending.state === "redundant" && !registration.active) {
            failed = true;
            showState();
          }
        });
      };
      watchInstall();
      if (!registration.active && !registration.installing && !registration.waiting) {
        failed = true;
      }
      showState();
    } catch {
      failed = true;
      showState();
    }
  }

  if (available) {
    navigator.serviceWorker.addEventListener("controllerchange", showState);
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
        <p>Lessons, songs, playback, and your note map work offline once saved. Videos and external references need a connection.</p>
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
    container.querySelector("#offline-retry").addEventListener("click", prepare);
    showState();
  }

  return { available, render };
})();

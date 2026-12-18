"use strict";

(() => {
  const songRoute = "#song/hot-cross-buns";
  const required = [
    { id: "lesson", title: "Learn a lesson", detail: "Try Your first clean note, then save the self-check.", href: "#lesson/first-sound", action: "Open lesson one" },
    { id: "song", title: "See a song", detail: "Open the tab for Hot Cross Buns to see its hole and breath cues.", href: songRoute, action: "Open the tab" },
    { id: "phrase", title: "Play one set of notes", detail: "Play along with a phrase. You can confirm a phrase you played on your own.", href: songRoute, action: "Open the player" },
    { id: "import", title: "Add a song", detail: "Import a melody or try the built-in sample, then save it to your songbook.", href: "#import", action: "Open Import" }
  ];
  const optional = [
    { id: "player", title: "Try tempo or loop", detail: "Slow down a difficult phrase or listen to it repeat.", href: songRoute, action: "Open playback controls" },
    { id: "map", title: "Explore the F♯ note map", detail: "See the blow and draw notes for all ten holes.", href: "#map", action: "Open the note map" },
    { id: "backup", title: "Export a backup", detail: "Save a file containing your practice history and imported songs.", href: "#progress", action: "Open the practice log" }
  ];
  const steps = [...required, ...optional];
  const legacyKey = "harmonica-studio-onboarding-v1";
  const prefix = "harmonica-studio-onboarding-v2:";
  const dismissKey = prefix + "dismissed";
  const milestoneKeys = new Map(steps.map(({ id }) => [id, prefix + "step:" + id]));
  const unsaved = new Set();
  let completed = new Set();
  let dismissed = false;
  let dismissalUnsaved = false;
  let storageAvailable = true;
  let launcher = null;
  let view = null;

  function readLegacy(serialized) {
    try {
      return JSON.parse(serialized);
    } catch {
      return null;
    }
  }

  function restore() {
    try {
      const storage = globalThis.localStorage;
      const legacy = readLegacy(storage.getItem(legacyKey));
      const saved = new Set(Array.isArray(legacy?.completed) ? legacy.completed : []);
      const restored = new Set();
      for (const [id, key] of milestoneKeys) {
        if (saved.has(id) || storage.getItem(key) === "1") restored.add(id);
      }
      const preference = storage.getItem(dismissKey);
      const storedDismissal = preference === "1" || (preference !== "0" && legacy?.dismissed === true);

      for (const id of restored) unsaved.delete(id);
      completed = new Set([...restored, ...unsaved]);
      if (storedDismissal === dismissed) dismissalUnsaved = false;
      if (!dismissalUnsaved) dismissed = storedDismissal;
      storageAvailable = true;
    } catch {
      storageAvailable = false;
    }
  }

  function persist(key, value) {
    try {
      globalThis.localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }

  function update() {
    const total = required.length;
    const count = required.filter((step) => completed.has(step.id)).length;
    const progress = count + " of " + total + " complete";
    if (launcher) {
      const { container } = launcher;
      const hide = dismissed || count === total;
      if (hide && !container.hidden && container.contains(container.ownerDocument.activeElement)) {
        container.closest("main")?.focus({ preventScroll: true });
      }
      container.hidden = hide;
      launcher.count.textContent = count + "/" + total;
      launcher.count.setAttribute("aria-label", progress);
    }
    if (view) {
      view.count.textContent = progress;
      view.progress.value = count;
      view.dismiss.textContent = dismissed ? "Show on Practice" : "Hide from Practice";
      const finished = count === total;
      const confirmed = completed.has("phrase");
      if (finished && view.dismiss.ownerDocument?.activeElement === view.dismiss) view.back.focus();
      if (confirmed && view.confirm.ownerDocument?.activeElement === view.confirm) view.phraseLink.focus();
      view.dismiss.hidden = finished;
      view.storageStatus.hidden = storageAvailable && !unsaved.size && !dismissalUnsaved;
      view.confirm.hidden = confirmed;

      for (const [id, status] of view.statuses) {
        const done = completed.has(id);
        status.textContent = done ? "Done" : "To do";
        status.classList.toggle("onboarding-done", done);
      }
    }
  }

  function record(id) {
    const key = milestoneKeys.get(id);
    if (!key || completed.has(id)) return false;
    completed.add(id);
    if (!persist(key, "1")) unsaved.add(id);
    update();
    return true;
  }

  function mount(container) {
    container.innerHTML = `<a class="onboarding-launcher" href="#onboarding">
      <strong>Getting started</strong>
      <span data-onboarding-count></span>
    </a>`;
    launcher = { container, count: container.querySelector("[data-onboarding-count]") };
    update();
  }

  function item(step) {
    return `<li class="onboarding-item">
      <div>
        <h3>${step.title}</h3>
        <p data-onboarding-status="${step.id}" class="onboarding-status"></p>
        <p>${step.detail}</p>
      </div>
      <div class="onboarding-actions">
        <a class="button" href="${step.href}" data-onboarding-link="${step.id}">${step.action}</a>
        ${step.id === "phrase" ? '<button class="button" type="button" data-onboarding-confirm>I played a phrase</button>' : ""}
      </div>
    </li>`;
  }

  function render(panel) {
    panel.innerHTML = `<div class="onboarding-page">
      <header class="page-intro onboarding-heading">
        <h1>Getting started</h1>
        <p>Try these steps in any order.</p>
        <a class="button" href="#practice" data-onboarding-back>Back to practice</a>
      </header>
      <section class="content-panel" aria-labelledby="onboarding-steps">
        <div class="onboarding-progress">
          <h2 id="onboarding-steps">First steps</h2>
          <span data-onboarding-count></span>
          <progress data-onboarding-progress max="${required.length}" value="0" aria-label="First steps complete"></progress>
        </div>
        <ul class="onboarding-items">${required.map(item).join("")}</ul>
      </section>
      <details class="content-panel onboarding-more">
        <summary>More things to try</summary>
        <ul class="onboarding-items">${optional.map(item).join("")}</ul>
      </details>
      <button class="button" type="button" data-onboarding-dismiss></button>
      <p class="onboarding-storage" data-onboarding-storage hidden>Checklist progress can be kept for this visit.</p>
      <p class="sr-only" data-onboarding-notice role="status"></p>
    </div>`;
    const find = (name) => panel.querySelector("[data-onboarding-" + name + "]");
    const current = {
      count: find("count"),
      progress: find("progress"),
      dismiss: find("dismiss"),
      back: find("back"),
      confirm: find("confirm"),
      phraseLink: panel.querySelector('[data-onboarding-link="phrase"]'),
      storageStatus: find("storage"),
      statuses: new Map(steps.map(({ id }) => [id, panel.querySelector('[data-onboarding-status="' + id + '"]')]))
    };
    view = current;

    current.confirm.addEventListener("click", () => {
      if (!record("phrase")) return;
      current.phraseLink.focus();
      find("notice").textContent = "Phrase marked complete.";
    });
    current.dismiss.addEventListener("click", () => {
      dismissed = !dismissed;
      dismissalUnsaved = !persist(dismissKey, dismissed ? "1" : "0");
      update();
      find("notice").textContent = dismissed ? "Practice shortcut hidden." : "Practice shortcut visible.";
    });
    update();

    return () => {
      if (view === current) view = null;
    };
  }

  restore();
  globalThis.addEventListener?.("storage", (event) => {
    if (event.key === null || event.key === legacyKey || event.key?.startsWith(prefix)) {
      restore();
      update();
    }
  });

  globalThis.HarpOnboarding = { mount, render, record };
})();

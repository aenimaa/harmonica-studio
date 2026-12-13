"use strict";

const HarpShell = (() => {
  const key = "harmonica-studio-theme";
  const themes = ["system", "light", "dark"];
  const device = window.matchMedia("(prefers-color-scheme: dark)");
  const themeColor = document.querySelector('meta[name="theme-color"]');
  let choice = "system";
  let section;
  let header;
  let tools;

  function apply(value) {
    choice = themes.includes(value) ? value : "system";
    const active = choice === "system" ? (device.matches ? "dark" : "light") : choice;
    document.documentElement.dataset.theme = active;
    themeColor?.setAttribute("content", active === "dark" ? "#161b25" : "#fffdf7");
    const picker = header?.querySelector("select");
    if (picker) picker.value = choice;
  }

  try { apply(localStorage.getItem(key)); } catch { apply("system"); }
  device.addEventListener("change", () => {
    if (choice === "system") apply(choice);
  });
  window.addEventListener("storage", (event) => {
    if (event.key === key || event.key === null) apply(event.newValue);
  });

  function setSection(current) {
    section = current;
    if (!header) return;
    for (const link of header.querySelectorAll("[data-nav]")) {
      if (link.dataset.nav === section) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    tools.dataset.current = String(Boolean(tools.querySelector("[aria-current]")));
    tools.open = false;
  }

  document.addEventListener("DOMContentLoaded", () => {
    header = document.querySelector("[data-studio-header]");
    if (!header) return;
    const app = header.dataset.studioHeader === "app" ? "" : "index.html";
    header.innerHTML = `<div class="masthead-inner">
      <a class="brand" href="${app}#practice" aria-label="Harmonica Studio home">
        <span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
        <span>Harmonica <span class="brand-light">Studio</span></span>
      </a>
      <nav class="tabs" aria-label="Main navigation">
        <a href="${app}#practice" data-nav="practice">Practice</a>
        <a href="${app}#curriculum" data-nav="curriculum">Lessons</a>
        <a href="${app}#songs" data-nav="songs">Songs</a>
        <a href="${app}#progress" data-nav="progress">Progress</a>
        <details class="tools-menu">
          <summary>Tools</summary>
          <div class="tools-links">
            <a href="${app}#map" data-nav="map">F♯ note map</a>
            <a href="${app}#import" data-nav="import">Import audio or MIDI</a>
            <a href="library.html" data-nav="library">Search library</a>
            <a href="${app}#onboarding" data-nav="onboarding">Getting started</a>
            ${globalThis.HarpOffline?.available ? `<a href="${app}#offline" data-nav="offline">Install &amp; offline</a>` : ""}
          </div>
        </details>
      </nav>
      <div class="header-controls">
        <a class="instrument-key" href="${app}#map" aria-label="Open F-sharp instrument note map" title="Marine Band Crossover · F♯">F♯</a>
        <label class="appearance"><span class="sr-only">Appearance</span>
          <select><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select>
        </label>
      </div>
    </div>`;
    tools = header.querySelector(".tools-menu");
    const summary = tools.querySelector("summary");
    setSection(section ?? header.dataset.studioHeader);
    apply(choice);

    header.querySelector("select").addEventListener("change", (event) => {
      apply(event.target.value);
      try { localStorage.setItem(key, choice); } catch { /* Keep the choice for this page. */ }
    });
    tools.addEventListener("click", (event) => {
      const link = event.target.closest("a");
      if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      tools.open = false;
      summary.focus();
    });
    document.addEventListener("click", (event) => {
      if (tools.open && !tools.contains(event.target)) tools.open = false;
    });
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || !tools.open) return;
      const restoreFocus = tools.contains(document.activeElement);
      tools.open = false;
      if (restoreFocus) summary.focus();
    });
  });

  return { setSection };
})();

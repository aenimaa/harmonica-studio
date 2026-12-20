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
        <span class="brand-mark" aria-hidden="true"></span>
        <span>Harmonica <span class="brand-light">Studio</span></span>
      </a>
      <nav class="tabs" aria-label="Main navigation">
        <a href="${app}#practice" data-nav="practice">Practice</a>
        <a href="${app}#curriculum" data-nav="curriculum">Lessons</a>
        <a href="${app}#songs" data-nav="songs">Songs</a>
        <a href="${location.protocol==="file:"?".private-music/":""}melodies.html" data-nav="melodies">Melodies</a>
        <a href="${app}#progress" data-nav="progress">Progress</a>
        <details class="tools-menu">
          <summary>Tools</summary>
          <div class="tools-links">
            <a href="${app}#import" data-nav="import">Import audio or MIDI</a>
            <a href="library.html" data-nav="library">Search library</a>
            <a href="${app}#onboarding" data-nav="onboarding">Getting started</a>
          </div>
        </details>
      </nav>
      <div class="header-controls">
        <a class="header-shortcut" href="${app}#map" data-nav="map" aria-label="Open F-sharp instrument note map" title="F♯ note map">F♯</a>
        ${globalThis.HarpOffline?.available ? `<a class="header-shortcut" href="${app}#offline" data-nav="offline" aria-label="Install &amp; offline" title="Install &amp; offline">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
            <path d="M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4"/>
          </svg>
        </a>` : ""}
        <label class="appearance"><span class="sr-only">Appearance</span>
          <select><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select>
        </label>
      </div>
    </div>`;
    tools = header.querySelector(".tools-menu");
    const summary = tools.querySelector("summary");
    const marks = {
      practice:"M5 6v12M9 3v18M13 8v8M17 5v14M21 10v4",
      curriculum:"M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
      songs:"M9 17V6l12-3v12M9 10l12-3M9 17a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0M21 15a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0",
      melodies:"M12 21S2 15 2 8.5C2 3 9 1 12 7c3-6 10-4 10 1.5C22 15 12 21 12 21Z",
      progress:"M4 20v-6m5 6V9m5 11v-8m5 8V4",
      tools:"M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0"
    };
    for (const link of header.querySelectorAll(".tabs > a, .tools-menu summary")) {
      link.insertAdjacentHTML("afterbegin",`<svg class="nav-glyph" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${marks[link.dataset.nav || "tools"]}"/></svg>`);
    }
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

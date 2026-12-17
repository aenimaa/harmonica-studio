(() => {
  "use strict";

  const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const escape = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => entities[char]);
  const normalize = (value) => String(value ?? "").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
  const localStudy = (song) => song.category === "Imported" && song.id.startsWith("clip-");
  const tab = (note) => note.midi === null
    ? "–"
    : note.hole + (note.breath === "blow" ? "↑" : "↓") + "′".repeat(note.bend || 0);

  function card(song, archived) {
    const title = escape(song.title);
    const id = escape(song.id);
    const action = archived ? "Restore" : "Archive";
    const opening = song.phrases[0]?.events.slice(0, 5).map((note) => {
      const style = note.midi === null ? "rest" : note.breath === "blow" ? "blow" : "draw";
      const label = style === "rest" ? "Rest" : `${note.hole} ${style}${note.bend ? " bend" : ""}`;
      return `<li class="${style}" aria-label="${escape(label)}">${escape(tab(note))}</li>`;
    }).join("");
    return `<article class="song-card content-panel">
      <small>${escape(song.category)} · Holes ${escape(song.range)}</small>
      <h2>${title}</h2><p>${escape(song.description)}</p>
      ${opening ? `<ul class="intro-tab" aria-label="Opening tab">${opening}</ul>` : ""}
      <div class="songbook-card-actions">
        <a class="button" href="#song/${id}" aria-label="Open ${title}">Open tune ↗</a>
        ${localStudy(song) ? `<button class="button" type="button" data-study="${id}" aria-label="${action} ${title}">${action}</button>` : ""}
      </div>
    </article>`;
  }

  function listeningLinks(listening) {
    return listening.filter((entry) => /^https?:\/\//i.test(entry.href)).map((entry) =>
      `<li><a href="${escape(entry.href)}" target="_blank" rel="noopener noreferrer">${escape(entry.title)} <span class="online-label">Online ↗</span></a>
        <small>${escape(entry.detail)}</small></li>`
    ).join("");
  }

  function render(container, { songs, listening, archived, onArchive, onRestore }) {
    const archiveIds = new Set(archived);
    let showingArchive = false;
    let visible = [];
    const links = listeningLinks(listening);

    container.innerHTML = `
      <header class="page-intro"><h1>Songbook</h1>
        <p>Listen to a phrase, loop it, then play the whole tune on your F♯ harp.</p>
        <div class="page-actions"><a class="button" href="#import">Import audio or MIDI</a></div>
      </header>
      <div class="songbook-controls">
        <label class="songbook-search">Search songs
          <input type="search" autocomplete="off">
        </label>
        <div class="songbook-views" role="group" aria-label="Songbook view">
          <button type="button" class="button toggle" data-view="active" aria-pressed="true" aria-controls="songbook-grid">Active</button>
          <button type="button" class="button toggle" data-view="archived" aria-pressed="false" aria-controls="songbook-grid">Archived</button>
        </div>
      </div>
      <p class="message songbook-status" role="status"></p>
      <div class="song-grid" id="songbook-grid"></div>
      ${links ? `<section class="content-panel songbook-listening">
        <h2>More music to explore</h2><ul class="listening">${links}</ul>
      </section>` : ""}`;

    const search = container.querySelector("input[type=search]");
    const grid = container.querySelector("#songbook-grid");
    const status = container.querySelector(".songbook-status");
    const activeButton = container.querySelector('[data-view="active"]');
    const archiveButton = container.querySelector('[data-view="archived"]');
    const extraListening = container.querySelector(".songbook-listening");
    const isArchived = (song) => localStudy(song) && archiveIds.has(song.id);

    function draw() {
      const archivedCount = songs.filter(isArchived).length;
      activeButton.textContent = `Active (${songs.length - archivedCount})`;
      archiveButton.textContent = `Archived (${archivedCount})`;
      activeButton.setAttribute("aria-pressed", String(!showingArchive));
      archiveButton.setAttribute("aria-pressed", String(showingArchive));
      if (extraListening) extraListening.hidden = showingArchive;

      const words = normalize(search.value).trim().split(/\s+/).filter(Boolean);
      visible = songs.filter((song) => {
        if (isArchived(song) !== showingArchive) return false;
        if (!words.length) return true;
        const searchable = normalize([song.title, song.category, song.origin, song.description].filter(Boolean).join(" "));
        return words.every((word) => searchable.includes(word));
      });

      if (visible.length) {
        grid.innerHTML = visible.map((song) => card(song, showingArchive)).join("");
      } else {
        const message = words.length ? "No songs match your search." : showingArchive ? "No archived studies." : "No active songs.";
        grid.innerHTML = `<p class="songbook-empty content-panel">${message}</p>`;
      }
    }

    function announceMatches() {
      status.textContent = search.value.trim()
        ? `${visible.length} ${visible.length === 1 ? "match" : "matches"}.`
        : "";
    }

    function switchView(archivedView) {
      if (showingArchive === archivedView) return;
      showingArchive = archivedView;
      draw();
      announceMatches();
    }

    activeButton.addEventListener("click", () => switchView(false));
    archiveButton.addEventListener("click", () => switchView(true));
    search.addEventListener("input", () => {
      draw();
      announceMatches();
    });

    grid.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-study]");
      if (!button) return;
      const index = visible.findIndex((song) => song.id === button.dataset.study);
      const song = visible[index];
      if (!song || !localStudy(song)) return;

      let saved;
      try {
        saved = (showingArchive ? onRestore : onArchive)(song.id);
      } catch {
        saved = false;
      }
      if (saved !== true) {
        status.textContent = `Could not ${showingArchive ? "restore" : "archive"} this study. Browser storage could not save the change.`;
        return;
      }

      if (showingArchive) archiveIds.delete(song.id);
      else archiveIds.add(song.id);
      draw();
      status.textContent = showingArchive ? `Restored ${song.title}.` : `Archived ${song.title}. Restore it from Archived.`;

      const next = grid.children[Math.min(index, visible.length - 1)];
      const target = next?.querySelector("button[data-study]") || next?.querySelector("a.button")
        || (showingArchive ? activeButton : archiveButton);
      target.focus();
    });

    draw();
  }

  globalThis.HarpSongbook = Object.freeze({ render });
})();

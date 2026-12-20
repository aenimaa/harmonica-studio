(() => {
  "use strict";

  const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const escape = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => entities[char]);
  const localStudy = (song) => song.category === "Imported" && song.id.startsWith("clip-");
  const tab = (note) => note.midi === null
    ? "–"
    : note.hole + (note.breath === "blow" ? "↑" : "↓") + "′".repeat(note.bend || 0);

  function card(song, archived, bends) {
    const title = escape(song.title);
    const id = escape(song.id);
    const action = archived ? "Restore" : "Archive";
    const opening = song.phrases[0]?.events.slice(0, 5).map((note) => {
      const style = note.midi === null ? "rest" : note.breath === "blow" ? "blow" : "draw";
      const label = style === "rest" ? "Rest" : `${note.hole} ${style}${note.bend ? " bend" : ""}`;
      return `<li class="${style}" aria-label="${escape(label)}">${escape(tab(note))}</li>`;
    }).join("");
    const review = HarpProgress.songStatus(song.id);
    return `<article class="song-card content-panel">
      <a class="open-song" href="#song/${id}" aria-label="Open ${title}">
      <div><h2>${title}</h2>
      <small>${localStudy(song) ? "My study · " : ""}${song.range.includes("–") ? "Holes" : "Hole"} ${escape(song.range)}${bends ? " · Bends" : ""}${review.latest ? " · " + review.label : ""}</small></div>
      ${opening ? `<ul class="intro-tab" aria-label="Opening tab">${opening}</ul>` : ""}
      </a>
      ${localStudy(song) ? `<button class="text-button" type="button" data-study="${id}" aria-label="${action} ${title}">${action}</button>` : ""}
      ${localStudy(song) && archived ? `<button class="text-button" type="button" data-delete-study="${id}" aria-label="Delete ${title}">Delete</button>` : ""}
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
    const info = new Map(songs.map((song) => [song, HarpStudySearch.songInfo(song)]));
    let showingArchive = false;
    let visible = [];
    const links = listeningLinks(listening);

    container.innerHTML = `
      <header class="page-intro simple-head"><h1>Songbook</h1>
        <div class="song-actions">
          <a class="button" href="${location.protocol==="file:"?".private-music/":""}melodies.html">♪ My Melodies</a>
          <a class="button song-favorites" href="#favorites" aria-label="Favorites" title="Favorites"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 21 3.5 12.5C-2 6.5 5.5-1 12 6 18.5-1 26 6.5 20.5 12.5Z"/></svg><span>Favorites</span></a>
          <a class="button" href="#sets">My set</a>
          <a class="text-button" href="#import" aria-label="Import audio or MIDI">+ Import</a></div>
      </header>
      <div class="songbook-controls">
        <label class="songbook-search">Search songs
          <input type="search" autocomplete="off" placeholder="Title, hole 4 or holes 4–5" aria-controls="songbook-grid">
        </label>
        <label>Technique
          <select id="songbook-bends" aria-controls="songbook-grid">
            <option value="all">Any</option><option value="straight">No bends</option><option value="bends">Uses bends</option>
          </select>
        </label>
        <div class="songbook-views" role="group" aria-label="Songbook view" ${songs.some(localStudy) ? "" : "hidden"}>
          <button type="button" class="button toggle" data-view="active" aria-pressed="true" aria-controls="songbook-grid">Active</button>
          <button type="button" class="button toggle" data-view="archived" aria-pressed="false" aria-controls="songbook-grid">Archived</button>
        </div>
      </div>
      <p class="message songbook-status" role="status"></p>
      <div class="song-grid" id="songbook-grid"></div>
      ${links ? `<details class="content-panel songbook-listening">
        <summary>More music online</summary><ul class="listening">${links}</ul>
      </details>` : ""}`;

    const search = container.querySelector("input[type=search]");
    const bends = container.querySelector("#songbook-bends");
    const filtering = () => search.value.trim() || bends.value !== "all";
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
      if (extraListening) extraListening.hidden = showingArchive || Boolean(filtering());

      const matches = HarpStudySearch.matcher(search.value, bends.value);
      visible = songs.filter((song) => isArchived(song) === showingArchive && matches(info.get(song)));

      if (visible.length) {
        grid.innerHTML = visible.map((song) => card(song, showingArchive, info.get(song).bends)).join("");
      } else {
        const message = filtering() ? "No songs match your search." : showingArchive ? "No archived studies." : "No active songs.";
        grid.innerHTML = `<p class="songbook-empty content-panel">${message}</p>`;
      }
    }

    function announceMatches() {
      status.textContent = filtering()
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
    function updateFilters() {
      draw();
      announceMatches();
    }
    search.addEventListener("input", updateFilters);
    bends.addEventListener("change", updateFilters);

    grid.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-study], button[data-delete-study]");
      if (!button) return;
      const deleting = button.hasAttribute("data-delete-study");
      const index = visible.findIndex((song) => song.id === (deleting ? button.dataset.deleteStudy : button.dataset.study));
      const song = visible[index];
      if (!song || !localStudy(song)) return;

      if (deleting && (!showingArchive || !window.confirm(`Permanently delete "${song.title}" and its practice reviews? This also removes it from My set.`))) return;

      let saved;
      try {
        saved = deleting ? HarpProgress.saveProgress({ deleteStudy: song.id }) : (showingArchive ? onRestore : onArchive)(song.id);
      } catch {
        saved = false;
      }
      if (saved !== true) {
        status.textContent = deleting ? "Could not delete this study. Reopen Songs to check whether the study changed in another tab." :
          `Could not ${showingArchive ? "restore" : "archive"} this study. Browser storage could not save the change.`;
        return;
      }

      if (deleting) {
        songs = songs.filter(entry => entry.id !== song.id);
        info.delete(song);
        archiveIds.delete(song.id);
        try { sessionStorage.removeItem("harmonica-draft-v1:" + song.id); } catch { /* Storage is blocked. */ }
      } else if (showingArchive) archiveIds.delete(song.id);
      else archiveIds.add(song.id);
      draw();
      status.textContent = deleting ? `Deleted ${song.title}.` : showingArchive ? `Restored ${song.title}.` : `Archived ${song.title}. Restore it from Archived.`;

      const next = grid.children[Math.min(index, visible.length - 1)];
      const target = next?.querySelector("button[data-study]") || next?.querySelector("a.open-song")
        || (showingArchive ? activeButton : archiveButton);
      target.focus();
    });

    draw();
  }

  globalThis.HarpSongbook = Object.freeze({ render });
})();

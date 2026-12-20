const HarpFavorites = (() => {
  "use strict";

  const storageKey = "harmonica-private-favorites-v1";

  function readFavorites() {
    const raw = localStorage.getItem(storageKey);
    const items = raw === null ? [] : JSON.parse(raw);
    if (!Array.isArray(items)) throw new Error("The saved favorites list is unreadable.");
    return { raw, items: items.map(item => ({
      ...HarpFavoriteImport.validate(item),
      ...(/^[a-f0-9]{24}$/.test(item.key) && {key:item.key}),
      ...(item.listening === true && {listening:true})
    })) };
  }

  function getFavorite(key, listening) {
    try {
      const {items} = readFavorites();
      const item = items.find(row => row.key === key);
      if (item && typeof listening === "boolean") {
        item.listening = listening;
        localStorage.setItem(storageKey, JSON.stringify(items));
      }
      return item;
    } catch { return null; }
  }

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function songDescription(item) {
    const description = element("div", "", "favorite-description");
    const title = element("strong", item.title);
    title.dir = "auto";
    description.append(title);
    const details = [item.artist, item.version, item.album].filter(Boolean).join(" · ");
    const subtitle = element("small", details);
    subtitle.dir = "auto";
    description.append(subtitle);
    return description;
  }

  function sourceLink(item) {
    if (!item.url) return null;
    try {
      const url = new URL(item.url);
      if (url.protocol !== "https:" || url.username || url.password) return null;
      const link = element("a", "Source ↗", "favorite-source");
      link.href = url.href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.referrerPolicy = "no-referrer";
      link.setAttribute("aria-label", "Open source for " + item.title);
      return link;
    } catch {
      return null;
    }
  }

  function render(container) {
    container.innerHTML = `
      <section class="favorites-page">
        <a class="favorite-back" href="#songs">← Songs</a>
        <header class="page-intro simple-head"><h1>My favorites</h1>
          <button type="button" class="button" id="favorite-add" aria-controls="favorite-import" aria-expanded="false">+ Add songs</button>
        </header>
        <p class="favorite-intro">Private to this browser. Backups include saved studies only.</p>
        <p class="message" id="favorite-message" role="status"></p>
        <section class="content-panel favorite-import" id="favorite-import" aria-label="Add songs">
          <label for="favorite-text">Paste one artist and title per line</label>
          <textarea id="favorite-text" rows="4" placeholder="Artist - Song title" autocomplete="off" spellcheck="false"></textarea>
          <label for="favorite-file">Or open a Soundiiz CSV, Spotify JSON or text list</label>
          <input type="file" id="favorite-file" accept=".csv,.txt,.json">
          <button type="button" class="button primary" id="favorite-preview">Preview import</button>
          <div class="favorite-review" id="favorite-review" hidden>
            <h3>Review import</h3>
            <p id="favorite-counts" role="status"></p>
            <div id="favorite-review-list"></div>
            <div class="favorite-actions">
              <button type="button" class="button primary" id="favorite-save">Save to favorites</button>
              <button type="button" class="text-button" id="favorite-cancel">Cancel</button>
            </div>
          </div>
        </section>
        <section aria-labelledby="favorite-list-heading" class="favorite-saved">
          <h2 id="favorite-list-heading">Your shortlist</h2>
          <input id="favorite-search" type="search" autocomplete="off" spellcheck="false" aria-label="Search your favorites" placeholder="Search title or artist" aria-controls="favorite-list">
          <p class="message" id="favorite-list-count" role="status"></p>
          <ul class="content-panel favorite-list" id="favorite-list"></ul>
          <button type="button" class="button" id="favorite-more" hidden>Show more</button>
        </section>
      </section>`;

    const page = container.querySelector(".favorites-page");
    const get = (id) => page.querySelector("#favorite-" + id);
    const input = get("text");
    const file = get("file");
    const review = get("review");
    const reviewList = get("review-list");
    const message = get("message");
    const list = get("list");
    const search = get("search");
    const saveButton = get("save");
    const previewButton = get("preview");
    let stored;
    let pending = null;
    let fileText = "";
    let fileGeneration = 0;
    let loadingFile = false;
    const pageSize = 40;
    let limit = pageSize;

    function showImporter(open) {
      get("import").hidden = !open;
      get("add").setAttribute("aria-expanded", String(open));
      get("add").textContent = open ? "Close" : "+ Add songs";
    }

    get("add").onclick = () => {
      const open = get("import").hidden;
      showImporter(open);
      if (open) input.focus();
    };

    function announce(text) {
      message.textContent = text;
    }

    function closeReview() {
      pending = null;
      review.hidden = true;
      reviewList.replaceChildren();
    }

    function refreshList() {
      list.replaceChildren();
      get("more").hidden = true;
      if (!stored) {
        get("list-count").textContent = "Favorites unavailable.";
        return;
      }
      const query = HarpFavoriteImport.normalize(search.value);
      const matches = stored.items.map((item, index) => ({ item, index })).filter(({ item }) =>
        HarpFavoriteImport.normalize([item.title, item.artist, item.version, item.album].filter(Boolean).join(" ")).includes(query)
      );
      get("list-count").textContent = query ? `${matches.length} of ${stored.items.length} songs` :
        `${stored.items.length} ${stored.items.length === 1 ? "song" : "songs"}`;
      if (!matches.length) {
        list.append(element("li", stored.items.length ? "No matching favorites." : "Add songs to start your shortlist.", "favorite-empty"));
        return;
      }
      get("more").hidden = matches.length <= limit;
      for (const { item, index } of matches.slice(0, limit)) {
        const row = element("li");
        row.dataset.favorite = String(index);
        row.append(songDescription(item));
        const actions = element("div", "", "favorite-row-actions");
        const study = HarpPassage.linked(item, HarpProgress.progress.pieces);
        const archived = study && HarpProgress.progress.archived.includes(study.id);
        const open = element("button", study ? "Practice" : "Find notes", "button favorite-open");
        row.firstChild.append(element("small", study ? (archived ? "Archived" : study.passage.section)
          : item.listening ? "Listening only" : "Needs notes", "favorite-state"));
        open.type = "button";
        open.onclick = () => {
          if (study) { location.hash = "song/" + study.id; return; }
          try {
            const current = readFavorites();
            if (current.raw !== stored.raw) {
              stored = current;
              closeReview();
              refreshList();
              announce("The shortlist changed. Choose your song again.");
              return;
            }
            if (!item.key) {
              const key = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, "0")).join("");
              current.items[index].key = key;
              localStorage.setItem(storageKey, JSON.stringify(current.items));
              item.key = key;
            }
            location.hash = "passage/" + item.key;
          } catch { announce("Could not start a study. Check browser storage."); }
        };
        actions.append(open);
        const link = sourceLink(item);
        if (link) actions.append(link);
        const remove = element("button", "Remove", "text-button favorite-remove");
        remove.type = "button";
        remove.setAttribute("aria-label", "Remove " + item.title);
        remove.addEventListener("click", () => {
          if (!window.confirm(`Remove "${item.title}" from your favorites?${study ? " The saved study will stay in Songs." : ""}`)) return;
          try {
            const current = readFavorites();
            if (current.raw !== stored.raw) {
              stored = current;
              closeReview();
              refreshList();
              announce("The shortlist changed in another tab. Please try again.");
              return;
            }
            const items = current.items.filter((_, position) => position !== index);
            const raw = JSON.stringify(items);
            localStorage.setItem(storageKey, raw);
            if (item.key) {
              try { sessionStorage.removeItem("harmonica-draft-v1:favorite-" + item.key); } catch { /* Tab storage unavailable. */ }
            }
            stored = { raw, items };
            closeReview();
            refreshList();
            announce("Song removed from your favorites.");
          } catch {
            announce("Could not remove the song. Your saved favorites have not changed.");
          }
        });
        actions.append(remove);
        row.append(actions);
        list.append(row);
      }
    }

    function updateSaveButton() {
      const selected = reviewList.querySelectorAll("input[type=checkbox]:checked").length;
      saveButton.disabled = !pending || pending.added.length + selected === 0;
    }

    function showGroup(label, items, choose = false) {
      if (!items.length) return;
      const group = element("section", "", "favorite-group");
      group.append(element("h4", label + " (" + items.length + ")"));
      const rows = element("ul");
      items.forEach((item, index) => {
        const row = element("li");
        if (choose) {
          const choice = element("label", "", "favorite-choice");
          const checkbox = element("input");
          checkbox.type = "checkbox";
          checkbox.value = String(index);
          checkbox.addEventListener("change", updateSaveButton);
          choice.append(checkbox, songDescription(item));
          row.append(choice);
        } else {
          row.append(songDescription(item));
        }
        rows.append(row);
      });
      group.append(rows);
      reviewList.append(group);
    }

    function preview() {
      if (loadingFile) return;
      closeReview();
      announce("");
      try {
        stored = readFavorites();
        refreshList();
      } catch {
        announce("Could not read your saved favorites. Import is unavailable.");
        return;
      }
      const text = fileText || input.value.trim();
      if (!text) {
        announce("Paste songs or select a file to preview.");
        return;
      }
      try {
        pending = HarpFavoriteImport.preview(text, stored.items);
        get("counts").textContent = `${pending.added.length} new · ${pending.duplicates.length} repeated · ${pending.ambiguous.length} to review · ${pending.invalid} invalid`;
        if (pending.ambiguous.length) {
          reviewList.append(element("p", "These may be different recordings of songs in this list. Check each one you want to keep separately.", "favorite-hint"));
          showGroup("Choose versions to keep", pending.ambiguous, true);
        }
        showGroup("New songs", pending.added);
        showGroup("Already saved or repeated", pending.duplicates);
        review.hidden = false;
        updateSaveButton();
        review.scrollIntoView({block:"nearest"});
      } catch (error) {
        announce(error.message || "Could not read the song list.");
        closeReview();
      }
    }

    input.addEventListener("input", () => {
      fileGeneration += 1;
      file.value = "";
      fileText = "";
      loadingFile = false;
      previewButton.disabled = false;
      closeReview();
      announce("");
    });
    file.addEventListener("change", async () => {
      const generation = ++fileGeneration;
      closeReview();
      fileText = "";
      const selected = file.files[0];
      if (!selected) {
        loadingFile = false;
        previewButton.disabled = false;
        return;
      }
      loadingFile = true;
      previewButton.disabled = true;
      try {
        const text = await selected.text();
        if (!page.isConnected || generation !== fileGeneration) return;
        fileText = text;
        input.value = "";
        announce(text.trim() ? "File ready. Preview to review songs." : "This file is empty.");
      } catch {
        if (generation === fileGeneration) announce("Could not read that file.");
      } finally {
        if (generation === fileGeneration) {
          previewButton.disabled = false;
          loadingFile = false;
        }
      }
    });
    previewButton.addEventListener("click", preview);
    get("cancel").addEventListener("click", () => {
      closeReview();
      input.value = "";
      file.value = "";
      fileText = "";
      announce("Import cancelled.");
      showImporter(!stored.items.length);
      (stored.items.length ? get("add") : previewButton).focus();
    });
    saveButton.addEventListener("click", () => {
      if (!pending) return;
      try {
        const current = readFavorites();
        if (current.raw !== stored.raw) {
          preview();
          announce("Your shortlist changed in another tab. Review the updated import.");
          return;
        }
        const selected = Array.from(reviewList.querySelectorAll("input[type=checkbox]:checked"),
          (checkbox) => pending.ambiguous[Number(checkbox.value)]);
        const additions = [...pending.added, ...selected].map((item) => HarpFavoriteImport.validate(item));
        if (!additions.length) return;
        const items = [...current.items, ...additions];
        const raw = JSON.stringify(items);
        localStorage.setItem(storageKey, raw);
        stored = { raw, items };
        closeReview();
        input.value = "";
        file.value = "";
        fileText = "";
        search.value = "";
        limit = pageSize;
        refreshList();
        showImporter(false);
        get("add").focus();
        announce(`Saved ${additions.length} ${additions.length === 1 ? "song" : "songs"} to your favorites.`);
      } catch {
        announce("Could not save your favorites. Your import is still ready to review.");
      }
    });
    search.addEventListener("input", () => { limit = pageSize; refreshList(); });
    get("more").onclick = () => {
      const firstNew = limit;
      limit += pageSize;
      refreshList();
      list.children[firstNew]?.querySelector("a, button")?.focus();
    };

    try {
      stored = readFavorites();
    } catch {
      announce("Could not read your saved favorites. Import is unavailable.");
    }
    showImporter(!stored?.items.length);
    refreshList();
  }

  return { render, getFavorite };
})();

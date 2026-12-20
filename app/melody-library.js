"use strict";

const HarpMelodyLibrary = (() => {
  // Keep the search and collection when returning from a song, in this tab only.
  const views = new WeakMap();
  const defaults = () => ({ view: "all", query: "", level: "", genre: "", holes: "" });
  const stages = ["Listen", "Watch", "Follow", "Play alone", "Recall"];
  const groupNames = { all: "All", star: "Favorites", recent: "Recent", mastered: "Mastered" };
  const normalize = value => value.normalize("NFKD").toLowerCase().replace(/\p{M}/gu, "")
    .replace(/[’']/g, "").replace(/[\p{P}\s]+/gu, " ").trim();
  const levelName = level => level === "Melody tab" ? "Standard" : level;
  const node = (type, cls, text) => {
    const el = document.createElement(type);
    el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  };
  function button(cls, label, action) {
    const el = node("button", cls, label);
    el.type = "button";
    el.onclick = action;
    return el;
  }
  function position(song, progress) {
    const line = progress.line >= 0 ? "Line " + (progress.line + 1) + "/" + song.lines.length : "All lines";
    return [stages[progress.stage] || stages[0], line, Math.round((progress.speed || 1) * 100) + "%"].join(" · ");
  }

  // A miniature piano roll of the opening notes, including relative lengths.
  function motif(song, starter) {
    const notes = (starter?song.lines[song.starterLine]:song.lines.flat()).filter(n => n.midi != null).slice(0, 10);
    const pitches = notes.map(n => n.midi);
    const low = Math.min(...pitches);
    const spread = Math.max(5, Math.max(...pitches) - low);
    const strip = node("span", "ml-motif");
    strip.setAttribute("aria-hidden", "true");
    for (const n of notes) {
      const mark = node("i", n.breath);
      mark.style.bottom = 12 + (n.midi - low) / spread * 64 + "%";
      mark.style.flexGrow = Math.min(3, Math.max(.5, n.beats));
      strip.append(mark);
    }
    return strip;
  }

  function render(container, songs, { open, read, update }) {
    container.classList.add("melody-library");
    const state = views.get(container) || defaults();
    views.set(container, state);
    const heading = node("div", "ml-heading");
    const title = node("h2", "ml-title", "My Melodies");
    const total = node("span", "ml-total");
    heading.append(title, total);
    const resume = node("div", "ml-resume");
    const tabs = node("div", "ml-tabs");
    tabs.setAttribute("role", "group");
    tabs.setAttribute("aria-label", "Melody collection");
    const tools = node("div", "ml-tools");
    const search = node("input", "ml-input");
    search.type = "search";
    search.id = "ml-search";
    search.setAttribute("aria-label", "Search by song or artist");
    search.autocomplete = "off";
    search.spellcheck = false;
    search.placeholder = "Search song or artist";
    search.value = state.query;
    search.oninput = () => { state.query = search.value; draw(); };
    tools.append(search);
    const stats = node("div", "ml-stats");
    const count = node("span", "ml-count");
    count.id = "ml-count";
    count.setAttribute("role", "status");
    const reset = button("ml-reset", "Clear filters", () => {
      Object.assign(state, defaults());
      search.value = "";
      for (const select of tools.querySelectorAll("select")) select.value = "";
      draw();
      search.focus();
    });
    const easy = button("ml-easy", "★ Beginner phrases", () => {
      state.view = state.view === "easy" ? "all" : "easy";
      draw();
    });
    easy.hidden = !songs.some(s=>s.beginnerRank);
    stats.append(count, easy, reset);
    const grid = node("div", "ml-grid");
    container.replaceChildren(heading, resume, tabs, tools, stats, grid);

    for (const [view, name] of Object.entries(groupNames)) {
      const tab = button("ml-tab", name, () => { state.view = view; draw(); });
      tab.dataset.mlView = view;
      tabs.append(tab);
    }
    function select(key, label, options) {
      const control = node("select", "ml-input");
      control.id = "ml-" + key;
      control.setAttribute("aria-label", label);
      control.append(new Option(label, ""));
      for (const [value, text] of options) control.append(new Option(text, value));
      state[key] = options.some(([value]) => value === state[key]) ? state[key] : "";
      control.value = state[key];
      control.onchange = () => { state[key] = control.value; draw(); };
      tools.append(control);
    }
    const values = field => [...new Set(songs.map(song => song[field]).filter(Boolean))].sort();
    select("level", "Difficulty", values("level").map(level => [level, levelName(level)]));
    select("genre", "Genre", values("genre").map(genre => [genre, genre]));
    select("holes", "Holes", [["4-6", "Only 4–6"], ["4-7", "Only 4–7"], ["1-7", "Only 1–7"], ["8+", "Uses 8–10"]]);
    function card({song, progress}) {
      const panel = node("div", "ml-card");
      const starter=state.view==="easy";
      const play = button("ml-open", "", () => open(song, starter));
      const name = node("strong", "ml-name", song.title);
      name.dir = "auto";
      const artist = node("span", "ml-artist", song.artist);
      artist.dir = "auto";
      const words = node("span", "ml-words");
      words.append(name, artist);
      const {low,high}=bounds(song);
      const range = low === high ? "Hole " + low : "Holes " + low + "–" + high;
      const meta = node("span", "ml-meta", [starter?"Phrase "+(song.starterLine+1):levelName(song.level), range, song.genre].filter(Boolean).join(" · "));
      const foot = node("span", "ml-foot");
      foot.append(node("span", "", starter ? "#"+song.beginnerRank+" · Listen at 50%" :
        progress.mastered ? "✓ Mastered" : progress.last ? position(song, progress) :
        [song.saved ? "From your library" : "Suggested",song.review].filter(Boolean).join(" · ")));
      foot.append(node("span", "ml-arrow", "→"));
      if (progress.mastered) foot.classList.add("ml-done");
      play.append(motif(song,starter), words, meta, foot);
      const star = button("ml-star", progress.star ? "★" : "☆", () => {
        const index = [...grid.children].indexOf(panel);
        update(song, {star: !progress.star});
        draw();
        const next = grid.children[Math.min(index, grid.children.length - 1)];
        (next?.querySelector(".ml-star") || tabs.querySelector('[aria-pressed="true"]')).focus({preventScroll:true});
      });
      star.setAttribute("aria-label", "Favorite " + song.title);
      star.setAttribute("aria-pressed", String(!!progress.star));
      panel.append(play, star);
      return panel;
    }
    function bounds(song){
      if(state.view!=="easy")return song;
      const holes=song.lines[song.starterLine].map(n=>n.hole).filter(Boolean);
      return {low:Math.min(...holes),high:Math.max(...holes)};
    }
    function draw() {
      const entries = songs.map(song => ({song, progress: read(song)}));
      const latest = entries.filter(x => x.progress.last && !x.progress.mastered)
        .sort((a,b) => b.progress.last - a.progress.last)[0];
      total.textContent = entries.filter(x => x.progress.mastered).length + " / " + songs.length + " mastered";
      for (const tab of tabs.children) tab.setAttribute("aria-pressed", String(tab.dataset.mlView === state.view));
      const query = normalize(state.query);
      const filtered = !!(state.query || state.level || state.genre || state.holes || state.view !== "all");
      reset.hidden = !(state.query || state.level || state.genre || state.holes);
      easy.setAttribute("aria-pressed",String(state.view==="easy"));
      resume.replaceChildren();
      if (latest && !filtered) {
        const { song, progress } = latest;
        const go = button("ml-continue", "", () => open(song));
        go.id = "ml-continue";
        const words = node("span", "ml-words");
        words.append(node("span", "ml-eyebrow", "Continue"), node("strong", "ml-name", song.title),
          node("span", "ml-position", position(song, progress)));
        go.append(words, node("span", "ml-go", "▶"));
        resume.append(go);
      }
      const [min,max] = state.holes.split("-").map(Number);
      const matching = entries.filter(({song,progress}) => {
        if (state.view==="easy" ? !song.beginnerRank : state.view === "recent" ? !progress.last : state.view !== "all" && !progress[state.view]) return false;
        if (state.genre && song.genre !== state.genre || state.level && song.level !== state.level) return false;
        const {low,high}=bounds(song);
        if (state.holes && (state.holes === "8+" ? high < 8 : low < min || high > max)) return false;
        return !query || normalize(song.title + " " + song.artist).includes(query);
      });
      matching.sort((a,b) => (state.view==="easy" ? a.song.beginnerRank-b.song.beginnerRank : state.view === "recent" ? b.progress.last - a.progress.last :
        Number(!!b.song.saved) - Number(!!a.song.saved)) || a.song.title.localeCompare(b.song.title));
      count.textContent = matching.length + (matching.length === 1 ? " melody" : " melodies");
      grid.replaceChildren(...matching.map(card));
      if (!matching.length) {
        const hint = {star:"Tap ☆ on a melody to save it here.", recent:"Open a melody to see it here.",
          mastered:"Melodies you mark mastered will appear here."};
        const empty = state.query || state.genre || state.level || state.holes ? "" : hint[state.view];
        grid.append(node("p", "ml-empty", empty || "No melodies match these filters."));
      }
    }
    draw();
  }
  return {render};
})();

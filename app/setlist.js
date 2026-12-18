"use strict";

const HarpSetlist = (() => {
  let run = null;
  const min = 3;
  const max = 5;

  function render(editing = progress.setlist.length < min, focus = "") {
    const songs = library();
    const archived = new Set(progress.archived);
    const list = progress.setlist;
    const available = songs.filter(song => !archived.has(song.id) && !byId(list, song.id));
    const ready = list.filter(item => !archived.has(item.id));
    const items = list.map(({id, bpm}, i) => {
      const song = byId(songs,id);
      const name = esc(song.title);
      const hidden = archived.has(id);
      const memory = HarpProgress.songStatus(id);
      const actions = editing ? `<div class="set-actions">
        <label><input type="number" min="20" max="240" required value="${bpm}" aria-label="Tempo for ${name}"> BPM</label>
        <button class="button" type="button" data-move="-1" aria-label="Move ${name} up" ${i ? "" : "disabled"}>↑</button>
        <button class="button" type="button" data-move="1" aria-label="Move ${name} down" ${i+1 === list.length ? "disabled" : ""}>↓</button>
        <button class="text-button" type="button" data-remove aria-label="Remove ${name}">Remove</button>
      </div>` : "";
      return `<li data-item="${id}">
        <span class="set-index">${i+1}</span>
        <div class="set-info"><strong>${name}</strong>
          <small>${hidden ? "Archived · skipped" : (editing ? "" : bpm + " BPM · ") + memory.label}</small>
        </div>
        ${hidden ? '<button class="text-button" data-restore>Restore</button>' : editing ? "" :
          `<a class="button" href="#memory/${id}/-1/${bpm}" aria-label="Recall ${name}">Recall</a>`}
        ${actions}
      </li>`;
    }).join("");

    main.innerHTML = `<section class="set-page">
      <a class="set-back" href="#songs">← Songs</a>
      <header class="page-intro simple-head"><h1>My set</h1>
        ${list.length >= min ? `<button id="set-edit" class="button">${editing ? "Done" : "Edit set"}</button>` : ""}
      </header>
      ${editing ? `<p class="set-caption">Choose 3–5 tunes. Set a tempo for each.</p>` : ""}
      ${items ? `<ol id="set-tunes" class="content-panel">${items}</ol>` : ""}
      ${editing && list.length < max ? `<form id="set-add">
        <select id="set-pick" aria-label="Choose a song" required>
          <option value="">Choose a song…</option>
          ${available.map(song => `<option value="${song.id}">${esc(song.title)}</option>`).join("")}
        </select><button class="button" ${available.length ? "" : "disabled"}>+ Add</button></form>` : ""}
      <p class="message" id="set-status" role="status">${HarpProgress.storageError ? "Set kept in memory. Export a backup before closing." : ""}</p>
      ${ready.length >= min ? `<button id="set-play" class="button primary">▶ Play ${ready.length} tunes</button>
        <p class="message">4 seconds to breathe between tunes</p>`
        : `<p class="message">${min-ready.length} more ${min-ready.length === 1 ? "tune" : "tunes"} needed to play</p>`}
    </section>`;
    const panel = main.querySelector(".set-page");
    const valid = () => [...panel.querySelectorAll("input")].every(input => input.reportValidity());
    const save = next => {
      const ok = saveProgress({setlist:next});
      $("set-status").textContent = ok ? "" : "Set kept in memory. Export a backup before closing.";
    };
    $("set-edit")?.addEventListener("click", () => { if (valid()) render(!editing, "#set-edit"); });
    $("set-add")?.addEventListener("submit", event => {
      event.preventDefault();
      const song = byId(available, $("set-pick").value);
      if (!valid() || !song || list.length >= max) return;
      save([...progress.setlist,{id:song.id,bpm:HarpProgress.songStatus(song.id).latest?.bpm ?? song.bpm}]);
      render(true, list.length + 1 === max ? "#set-edit" : "#set-pick");
    });
    $("set-tunes")?.addEventListener("change", event => {
      const input = event.target;
      const id = input.closest("[data-item]").dataset.item;
      if (input.reportValidity()) save(progress.setlist.map(item =>
        item.id === id ? {id, bpm:input.valueAsNumber} : item));
    });
    $("set-tunes")?.addEventListener("click", event => {
      const button = event.target.closest("button");
      if (!button || !valid()) return;
      const id = button.closest("[data-item]").dataset.item;
      const next = [...progress.setlist];
      const index = next.findIndex(item => item.id === id);
      if (index < 0) return;
      if (button.hasAttribute("data-restore")) {
        if (saveProgress({archiveChange:{id,hide:false}})) render(editing);
        else $("set-status").textContent = "Could not restore the study. Check browser storage.";
        return;
      }
      if (button.hasAttribute("data-remove")) next.splice(index,1);
      else {
        const to = index + Number(button.dataset.move);
        if (!next[to]) return;
        [next[index],next[to]] = [next[to],next[index]];
      }
      save(next);
      render(true, button.hasAttribute("data-remove") ? "#set-pick" : '[data-item="' + id + '"] input');
    });
    $("set-play")?.addEventListener("click", () => {
      if (!valid()) return;
      HarpProgress.refresh();
      const catalog = library();
      const order = progress.setlist.filter(item => !progress.archived.includes(item.id))
        .map(item => ({...byId(catalog,item.id), bpm:item.bpm}));
      if (order.length < min) return render();
      run = {order, index:0, loop:engine.state.loop, timer:null};
      engine.setLoop(false);
      play();
    });
    if (focus) panel.querySelector(focus)?.focus({preventScroll:true});
  }

  function play() {
    const {index,order} = run;
    run.ending = false;
    run.inBreak = false;
    const song = order[index];
    renderPractice(song, true, false, true);
    document.title = song.title + " · My set";
    const context = main.querySelector(".lesson-context");
    context.innerHTML = `<strong>My set · ${index+1} / ${order.length}</strong><button class="text-button" id="set-end">End set</button>`;
    $("set-end").onclick = () => setRoute(true);
    main.querySelector(".focus-extras").hidden = true;
    $("phrase-control").hidden = true;
    $("reference-panel").hidden = true;
    $("phrase-guide").hidden = true;
    main.querySelector(".transport").append($("sound"));
    main.querySelector(".transport").classList.add("set-transport");
    window.scrollTo(0,0);
    $("play").focus({preventScroll:true});
    void togglePlay();
  }

  function finished() {
    if (!run || run.ending) return;
    run.ending = true;
    const current = run;
    queueMicrotask(() => {
      if (run !== current || !view?.performing || !engine.state.finished) return;
      view = null;
      main.classList.remove("focus-session");
      const next = current.order[++current.index];
      if (!next) {
        close();
        render(false);
        $("set-status").textContent = "Set complete. Choose Recall to rate a tune from memory.";
        $("set-status").tabIndex = -1;
        $("set-status").focus();
        document.title = "My set · Harmonica Studio";
        return;
      }
      current.inBreak = true;
      main.innerHTML = `<section class="content-panel set-break">
        <p>Up next · ${current.index+1} / ${current.order.length} · ${next.bpm} BPM</p>
        <h1>${esc(next.title)}</h1><p id="set-count" role="status"></p>
        <div class="form-actions"><button class="button" id="set-pause">Pause</button>
        <button class="button primary" id="set-next">Play now</button></div>
        <button class="text-button" id="set-end">End set</button></section>`;
      document.title = "Breathing break · My set";
      window.scrollTo(0,0);
      let left = 4;
      const pause = $("set-pause");
      function advance() {
        clearInterval(current.timer);
        if (run === current && current.inBreak) play();
      }
      function hold(paused) {
        clearInterval(current.timer);
        current.timer = null;
        pause.textContent = paused ? "Resume" : "Pause";
        $("set-count").textContent = paused ? "Paused" : "Breathe · " + left;
        if (!paused) current.timer = setInterval(() => {
          if (run !== current || !current.inBreak) return;
          if (!--left) advance();
          else $("set-count").textContent = "Breathe · " + left;
        }, 1000);
      }
      current.hold = hold;
      pause.onclick = () => hold(current.timer !== null);
      $("set-next").onclick = advance;
      $("set-end").onclick = () => setRoute(true);
      pause.focus();
      hold(document.hidden);
    });
  }

  document.addEventListener("visibilitychange", () => {
    if (run && document.hidden) {
      if (run.inBreak) run.hold(true);
      else engine.pause();
    }
  });

  function close() {
    if (!run) return;
    const current = run;
    run = null;
    clearInterval(current.timer);
    view = null;
    engine.stop();
    engine.setLoop(current.loop);
  }

  return {render, finished, close};
})();

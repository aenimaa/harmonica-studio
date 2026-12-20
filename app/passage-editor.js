"use strict";

const HarpPassageEditor = (() => {
  const meter = '<option>2</option><option>3</option><option selected>4</option>';
  const signed = value => value > 0 ? "+" + value : String(value);
  const seconds = t => String(Number(t.toFixed(3)));
  const range = r => seconds(r.start) + "–" + seconds(r.end) + " s";
  const count = f => f.playable + "/" + f.total;
  const tab = m => m ? m.hole + (m.breath === "blow" ? "↑" : "↓") + "′".repeat(m.bend || 0) : "×";

  function mount({container, favorite, clip, load, refresh, remember}) {
    const get = id => container.querySelector("#" + id);
    const val = id => get(id).value;
    const num = id => val(id) === "" ? NaN : Number(val(id));
    const set = (id, value) => { get(id).value = String(value); };
    const error = message => { get("analysis-status").textContent = message; };
    const editor = get("import-editor");
    const file = get("change-file");
    const header = container.querySelector(".page-intro");
    header.innerHTML = '<a class="favorite-back" href="#favorites">← Favorites</a><h1 dir="auto"></h1><p dir="auto"></p>';
    header.querySelector("h1").textContent = favorite.title;
    header.querySelector("p").textContent = [favorite.artist, favorite.version, favorite.album].filter(Boolean).join(" · ");
    container.classList.add("passage-workshop");
    get("sample-audio").hidden = true;
    file.querySelector("summary").textContent = "Find the melody";
    file.insertAdjacentHTML("afterbegin", `<div class="score-entry">
      <div id="catalog-suggestions" hidden><p>Possible title match · Check the recording and version.</p></div>
      <label for="passage-notes">Paste melody notes</label>
      <textarea id="passage-notes" rows="2" spellcheck="false" autocomplete="off" placeholder="A#5 G#5 F#5:2 R:2" maxlength="16000"></textarea>
      <small>One beat per note · F#5:2 holds two beats · R is a rest</small>
      <div class="import-options">
        <label>Score BPM<input id="score-bpm" type="number" min="20" max="240" value="72"></label>
        <label>Beats / bar<select id="score-meter">` + meter + `</select></label>
        <button type="button" class="button primary" id="score-load">Check F♯ fit</button>
      </div>
      <p>Or use a solo recording or MIDI track</p>
    </div>`);
    file.prepend(file.querySelector("summary"));
    get("choose-audio").classList.remove("primary");
    const suggestions = get("catalog-suggestions");
    const available = [...HarpCourse.songs, ...HarpProgress.progress.pieces
      .filter(p => !p.passage && !HarpProgress.progress.archived.includes(p.id)).map(HarpAudioWorkshop.toSong)];
    for (const song of HarpPassageSource.matches(favorite, available)) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "button";
      button.textContent = "Try " + song.title + " · " + song.origin;
      button.onclick = () => {
        try { load(HarpPassageSource.fromSong(song), "Songbook", song.title); }
        catch (e) { error(e.message); }
      };
      suggestions.hidden = false;
      suggestions.append(button);
    }
    get("score-load").onclick = () => {
      try { load(HarpPassageSource.fromText(val("passage-notes"), num("score-bpm"), num("score-meter")), "Score", "Entered notes"); }
      catch (e) { error(e.message); }
    };
    if (!clip && favorite.key) {
      file.insertAdjacentHTML("beforeend", '<button type="button" class="text-button" id="passage-listen"></button>');
      const listen = get("passage-listen");
      listen.textContent = favorite.listening ? "Mark as needing notes" : "Keep for listening only";
      listen.onclick = () => {
        if (HarpFavorites.getFavorite(favorite.key, !favorite.listening)) location.hash = "favorites";
        else error("Could not update the shortlist. Reopen Favorites.");
      };
    }

    editor.insertAdjacentHTML("afterbegin", `<section id="passage-bounds">
      <div class="passage-head"><strong id="passage-label"></strong><small id="passage-source"></small></div>
      <div class="import-options">
        <label>Section<input id="passage-section" maxlength="48" autocomplete="off"></label>
        <label>Line<select id="passage-line"><option>Melody</option><option>Vocal</option><option>Riff</option><option>Harmonica</option></select></label>
        <label>Start (s)<input type="number" id="passage-start" min="0" step="any"></label>
        <label>End (s)<input type="number" id="passage-end" min="0" step="any"></label>
      </div>
      <details id="passage-compare"><summary>Compare passages <span id="candidate-count"></span></summary>
        <div class="import-options">
          <label>Source BPM<input id="source-bpm" type="number" min="20" max="240"></label>
          <label>Beats / bar<select id="source-meter">` + meter + `</select></label>
          <label>First beat (s)<input type="number" id="pickup" min="0" step="any"></label>
        </div>
        <p class="message">The bar grid uses this tempo and first downbeat. Held notes stay whole.</p>
        <div id="passage-candidates"></div>
      </details>
      <p id="passage-error" role="alert" class="message"></p>
    </section>`);
    get("fit-outcome").insertAdjacentHTML("beforebegin", `<div class="passage-head">
      <strong id="passage-fit" aria-live="polite"></strong>
      <button class="button" id="passage-best" type="button"></button>
    </div>
    <p id="passage-reason" class="message"></p>
    <div class="form-actions"><button type="button" class="button" id="hear-original">Hear melody</button>
      <button type="button" class="button" id="hear-fit">Hear tab</button></div>`);
    const saveRow = get("study-name").closest(".import-options");
    saveRow.insertAdjacentHTML("beforebegin", `<div id="passage-approval">
      <div class="import-options">
        <label>Recording version<input id="passage-edition" maxlength="120" autocomplete="off"></label>
        <label>Practice BPM<input id="practice-bpm" min="20" max="240" type="number"></label>
      </div>
      <details><summary>Source &amp; edits</summary>
        <label>Score, track or other reference<input id="passage-part" maxlength="160" autocomplete="off"></label>
        <label>Public source link (optional)<input id="passage-reference" type="url" autocomplete="off" placeholder="https://…"></label>
        <p id="source-changes" class="message"></p>
        <button type="button" id="reset-edits" class="text-button">Undo all note edits</button>
      </details>
      <label class="passage-check"><input id="passage-verified" type="checkbox">I checked this version, pitches, timing and rests.</label>
      <label class="passage-check" hidden><input id="passage-adapt" type="checkbox"><span></span></label>
      <small>This study and its source notes go into your private progress backup. Audio stays out.</small>
    </div>`);
    get("save-study").textContent = "Save passage";
    editor.append(get("passage-approval"), saveRow, get("save-study-status"));
    get("discard-draft").parentElement.nextElementSibling.remove();
    get("study-name").readOnly = true;
    get("study-name").parentElement.hidden = true;
    let state, selection, draft, current, active, replaced;
    const player = new HarmonicaPlayback({onChange(s) {
      if (!active) return;
      const button = get(active);
      if (!button) return;
      get("tab-preview").querySelector("[data-sounding]")?.removeAttribute("data-sounding");
      if (s.playing) {
        const tile = get("tab-preview").children[events[s.index]?.tile];
        tile?.setAttribute("data-sounding", "");
        if (tile) get("tab-preview").scrollLeft = tile.offsetLeft - get("tab-preview").clientWidth / 2;
      } else if (s.finished) stop();
    }});
    let events = [];
    function stop() {
      if (!active) return;
      const id = active;
      active = null;
      player.stop();
      if (get(id)) get(id).textContent = id === "hear-fit" ? "Hear tab" : "Hear melody";
      get("tab-preview")?.querySelector("[data-sounding]")?.removeAttribute("data-sounding");
    }

    function hear(id) {
      const same = active === id;
      stop();
      if (same || !selection) return;
      get("source-player").pause();
      const mapped = id === "hear-fit";
      const bpm = num("source-bpm");
      let time = 0;
      events = [];
      const add = (midi, length, tile) => { if (length > 1e-8) events.push({midi, beats:length*bpm/60, tile}); };
      const offset = draft.notes.findIndex(n => n.end > selection.start + 1e-8);
      selection.notes.forEach((note,i) => {
        add(null, note.start - time);
        const midi = note.midi + draft.shift;
        const hit = HarpAudioWorkshop.identify(midi);
        add(!mapped ? note.midi : hit && (!hit.bend || draft.includeBends) ? midi : null,
          note.end - Math.max(note.start, time), offset+i);
        time = note.end;
      });
      add(null, selection.duration - time);
      player.load(events);
      player.setTempo(mapped ? num("practice-bpm") : bpm);
      active = id;
      get(id).textContent = "Stop";
      player.play({requireAudio:true}).then(ok => {
        if (!ok && active === id) { stop(); error("Enable sound to hear the passage."); }
      });
    }
    for (const id of ["hear-fit","hear-original"]) get(id).onclick = () => hear(id);
    get("source-player").addEventListener("play", stop);

    const fields = {section:"passage-section",line:"passage-line",edition:"passage-edition",reference:"passage-reference",part:"passage-part",
      start:"passage-start",end:"passage-end",pickup:"pickup",practiceBpm:"practice-bpm",bpm:"source-bpm",beatsPerBar:"source-meter"};
    function snapshot() {
      const data = {...state};
      for (const [field,id] of Object.entries(fields)) data[field] = val(id);
      return data;
    }
    function begin(input, kind, part, restored) {
      stop();
      draft = input;
      state = {kind, part, original:restored?.original || draft.notes.map(n => ({...n}))};
      const defaults = {
        section:"Hook", line:"Melody", edition:favorite.version || favorite.album || "As listed", reference:HarpPassage.publicLink(favorite.url),part,
        start:0, end:draft.duration, pickup:0, practiceBpm:Math.min(72, draft.bpm || 72),
        bpm:draft.bpm || 72, beatsPerBar:draft.beatsPerBar || 4
      };
      for (const [field,id] of Object.entries(fields)) set(id, restored?.[field] ?? defaults[field]);
      get("passage-source").textContent = kind;
      get("passage-error").textContent = "";
      get("passage-verified").checked = false;
      get("passage-adapt").checked = false;
    }

    function choose(row, applyBest) {
      set("passage-start", row.start);
      set("passage-end", row.end);
      if (applyBest) set("shift", row.best.shift);
      get("passage-compare").open = false;
      refresh();
      remember();
      get("review-audio-title").focus();
    }
    get("passage-best").onclick = () => choose(selection, true);
    get("reset-edits").onclick = () => {
      draft.notes = state.original.map(n => ({...n}));
      refresh(true);
      remember();
    };
    function compare(result) {
      const candidates = get("passage-candidates");
      candidates.replaceChildren();
      get("candidate-count").textContent = " · Full source " + count(result.whole.original);
      for (const row of [result.whole,...result.candidates]) {
        const button = document.createElement("button");
        button.className = "passage-option";
        button.type = "button";
        const best = row.best;
        const main = document.createElement("strong");
        main.textContent = (row === result.whole ? "Full source" : row.bars + " bars") + " · " + range(row);
        const info = document.createElement("span");
        const shift = best.shift ? signed(best.shift) + " semitones" : "original pitch";
        info.textContent = count(row.original) + " original → " + count(best) + " at " + shift;
        const holes = document.createElement("span");
        holes.className = "candidate-holes";
        holes.textContent = best.first.map(hit => hit?.bend && !draft.includeBends ? "×" : tab(hit)).join(" ");
        button.append(main, info, holes);
        button.onclick = () => choose(row, true);
        candidates.append(button);
      }
    }
    function allowed() {
      const checked = get("passage-verified").checked;
      const adapted = current && current.total !== current.playable;
      const tempo = num("practice-bpm");
      const tempoOK = Number.isInteger(tempo) && tempo >= 20 && tempo <= 240;
      get("hear-fit").disabled = !tempoOK || !current?.playable || (adapted && !draft.keepRests);
      get("hear-original").disabled = !current?.total;
      get("save-study").disabled = !current?.playable || !tempoOK || !checked ||
        !val("passage-edition").trim() || !val("passage-section").trim() ||
        (adapted && !draft.keepRests) || ((adapted || replaced) && !get("passage-adapt").checked);
    }
    function label() {
      draft.title = HarpPassage.title(favorite,val("passage-section").trim(),val("passage-edition").trim());
      set("study-name", draft.title);
    }
    function update() {
      stop();
      label();
      get("passage-verified").checked = get("passage-adapt").checked = false;
      get("passage-error").textContent = "";
      const preview = get("tab-preview");
      const changed = JSON.stringify(draft.notes) !== JSON.stringify(state.original);
      get("source-changes").textContent = changed ? "Edited · Original notes and timing retained." : "No note edits.";
      get("reset-edits").hidden = !changed;
      let bounds;
      try {
        HarpPassage.timeline(draft.notes, draft.duration);
        const bpm = num("source-bpm"), pickup = num("pickup");
        if (!Number.isInteger(bpm) || pickup >= draft.duration) throw Error("Check the source tempo and first beat.");
        bounds = HarpPassageFit.analyze(draft, {start:num("passage-start"),end:num("passage-end"),
          bpm, beatsPerBar:num("source-meter"), pickup, includeBends:draft.includeBends});
        selection = bounds.selected;
        current = selection.fits.find(f => f.shift === draft.shift);
        compare(bounds);
      } catch (e) {
        selection = current = null;
        get("passage-error").textContent = e.message;
        get("passage-candidates").replaceChildren();
        for (const id of ["passage-label","passage-fit","passage-reason","candidate-count","preview-count","fit-outcome"]) get(id).textContent = "";
        get("passage-best").hidden = true;
        preview.hidden = true;
        allowed();
        return;
      }
      preview.hidden = false;
      const f = current, best = selection.best;
      const missing = f.total - f.playable;
      replaced = HarpPassage.changedPitches(state.original, draft.notes, selection.start, selection.end);
      const adapted = missing && f.playable && draft.keepRests;
      const snapped = Math.abs(selection.start-num("passage-start")) > 1e-8 || Math.abs(selection.end-num("passage-end")) > 1e-8;
      get("passage-label").textContent = "Selected · " + range(selection) + (snapped ? " · Held notes included" : "");
      get("preview-count").textContent = count(f) + " playable";
      let first = true;
      for (const tile of preview.children) {
        const note = draft.notes[Number(tile.dataset.tabIndex)];
        tile.hidden = note.start >= selection.end - 1e-8 || note.end <= selection.start + 1e-8;
        tile.tabIndex = !tile.hidden && first ? 0 : -1;
        if (!tile.hidden) first = false;
      }
      preview.scrollLeft = 0;
      const holes = f.low ? " · Hole" + (f.low === f.high ? " " + f.low : "s " + f.low + "–" + f.high) : "";
      const outcome = !f.total ? "No notes here" : adapted || (replaced && !missing) ? "Adapted" : missing ?
        (f.unavailable ? "Unavailable" : "Needs bends") : f.shift ? "Shifted" : "Exact";
      get("passage-fit").textContent = outcome + (f.shift ? " · " + signed(f.shift) + " semitones" : "") + holes;
      const moves = f.combined ? f.combined + " slide + breath change" + (f.combined > 1 ? "s" : "") : "No simultaneous slide and breath change";
      const reason = !f.total ? "Select a longer section." : !best.playable ? "Try a different section or check the source pitches." :
        missing ? (adapted ? (missing === 1 ? "One note becomes a rest." : missing + " notes become rests.") : "Try another pitch or section, or review bends and rests below.") :
        (f.shift ? "Original backing may clash. " : "Original pitches. ") + (f.bends ? f.bends + " bent notes." : moves + ".");
      get("passage-reason").textContent = reason;
      get("passage-best").hidden = !best.playable || best.shift === f.shift || (!missing && best.bends >= f.bends);
      get("passage-best").textContent = "Try " + (best.shift ? signed(best.shift) : "original") + " · " +
        (best.playable > f.playable ? count(best) : "fewer bends");
      get("fit-outcome").textContent = "";
      get("fit-summary").textContent = f.straight + " straight · " + f.bends + " bent · " + f.unavailable +
        " outside map · Largest jump " + f.maxJump + " · " + f.quickCombined + " fast switches";
      get("passage-adapt").parentElement.hidden = !adapted && !replaced;
      get("passage-adapt").nextElementSibling.textContent = [
        replaced ? "Use the edited pitches." : "",
        adapted ? missing === 1 ? "Keep the unavailable note as a rest." : "Keep " + missing + " unavailable notes as rests." : ""
      ].filter(Boolean).join(" ");
      allowed();
    }

    function input(event) {
      const id = event.target.id;
      if (!Object.values(fields).includes(id) && !["passage-adapt","passage-verified"].includes(id)) return false;
      if (id === "practice-bpm") stop();
      if (["passage-adapt","passage-verified","practice-bpm"].includes(id)) allowed();
      else if (["passage-edition","passage-section","passage-reference","passage-line","passage-part"].includes(id)) {
        get("passage-verified").checked = false;
        label();
        allowed();
      } else refresh();
      return true;
    }

    function finish() {
      if (!selection || get("save-study").disabled || !get("passage-verified").checked) throw Error("Review the selected passage before saving.");
      const {start,end,duration,notes} = selection;
      const {edition,section,line,reference,part} = snapshot();
      return {...draft,source:"passage",bpm:num("source-bpm"),beatsPerBar:num("source-meter"),duration,notes,
        passage:{...state,recording:favorite,edition,section,line,reference,part,review:"checked",start,end,
          sourceDuration:draft.duration,edited:draft.notes,practiceBpm:num("practice-bpm"),pickup:num("pickup"),
          acceptedRests:get("passage-adapt").checked,acceptedEdits:get("passage-adapt").checked}};
    }
    return {begin,update,input,finish,snapshot,stop,best:() => selection?.best.shift ?? draft.shift,
      close() { stop(); container.classList.remove("passage-workshop"); }};
  }
  return {mount};
})();

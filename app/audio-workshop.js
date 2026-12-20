"use strict";

const HarpAudioWorkshop = (() => {
  const { maxFileBytes, maxDurationSeconds } = HarpAudioAnalysis.limits;
  const audioLimits = { duration: maxDurationSeconds, notes: 1000 };
  // Allow for MIDI tick and tempo rounding at the four-minute boundary.
  const midiLimits = { duration: 240.01, notes: 1000 };
  const phraseSize = 12;
  const referenceTempo = 72;
  const { blow, draw, noteName } = HarpCourse;
  const straight = new Map();
  const bends = new Map();

  for (let i = 9; i >= 0; i--) {
    straight.set(blow[i], { hole: i + 1, breath: "blow" });
    if (i !== 1) straight.set(draw[i], { hole: i + 1, breath: "draw" });
    const high = Math.max(blow[i], draw[i]);
    const low = Math.min(blow[i], draw[i]);
    const breath = high === blow[i] ? "blow" : "draw";
    for (let midi = high - 1; midi > low; midi--) {
      bends.set(midi, { hole: i + 1, breath, bend: high - midi });
    }
  }

  function identify(midi) {
    return straight.get(midi) || bends.get(midi);
  }

  function fits(notes, shift) {
    return notes.reduce((count, note) => {
      const match = identify(note.midi + shift);
      if (!match) count.unavailable++;
      else if (match.bend) count.bends++;
      else count.straight++;
      return count;
    }, { straight: 0, bends: 0, unavailable: 0 });
  }

  function fitAt(notes, shift, includeBends) {
    let previous, travel = 0, playable = 0, bends = 0;
    for (const note of notes) {
      const match = identify(note.midi + shift);
      if (!match || (match.bend && !includeBends)) continue;
      playable++;
      if (match.bend) bends++;
      if (previous) travel += Math.abs(previous - match.hole);
      previous = match.hole;
    }
    return { shift, playable, bends, travel };
  }

  function suggestShift(notes, includeBends) {
    const offsets = [0, ...Array.from({ length: 24 }, (_, i) => [i + 1, -i - 1]).flat()];
    return offsets.map(shift => fitAt(notes, shift, includeBends))
      .sort((a, b) => b.playable - a.playable || a.bends - b.bends || a.travel - b.travel)[0].shift;
  }

  function phraseFits(clip, index) {
    const notes = clip.passage ? clip.notes : clip.notes.slice(index * phraseSize, (index + 1) * phraseSize);
    const best = suggestShift(notes, clip.includeBends);
    return [...new Set([0, best, clip.shift])].map(shift => ({
      ...fitAt(notes, shift, clip.includeBends), total: notes.length,
      saved: shift === clip.shift, best: shift === best
    }));
  }

  function validateClip(clip) {
    return parseClip(clip, false);
  }

  // An edit can be unfinished. Only validated songs can enter the songbook.
  function parseClip(clip, editing) {
    const timed = clip?.source === "midi" || clip?.source === "passage";
    if (clip?.source === "passage" && !clip.passage) throw Error("Missing passage details.");
    const limits = timed ? midiLimits : audioLimits;
    if (!clip || typeof clip.id !== "string" || !/^clip-[a-f0-9-]{12,50}$/.test(clip.id)
      || typeof clip.title !== "string" || (!editing && !clip.title.trim()) || clip.title.length > 80
      || !Number.isFinite(clip.duration) || clip.duration <= 0 || clip.duration > limits.duration
      || !Number.isInteger(clip.shift) || Math.abs(clip.shift) > 24
      || typeof clip.includeBends !== "boolean" || typeof clip.keepRests !== "boolean"
      || (timed && (!Number.isInteger(clip.bpm) || clip.bpm < 20 || clip.bpm > 240 || ![2, 3, 4].includes(clip.beatsPerBar)))
      || !Array.isArray(clip.notes) || (!editing && clip.notes.length === 0) || clip.notes.length > limits.notes) {
      throw new Error("Unrecognized audio study");
    }
    let previousEnd = 0;
    let mapped = 0;
    const notes = clip.notes.map((note) => {
      if (!note || !Number.isInteger(note.midi) || note.midi < 0 || note.midi > 127
        || !Number.isFinite(note.confidence)
        || note.confidence < 0 || note.confidence > 1) throw new Error("Check note times and make sure they do not overlap.");
      if (editing) {
        const time = value => Number.isFinite(value) ? value : NaN;
        return { midi: note.midi, start: time(note.start), end: time(note.end), confidence: note.confidence };
      }
      if (!Number.isFinite(note.start) || !Number.isFinite(note.end)
        || note.start < 0 || note.start < previousEnd - 0.001 || note.end - note.start < 0.015 - 1e-9
        || note.end > clip.duration + 0.001) throw new Error("Check note times and make sure they do not overlap.");
      previousEnd = note.end;
      const match = identify(note.midi + clip.shift);
      if (match && (!match.bend || clip.includeBends)) mapped++;
      return { midi: note.midi, start: note.start, end: note.end, confidence: note.confidence };
    });
    if (!editing && mapped === 0) throw new Error("There are no playable notes at this pitch. Try Best fit or adjust the notes.");
    if (!editing && !clip.keepRests && mapped < notes.length) throw new Error("Resolve unavailable notes or keep them as rests.");
    return {
      id: clip.id, title: editing ? clip.title : clip.title.trim(), duration: clip.duration, shift: clip.shift,
      includeBends: clip.includeBends, keepRests: clip.keepRests, notes,
      ...(timed ? { source: clip.source, bpm: clip.bpm, beatsPerBar: clip.beatsPerBar } : {}),
      ...(clip.passage !== undefined && {passage:HarpPassage.validate(clip.passage, clip)})
    };
  }

  function toSong(clip) {
    const timed = clip.source === "midi" || clip.source === "passage";
    const bpm = timed ? clip.bpm : referenceTempo;
    const gapThreshold = clip.passage ? 1e-8 : timed ? 0.001 - 1e-9 : 0.045;
    let time = timed ? 0 : clip.notes[0].start;
    const rows = clip.notes.map((note) => {
      const match = identify(note.midi + clip.shift);
      const events = [];
      if (note.start - time >= gapThreshold) events.push({ midi: null, beats: (note.start - time) * bpm / 60 });
      const beats = (note.end - Math.max(time, note.start)) * bpm / 60;
      const usePitch = match && (!match.bend || clip.includeBends);
      events.push(usePitch ? { ...match, midi: note.midi + clip.shift, beats } : { midi: null, beats });
      time = note.end;
      return events;
    });
    if (timed && clip.duration - time >= gapThreshold) rows.at(-1).push({ midi: null, beats: (clip.duration - time) * bpm / 60 });
    const phrases = [];
    const size = clip.passage ? rows.length : phraseSize;
    for (let i = 0; i < rows.length; i += size) {
      phrases.push({ title: clip.passage ? "Passage" : "Phrase " + (phrases.length + 1), events: rows.slice(i, i + size).flat() });
    }
    const holes = phrases.flatMap((phrase) => phrase.events).filter((note) => note.hole).map((note) => note.hole);
    const low = Math.min(...holes);
    const high = Math.max(...holes);
    const shiftLabel = clip.shift === 0 ? "Source pitch" : `Transposed ${clip.shift > 0 ? "+" : ""}${clip.shift} semitones`;
    return {
      id: clip.id, title: clip.title, origin: timed ? "Local MIDI study" : "Local audio study", category: "Imported",
      range: low === high ? String(low) : `${low}–${high}`,
      description: shiftLabel + " · " + clip.notes.length + " reviewed notes",
      bpm, phrases, refs: [], ...(timed ? { beatsPerBar: clip.beatsPerBar } : {}),
      ...(clip.passage && {origin:"Favorite passage", isPassage:true, bpm:clip.passage.practiceBpm,
        description:[clip.passage.section,clip.passage.line,clip.passage.edition,
          clip.passage.start.toFixed(2) + "–" + clip.passage.end.toFixed(2) + " s",shiftLabel,
          clip.passage.acceptedEdits ? "Edited pitches" : "",
          clip.passage.missing ? "Adapted · " + clip.passage.missing + " as rests" : ""].filter(Boolean).join(" · ")})
    };
  }

  function sampleFile(backed = false) {
    const rate = 16000;
    const melody = [78, 80, 82, 80, 78];
    const count = Math.round(rate * 0.76);
    const length = count * melody.length;
    const bytes = new ArrayBuffer(44 + length * 2);
    const header = new DataView(bytes);
    const mark = (at, text) => [...text].forEach((value, i) => header.setUint8(at + i, value.charCodeAt(0)));
    mark(0, "RIFF");
    header.setUint32(4, bytes.byteLength - 8, true);
    mark(8, "WAVE");
    mark(12, "fmt ");
    header.setUint32(16, 16, true);
    header.setUint16(20, 1, true);
    header.setUint16(22, 1, true);
    header.setUint32(24, rate, true);
    header.setUint32(28, rate * 2, true);
    header.setUint16(32, 2, true);
    header.setUint16(34, 16, true);
    mark(36, "data");
    header.setUint32(40, length * 2, true);
    melody.forEach((midi, step) => {
      const hz = 440 * 2 ** ((midi - 69) / 12);
      for (let i = 0; i < count; i++) {
        const time = i / rate;
        const volume = Math.max(0, Math.min(1, time / 0.04, (0.57 - time) / 0.04)) * 0.36;
        const angle = 2 * Math.PI * hz * time;
        const waveform = Math.sin(angle) + 0.26 * Math.sin(angle * 2);
        const t=(step*count+i)/rate;
        const low=2*Math.PI*92.499*t;
        const backing=backed ? .15*Math.sin(low)+.08*Math.sin(2*low)+.055*Math.sin(3*low) : 0;
        header.setInt16(44 + (step * count + i) * 2, (waveform * volume + backing) * 32767, true);
      }
    });
    return new File([bytes], backed ? "Sample with backing.wav" : "Sample melody.wav", { type: "audio/wav" });
  }

  const memoryDrafts = new Map();

  function render(container, { clip, onSave, onPreview, favorite }) {
    const key = "harmonica-draft-v1:" + (clip?.id || (favorite ? "favorite-" + favorite.key : "new"));
    const original = () => clip?.passage ? HarpPassage.reopen(validateClip(clip)) : clip ? validateClip(clip) : null;
    let draft = original();
    let sourceBytes = 0;
    let sample = false;
    let lead = false;
    let running = null;
    let midiFile = null;
    let sourceUrl = null;
    let playbackFrame = 0;
    let currentSourceRow = null;
    container.innerHTML = `
      <header class="page-intro"><h1>Audio &amp; MIDI to tab</h1></header>
      <details class="content-panel import-start" id="change-file" open>
        <summary>Choose a melody</summary>
        <fieldset class="recording-mode" id="recording-mode">
          <legend class="sr-only">Audio recording</legend>
          <label><input type="radio" name="recording" value="solo" checked><span>Solo or hum</span></label>
          <label><input type="radio" name="recording" value="lead" id="lead-mode"><span>Lead with backing</span></label>
        </fieldset>
        <p id="lead-tip" hidden>Best for a clear, higher melody over lower chords. Check repeated notes and rests.</p>
        <div class="form-actions">
          <button type="button" class="button primary" id="choose-audio">Choose audio</button>
          <button type="button" class="button" id="choose-midi">Choose MIDI</button>
          <button type="button" class="button" id="sample-audio">Try a sample</button>
          <input type="file" id="audio-file" accept="audio/mpeg,audio/wav,audio/x-wav,.mp3,.wav" hidden>
          <input type="file" id="midi-file" accept="audio/midi,audio/x-midi,.mid,.midi" hidden>
        </div>
        <details><summary>File limits &amp; tips</summary>
          <p>Choose an MP3 or WAV up to ${maxFileBytes / 1024 ** 2} MiB, or a pitched MIDI part up to 2 MiB. Up to 4 minutes and 1,000 notes per study. Audio stays on this device. Both audio modes estimate one melody. MIDI uses its own part selector.</p>
        </details>
        <div class="import-options" id="midi-parts" hidden>
          <label>Melody part <select id="midi-part"></select></label>
          <button class="button" type="button" id="load-midi-part">Load part</button>
        </div>
      </details>
      <button type="button" class="button" id="cancel-analysis" hidden>Cancel analysis</button>
      <progress id="audio-progress" value="0" max="1" aria-label="Audio analysis progress" hidden></progress>
      <p class="message" id="analysis-status" role="status"></p>
      <section class="content-panel import-editor" id="import-editor" aria-labelledby="review-audio-title" hidden>
        <div class="import-head">
          <h2 id="review-audio-title" tabindex="-1">F♯ tab</h2>
          <span id="preview-count" role="status"></span>
        </div>
        <div id="tab-preview" role="group" aria-label="Choose a note to edit"></div>
        <div class="preview-key"><span>↑ Blow &nbsp; ↓ Draw</span><span>Tap a note to edit</span></div>
        <p class="message" id="fit-outcome"></p>
        <div id="audio-source" hidden><label for="source-player" id="original-label">Original recording</label><audio id="source-player" controls preload="metadata"></audio></div>
        <div class="import-options">
          <label class="import-title">Study title <input id="study-name" maxlength="80" autocomplete="off"></label>
          <button class="button primary" type="button" id="save-study">Save to songbook</button>
        </div>
        <p class="message" id="save-study-status" role="status"></p>
        <details id="fit-options">
        <summary>Transpose &amp; bends<span id="fit-settings"></span></summary>
        <div class="import-options">
          <label>Transpose <select id="shift"></select></label>
          <button type="button" class="button" id="best-fit">Best fit</button>
        </div>
        <div class="import-options">
          <label class="check-line"><input id="include-bends" type="checkbox"> Include standard bends</label>
          <label class="check-line"><input id="keep-rests" type="checkbox"> Keep unavailable notes as rests</label>
        </div>
        <div class="fit-summary" id="fit-summary" aria-live="polite"></div>
        </details>
        <details id="edit-notes">
        <summary>Edit pitches &amp; timing<span id="pitch-checks"></span></summary>
        <div class="import-head fit-row">
          <p>Tap a pitch to hear it.</p>
          <button type="button" class="button" id="add-note">Add note</button>
        </div>
        <p class="message" id="source-note-position" hidden></p>
        <div class="audio-list" tabindex="0" aria-label="Melody notes" id="audio-note-list">
          <table><thead><tr><th scope="col">Pitch</th><th scope="col">Start (s)</th><th scope="col">End (s)</th><th scope="col">F♯ tab</th><th scope="col"><span class="sr-only">Remove</span></th></tr></thead>
          <tbody id="audio-notes"></tbody></table>
        </div>
        </details>
        <div class="form-actions">
          <span class="message" id="draft-status" role="status"></span>
          <button type="button" class="button" id="link-audio" hidden>Relink recording</button>
          <input type="file" id="link-file" accept="audio/mpeg,audio/wav,audio/x-wav,.mp3,.wav" hidden>
          <button type="button" class="text-button" id="discard-draft" hidden>Discard draft</button>
        </div>
        <p class="message">Only notes and timing are saved. Audio stays on this device.</p>
      </section>`;
    const el = (id) => container.querySelector("#" + id);
    const player = el("source-player");
    const source = el("audio-source");
    const sourcePosition = el("source-note-position");
    const noteRows = el("audio-notes");
    const preview = el("tab-preview");
    const changeFile = el("change-file");
    function modeChanged(){
      const mixed=el("lead-mode").checked;
      el("lead-tip").hidden=!mixed;
      el("sample-audio").textContent=mixed?"Try a mix":"Try a sample";
    }
    el("recording-mode").addEventListener("change",modeChanged);
    function selectTile(tile) {
      preview.querySelector('[tabindex="0"]')?.setAttribute("tabindex", "-1");
      tile.tabIndex = 0;
    }
    preview.addEventListener("keydown", event => {
      const tile = event.target.closest("[data-tab-index]");
      if (!tile) return;
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const visible = [...preview.children].filter(button => !button.hidden);
      const next = event.key === "ArrowRight" ? visible[visible.indexOf(tile)+1]
        : event.key === "ArrowLeft" ? visible[visible.indexOf(tile)-1]
        : event.key === "Home" ? visible[0]
        : event.key === "End" ? visible.at(-1) : null;
      if (!next) return;
      event.preventDefault();
      selectTile(next);
      next.focus();
    });
    preview.addEventListener("click", event => {
      const tile = event.target.closest("[data-tab-index]");
      if (!tile) return;
      selectTile(tile);
      el("edit-notes").open = true;
      const row = noteRows.children[tile.dataset.tabIndex];
      row.querySelector('[data-edit="preview"]').focus({ preventScroll: true });
      row.scrollIntoView({ block: "center", inline: "nearest" });
    });
    const status = (message) => { el("analysis-status").textContent = message; };
    const feedback = (message) => { el("save-study-status").textContent = message; };
    function draftStatus(message) {
      const needsAudio = draft?.source !== "midi" && !sourceUrl;
      el("link-audio").hidden = !needsAudio;
      const text = message + (needsAudio ? " Select the original audio to compare." : "");
      if (el("draft-status").textContent !== text) el("draft-status").textContent = text;
    }

    function remember() {
      const data = JSON.stringify({ draft, sourceBytes, sample, lead, passage:passage?.snapshot() });
      el("discard-draft").hidden = false;
      try {
        sessionStorage.setItem(key, data);
        memoryDrafts.delete(key);
        draftStatus("Draft kept in this tab.");
      } catch {
        // A full store may still contain an older version of this edit.
        try { sessionStorage.removeItem(key); } catch { /* Storage is blocked. */ }
        memoryDrafts.set(key, data);
        draftStatus("Draft in memory. Save before reloading.");
      }
    }

    function forget() {
      try {
        sessionStorage.removeItem(key);
        memoryDrafts.delete(key);
      } catch {
        memoryDrafts.set(key, null);
      }
      el("discard-draft").hidden = true;
    }

    function attach(file) {
      clearSource();
      sourceBytes = file.size;
      sourceUrl = URL.createObjectURL(file);
      player.src = sourceUrl;
      source.hidden = false;
    }

    function restore() {
      let data;
      try {
        data = memoryDrafts.has(key) ? memoryDrafts.get(key) : sessionStorage.getItem(key);
      } catch { return; }
      if (!data) return;
      try {
        const stored = JSON.parse(data);
        const restored = parseClip(stored.draft, true);
        if (passage) {
          HarpPassage.timeline(stored.passage.original, restored.duration);
          passage.begin(restored, stored.passage.kind, stored.passage.part, stored.passage);
        }
        draft = restored;
        sourceBytes = Number.isSafeInteger(stored.sourceBytes) ? stored.sourceBytes : 0;
        sample = stored.sample === true;
        lead = stored.lead === true;
        if (lead) el("lead-mode").checked=true;
        modeChanged();
        if (sample) attach(sampleFile(lead));
        el("discard-draft").hidden = false;
        draftStatus(memoryDrafts.has(key) ? "Draft in memory. Save before reloading." : "Draft restored.");
      } catch {
        forget();
        status("Could not recover this draft.");
      }
    }
    el("shift").innerHTML = Array.from({ length: 49 }, (_, i) => i - 24)
      .map((shift) => `<option value="${shift}">${shift > 0 ? "+" : ""}${shift} semitones</option>`).join("");

    function sourceReady() {
      return Boolean(sourceUrl) && !player.error && player.readyState >= HTMLMediaElement.HAVE_METADATA
        && Number.isFinite(player.duration) && player.duration > 0;
    }

    function canSeekTo(note) {
      return sourceReady() && Number.isFinite(note.start) && note.start >= 0 && note.start < player.duration;
    }

    function updateSourcePosition() {
      const ready = sourceReady();
      const position = ready ? player.currentTime : NaN;
      const index = ready ? draft.notes.findIndex((note) => position >= note.start && position < note.end) : -1;
      const row = index < 0 ? null : noteRows.children[index];
      if (row !== currentSourceRow) {
        currentSourceRow?.removeAttribute("aria-current");
        row?.setAttribute("aria-current", "true");
        currentSourceRow = row;
        preview.querySelector("[aria-current]")?.removeAttribute("aria-current");
        const tile = preview.children[index];
        if (tile) {
          tile.setAttribute("aria-current", "true");
          if (!player.paused && !preview.matches(":focus-within")) {
            const left = tile.offsetLeft - preview.scrollLeft;
            if (left < 0 || left + tile.offsetWidth > preview.clientWidth) {
              preview.scrollLeft = tile.offsetLeft - (preview.clientWidth - tile.offsetWidth) / 2;
            }
          }
        }
      }

      sourcePosition.hidden = !sourceUrl;
      const message = !sourceUrl ? "" : player.error ? "The original recording is unavailable."
        : !ready ? "Waiting for the original recording…"
        : index < 0 ? "Original recording · No detected note at this position"
        : `Original recording · Note ${index + 1}, ${noteName(draft.notes[index].midi)}`;
      if (sourcePosition.textContent !== message) sourcePosition.textContent = message;
    }

    function refreshSourceControls() {
      noteRows.querySelectorAll('[data-edit="seek-source"]').forEach((button, index) => {
        button.hidden = !sourceUrl;
        button.disabled = !canSeekTo(draft.notes[index]);
      });
      updateSourcePosition();
    }

    function followSource() {
      playbackFrame = 0;
      updateSourcePosition();
      if (sourceUrl && !player.paused && !player.ended) {
        playbackFrame = requestAnimationFrame(followSource);
      }
    }

    function stopFollowingSource() {
      if (playbackFrame) cancelAnimationFrame(playbackFrame);
      playbackFrame = 0;
      updateSourcePosition();
    }

    player.addEventListener("play", () => { if (!playbackFrame) followSource(); });
    player.addEventListener("pause", stopFollowingSource);
    player.addEventListener("ended", stopFollowingSource);
    player.addEventListener("timeupdate", updateSourcePosition);
    player.addEventListener("seeking", updateSourcePosition);
    player.addEventListener("seeked", updateSourcePosition);
    player.addEventListener("loadedmetadata", refreshSourceControls);
    player.addEventListener("durationchange", refreshSourceControls);
    player.addEventListener("error", () => {
      if (!sourceUrl || !player.error) return;
      clearSource();
      draftStatus("Recording unavailable.");
    });

    function drawNotes() {
      preview.replaceChildren(...draft.notes.map((_, i) => {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.tabIndex = i;
        button.tabIndex = i === 0 ? 0 : -1;
        return button;
      }));
      const seconds = value => Number.isFinite(value) ? value.toFixed(3) : "";
      noteRows.innerHTML = draft.notes.map((note, index) => {
        const num = index + 1;
        return `<tr data-row="${index}">
          <td><span class="edit-index">${num}</span><div class="pitch-controls">
            <button type="button" data-edit="down" aria-label="Lower note ${num} by one semitone">−</button>
            <button type="button" data-edit="preview"></button>
            <button type="button" data-edit="up" aria-label="Raise note ${num} by one semitone">+</button>
          </div><span class="pitch-warning"></span></td>
          <td><input type="number" step="0.001" min="0" max="${draft.duration}" aria-label="Start time for note ${num}" data-time="start" value="${seconds(note.start)}">
            <button type="button" class="button source-seek" data-edit="seek-source" aria-label="Jump to note ${num} in the original recording" hidden>Jump</button>
          </td>
          <td><input type="number" step="0.001" min="0" max="${draft.duration}" aria-label="End time for note ${num}" data-time="end" value="${seconds(note.end)}"></td>
          <td><span class="mapped-note"></span><span class="fit-note-outcome"></span></td>
          <td><button class="text-button remove-note" type="button" data-edit="remove" aria-label="Remove note ${num}">×</button></td>
        </tr>`;
      }).join("");
      refreshFit();
      refreshSourceControls();
    }

    function refreshFit() {
      const counts = fits(draft.notes, draft.shift);
      const playable = counts.straight + (draft.includeBends ? counts.bends : 0);
      const blocked = draft.notes.length - playable;
      const checks = draft.notes.filter(note => note.confidence < 0.9).length;
      el("pitch-checks").textContent = checks ? ` · Check ${checks} ${checks === 1 ? "pitch" : "pitches"}` : "";
      el("preview-count").textContent = `${playable} of ${draft.notes.length} playable`;
      el("fit-settings").textContent = [
        draft.shift && (draft.shift > 0 ? "+" : "") + draft.shift,
        draft.includeBends && "bends on", draft.keepRests && "rests on"
      ].filter(Boolean).map(setting => " · " + setting).join("");
      el("fit-summary").innerHTML = `<span><b>${playable}</b> playable now</span>
        <span><b>${counts.straight}</b> straight</span><span><b>${counts.bends}</b> need bends</span>
        <span><b>${counts.unavailable}</b> outside this tab map</span>`;
      el("fit-outcome").textContent = !draft.notes.length ? "Add a note to start." : !blocked ? ""
        : !playable ? "Try Best fit or edit the pitches. A study needs at least one playable note."
        : draft.keepRests ? `${blocked} ${blocked === 1 ? "note becomes a rest" : "notes become rests"} when you save.`
        : `${blocked} ${blocked === 1 ? "note needs a change" : "notes need changes"} before you can save.`;
      el("audio-notes").querySelectorAll("[data-row]").forEach((row, i) => {
        const note = draft.notes[i];
        const match = identify(note.midi + draft.shift);
        const pitchButton = row.querySelector('[data-edit="preview"]');
        pitchButton.textContent = noteName(note.midi);
        pitchButton.setAttribute("aria-label", `Hear note ${i + 1}, ${noteName(note.midi)}`);
        row.querySelector(".pitch-warning").textContent = note.confidence < 0.9 ? "Check pitch" : "";
        const mapped = row.querySelector(".mapped-note");
        const tab = match ? `${match.hole}${match.breath === "blow" ? "↑" : "↓"}${"′".repeat(match.bend || 0)}` : "";
        mapped.className = "mapped-note" + (match ? " " + match.breath : "");
        mapped.textContent = !match ? "Unavailable"
          : `${tab} · ${noteName(note.midi + draft.shift)}`;
        mapped.title = match?.bend ? `Bend ${match.bend} semitone${match.bend === 1 ? "" : "s"}` : "";
        const needsBend = match?.bend && !draft.includeBends;
        const tile = preview.children[i];
        const state = match && !needsBend ? "playable" : draft.keepRests && playable ? "rest" : "blocked";
        tile.dataset.state = state;
        tile.dataset.breath = state === "playable" ? match.breath : "";
        const warning = note.confidence < 0.9 ? "?" : "";
        tile.textContent = (state === "playable" ? tab : state === "rest" ? "Rest" : "×") + warning;
        const cue = state === "playable" ? `Hole ${match.hole} ${match.breath} ${mapped.title}`
          : state === "rest" ? "Rest on save" : needsBend ? "Needs a bend" : "Unavailable";
        tile.setAttribute("aria-label", `Edit note ${i + 1}, ${cue}, ${noteName(note.midi)}${warning ? ", check pitch" : ""}`);
        tile.title = tile.getAttribute("aria-label");
        row.querySelector(".fit-note-outcome").textContent = !match || needsBend
          ? draft.keepRests && playable ? "Rest on save" : needsBend ? "Bends off" : ""
          : "";
      });
      const empty = draft.notes.length === 0;
      el("save-study").disabled = empty || !playable || (blocked > 0 && !draft.keepRests);
      if (empty) el("edit-notes").open = true;
      else if (!passage && el("save-study").disabled) el("fit-options").open = true;
      el("best-fit").disabled = empty;
      passage?.update();
    }

    function showEditor(newFile = false) {
      el("original-label").textContent=lead?"Lead estimate · Compare with the mix":"Original recording";
      changeFile.open = false;
      changeFile.querySelector("summary").textContent = passage ? "Change melody source" :
        el("midi-parts").hidden ? "Change file" : "Change file or MIDI part";
      el("fit-options").open = false;
      el("edit-notes").open = false;
      preview.scrollLeft = 0;
      el("study-name").value = draft.title;
      el("shift").value = String(draft.shift);
      el("include-bends").checked = draft.includeBends;
      el("keep-rests").checked = draft.keepRests;
      el("import-editor").hidden = false;
      feedback("");
      drawNotes();
      if (newFile) queueMicrotask(() => el("review-audio-title")?.focus({ preventScroll: true }));
    }

    function setBusy(busy) {
      el("recording-mode").disabled=busy;
      if (passage) el("change-file").inert = busy;
      el("choose-audio").disabled = busy;
      el("choose-midi").disabled = busy;
      el("midi-part").disabled = busy;
      el("load-midi-part").disabled = busy;
      el("sample-audio").disabled = busy;
      el("cancel-analysis").hidden = !busy;
      el("audio-progress").hidden = !busy;
      el("import-editor").inert = busy;
    }

    function newDraft(name, duration, notes, fallback) {
      return {
        id: (favorite && clip?.id) || "clip-" + Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => byte.toString(16).padStart(2, "0")).join(""),
        title: name.replace(/\.[^.]+$/, "").slice(0, 80).trim() || fallback,
        duration, notes, shift: 0, includeBends: false, keepRests: false
      };
    }

    function clearSource() {
      if (!sourceUrl) return;
      const url = sourceUrl;
      sourceUrl = null;
      stopFollowingSource();
      player.pause();
      player.removeAttribute("src");
      player.load();
      source.hidden = true;
      refreshSourceControls();
      URL.revokeObjectURL(url);
    }

    async function analyze(file, isSample = false) {
      if (running) return;
      if (sourceUrl) player.pause();
      const request = new AbortController();
      running = request;
      setBusy(true);
      el("audio-progress").value = 0;
      const useLead=el("lead-mode").checked;
      status(useLead?"Finding the lead melody…":"Analyzing the melody…");
      try {
        const result = await HarpAudioAnalysis.analyzeFile(file, {
          detector:useLead?HarpLead.detect:undefined,
          signal: request.signal, onProgress: (progress) => {
            if (running === request) el("audio-progress").value = progress;
          }
        });
        if (request.signal.aborted || running !== request) return;
        if (result.notes.length === 0) {
          status("No stable notes found. Try a clearer clip with one instrument.");
          return;
        }
        if (result.notes.length > audioLimits.notes) {
          status(`One audio study can hold ${audioLimits.notes.toLocaleString()} notes. Try a shorter excerpt.`);
          return;
        }
        const replacement = newDraft(file.name, result.duration, result.notes, "Audio study");
        attach(file);
        sample = isSample;
        lead = useLead;
        midiFile = null;
        el("midi-parts").hidden = true;
        draft = replacement;
        passage?.begin(draft, "Audio", lead?"Lead with backing":"Solo recording");
        status("");
        showEditor(true);
        remember();
      } catch (error) {
        if (running !== request) return;
        status(error.name === "AbortError" ? "Analysis canceled." : (error.message || "Could not read this recording."));
      } finally {
        if (running === request) {
          setBusy(false);
          running = null;
        }
      }
    }

    function loadMidiPart() {
      const part = midiFile?.parts[Number(el("midi-part").value)];
      if (!part) return;
      const { duration, notes, simplified } = HarpMidi.melody(part);
      if (!notes.length || !Number.isFinite(duration) || duration <= 0 || duration > midiLimits.duration || notes.length > midiLimits.notes) {
        status("Choose a MIDI part with playable-length notes, up to 4 minutes and 1,000 notes.");
        return;
      }
      clearSource();
      sample = false;
      lead = false;
      sourceBytes = 0;
      const replacement = newDraft(midiFile.name, duration, notes, "MIDI study");
      draft = { ...replacement, title: midiFile.title || replacement.title, source: "midi",
        bpm: midiFile.bpm, beatsPerBar: midiFile.beatsPerBar };
      passage?.begin(draft, "MIDI", part.label.slice(0,160));
      status(simplified ? "Overlaps or very short notes were simplified." : "");
      showEditor(true);
      remember();
    }

    async function readMidi(file) {
      if (running) return;
      if (file.size > HarpMidi.maxBytes) {
        status("Choose a MIDI file up to 2 MB.");
        return;
      }
      const request = new AbortController();
      running = request;
      setBusy(true);
      el("audio-progress").hidden = true;
      status("Reading MIDI…");
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (running !== request || request.signal.aborted) return;
        const parsed = HarpMidi.read(bytes);
        midiFile = { ...parsed, name: file.name };
        el("midi-part").replaceChildren(...parsed.parts.map((part, i) => new Option(part.label, String(i))));
        el("midi-parts").hidden = parsed.parts.length === 1;
        if (parsed.parts.length === 1) loadMidiPart();
        else {
          changeFile.open = true;
          status("Choose one pitched part, then tap Load part.");
        }
      } catch (error) {
        if (running === request) status(error.message || "Could not read this MIDI file.");
      } finally {
        if (running === request) {
          running = null;
          setBusy(false);
          if (request.signal.aborted) status("MIDI import canceled.");
        }
      }
    }

    function readControls() {
      draft.title = el("study-name").value;
      draft.shift = Number(el("shift").value);
      draft.includeBends = el("include-bends").checked;
      draft.keepRests = el("keep-rests").checked;
    }

    const passage = favorite && HarpPassageEditor.mount({container,clip,favorite,remember,
      refresh(redraw) {
        readControls();
        if (redraw) drawNotes();
        else refreshFit();
      },
      load(result,kind,part) {
        clearSource();
        sample = false;
        lead = false;
        sourceBytes = 0;
        midiFile = null;
        el("midi-parts").hidden = true;
        draft = {...newDraft("",result.duration,result.notes,"Passage"),...result,source:"midi"};
        passage.begin(draft,kind,part);
        status("");
        showEditor(true);
        remember();
      }
    });
    function resetPassage() {
      if (passage && draft) passage.begin(draft,clip.passage.kind,clip.passage.part,clip.passage);
    }
    resetPassage();

    function addNote() {
      const { notes } = draft.source === "midi" ? midiLimits : audioLimits;
      if (draft.notes.length >= notes) {
        feedback("This study has reached the note limit.");
        return;
      }
      let gap = { start: 0, end: 0, index: 0 };
      let previousEnd = 0;
      for (let index = 0; index <= draft.notes.length; index++) {
        const note = draft.notes[index];
        const gapEnd = note?.start ?? draft.duration;
        if (!Number.isFinite(gapEnd) || gapEnd < previousEnd - 0.001
          || (note && (!Number.isFinite(note.end) || note.end <= note.start))) {
          feedback("Fix the existing note times before adding another note.");
          return;
        }
        if (gapEnd - previousEnd > gap.end - gap.start) gap = { start: previousEnd, end: gapEnd, index };
        if (note) previousEnd = note.end;
      }
      if (gap.end - gap.start < 0.03) {
        feedback("Shorten an existing note to make room for a new one.");
        return;
      }
      const neighbor = draft.notes[gap.index - 1] || draft.notes[gap.index];
      draft.notes.splice(gap.index, 0, { midi: neighbor?.midi ?? 78, start: gap.start,
        end: Math.min(gap.end, gap.start + 0.5), confidence: 1 });
      drawNotes();
      remember();
      el("audio-notes").children[gap.index].querySelector('[data-edit="preview"]').focus();
      feedback("Added a note in the largest gap. Adjust its pitch or times as needed.");
    }

    el("add-note").addEventListener("click", addNote);
    el("choose-audio").addEventListener("click", () => el("audio-file").click());
    el("choose-midi").addEventListener("click", () => el("midi-file").click());
    el("load-midi-part").addEventListener("click", loadMidiPart);
    el("sample-audio").addEventListener("click", () => analyze(sampleFile(el("lead-mode").checked), true));
    el("link-audio").addEventListener("click", () => el("link-file").click());
    el("link-file").addEventListener("change", event => {
      const file = event.target.files[0];
      event.target.value = "";
      if (!file) return;
      if (file.size > maxFileBytes || (sourceBytes && sourceBytes !== file.size)) {
        feedback("Choose the original recording. This file has a different size.");
        return;
      }
      attach(file);
      feedback("");
      draftStatus("Recording linked.");
    });
    el("discard-draft").addEventListener("click", () => {
      forget();
      clearSource();
      sourceBytes = 0;
      sample = false;
      lead = false;
      draft = original();
      passage?.stop();
      resetPassage();
      status("Draft discarded.");
      if (draft) {
        showEditor();
        draftStatus("Saved notes.");
        el("study-name").focus();
      } else {
        noteRows.replaceChildren();
        preview.replaceChildren();
        el("import-editor").hidden = true;
        changeFile.open = true;
        changeFile.querySelector("summary").textContent = "Choose a melody";
        el("choose-audio").focus();
      }
    });
    el("cancel-analysis").addEventListener("click", () => running?.abort());
    el("audio-file").addEventListener("change", (event) => {
      const file = event.target.files[0];
      event.target.value = "";
      if (file) analyze(file);
    });
    el("midi-file").addEventListener("change", (event) => {
      const file = event.target.files[0];
      event.target.value = "";
      if (file) readMidi(file);
    });
    el("import-editor").addEventListener("input", (event) => {
      if (event.target.type === "file") return;
      if (passage?.input(event)) { remember(); feedback(""); return; }
      const time = event.target.dataset.time;
      if (time) {
        const row = Number(event.target.closest("[data-row]").dataset.row);
        draft.notes[row][time] = event.target.valueAsNumber;
        passage?.update();
        refreshSourceControls();
      } else {
        readControls();
        if (event.target.id !== "study-name") refreshFit();
      }
      remember();
      feedback("");
    });
    noteRows.addEventListener("click", (event) => {
      const action = event.target.closest("[data-edit]")?.dataset.edit;
      if (!action) return;
      const i = Number(event.target.closest("[data-row]").dataset.row);
      const note = draft.notes[i];
      if (action === "remove") {
        draft.notes.splice(i, 1);
        drawNotes();
        const focusRow = el("audio-notes").children[Math.min(i, draft.notes.length - 1)];
        (focusRow?.querySelector('[data-edit="remove"]') || el("study-name")).focus();
      } else if (action === "preview") {
        passage?.stop();
        onPreview(note.midi);
        return;
      } else if (action === "seek-source") {
        if (!canSeekTo(note)) return;
        try {
          player.currentTime = note.start;
          updateSourcePosition();
          feedback("");
        } catch {
          feedback("The original recording could not jump to this note.");
        }
        return;
      } else {
        note.midi = Math.max(0, Math.min(127, note.midi + (action === "up" ? 1 : -1)));
        note.confidence = 1;
        refreshFit();
        updateSourcePosition();
      }
      remember();
      feedback("");
    });
    el("best-fit").addEventListener("click", () => {
      readControls();
      draft.shift = passage ? passage.best() : suggestShift(draft.notes, draft.includeBends);
      el("shift").value = String(draft.shift);
      refreshFit();
      remember();
      if (passage) return;
      const { straight, bends } = fits(draft.notes, draft.shift);
      const playable = straight + (draft.includeBends ? bends : 0);
      if (playable === 0) {
        feedback("No playable notes within 24 semitones with these bend settings. Review the detected pitches or try a different clip.");
        return;
      }
      feedback(draft.shift ? "Applied the shift with the most playable notes." : "The source pitch fits best.");
    });
    el("save-study").addEventListener("click", () => {
      readControls();
      if (!draft.title.trim()) {
        feedback("Give the study a title.");
        el("study-name").focus();
        return;
      }
      try {
        if (onSave(validateClip(passage ? passage.finish() : draft))) forget();
        else feedback("Saved for this tab. Export a backup from the practice log before closing.");
      } catch (error) {
        el("edit-notes").open = true;
        feedback(error.message);
      }
    });
    if (draft) draftStatus("Saved notes.");
    restore();
    if (draft) showEditor();

    return () => {
      passage?.close();
      const request = running;
      running = null;
      request?.abort();
      clearSource();
    };
  }

  return { render, validateClip, toSong, identify, fits, suggestShift, phraseFits };
})();

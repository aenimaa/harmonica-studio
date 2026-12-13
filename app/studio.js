"use strict";

const { lessons, stages, songs, blow, draw, noteName, listening } = HarpCourse;
const $ = (id) => document.getElementById(id);
const main = $("main");
const byId = (entries, id) => entries.find((entry) => entry.id === id);
const arrow = (breath) => breath === "blow" ? "↑" : "↓";
const direction = (breath) => breath === "blow" ? "Blow" : "Draw";
const tab = (note) => note.midi === null ? "–" : note.hole + arrow(note.breath) + "′".repeat(note.bend || 0);
const noteAction = (note) => direction(note.breath) + (note.bend ? " bend" : "");
const esc = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[char]);
const mergeRecords = (a, b) => [...new Map([...a, ...b].map((record) => [JSON.stringify(record), record])).values()];
const mergePieces = (a, b) => [...new Map([...a, ...b].map((piece) => [piece.id, piece])).values()];
const external = (title, href) => `<a href="${href}" target="_blank" rel="noopener noreferrer">${title} ↗</a>`;
const lengths = [5, 10, 20];
const storageKey = "harmonica-studio-v1";
const recallLessonId = "first-tune";
const recallResults = { clean: "Clean on first try", cues: "Needed a cue on first try", revealed: "Revealed without scoring" };

function localDay(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, "0")).join("-");
}

function mergePhraseReviews(...lists) {
  const firstByDay = new Map();
  for (const attempt of lists.flat().sort((a, b) => Date.parse(a.date) - Date.parse(b.date))) {
    if (!firstByDay.has(attempt.day)) firstByDay.set(attempt.day, attempt);
  }
  return [...firstByDay.values()];
}

function parseProgress(text) {
  const data = JSON.parse(text);
  if (!data || ![1, 2].includes(data.version) || !lengths.includes(data.duration)
    || (data.resume !== null && !byId(lessons, data.resume)) || !Array.isArray(data.records)) {
    throw new Error("Unrecognized backup");
  }
  const records = data.records.map((record) => {
    const lesson = record && byId(lessons, record.lesson);
    if (!lesson || typeof record.date !== "string" || !Number.isFinite(Date.parse(record.date))
      || !Number.isInteger(record.score) || record.score < 0 || record.score > lesson.check.total
      || !Number.isInteger(record.bpm) || record.bpm < 30 || record.bpm > 200
      || typeof record.note !== "string" || record.note.length > 500) throw new Error("Unrecognized practice entry");
    return { lesson: record.lesson, date: record.date, score: record.score, bpm: record.bpm, note: record.note };
  });
  const phraseReviews = data.phraseReviews ?? [];
  if (!Array.isArray(phraseReviews) || !phraseReviews.every((attempt) =>
    attempt && typeof attempt.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(attempt.day)
    && typeof attempt.date === "string" && Number.isFinite(Date.parse(attempt.date))
    && Number.isInteger(attempt.bpm) && attempt.bpm >= 30 && attempt.bpm <= 200
    && typeof attempt.result === "string" && Object.hasOwn(recallResults, attempt.result))) throw new Error("Unrecognized opening review");
  if (data.version === 2 && !Array.isArray(data.pieces)) throw new Error("Unrecognized study backup");
  const pieces = (data.pieces || []).map(HarpAudioWorkshop.validateClip);
  const archive = data.archived ?? [];
  if (!Array.isArray(archive) || !archive.every((id) => typeof id === "string" && byId(pieces, id))) {
    throw new Error("Unrecognized study archive");
  }
  return { version: 2, duration: data.duration, resume: data.resume, records, pieces, archived: [...new Set(archive)],
    phraseReviews: mergePhraseReviews(phraseReviews.map(({ day, date, bpm, result }) => ({ day, date, bpm, result }))) };
}

let progress = { version: 2, duration: 10, resume: null, records: [], pieces: [], archived: [], phraseReviews: [] };
let storageError = false;
try {
  const saved = localStorage.getItem(storageKey);
  if (saved) progress = parseProgress(saved);
} catch {
  storageError = true;
}

const pendingStudies = new Map();
const pendingArchivedImports = new Set();
let pendingNewStudy = false;

function saveProgress({ study, archiveChange, backup } = {}) {
  if (study) {
    pendingNewStudy ||= !byId(progress.pieces, study.id);
    pendingStudies.set(study.id, study);
  }

  let saved = null;
  let unreadable = false;
  try {
    const current = localStorage.getItem(storageKey);
    if (current) saved = parseProgress(current);
  } catch {
    unreadable = true;
  }

  const storedPieces = saved?.pieces ?? [];
  const existingPieces = mergePieces(progress.pieces, storedPieces);
  const knownStored = new Set(storedPieces.map((piece) => piece.id));
  if (backup) {
    const known = new Set(existingPieces.map((piece) => piece.id));
    for (const id of backup.archived) {
      if (!known.has(id)) pendingArchivedImports.add(id);
    }
    const newDevice = !saved && !progress.records.length && !progress.phraseReviews.length && !existingPieces.length
      && progress.resume === null && progress.duration === 10;
    progress.records = mergeRecords(progress.records, backup.records);
    progress.pieces = mergePieces(backup.pieces, existingPieces);
    if (newDevice) {
      progress.resume = backup.resume;
      progress.duration = backup.duration;
    }
  } else progress.pieces = existingPieces;

  progress.records = mergeRecords(saved?.records ?? [], progress.records);
  progress.phraseReviews = mergePhraseReviews(saved?.phraseReviews ?? [], progress.phraseReviews, backup?.phraseReviews ?? []);
  progress.pieces = mergePieces(progress.pieces, [...pendingStudies.values()]);
  const archived = new Set(saved?.archived ?? progress.archived);
  for (const id of pendingArchivedImports) {
    if (!knownStored.has(id)) archived.add(id);
  }
  // Imported progress stays available for export even if browser storage is full.
  progress.archived = [...archived];
  if (archiveChange?.hide) archived.add(archiveChange.id);
  else if (archiveChange) archived.delete(archiveChange.id);

  if (unreadable) {
    storageError = true;
    return false;
  }
  try {
    const snapshot = { ...progress, archived: [...archived] };
    localStorage.setItem(storageKey, JSON.stringify(snapshot));
    progress.archived = snapshot.archived;
    pendingStudies.clear();
    pendingArchivedImports.clear();
    storageError = false;
  } catch {
    storageError = true;
  }
  if (!storageError && pendingNewStudy) {
    pendingNewStudy = false;
    HarpOnboarding.record("import");
  }
  return !storageError;
}

const passed = (lesson) => progress.records.some((entry) => entry.lesson === lesson.id && entry.score >= lesson.check.target);
const resumeLesson = () => byId(lessons, progress.resume) || lessons.find((lesson) => !passed(lesson)) || lessons[0];

let view = null;
let closeWorkshop = null;
let closeOnboarding = null;
let cancelListening = null;
let closeEarDrill = null;
const library = () => [...songs, ...progress.pieces.map(HarpAudioWorkshop.toSong)];
let showPitches = false;
let reviewTempo = null;
const engine = new HarmonicaPlayback({ onChange: renderPlayback });

function renderSidebar(current) {
  const count = lessons.filter(passed).length;
  const stage = byId(stages, byId(lessons, current).stage);
  $("sidebar").innerHTML = `
    <div class="desktop-sessions">
      <div class="sidebar-progress">
        <h2>Your course</h2><p>${count} of ${lessons.length} targets met</p>
        <progress value="${count}" max="${lessons.length}" aria-label="Lesson targets met"></progress>
      </div>
      <section class="session-group">
        <h3>${stage.title}</h3>
        ${lessons.filter((lesson) => lesson.stage === stage.id).map((lesson) => `
          <a class="session-link" href="#lesson/${lesson.id}" ${lesson.id === current ? 'aria-current="page"' : ""}>
            <span class="session-number ${passed(lesson) ? "done" : ""}">${passed(lesson) ? "✓" : lessons.indexOf(lesson) + 1}</span>
            <b>${lesson.title}</b>
          </a>`).join("")}
      </section>
      <a class="sidebar-end" href="#curriculum">All lessons <span aria-hidden="true">→</span></a>
    </div>`;
}

function setRoute(focus = false) {
  const [route, id] = location.hash.slice(1).split("/");
  if (route === "main" && focus) return;
  if (view && !view.isSong) reviewTempo = { lesson: view.entry.id, bpm: engine.state.bpm };
  if (view?.tempoSteps) cancelTempoSteps();
  if (view?.range) engine.setLoop(view.fullLoop);
  if (view?.modelSettings) stopPhrasePlayback();
  cancelListening?.();
  cancelListening = null;
  closeEarDrill?.();
  closeEarDrill = null;
  view = null;
  closeWorkshop?.();
  closeWorkshop = null;
  closeOnboarding?.();
  closeOnboarding = null;
  engine.stop();

  const activeTab = ({ song: "songs", songs: "songs", curriculum: "curriculum", import: "import", map: "map",
    progress: "progress", recall: "progress", "recall-opening": "progress", onboarding: "onboarding",
    offline: HarpOffline.available ? "offline" : "practice" })[route] ?? "practice";
  HarpShell.setSection(activeTab);
  const lesson = byId(lessons, id) || resumeLesson();
  const song = route === "song" && byId(library(), id);
  $("layout").classList.toggle("full", activeTab !== "practice");
  if (activeTab === "practice") renderSidebar(lesson.id);

  if (route === "curriculum") renderCurriculum();
  else if (song) {
    HarpOnboarding.record("song");
    renderPractice(song, true);
  }
  else if (activeTab === "songs") renderSongs();
  else if (route === "import") renderImport(byId(progress.pieces, id));
  else if (route === "progress") renderProgress();
  else if (route === "onboarding") closeOnboarding = HarpOnboarding.render(main);
  else if (activeTab === "offline") HarpOffline.render(main);
  else if (route === "map") renderMap();
  else if (route === "recall-opening") renderOpeningRecall();
  else if (route === "review" || route === "recall") renderReview(lesson, route === "recall");
  else {
    renderPractice(lesson, false);
    if (!route || route === "practice") renderOpeningReviewCard();
  }

  document.title = main.querySelector("h1").textContent + " · Harmonica Studio";
  if (focus) {
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
  }
}

function heading(title, subtitle, actions = "") {
  return `<header class="page-intro"><h1>${title}</h1><p>${subtitle}</p>${actions}</header>`;
}

function renderCurriculum() {
  const saved = resumeLesson();
  main.innerHTML = heading("Lessons", "Follow five stages from your first note to a repertoire of your own.",
    `<div class="page-actions"><a class="button primary" href="#practice">Resume practice</a>
      <a class="button" href="library.html">Search lessons and songs</a></div>`) +
    `<div class="stage-list">${stages.map((stage) => {
      const entries = lessons.filter((lesson) => lesson.stage === stage.id);
      return `<section class="content-panel stage"><div class="stage-number" aria-label="Stage ${stage.id}">${stage.id}</div>
        <div><div class="stage-heading"><h2>${stage.title}</h2><small>${entries.filter(passed).length} / ${entries.length} met</small></div>
          <p>${stage.outcome}</p><ol class="course-lessons">${entries.map((lesson) => `
            <li><a href="#lesson/${lesson.id}" ${lesson === saved ? 'class="course-current"' : ""}>
              <span class="course-index">${String(lessons.indexOf(lesson) + 1).padStart(2, "0")}</span>
              <span><b>${lesson.title}</b><small>Hole${lesson.range === "4" ? "" : "s"} ${lesson.range} · ${lesson.skill}</small></span>
              ${lesson === saved ? "<em>Resume</em>" : passed(lesson) ? '<em class="course-met">Met</em>' : '<span aria-hidden="true">→</span>'}
            </a></li>`).join("")}</ol></div></section>`;
    }).join("")}</div>`;
}

function renderSongs() {
  const changeArchive = (id, hide) => Boolean(byId(progress.pieces, id))
    && saveProgress({ archiveChange: { id, hide } });
  HarpSongbook.render(main, {
    songs: library(),
    listening,
    archived: progress.archived,
    onArchive: (id) => changeArchive(id, true),
    onRestore: (id) => changeArchive(id, false)
  });
}

function renderImport(clip) {
  closeWorkshop = HarpAudioWorkshop.render(main, {
    clip,
    onSave: (study) => {
      const stored = saveProgress({ study });
      if (stored) location.hash = "song/" + study.id;
      return stored;
    },
    onPreview: (midi) => {
      engine.setMuted(false);
      return engine.preview(midi);
    }
  });
}

function harpMarkup(pitches) {
  const row = (breath, notes) => `<div class="pitch-row" ${pitches ? "" : "hidden"}>
    ${notes.map((midi, i) => `<button class="pitch-key" type="button" data-hole="${i + 1}" data-breath="${breath}" aria-label="${direction(breath)} ${i + 1}, ${noteName(midi)}">${noteName(midi)}</button>`).join("")}
  </div>`;
  return `<div class="harp-wrap">
    ${row("blow", blow)}
    <div class="shell">
      <div class="holes" role="group" aria-label="Holes 1 through 10, left to right">
        ${blow.map((_, i) => `<button class="hole ${i === 3 ? "anchor" : ""}" type="button" data-hole="${i + 1}" aria-label="Preview hole ${i + 1} blow">${i + 1}</button>`).join("")}
      </div>
      <div class="harplabel"><span>MARINE BAND</span><span>F♯</span></div>
    </div>
    ${row("draw", draw)}
  </div>`;
}

function showNote(cue, harp, note) {
  cue.innerHTML = note && note.midi !== null
    ? `<span class="breath-symbol" aria-hidden="true">${arrow(note.breath)}</span><strong>Hole ${note.hole}</strong><span>· ${noteAction(note)}</span><span class="pitch-name">${noteName(note.midi)}</span>`
    : "<strong>Rest</strong>";
  harp.querySelectorAll("[data-hole]").forEach((button) => {
    const selected = note && Number(button.dataset.hole) === note.hole
      && (!button.dataset.breath || button.dataset.breath === note.breath);
    button.classList.toggle("selected", Boolean(selected));
    if (!button.dataset.breath) {
      button.classList.toggle("blow", Boolean(selected && note.breath === "blow"));
      button.classList.toggle("draw", Boolean(selected && note.breath === "draw"));
    }
  });
}

function announceNote(note) {
  const status = $("manual-note-status");
  if (status) status.textContent = note.midi === null
    ? "Rest" : noteAction(note) + " hole " + note.hole + ", " + noteName(note.midi);
}

function wireHarp(container, preview) {
  container.addEventListener("click", (event) => {
    const button = event.target.closest("[data-hole]");
    if (!button) return;
    const hole = Number(button.dataset.hole);
    const breath = button.dataset.breath || "blow";
    const midi = (breath === "blow" ? blow : draw)[hole - 1];
    const note = { hole, breath, midi };
    cancelListening?.();
    preview(note);
    announceNote(note);
    engine.preview(midi).catch(audioFallback);
  });
}

function renderMap() {
  HarpOnboarding.record("map");
  main.innerHTML = heading("Your F♯ note map", "Tap a pitch to hear it. Blow notes sit above the holes and draw notes below.") +
    `<section class="bench map-bench"><span class="section-label">SELECTED NOTE</span>
      <div class="cue" id="map-cue"></div><div id="map-harp">${harpMarkup(true)}</div>
      <div class="bench-footer"><div class="legend"><span><i class="legend-icon blow">↑</i> Blow · out</span><span><i class="legend-icon draw">↓</i> Draw · in</span></div>
        <button id="map-sound" class="text-button" type="button"></button></div>
      <p class="message" id="playback-message" aria-live="polite"></p><p class="sr-only" id="manual-note-status" role="status"></p></section>
      <p>${external("HOHNER Richter tuning chart", HarpCourse.references.hohner.href)}</p>`;
  const present = (note) => showNote($("map-cue"), $("map-harp"), note);
  present({ hole: 4, breath: "blow", midi: blow[3] });
  wireHarp($("map-harp"), present);
  const mapSound = $("map-sound");
  const updateMapSound = () => {
    mapSound.textContent = engine.state.muted ? "Sound off" : "Sound on";
    mapSound.setAttribute("aria-pressed", String(!engine.state.muted));
  };
  mapSound.addEventListener("click", () => {
    engine.setMuted(!engine.state.muted);
    updateMapSound();
  });
  updateMapSound();
}

function renderPractice(entry, isSong, openingReview = false) {
  main.replaceChildren($("practice-template").content.cloneNode(true));
  view = { entry, isSong, openingReview, step: 0, events: [], preview: null, completedCycles: 0 };
  if (!isSong) HarpOnboarding.mount($("onboarding-launcher"));
  if (isSong || entry !== resumeLesson()) {
    const context = document.createElement("div");
    context.className = "lesson-context";
    if (openingReview) context.innerHTML = '<a href="#practice">← Back to practice</a>';
    else context.innerHTML = isSong ? '<a href="#songs">← All songs</a>'
      : '<span>Lesson preview</span><a href="#practice">Back to saved lesson →</a>';
    $("lesson-meta").before(context);
  }
  $("lesson-title").textContent = entry.title;
  $("lesson-goal").textContent = isSong ? entry.description : entry.goal;
  $("lesson-meta").innerHTML = isSong
    ? `<span>${entry.origin}</span><span>Holes ${entry.range}</span>`
    : `<span class="session-meta">Session ${String(lessons.indexOf(entry) + 1).padStart(2, "0")}</span><span class="session-meta">${byId(stages, entry.stage).title}</span>
       <label class="mobile-sessions">Session <select id="mobile-session">
         ${stages.map((stage) => `<optgroup label="${stage.title}">${lessons.filter((lesson) => lesson.stage === stage.id)
           .map((lesson) => `<option value="${lesson.id}" ${lesson === entry ? "selected" : ""}>${lessons.indexOf(lesson) + 1}. ${lesson.title}</option>`).join("")}</optgroup>`).join("")}
       </select></label>
       <label><select aria-label="Session length" id="session-duration">${lengths.map((length) => `<option value="${length}" ${length === progress.duration ? "selected" : ""}>${length} min</option>`).join("")}</select></label>`;
  $("steps").hidden = isSong;
  $("prompt").hidden = isSong;
  $("harp").innerHTML = harpMarkup(showPitches);
  const labelPitchToggle = () => {
    $("pitch-toggle").textContent = showPitches ? "Hide note map" : "Show note map";
    $("pitch-toggle").setAttribute("aria-expanded", String(showPitches));
  };
  labelPitchToggle();
  $("pitch-toggle").addEventListener("click", () => {
    showPitches = !showPitches;
    labelPitchToggle();
    $("harp").querySelectorAll(".pitch-row").forEach((row) => { row.hidden = !showPitches; });
  });
  wireHarp($("harp"), (event) => {
    if (engine.state.playing) engine.pause();
    view.preview = event;
    renderPlayback(engine.state);
  });
  $("tempo").innerHTML = [...new Set([40, 50, entry.bpm, 80, 96, 112])].sort((a, b) => a - b)
    .map((bpm) => `<option value="${bpm}">${bpm} BPM</option>`).join("");
  $("tempo").value = String(entry.bpm);
  $("tempo-target").value = String(Math.min(200, entry.bpm + 15));
  engine.setTempo(entry.bpm);
  $("tempo").addEventListener("change", (event) => {
    engine.setTempo(Number(event.target.value));
    HarpOnboarding.record("player");
  });
  $("count-in").value = engine.state.countInMode;
  $("count-in").addEventListener("change", (event) => engine.setCountIn(event.target.value));
  $("phrase-guide").addEventListener("click", (event) => {
    const button = event.target.closest("[data-guide]");
    if (button) choosePhraseGuide(button);
  });
  $("foundation-toggle").addEventListener("click", () => {
    const playDrill = !view.drillActive;
    loadPhrase(-1, playDrill);
    if (playDrill) void togglePlay();
  });
  $("play").addEventListener("click", togglePlay);
  wirePracticeTools();
  $("restart").addEventListener("click", () => {
    view.preview = null;
    if (engine.state.playing) engine.seek(0);
    else stopPhrasePlayback();
  });
  $("previous-note").addEventListener("click", () => selectNote(absoluteNoteIndex() - 1));
  $("next-note-button").addEventListener("click", () => selectNote(absoluteNoteIndex() + 1));
  $("loop").addEventListener("click", () => {
    engine.setLoop(!engine.state.loop);
    HarpOnboarding.record("player");
  });
  $("sound").addEventListener("click", () => {
    const muted = !engine.state.muted;
    if (view.modelSettings) view.modelSettings.muted = muted;
    engine.setMuted(muted);
  });
  $("phrase").addEventListener("change", (event) => loadPhrase(Number(event.target.value)));
  $("lane").addEventListener("click", (event) => {
    const tile = event.target.closest("[data-note]");
    if (!tile) return;
    const index = Number(tile.dataset.note);
    if (view.rangeDraft) markRangePoint(index);
    else selectNote(index);
  });
  if (!isSong) {
    $("mobile-session").addEventListener("change", (event) => { location.hash = "lesson/" + event.target.value; });
    $("session-duration").addEventListener("change", (event) => {
      progress.duration = Number(event.target.value);
      saveProgress();
      renderSteps();
    });
    $("retry-cue").addEventListener("change", renderStepTip);
    $("steps").addEventListener("click", (event) => {
      const button = event.target.closest("[data-step]");
      if (button) focusStep(Number(button.dataset.step));
    });
  }
  openStep(0);
}

function renderSteps() {
  const warmup = Math.round(progress.duration * 0.2);
  const practice = Math.ceil(progress.duration * 0.5);
  const times = [warmup, practice, progress.duration - warmup - practice];
  $("steps").innerHTML = view.entry.steps.map((step, index) => `<button class="step" type="button" data-step="${index}" ${index === view.step ? 'aria-current="step"' : ""}>
    <small>${["Warmup", "Learn", "Review"][index]} · ${times[index]} min</small><b>${step.title}</b></button>`).join("");
}

function focusStep(index) {
  openStep(index);
  $("steps").querySelector("[aria-current]").focus();
}

function renderStepTip() {
  const step = view.entry.steps[view.step];
  const issue = $("retry-cue").value;
  const container = $("tip-visual");
  if (issue) {
    const active = view.preview || view.events[absoluteNoteIndex()];
    const matches = (note) => note?.hole && (issue !== "draw" || note.breath === "draw");
    const target = matches(active) ? active : step.phrases.flatMap((phrase) => phrase.events).find(matches);
    if (target) {
      $("step-tip").textContent = HarpLessonCues.renderRetry(issue, target, container);
      return;
    }
  }
  $("step-tip").textContent = step.tip;
  HarpLessonCues.render(step, container);
}

function renderPhraseGuide(mode = "") {
  const enabled = !view.isSong && view.entry.id === recallLessonId && view.step === 0;
  const recalled = enabled && mode === "memory";
  const matching = enabled && mode === "ear";
  const withoutTab = recalled || matching;
  view.guideMode = enabled ? mode : "";
  closeEarDrill?.();
  closeEarDrill = null;
  $("phrase-guide").hidden = !enabled;
  $("practice-bench").hidden = withoutTab;
  $("practice-player").hidden = withoutTab;
  $("prompt").hidden = view.isSong || withoutTab;
  $("reference-panel").hidden = withoutTab || !view.hasReferences;
  $("phrase-guide-actions").hidden = withoutTab;
  $("phrase-guide-reveal").hidden = !recalled;
  $("ear-guide").hidden = !matching;
  $("phrase-guide-title").textContent = matching ? "Match by ear" : "Learn the opening";
  $("phrase-guide-tip").hidden = matching;
  const prompts = {
    hear: "Listen to the opening and watch the holes.",
    try: "Play the opening on your harp. Use the highlighted holes as a guide.",
    memory: "Play the opening from memory. Reveal the tab to check what you remembered."
  };
  $("phrase-guide-tip").textContent = prompts[mode] || "Listen, play along, then try it from memory.";
  $("phrase-guide-actions").querySelectorAll("[data-guide]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.guide === mode));
  });
  if (matching) {
    const notes = view.entry.steps[0].phrases[0].events.slice(0, 3);
    closeEarDrill = HarpEarDrill.render($("ear-opening"), notes, engine.state.bpm);
  }
}

function choosePhraseGuide(button) {
  const mode = button.dataset.guide;
  if (view.range) applyRange(null);
  view.rangeDraft = null;
  renderRangeControls();
  cancelTempoSteps();
  stopPhrasePlayback();
  renderPhraseGuide(mode);
  if (mode === "hear") {
    const { loop, muted } = engine.state;
    view.modelSettings = { loop, muted };
    engine.setMuted(false);
    engine.setLoop(false);
    void togglePlay();
  } else if (mode === "memory") {
    $("phrase-guide-reveal").focus();
  } else if (button.id === "phrase-guide-reveal" || button.id === "ear-back") {
    $("phrase-guide-actions").querySelector('[data-guide="try"]').focus();
  }
}

function restoreModelSettings() {
  const settings = view?.modelSettings;
  if (!settings) return;
  view.modelSettings = null;
  engine.setMuted(settings.muted);
  engine.setLoop(settings.loop);
}

function stopPhrasePlayback() {
  engine.stop();
  restoreModelSettings();
}

function renderFoundationDrill(drill) {
  $("foundation-drill").hidden = !drill;
  if (!drill) {
    $("foundation-beats").replaceChildren();
    return;
  }
  $("foundation-title").textContent = drill.title;
  $("foundation-cue").textContent = drill.cue;
  let beat = 0;
  $("foundation-beats").innerHTML = drill.phrase.events.map((note) => {
    const style = note.midi === null ? "rest" : note.breath;
    const label = style === "rest" ? "Rest" : `${tab(note)} ${noteAction(note)}`;
    const counts = Array.from({ length: note.beats }, (_, index) =>
      `<span class="foundation-count" data-drill-beat="${beat++}">${index + 1}</span>`).join("");
    return `<div class="foundation-group ${style}" style="--counts: ${note.beats}">
      <span class="foundation-label">${label}</span><div class="foundation-counts">${counts}</div></div>`;
  }).join("");
}

function markFoundationBeat(beat, first) {
  const rail = $("foundation-beats");
  if (!rail.firstChild) return;
  const previous = rail.querySelector("[aria-current]");
  const offset = view.events.slice(0, first).reduce((sum, note) => sum + note.beats, 0);
  const next = view.drillActive && beat !== null && !view.preview
    ? rail.querySelector(`[data-drill-beat="${offset + beat}"]`) : null;
  if (previous === next) return;
  previous?.removeAttribute("aria-current");
  next?.setAttribute("aria-current", "step");
}

function openStep(index) {
  view.step = index;
  const { entry, isSong } = view;
  const step = isSong ? entry : entry.steps[index];
  renderFoundationDrill(step.drill);
  if (!isSong) {
    renderSteps();
    $("step-title").textContent = step.title;
    $("step-cue").textContent = step.cue;
    HarpLessonCues.renderMovement(step.movement, $("move-example"));
    $("retry-cue-label").hidden = entry.stage > 2;
    const retry = $("retry-cue");
    retry.value = "";
    retry.querySelector('option[value="draw"]').disabled = !step.phrases.some((phrase) => phrase.events.some((note) => note.breath === "draw"));
    renderStepTip();
    $("tip").open = false;
  }
  const refs = [step.reference, ...entry.refs].filter(Boolean);
  view.hasReferences = refs.length > 0;
  $("references").innerHTML = refs.map((ref) => `<li>${external(ref.title, ref.href)}</li>`).join("");
  renderPhraseGuide();
  cancelListening?.();
  cancelListening = null;
  const listeningDrill = $("listening-drill");
  listeningDrill.replaceChildren();
  listeningDrill.hidden = isSong || entry.id !== "first-sound" || index !== 1;
  if (!listeningDrill.hidden) {
    cancelListening = HarpListeningDrill.render(listeningDrill, { onPlayback: () => engine.stop() });
  }
  $("phrase-control").hidden = step.phrases.length < 2;
  $("phrase").innerHTML = '<option value="-1">All phrases</option>' +
    step.phrases.map((phrase, i) => `<option value="${i}">${phrase.title}</option>`).join("");
  $("lane-hint").textContent = "Tap a note to hear it. Small numbers show beats." + (step.phrases.some((phrase) => phrase.events.some((note) => note.bend)) ? " ′ marks a bend." : "");
  if (view.openingReview) $("lesson-action").innerHTML = '<a class="button" href="#progress">View practice log</a>';
  else if (isSong) {
    $("lesson-action").innerHTML = (entry.category === "Imported" ? `<a class="button" href="#import/${entry.id}">Edit notes</a>` : "")
      + '<button class="button" type="button" id="download-midi">Download MIDI</button><a class="button" href="#songs">Back to songbook</a>';
    $("download-midi").addEventListener("click", () => {
      try { HarpMidi.download(entry, engine.state.bpm); }
      catch { $("playback-message").textContent = "Couldn’t download the MIDI file."; }
    });
  }
  else if (index < entry.steps.length - 1) {
    $("lesson-action").innerHTML = '<button class="button" type="button" id="advance">Next step →</button>';
    $("advance").addEventListener("click", () => focusStep(index + 1));
  } else $("lesson-action").innerHTML = `<a class="button primary" href="#review/${entry.id}">Self-check →</a>`;
  loadPhrase(-1);
}

function loadPhrase(index, drill = false) {
  stopPhrasePlayback();
  cancelTempoSteps();
  if (view.range) engine.setLoop(view.fullLoop);
  view.range = null;
  view.rangeDraft = null;
  const group = view.isSong ? view.entry : view.entry.steps[view.step];
  view.drillActive = drill && Boolean(group.drill);
  $("foundation-toggle").textContent = view.drillActive ? "Back to lesson pattern" : "Play drill";
  const phrases = view.drillActive ? [group.drill.phrase] : index < 0 ? group.phrases : [group.phrases[index]];
  view.preview = null;
  view.events = phrases.flatMap((phrase, phraseIndex) => phrase.events.map((note, i) => ({
    ...note, phraseEnd: i === phrase.events.length - 1 && phraseIndex < phrases.length - 1
  })));
  $("lane").innerHTML = view.events.map((note, i) => {
    const isRest = note.midi === null;
    const label = isRest ? "Rest" : `Hole ${note.hole} ${noteAction(note)}, ${noteName(note.midi)}`;
    const beatLabel = Number(note.beats.toFixed(2));
    const length = beatLabel !== 1 ? `<small class="length" aria-hidden="true">${beatLabel}</small>` : "";
    return `<button class="note-tile ${isRest ? "rest" : note.breath} ${note.phraseEnd ? "break" : ""}" type="button" data-note="${i}" aria-label="${label}, ${beatLabel} ${beatLabel === 1 ? "beat" : "beats"}">
      <b aria-hidden="true">${tab(note)}</b><small aria-hidden="true">${isRest ? "Rest" : noteName(note.midi)}</small>${length}</button>`;
  }).join("");
  $("playback-message").textContent = "";
  loadCurrentPhrase();
  renderRangeControls();
  renderTempoSteps(engine.state);
}

function renderPlayback(state) {
  if (!view || !view.events.length) return;
  const newPass = state.completedCycles > view.completedCycles;
  if (newPass && currentPhraseNotes().some((note) => note.midi !== null)) HarpOnboarding.record("phrase");
  if (view.tempoSteps) {
    if (state.playing) view.tempoSteps.ready = false;
    else if (newPass) view.tempoSteps.ready = true;
  }
  view.completedCycles = state.completedCycles;
  if (view.modelSettings && state.finished && !state.playing) {
    restoreModelSettings();
    state = engine.state;
  }
  if (view.guideMode === "memory" || view.guideMode === "ear") return;
  const counting = state.countIn !== null;
  const index = absoluteNoteIndex(state.index);
  const first = view.range?.start ?? 0;
  const last = view.range?.end ?? view.events.length - 1;
  const active = view.preview || view.events[index];
  markFoundationBeat(state.beat, first);
  const next = counting ? active : index < last ? view.events[index + 1] : state.loop ? view.events[first] : null;
  showNote($("cue"), $("harp"), counting ? null : active);
  if (counting) $("cue").textContent = `${state.countIn} of ${state.countInTotal}`;
  $("cue-label").textContent = counting ? "COUNT-IN" : view.preview ? "NOTE PREVIEW" : "CURRENT NOTE";
  $("next-note").innerHTML = next
    ? `NEXT NOTE<b>${next.midi === null ? "Rest" : `${tab(next)} · ${noteAction(next)}`}</b>` : "";
  const track = $("lane");
  track.querySelectorAll("[data-note]").forEach((tile, i) => {
    if (!counting && i === index && !view.preview) {
      tile.setAttribute("aria-current", "true");
      if (state.playing || track.contains(document.activeElement)) {
        const bounds = tile.getBoundingClientRect();
        const lane = track.getBoundingClientRect();
        if (bounds.bottom > lane.bottom - 4) track.scrollTop += bounds.bottom - lane.bottom + 5;
        if (bounds.top < lane.top + 4) track.scrollTop -= lane.top - bounds.top + 5;
      }
    } else tile.removeAttribute("aria-current");
  });
  const action = state.playing ? "Pause" : state.finished ? "Replay" : "Play";
  $("play").innerHTML = `<span class="play-icon" aria-hidden="true">${state.playing ? "Ⅱ" : "▶"}</span> ${action}`;
  $("previous-note").disabled = index <= first;
  $("next-note-button").disabled = index >= last;
  const tempoSelect = $("tempo");
  if (tempoSelect.value !== String(state.bpm)) {
    if (![...tempoSelect.options].some((option) => Number(option.value) === state.bpm)) {
      tempoSelect.add(new Option(state.bpm + " BPM", String(state.bpm)));
    }
    tempoSelect.value = String(state.bpm);
  }
  renderTempoSteps(state);
  const countMenu = $("count-in");
  const beats = String(state.countInTotal);
  if (countMenu.dataset.beats !== beats) {
    countMenu.dataset.beats = beats;
    countMenu.querySelector('option[value="visual"]').textContent = "Visual · " + beats + " beats";
    countMenu.querySelector('option[value="sound"]').textContent = "Sound and visual · " + beats + " beats";
  }
  $("loop").setAttribute("aria-pressed", String(state.loop));
  $("sound").setAttribute("aria-pressed", String(!state.muted));
  $("sound").textContent = state.muted ? "Sound off" : "Sound on";
}

function audioFallback() {
  const message = $("playback-message");
  if (message) message.textContent = "Audio is unavailable in this browser. You can still follow the notes visually.";
}

async function togglePlay() {
  if (!view || view.guideMode === "memory" || view.guideMode === "ear" || view.rangeDraft) return;
  cancelListening?.();
  if (engine.state.playing) {
    engine.pause();
    return;
  }
  const activeView = view;
  view.preview = null;
  $("playback-message").textContent = "";
  try {
    await engine.play();
  } catch {
    if (view !== activeView) return;
    audioFallback();
    engine.setMuted(true);
    await engine.play();
  }
}

function selectNote(index) {
  if (!view || view.guideMode === "memory" || view.guideMode === "ear") return;
  const note = view.events[index];
  if (!note || (view.range && (index < view.range.start || index > view.range.end))) return;
  view.preview = null;
  cancelListening?.();
  engine.seek(index - (view.range?.start ?? 0));
  announceNote(note);
  if (!engine.state.playing && note.midi !== null) engine.preview(note.midi).catch(audioFallback);
}

function currentPhraseNotes() {
  const { events, range } = view;
  return range ? events.slice(range.start, range.end + 1) : events;
}

function loadCurrentPhrase() {
  const { entry, range } = view;
  const meter = entry.beatsPerBar ?? 4;
  const start = range?.start ?? 0;
  const startsPhrase = start === 0 || view.events[start - 1]?.phraseEnd;
  const pickup = startsPhrase ? entry.pickupBeats ?? 0 : 0;
  engine.load(currentPhraseNotes(), { countInBeats: meter - pickup, trackBeats: view.drillActive });
}

function absoluteNoteIndex(index = engine.state.index) {
  return index + (view.range?.start ?? 0);
}

function wirePracticeTools() {
  $("range-start").addEventListener("click", () => {
    engine.pause();
    view.rangeDraft = [];
    renderRangeControls();
    $("lane").querySelector("[data-note]").focus();
  });
  $("range-cancel").addEventListener("click", () => {
    view.rangeDraft = null;
    renderRangeControls();
    $("range-start").focus();
  });
  $("range-apply").addEventListener("click", () => {
    const [a, b] = view.rangeDraft;
    if (b === undefined) return;
    applyRange({ start: Math.min(a, b), end: Math.max(a, b) });
    HarpOnboarding.record("player");
    $("play").focus();
  });
  $("range-clear").addEventListener("click", () => {
    applyRange(null);
    $("range-start").focus();
  });
  $("tempo-target").addEventListener("input", (event) => event.target.setCustomValidity(""));
  $("tempo-start").addEventListener("click", startTempoSteps);
  $("tempo-clean").addEventListener("click", () => rateRepeat(true));
  $("tempo-retry").addEventListener("click", () => rateRepeat(false));
  $("tempo-keep").addEventListener("click", () => nextTempo(false));
  $("tempo-increase").addEventListener("click", () => nextTempo(true));
  $("tempo-cancel").addEventListener("click", () => {
    cancelTempoSteps();
    $("tempo-start").focus();
  });
}

function markRangePoint(index) {
  const draft = view.rangeDraft;
  if (draft.length === 2) draft.length = 0;
  draft.push(index);
  renderRangeControls();
  if (draft.length === 2) $("range-apply").focus();
}

function renderRangeControls() {
  const { range, rangeDraft } = view;
  const cue = $("range-cue");
  const picking = Boolean(rangeDraft);
  const [a, b] = rangeDraft || [];
  const selected = b !== undefined ? { start: Math.min(a, b), end: Math.max(a, b) } : range;
  cue.hidden = !picking && !range;
  cue.textContent = picking
    ? a === undefined ? "Choose the first note or rest." : b === undefined ? "Choose the last note or rest." : `Loop notes ${selected.start + 1}–${selected.end + 1}?`
    : range ? `Selected loop · ${range.start + 1}–${range.end + 1}` : "";
  $("range-choice").hidden = !picking;
  $("range-start").disabled = picking;
  $("play").disabled = picking;
  $("range-apply").disabled = b === undefined;
  $("range-clear").hidden = !range || picking;
  $("lane").querySelectorAll("[data-note]").forEach((tile, i) => {
    const inside = selected && i >= selected.start && i <= selected.end;
    tile.classList.toggle("range-member", Boolean(inside || (picking && i === a)));
    tile.disabled = Boolean(range && !picking && !inside);
    if (picking) tile.setAttribute("aria-pressed", String(Boolean(inside || i === a)));
    else tile.removeAttribute("aria-pressed");
  });
}

function applyRange(range) {
  cancelTempoSteps();
  stopPhrasePlayback();
  if (!view.range) view.fullLoop = engine.state.loop;
  view.range = range;
  view.rangeDraft = null;
  view.preview = null;
  loadCurrentPhrase();
  engine.setLoop(range ? true : view.fullLoop);
  renderRangeControls();
}

function startTempoSteps() {
  const input = $("tempo-target");
  const { bpm } = engine.state;
  const target = input.valueAsNumber;
  if (!Number.isInteger(target) || target < bpm || target > 200) {
    input.setCustomValidity(`Choose a target from ${bpm} to 200 BPM.`);
    input.reportValidity();
    return;
  }
  stopPhrasePlayback();
  view.tempoSteps = { start: bpm, loop: engine.state.loop, target, clean: 0, ready: false };
  engine.setLoop(false);
  renderTempoSteps(engine.state);
  $("play").focus();
}

function cancelTempoSteps() {
  if (!view.tempoSteps) return;
  const { start, loop } = view.tempoSteps;
  view.tempoSteps = null;
  engine.stop();
  engine.setTempo(start);
  engine.setLoop(loop);
  renderTempoSteps(engine.state);
}

function rateRepeat(clean) {
  const steps = view.tempoSteps;
  if (!steps?.ready || engine.state.playing) return;
  steps.ready = false;
  steps.clean = clean ? steps.clean + 1 : 0;
  renderTempoSteps(engine.state);
  $(steps.clean >= 2 ? "tempo-keep" : "play").focus();
}

function nextTempo(increase) {
  const steps = view.tempoSteps;
  if (!steps || steps.clean < 2 || engine.state.playing) return;
  steps.clean = 0;
  steps.ready = false;
  engine.stop();
  if (increase) engine.setTempo(Math.min(steps.target, engine.state.bpm + 5));
  renderTempoSteps(engine.state);
  $("play").focus();
}

function renderTempoSteps(state) {
  const steps = view.tempoSteps;
  $("tempo-setup").hidden = Boolean(steps);
  $("tempo").disabled = Boolean(steps);
  $("loop").disabled = Boolean(steps || view.modelSettings);
  $("tempo-guide").hidden = !steps;
  if (!steps) return;
  const rate = steps.ready && steps.clean < 2;
  const choose = steps.clean >= 2 && !state.playing;
  const increase = Math.min(steps.target, state.bpm + 5) - state.bpm;
  $("tempo-clean").hidden = !rate;
  $("tempo-retry").hidden = !rate;
  $("tempo-keep").hidden = !choose;
  $("tempo-increase").hidden = !choose || increase <= 0;
  $("tempo-increase").textContent = "+" + increase + " BPM";
  const progress = `${steps.clean} of 2 clean repeats at ${state.bpm} BPM`;
  const status = $("tempo-guide-status");
  const message = progress + (rate ? " · How did that repeat feel?" : choose ? " · Choose your next tempo." : " · Play the phrase once.");
  if (status.textContent !== message) status.textContent = message;
}

function renderReview(lesson, scheduled) {
  const { total, target, instruction } = lesson.check;
  main.innerHTML = heading(scheduled ? "Recall the lesson" : "How did it go?", lesson.title) + `
    <form class="content-panel review-form" id="review-form">
      <h2>Try it from memory</h2><p>${instruction}</p>
      <fieldset><legend>Clean attempts out of ${total}</legend><div class="score-options">
        ${Array.from({ length: total + 1 }, (_, score) => `<label><input required type="radio" name="score" value="${score}"><span>${score}</span></label>`).join("")}
      </div></fieldset>
      <p>Session target · ${target} out of ${total}</p>
      <label class="form-label" for="practice-note">Practice note <small>(optional)</small></label>
      <textarea maxlength="500" id="practice-note" placeholder="What clicked? Where did you get stuck?"></textarea>
      <div class="form-actions"><button class="button primary" type="submit">Save practice</button><a class="button" href="#lesson/${lesson.id}">Back to lesson</a></div>
      <p id="review-message" role="status"></p><div id="review-next" class="form-actions"></div>
    </form>`;
  $("review-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const score = Number(new FormData(event.currentTarget).get("score"));
    const next = lessons[lessons.indexOf(lesson) + 1];
    const bpm = reviewTempo && reviewTempo.lesson === lesson.id ? reviewTempo.bpm : lesson.bpm;
    progress.records.push({ lesson: lesson.id, date: new Date().toISOString(), score, bpm, note: $("practice-note").value.trim() });
    if (!scheduled) progress.resume = score >= target && next ? next.id : lesson.id;
    const stored = saveProgress();
    if (stored) HarpOnboarding.record("lesson");
    event.currentTarget.querySelectorAll("input, textarea, button").forEach((control) => { control.disabled = true; });
    $("review-message").textContent = stored
      ? (score >= target ? "Saved. You met this session’s target." : "Saved. Try the lesson again when you’re ready.")
      : "Saved for this tab. Export a backup from the practice log before closing.";
    $("review-next").innerHTML = (!scheduled && score >= target && next ? `<a class="button primary" href="#lesson/${next.id}">Next session →</a>` : "")
      + '<a class="button" href="#progress">View log</a>';
    renderSidebar(lesson.id);
  });
}

function dueReviews(records, now = Date.now()) {
  return lessons.flatMap((lesson) => {
    const recentDays = new Map();
    for (const entry of records) {
      if (entry.lesson !== lesson.id) continue;
      const date = new Date(entry.date);
      date.setHours(0, 0, 0, 0);
      if (!recentDays.has(date.getTime())) recentDays.set(date.getTime(), entry);
    }
    const days = [...recentDays.values()];
    if (!days.length) return [];
    const firstMiss = days.findIndex((entry) => entry.score < lesson.check.target);
    const streak = firstMiss < 0 ? days.length : firstMiss;
    const gap = [1, 1, 3, 7, 14][Math.min(4, streak)];
    const target = new Date(days[0].date);
    target.setHours(0, 0, 0, 0);
    const due = target.setDate(target.getDate() + gap);
    return due <= now ? [{ lesson, due, bpm: days[0].bpm }] : [];
  }).sort((a, b) => a.due - b.due);
}

function sortedPractice() {
  return [...progress.records].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
}

const openingDue = () => dueReviews(sortedPractice()).find(({ lesson }) => lesson.id === recallLessonId);
const todayOpening = () => progress.phraseReviews.find(({ day }) => day === localDay());

function renderOpeningReviewCard() {
  const review = openingDue();
  if (!review || todayOpening()) return;
  main.querySelector(".lesson-heading").insertAdjacentHTML("afterend", `
    <section class="content-panel opening-card" aria-labelledby="opening-card-title">
      <div><h2 id="opening-card-title">Review · Hot Cross Buns opening</h2><p>${review.bpm} BPM · One phrase from memory</p></div>
      <a class="button" href="#recall-opening">Start review</a>
    </section>`);
}

function revealOpening(attempt, stored, focus = false) {
  const song = byId(songs, "hot-cross-buns");
  const saved = stored ? "" : " Export a backup from Progress before closing this tab.";
  renderPractice({ ...song, origin: "Opening review", bpm: attempt.bpm, phrases: [song.phrases[0]], refs: [],
    description: `${recallResults[attempt.result]}.${saved} Try again with the tab.` }, true, true);
  if (focus) main.focus({ preventScroll: true });
}

function renderOpeningRecall() {
  const previous = todayOpening();
  if (previous) {
    revealOpening(previous, !storageError);
    return;
  }
  const review = openingDue();
  const back = '<a class="button" href="#practice">Back to practice</a>';
  if (!review) {
    main.innerHTML = heading("Hot Cross Buns", "The opening review will appear in Practice when the lesson is due.",
      `<div class="page-actions">${back}</div>`);
    return;
  }
  main.innerHTML = heading("Hot Cross Buns", `Opening · ${review.bpm} BPM from your last self-check`) + `
    <form class="content-panel review-form opening-review" id="opening-review">
      <h2>Play the opening once from memory</h2>
      <fieldset><legend>How did the first try go?</legend>
        <label><input type="radio" name="result" value="clean" required> I played it cleanly</label>
        <label><input type="radio" name="result" value="cues" required> I needed a cue</label>
      </fieldset>
      <div class="form-actions"><button class="button primary" type="submit">Save first try and reveal tab</button>
        <button class="button" type="button" id="opening-skip">Reveal without scoring</button>${back}</div>
    </form>`;
  function finish(result) {
    const now = new Date();
    const attempt = { day: localDay(now), date: now.toISOString(), bpm: review.bpm, result };
    progress.phraseReviews = mergePhraseReviews(progress.phraseReviews, [attempt]);
    const stored = saveProgress();
    revealOpening(todayOpening() ?? attempt, stored, true);
  }
  $("opening-review").addEventListener("submit", (event) => {
    event.preventDefault();
    const result = new FormData(event.currentTarget).get("result");
    if (result === "clean" || result === "cues") finish(result);
  });
  $("opening-skip").addEventListener("click", () => finish("revealed"));
}

function renderProgress() {
  const rows = sortedPractice();
  const reviews = dueReviews(rows);
  const met = lessons.filter(passed).length;
  main.innerHTML = heading("Progress", "Your saved self-checks, tempo and notes.",
    '<div class="page-actions"><a class="button primary" href="#practice">Resume practice</a></div>') +
    `<dl class="progress-overview"><div><dt>Lesson targets met</dt><dd>${met}<span> / ${lessons.length}</span></dd></div>
      <div><dt>Reviews due</dt><dd>${reviews.length}</dd></div></dl>` +
    `<section class="content-panel"><h2>Review queue</h2>
      ${reviews.length ? `<div class="stage-links">${reviews.map(({ lesson }) => `<a href="#recall/${lesson.id}">Recall ${lesson.title} ↗</a>`).join("")}</div>` : "<p>Completed attempts come back for a short recall check as they become due.</p>"}
    </section><section class="content-panel"><h2>Practice log</h2>
      ${rows.length ? rows.map((entry) => {
        const lesson = byId(lessons, entry.lesson);
        return `<article class="log-row"><strong>${lesson.title}</strong><time datetime="${esc(entry.date)}">${new Date(entry.date).toLocaleDateString()}</time>
          <span class="${entry.score >= lesson.check.target ? "met" : ""}">${entry.score}/${lesson.check.total} · ${entry.bpm} BPM</span>
          ${entry.note ? `<p>${esc(entry.note)}</p>` : ""}</article>`;
      }).join("") : "<p>Save a self-check at the end of a lesson to add your first entry.</p>"}
    </section>
    ${progress.phraseReviews.length ? `<section class="content-panel"><h2>Opening recall · Hot Cross Buns</h2>
      ${[...progress.phraseReviews].reverse().map(({ day, bpm, result }) => `<article class="log-row">
        <strong>${recallResults[result]}</strong><time datetime="${esc(day)}">${new Date(`${day}T12:00:00`).toLocaleDateString()}</time>
        <span>${bpm} BPM</span></article>`).join("")}</section>` : ""}
    <section class="content-panel">
      <h2>Local backup</h2><p>Export self-checks and audio studies to a file you can import on another device. Import adds saved work to this device.</p>
      <div class="form-actions"><button class="button" id="export" type="button">Export progress</button>
        <button class="button" id="import" type="button">Import progress</button>
        <input id="import-file" type="file" accept=".json,application/json" hidden></div>
      <p id="storage-message" role="status">${storageError ? "Browser storage is unavailable. Export before closing this tab." : ""}</p>
    </section>`;
  $("export").addEventListener("click", () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(progress, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "harmonica-progress.json";
    HarpOnboarding.record("backup");
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  $("import").addEventListener("click", () => $("import-file").click());
  $("import-file").addEventListener("change", async (event) => {
    const input = event.target;
    const file = input.files[0];
    if (!file) return;
    input.value = "";
    try {
      const data = parseProgress(await file.text());
      if ($("import-file") !== input) return;
      const stored = saveProgress({ backup: data });
      renderProgress();
      $("storage-message").textContent = stored ? "Progress imported." : "Imported for this tab. Export before closing.";
    } catch {
      if ($("import-file") === input) $("storage-message").textContent = "Choose a valid Harmonica Studio progress export.";
    }
  });
}

window.addEventListener("hashchange", () => setRoute(true));
document.addEventListener("keydown", (event) => {
  if (!view || view.guideMode === "memory" || view.guideMode === "ear" || view.rangeDraft || event.repeat || event.target.closest("button, a, input, select, textarea, summary")) return;
  if (event.code === "Space") {
    event.preventDefault();
    togglePlay();
  } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    event.preventDefault();
    selectNote(absoluteNoteIndex() + (event.key === "ArrowLeft" ? -1 : 1));
  }
});
setRoute();

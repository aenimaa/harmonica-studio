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
const { progress, lengths, recallLessonId, recallResults, parseProgress, saveProgress, passed, resumeLesson, dueReviews } = HarpProgress;
const external = (title, href) => `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(title)} <span class="online-label">Online ↗</span></a>`;

function localDay(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, "0")).join("-");
}

let view = null;
let closeWorkshop = null;
let closeOnboarding = null;
let cancelListening = null;
let closeEarDrill = null;
const library = () => [...songs, ...progress.pieces.map(HarpAudioWorkshop.toSong)];
let showPitches = false;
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
  HarpSetlist.close();
  HarpProgress.refresh();
  const review = route === "review" && view && !view.isSong && id === view.entry.id
    ? { active: view.activeLesson, bpm: engine.state.bpm, phrase: view.range && Number($("phrase").value) < 0
      ? view.events.slice(0, view.range.start).filter(n => n.phraseEnd).length : Number($("phrase").value) } : null;
  if (view?.tempoSteps) cancelTempoSteps();
  if (view?.modelSettings) stopPhrasePlayback();
  if (view?.range) engine.setLoop(view.fullLoop);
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
  main.classList.remove("focus-session", "no-tab", "less-help", "player-only");

  const activeTab = ({ song: "songs", memory: "songs", songs: "songs", sets: "songs", favorites: "songs", curriculum: "curriculum", import: "import", map: "map",
    passage: "songs",
    progress: "progress", recall: "progress", "recall-opening": "progress", onboarding: "onboarding",
    offline: HarpOffline.available ? "offline" : "practice" })[route] ?? "practice";
  HarpShell.setSection(activeTab);
  const lesson = byId(lessons, id) || resumeLesson();
  const song = activeTab === "songs" && byId(library(), id);
  $("layout").classList.toggle("full", activeTab !== "practice" || (route === "daily" && !id));
  if (activeTab === "practice") renderSidebar(lesson.id);

  if (route === "daily") HarpDaily.render(id);
  else if (route === "curriculum") renderCurriculum();
  else if (route === "favorites") HarpFavorites.render(main);
  else if (route === "passage") {
    const favorite = id && HarpFavorites.getFavorite(id);
    if (favorite) renderImport(HarpPassage.linked(favorite, progress.pieces), favorite);
    else HarpFavorites.render(main);
  }
  else if (route === "sets") HarpSetlist.render();
  else if (song) {
    HarpOnboarding.record("song");
    renderPractice(song, true);
    if (route === "memory") {
      const [, , phrase, tempo] = location.hash.split("/");
      HarpSongRecall.start(Number(phrase), Number(tempo));
    }
  }
  else if (activeTab === "songs") renderSongs();
  else if (route === "import") renderImport(byId(progress.pieces, id));
  else if (route === "progress") renderProgress();
  else if (route === "onboarding") closeOnboarding = HarpOnboarding.render(main);
  else if (activeTab === "offline") HarpOffline.render(main);
  else if (route === "map") renderMap();
  else if (route === "recall-opening") renderOpeningRecall();
  else if (route === "review" || route === "recall") renderReview(lesson, route === "recall", review);
  else {
    renderPractice(lesson, false);
    if (route === "retry" && view.activeLesson && id === lesson.id) {
      const last = sortedPractice().find(row => row.lesson === id && row.phrase === undefined);
      const retry = last && starterRetry(lesson, last.score);
      if (retry) {
        focusStep(retry.step);
        if (lesson.steps[retry.step].drill) loadPhrase(-1, true);
        history.replaceState(null, "", "#lesson/" + lesson.id);
      }
    }
    if (!route || route === "practice" || (route === "lesson" && view.activeLesson)) renderOpeningReviewCard();
    if (view.activeLesson) HarpDaily.launch($("lesson-meta"));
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
  main.innerHTML = '<header class="page-intro simple-head"><h1>Lessons</h1><a class="button" href="library.html">Search library</a></header>' +
    `<div class="stage-list">${stages.map((stage) => {
      const entries = lessons.filter((lesson) => lesson.stage === stage.id);
      return `<details class="content-panel stage-fold" ${stage.id === saved.stage ? "open" : ""}>
        <summary><span>${stage.id} · ${stage.title}</span><small>${entries.filter(passed).length} / ${entries.length}</small></summary>
          <ol class="course-lessons">${entries.map((lesson) => `
            <li><a href="#lesson/${lesson.id}" ${lesson === saved ? 'class="course-current"' : ""}>
              <span class="course-index">${String(lessons.indexOf(lesson) + 1).padStart(2, "0")}</span>
              <span><b>${lesson.title}</b><small>Hole${lesson.range === "4" ? "" : "s"} ${lesson.range} · ${lesson.skill}</small></span>
              ${lesson === saved ? "<em>Resume</em>" : passed(lesson) ? '<em class="course-met">Met</em>' : '<span aria-hidden="true">→</span>'}
            </a></li>`).join("")}</ol></details>`;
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

function renderImport(clip, favorite = clip?.passage?.recording) {
  closeWorkshop = HarpAudioWorkshop.render(main, {
    clip, favorite,
    onSave: (study) => {
      if (study.passage) {
        HarpProgress.refresh();
        const existing = HarpPassage.linked(study.passage.recording, progress.pieces);
        if (existing && existing.id !== study.id) throw Error("Already saved in another tab. Open the existing study from Songs.");
        if (clip && !byId(progress.pieces, clip.id)) throw Error("This study was deleted in another tab.");
      }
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

function showSaveStatus() {
  $("position-status").textContent = HarpProgress.storageError
    ? "Kept in this tab. Export a backup from Progress before closing." : "";
}

function savePracticeSetting(change) {
  saveProgress(change);
  showSaveStatus();
}

function renderPractice(entry, isSong, openingReview = false, performing = false) {
  main.replaceChildren($("practice-template").content.cloneNode(true));
  const activeLesson = !isSong && entry === resumeLesson();
  const position = activeLesson ? progress.position : null;
  view = { entry, isSong, openingReview, activeLesson, step: 0, events: [], preview: null, completedCycles: 0,
    performing, reviewable: isSong && !openingReview && !performing };
  if (view.reviewable && entry.category === "Imported") {
    view.study = byId(progress.pieces, entry.id);
    const controls = document.createElement("div");
    controls.id = "study-controls";
    controls.innerHTML = '<div id="study-fits" role="group" aria-label="Practice pitch"></div>';
    $("phrase-guide").prepend(controls);
    controls.addEventListener("click", event => {
      const option = event.target.closest("[data-shift]");
      if (!option) return;
      const shift = Number(option.dataset.shift);
      loadPhrase(Number($("phrase").value), false, shift);
      controls.querySelector('[aria-pressed="true"]').focus();
    });
  }
  showSaveStatus();
  if (activeLesson) HarpOnboarding.mount($("onboarding-launcher"));
  if (!activeLesson) {
    const context = document.createElement("div");
    context.className = "lesson-context";
    if (openingReview) context.innerHTML = '<a href="#practice">← Back to practice</a>';
    else context.innerHTML = isSong ? '<a href="#songs">← All songs</a>'
      : '<span>Lesson preview</span><button type="button" class="text-button" id="use-lesson">Make current</button><a href="#practice">Back to saved lesson →</a>';
    $("lesson-meta").before(context);
    if (!isSong) $("use-lesson").addEventListener("click", () => {
      savePracticeSetting({ activate: { lesson: entry.id, step: view.step, bpm: engine.state.bpm } });
      location.hash = "practice";
    });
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
  if (!openingReview) view.focus = HarpFocusPlayer.mount(main, isSong);
  if (view.reviewable) HarpSongRecall.mount();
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
  const bpm = position?.bpm ?? view.study?.passage?.practiceBpm ?? (view.reviewable ? HarpProgress.songStatus(entry.id).latest?.bpm : null) ?? entry.bpm;
  $("tempo").innerHTML = [...new Set([40, 50, entry.bpm, bpm, 80, 96, 112])].sort((a, b) => a - b)
    .map((bpm) => `<option value="${bpm}">${bpm} BPM</option>`).join("");
  $("tempo").value = String(bpm);
  $("tempo-target").value = String(Math.min(200, bpm + 15));
  engine.setTempo(bpm);
  $("tempo").addEventListener("change", (event) => {
    engine.setTempo(Number(event.target.value));
    if (activeLesson) savePracticeSetting({ edit: { lesson: entry.id, bpm: engine.state.bpm } });
    HarpOnboarding.record("player");
  });
  $("count-in").value = engine.state.countInMode;
  if (!isSong && firstSongPath.some(item => item.id === entry.id)) {
    $("echo-start").hidden = false;
    $("echo-start").onclick = () => {
      $("practice-tools").open = false;
      choosePhraseGuide($("echo-start"));
    };
  }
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
      savePracticeSetting({ duration: Number(event.target.value) });
      renderSteps();
    });
    $("retry-cue").addEventListener("change", renderStepTip);
    $("retry-target").addEventListener("click", () => {
      const start = Number($("retry-target").dataset.start);
      applyRange({ start, end: Number($("retry-target").dataset.end) });
      engine.setLoop(false);
      $("tip").open = false;
      $("play").focus();
      choosePhraseGuide($("phrase-guide-actions").querySelector('[data-guide="try"]'));
      $("range-cue").textContent = "One silent retry";
      $("range-cue").append(" ", $("range-clear"));
    });
    $("steps").addEventListener("click", (event) => {
      const button = event.target.closest("[data-step]");
      if (button) focusStep(Number(button.dataset.step));
    });
  }
  openStep(position?.step ?? 0);
}

function renderSteps() {
  const warmup = Math.round(progress.duration * 0.2);
  const review = HarpChecks.reviewMinutes(progress.duration);
  const times = view.dailyLesson ? [1, 1, 1] : [warmup, progress.duration - warmup - review, review];
  $("steps").innerHTML = view.entry.steps.map((step, index) => `<button class="step" type="button" data-step="${index}" ${index === view.step ? 'aria-current="step"' : ""}>
    <small>${["Warmup", "Learn", "Review"][index]} · ${times[index]} min</small><b>${step.title}</b></button>`).join("");
}

function focusStep(index) {
  openStep(index);
  if (view.activeLesson) savePracticeSetting({ edit: { lesson: view.entry.id, step: index } });
  $("steps").querySelector("[aria-current]").focus();
}

function renderStepTip() {
  const step = view.entry.steps[view.step];
  const issue = $("retry-cue").value;
  const container = $("tip-visual");
  const retry = $("retry-target");
  retry.hidden = true;
  if (issue) {
    const active = view.preview || view.events[absoluteNoteIndex()];
    const matches = (note) => note?.hole && (issue !== "draw" || note.breath === "draw");
    const target = matches(active) && view.events.includes(active) ? active : view.events.find(matches);
    if (target) {
      $("step-tip").textContent = HarpLessonCues.renderRetry(issue, target, container);
      if (view.focus) {
        const index = view.events.indexOf(target);
        const start = issue === "draw" && index && view.events[index-1].hole ? index-1 : index;
        retry.dataset.start = start;
        retry.dataset.end = index;
        retry.textContent = "Retry · " + view.events.slice(start,index+1).map(tab).join(" → ");
        retry.hidden = false;
      }
      return;
    }
  }
  $("step-tip").textContent = step.tip;
  HarpLessonCues.render(step, container);
}

function renderPhraseGuide(mode = "") {
  if (view.performing) return;
  $("reference-panel").hidden = !view.hasReferences;
  if (!view.focus && !view.study) return;
  const opening = view.entry.id === recallLessonId && view.step === 0;
  const recalled = mode === "memory";
  const matching = mode === "ear";
  const echoing = mode === "echo";
  const withoutTab = recalled || matching || echoing;
  view.guideMode = mode;
  closeEarDrill?.();
  closeEarDrill = null;
  view.focus?.hideNotes(withoutTab);
  if (view.study) {
    $("study-controls").hidden = withoutTab;
    $("lesson-meta").lastElementChild.hidden = withoutTab;
  }
  $("phrase-guide").hidden = false;
  $("practice-bench").hidden = withoutTab;
  $("practice-player").hidden = withoutTab;
  $("lesson-goal").hidden = withoutTab;
  $("prompt").hidden = view.isSong || withoutTab;
  $("reference-panel").hidden = withoutTab || !view.hasReferences;
  $("phrase-guide-actions").hidden = withoutTab;
  $("phrase-guide-reveal").hidden = !recalled;
  if (view.reviewable) HarpSongRecall.show(recalled);
  $("ear-guide").hidden = !matching;
  $("echo-drill").hidden = !echoing;
  $("phrase-guide-title").textContent = echoing ? "Call & response" : matching ? "Match by ear" : recalled ? "Your turn" : "Practice modes";
  $("phrase-guide-title").classList.toggle("sr-only", !withoutTab);
  $("phrase-guide-tip").classList.toggle("sr-only", !withoutTab && !view.study);
  $("phrase-guide-tip").hidden = echoing || matching || (view.isSong && recalled);
  const prompts = {
    hear: "Listen and watch the highlighted holes.",
    try: "Follow the highlights on your harp. The sound is off for this pass.",
    memory: "Play the pattern from memory, then reveal the tab to check."
  };
  $("phrase-guide-tip").textContent = prompts[mode] || "Listen, play along, then try it from memory.";
  if (view.study && !mode) $("phrase-guide-tip").textContent = view.fitTip || "Listen, follow, then try from memory.";
  $("phrase-guide-actions").querySelectorAll("[data-guide]").forEach((button) => {
    button.hidden = button.dataset.guide === "ear" && !opening;
    button.setAttribute("aria-pressed", String(button.dataset.guide === mode));
  });
  if (echoing) {
    closeEarDrill = HarpEarDrill.echo($("echo-drill"), engine.state.bpm, () => {
      renderPhraseGuide();
      $("play").focus();
    });
  } else if (matching) {
    const notes = view.entry.steps[0].phrases[0].events.slice(0, 3);
    closeEarDrill = HarpEarDrill.render($("ear-opening"), notes, engine.state.bpm);
  }
}

function choosePhraseGuide(button) {
  const reveal = button.id === "phrase-guide-reveal" || button.id === "ear-back";
  const mode = reveal ? "" : button.dataset.guide;
  if (view.isSong && mode === "memory" && view.range) applyRange(null);
  if (view.isSong && (reveal || mode === "memory")) HarpSongRecall.fade(false);
  cancelListening?.();
  if ((mode === "ear" || mode === "echo") && view.range) applyRange(null);
  view.rangeDraft = null;
  renderRangeControls();
  cancelTempoSteps();
  stopPhrasePlayback();
  view.preview = null;
  renderPhraseGuide(mode);
  if (mode === "hear" || mode === "try") {
    const { loop, muted } = engine.state;
    view.modelSettings = { loop, muted };
    engine.setMuted(mode === "try");
    engine.setLoop(false);
    void togglePlay();
  } else if (mode === "memory") {
    ($("song-attempt")?.querySelector("input") || $("phrase-guide-reveal")).focus();
  } else if (reveal) {
    renderPlayback(engine.state);
    $("phrase-guide-actions").querySelector('[data-guide="try"]').focus();
  }
}

function restoreModelSettings() {
  const settings = view?.modelSettings;
  if (!settings) return;
  view.modelSettings = null;
  renderPhraseGuide();
  engine.setMuted(settings.muted);
  engine.setLoop(settings.loop);
  renderTempoSteps(engine.state);
}

function stopPhrasePlayback() {
  engine.stop();
  restoreModelSettings();
}

function openStep(index) {
  view.step = index;
  const { entry, isSong } = view;
  const step = isSong ? entry : entry.steps[index];
  if (!isSong) {
    renderSteps();
    $("step-title").textContent = step.title;
    $("step-cue").textContent = step.cue;
    HarpLessonCues.renderMovement(step.movement, $("move-example"));
    $("retry-cue-label").hidden = entry.stage > 2;
    const retry = $("retry-cue");
    retry.value = "";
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
  $("phrase").replaceChildren(new Option("All phrases", "-1"), ...step.phrases.map((phrase, i) =>
    new Option(isSong ? phrase.title : (i + 1) + " · " + phrase.title, String(i))));
  $("lane-hint").textContent = "Tap a note to hear it. Small numbers show beats." + (step.phrases.some((phrase) => phrase.events.some((note) => note.bend)) ? " ′ marks a bend." : "");
  if (view.openingReview) $("lesson-action").innerHTML = '<a class="button" href="#progress">View practice log</a>';
  else if (isSong) {
    $("lesson-action").innerHTML = (entry.category === "Imported" ? `<a class="button" href="#import/${entry.id}">Edit notes</a>` : "")
      + '<button class="button" type="button" id="download-midi">Download MIDI</button>';
    $("download-midi").addEventListener("click", () => {
      try { HarpMidi.download(entry, engine.state.bpm); }
      catch { $("playback-message").textContent = "Couldn’t download the MIDI file."; }
    });
  }
  else if (index < entry.steps.length - 1) {
    $("lesson-action").innerHTML = '<button class="button" type="button" id="advance">Next step →</button>';
    $("advance").addEventListener("click", () => focusStep(index + 1));
  } else $("lesson-action").innerHTML = `<a class="button primary" href="#review/${entry.id}">Self-check →</a>`;
  if (!view.study) return loadPhrase(-1);
  $("download-midi").textContent = "Download saved MIDI";
  const options = $("phrase").options;
  const first = step.phrases.findIndex(phrase => phrase.events.some(note => note.midi !== null));
  step.phrases.forEach((phrase, i) => {
    if (phrase.events.every(note => note.midi === null)) {
      options[i + 1].disabled = true;
      options[i + 1].textContent += " · Rests";
    }
  });
  const last = history.state;
  const resume = last?.study === entry.id && Number.isInteger(last.index) && last.index >= -1
    && options[last.index + 1] && !options[last.index + 1].disabled;
  $("phrase").value = String(resume ? last.index : first);
  loadPhrase(Number($("phrase").value), false, resume ? last.shift : undefined);
}

function studyPattern(index, requestedShift) {
  const { entry, study } = view;
  const fits = index < 0 ? [] : HarpAudioWorkshop.phraseFits(study, index);
  const shift = fits.find(f => f.shift === requestedShift && f.playable)?.shift ?? study.shift;
  $("study-fits").replaceChildren(...fits.map(f => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "button toggle";
    button.dataset.shift = f.shift;
    button.disabled = !f.playable;
    button.setAttribute("aria-pressed", String(f.shift === shift));
    const label = f.shift === 0 ? (study.passage && f.playable < f.total ? "Original" : "Exact") : (f.best ? "Best fit " : "Saved ") + (f.shift > 0 ? "+" : "") + f.shift;
    button.textContent = label + " · " + f.playable + "/" + f.total + " notes · " + f.bends + (f.bends === 1 ? " bend" : " bends");
    return button;
  }));
  const active = fits.find(f => f.shift === shift);
  view.fitTip = !active ? "Choose a phrase to compare pitches." :
    (active.playable < active.total ? "Missing notes become rests. " : "") +
    (fits.length > 1 ? "Pitch changes apply to this practice only." : "Listen, follow, then try from memory.");
  renderPhraseGuide();
  try { history.replaceState({ study: entry.id, index, shift }, ""); }
  catch { $("phrase-guide-tip").textContent = "Practice works, but this selection may reset on reload."; }
  const pattern = shift === study.shift ? entry : HarpAudioWorkshop.toSong({ ...study, shift });
  const phrases = index < 0 ? pattern.phrases : [pattern.phrases[index]];
  const { holes, bends } = HarpStudySearch.noteInfo(phrases);
  $("lesson-meta").lastElementChild.textContent = (holes.length === 1 ? "Hole " : "Holes ") + holes.sort((a,b) => a-b).join(", ");
  $("lane-hint").textContent = "Tap a note to hear it." + (bends ? " ′ marks a bend." : "");
  $("lesson-goal").textContent = shift === study.shift ? entry.description :
    shift === 0 ? "Practice at source pitch" : "Practice shift · " + (shift > 0 ? "+" : "") + shift + " semitones";
  return pattern;
}

function loadPhrase(index, drill = false, shift) {
  if (view.reviewable) HarpSongRecall.fade(false);
  stopPhrasePlayback();
  cancelTempoSteps();
  if (view.range) engine.setLoop(view.fullLoop);
  view.range = null;
  view.rangeDraft = null;
  const group = view.study ? studyPattern(index, shift) : view.isSong ? view.entry : view.entry.steps[view.step];
  view.drillActive = drill && Boolean(group.drill);
  view.focus?.showStep(group, view.drillActive);
  const phrases = view.drillActive ? [group.drill.phrase] : index < 0 ? group.phrases : [group.phrases[index]];
  view.preview = null;
  view.events = phrases.flatMap((phrase, phraseIndex) => phrase.events.map((note, i) => ({
    ...note, phraseEnd: i === phrase.events.length - 1 && phraseIndex < phrases.length - 1
  })));
  if (view.reviewable) HarpSongRecall.scope(index);
  $("lane").innerHTML = view.events.map((note, i) => {
    const isRest = note.midi === null;
    const label = isRest ? "Rest" : `Hole ${note.hole} ${noteAction(note)}, ${noteName(note.midi)}`;
    const beatLabel = Number(note.beats.toFixed(2));
    const length = beatLabel !== 1 ? `<small class="length" aria-hidden="true">${beatLabel}</small>` : "";
    return `<button class="note-tile ${isRest ? "rest" : note.breath} ${note.phraseEnd ? "break" : ""}" type="button" data-note="${i}" aria-label="${label}, ${beatLabel} ${beatLabel === 1 ? "beat" : "beats"}">
      <b aria-hidden="true">${tab(note)}</b><small aria-hidden="true">${isRest ? "Rest" : noteName(note.midi)}</small>${length}</button>`;
  }).join("");
  view.focus?.drawRhythm(view.events, view.drillActive);
  if (!view.isSong) {
    const drawOption = $("retry-cue").querySelector('option[value="draw"]');
    drawOption.disabled = !view.events.some(note => note.breath === "draw");
    if (drawOption.disabled && $("retry-cue").value === "draw") $("retry-cue").value = "";
    renderStepTip();
  }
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
  if (view.performing && state.finished && !state.playing) HarpSetlist.finished();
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
  const next = counting ? active : index < last ? view.events[index + 1] : state.loop ? view.events[first] : null;
  showNote($("cue"), $("harp"), counting ? null : active);
  if (counting) $("cue").textContent = `${state.countIn} of ${state.countInTotal}`;
  $("cue-label").textContent = counting ? "COUNT-IN" : view.preview ? "NOTE PREVIEW" : "CURRENT NOTE";
  view.focus?.updateBeat(state, index, first, last, view.preview);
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
  engine.load(currentPhraseNotes(), { countInBeats: meter - pickup, trackBeats: Boolean(view.focus) });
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
  if (cue.contains($("range-clear"))) $("range-start").after($("range-clear"));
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

const firstSongPath = [
  {id:"first-sound", label:"Hold 4", step:1, retry:"Hold 4 gently"},
  {id:"same-hole", label:"Switch", step:1, retry:"Try the breath switch"},
  {id:"one-hole-over", label:"Move", step:0, retry:"Warm up on 4 and 5"},
  {id:"first-tune", label:"Tune", step:1, retry:"Practice the middle"}
];

function starterRetry(lesson, score) {
  if (score >= lesson.check.target) return null;
  if (lesson.id === recallLessonId && score === 0) return {step:0, retry:"Try the opening"};
  return firstSongPath.find(item => item.id === lesson.id);
}

function journeySteps(current) {
  const steps = [...firstSongPath, {id:"memory", label:"Recall"}];
  return `<ol class="journey-steps" aria-label="Your first song">${steps.map(({id, label}, index) => {
    const done = id === "memory" ? HarpProgress.songStatus("hot-cross-buns").streak > 0
      : passed(byId(lessons, id));
    return `<li ${current === id ? 'aria-current="step"' : ""}><span>${done ? "✓" : index + 1}</span>${label}</li>`;
  }).join("")}</ol>`;
}

function renderReview(lesson, scheduled, review) {
  const activeCheck = !scheduled && review?.active !== false && lesson === resumeLesson();
  const bpm = review?.bpm ?? (scheduled ? dueReviews(sortedPractice()).find(r => r.lesson === lesson)?.bpm : null)
    ?? (activeCheck ? progress.position?.bpm : null) ?? lesson.bpm;
  const index = Math.max(0, review?.phrase ?? 0);
  const plan = HarpChecks.plan(lesson, bpm, progress.duration, index);
  const partial = !plan.fits || review?.phrase >= 0;
  const guided = activeCheck && !partial && firstSongPath.some(item => item.id === lesson.id);
  const { total, target, instruction } = partial
    ? { total: 1, target: 1, instruction: "Play this phrase once. Only the full check counts toward the lesson." }
    : lesson.check;
  const canSplit = lesson.steps[2].phrases.length > 1;
  const seconds = partial ? plan.shortSeconds : plan.seconds;
  main.innerHTML = heading(scheduled ? "Recall the lesson" : activeCheck ? "How did it go?" : "Lesson preview", lesson.title) + `
    <form class="content-panel review-form" id="review-form">
      ${guided ? journeySteps(lesson.id) : ""}
      <div id="review-fields">
      <h2>${partial ? "Phrase · " + esc(plan.phrase.title) : "Try it from memory"}</h2>
      <p>${bpm} BPM · about ${seconds}s · ${HarpChecks.reviewMinutes(progress.duration)} min review</p>
      <p>${instruction}</p>
      ${partial ? `<button type="button" class="button" id="full-check">Full check · ${plan.seconds}s${plan.fits ? "" : " · switch to " + plan.required + " min"}</button>`
        : canSplit ? '<button type="button" class="button" id="short-check">Check one phrase instead</button>' : ""}
      <fieldset><legend>Clean attempts out of ${total}</legend><div class="score-options">
        ${Array.from({ length: total + 1 }, (_, score) => `<label><input required type="radio" name="score" value="${score}"><span>${score}</span></label>`).join("")}
      </div></fieldset>
      <p>${partial ? "Phrase" : "Session"} target · ${target} out of ${total}</p>
      <label class="form-label" for="practice-note">Practice note <small>(optional)</small></label>
      <textarea maxlength="500" id="practice-note" placeholder="${lesson.id === "first-sound" ? "Which cue helped? Where did you pause?" : "Which transition needs another try?"}"></textarea>
      <div class="form-actions"><button class="button primary" type="submit">Save practice</button><a class="button" href="#lesson/${lesson.id}">Back to lesson</a></div>
      </div>
      <p id="review-message" role="status"></p><div id="review-next" class="form-actions"></div>
    </form>`;
  function changeCheck(phrase) {
    const daily = main.querySelector(".day-controls");
    const note = $("practice-note").value;
    if (phrase < 0 && !plan.fits) saveProgress({ duration: plan.required });
    renderReview(lesson, scheduled, { active: activeCheck, bpm, phrase });
    if (daily) main.prepend(daily);
    $("practice-note").value = note;
    $("review-form").querySelector("input").focus();
  }
  $("full-check")?.addEventListener("click", () => changeCheck(-1));
  $("short-check")?.addEventListener("click", () => changeCheck(0));
  $("review-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const score = Number(new FormData(event.currentTarget).get("score"));
    const next = lessons[lessons.indexOf(lesson) + 1];
    const record = { lesson: lesson.id, date: new Date().toISOString(), score, bpm, note: $("practice-note").value.trim() };
    if (partial) record.phrase = index;
    const stored = saveProgress({ record, activeCheck: activeCheck && !partial });
    if (stored && !partial) HarpOnboarding.record("lesson");
    event.currentTarget.querySelectorAll("input, textarea, button").forEach((control) => { control.disabled = true; });
    $("review-message").textContent = stored
      ? partial ? "Phrase saved. Your lesson stays in place." : (score >= target ? "Saved. You met this session’s target." : "Saved. Try the lesson again when you’re ready.")
      : "Saved for this tab. Export a backup from the practice log before closing.";
    $("review-next").innerHTML = (!partial && activeCheck && score >= target && next && progress.resume === next.id
      ? `<a class="button primary" href="#lesson/${next.id}">Next session →</a>`
      : '<a class="button" href="#practice">Back to saved lesson →</a>')
      + '<a class="button" href="#progress">View log</a>';
    if (guided && stored && (progress.resume === lesson.id || progress.resume === next?.id)) {
      const retry = starterRetry(lesson, score);
      const advance = !retry && progress.resume === next?.id;
      if (advance || (retry && progress.resume === lesson.id)) {
        $("review-fields").hidden = true;
        const current = advance ? (record.wholeRecall ? "memory" : next.id) : lesson.id;
        main.querySelector(".journey-steps").outerHTML = journeySteps(current);
        const outcome = record.wholeRecall ? `Tomorrow · Play the whole tune from memory at ${bpm} BPM.`
          : retry ? "Try a shorter pattern, then check again." : "Target met.";
        $("review-message").textContent = `${score} of ${total} · ${outcome}`;
        const action = retry ? `#retry/${lesson.id}` : `#lesson/${next.id}`;
        $("review-next").innerHTML = `<a class="button primary" href="${action}">${retry ? retry.retry : esc(next.title)} →</a>
          <a class="text-button" href="${retry ? "#practice" : "#progress"}">${retry ? "Back to practice" : "View log"}</a>`;
        $("review-next").firstElementChild.focus();
      }
    }
    renderSidebar(lesson.id);
  });
}

function sortedPractice() {
  return [...progress.records].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
}

const openingDue = () => dueReviews(sortedPractice()).find(({ lesson }) => lesson.id === recallLessonId);
const todayOpening = () => progress.phraseReviews.find(({ day }) => day === localDay());

function renderOpeningReviewCard() {
  const whole = HarpProgress.firstTuneReview();
  const review = whole || openingDue();
  if (whole ? !whole.due : !review || todayOpening()) return;
  const anchor = main.querySelector(".focus-extras") || main.querySelector(".lesson-heading");
  anchor.insertAdjacentHTML("afterend", `
    <section class="content-panel opening-card" aria-labelledby="opening-card-title">
      <div><h2 id="opening-card-title">Review · Hot Cross Buns${whole ? "" : " opening"}</h2><p>${review.bpm} BPM · ${whole ? "Whole song" : "One phrase"} from memory</p></div>
      <a class="button" href="${whole ? "#memory/hot-cross-buns/-1/" + review.bpm : "#recall-opening"}">Start review</a>
    </section>`);
}

function revealOpening(attempt, stored, focus = false) {
  const song = byId(songs, "hot-cross-buns");
  const saved = stored ? "" : " Export a backup from Progress before closing this tab.";
  renderPractice({ ...song, origin: "Opening review", bpm: attempt.bpm, phrases: [song.phrases[0]], refs: [],
    description: `${recallResults[attempt.result]}.${saved} Try again with the tab.` }, true, true);
  if (attempt.result !== "clean") {
    $("lesson-action").insertAdjacentHTML("afterbegin", '<button class="button" data-transition="0">Slide · 5↑ → 4↓</button><button class="button" data-transition="1">Switch · 4↓ → 4↑</button>');
    $("lesson-action").addEventListener("click", event => {
      const start = Number(event.target.dataset.transition);
      if (!Number.isInteger(start)) return;
      applyRange({ start, end: start + 1 });
      engine.setLoop(false);
      void togglePlay();
    });
  }
  if (focus) main.focus({ preventScroll: true });
}

function renderOpeningRecall() {
  const previous = todayOpening();
  if (previous) {
    revealOpening(previous, !HarpProgress.storageError);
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
    const stored = saveProgress({ opening: attempt });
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
  const memory = HarpSongRecall.overview();
  const songTitles = new Map([...songs, ...progress.pieces].map(song => [song.id, song.title]));
  const met = lessons.filter(passed).length;
  main.innerHTML = '<header class="page-intro simple-head"><h1>Progress</h1><a class="button" href="#practice">Resume</a></header>' +
    `<dl class="progress-overview"><div><dt>Lesson targets met</dt><dd>${met}<span> / ${lessons.length}</span></dd></div>
      <div><dt>Reviews due</dt><dd>${reviews.length + memory.count}</dd></div></dl>` + memory.html +
    `${reviews.length ? `<section class="content-panel"><h2>Lessons due</h2><div class="stage-links">${reviews.map(({ lesson }) => `<a href="#recall/${lesson.id}">${lesson.title} →</a>`).join("")}</div></section>` : ""}
    <details class="content-panel log-fold" id="practice-history"><summary>Practice history</summary>
      ${[...progress.songReviews].reverse().map(attempt => `<article class="log-row">
        <strong>${esc(songTitles.get(attempt.song))} · ${byId(progress.pieces, attempt.song)?.passage ? "Saved passage" : attempt.phrase < 0 ? "Whole song" : "Phrase " + (attempt.phrase + 1)}</strong>
        <time>${attempt.day}</time><span>${recallResults[attempt.result]} · ${attempt.bpm} BPM</span></article>`).join("")}
      ${rows.length ? rows.map((entry) => {
        const lesson = byId(lessons, entry.lesson);
        return `<article class="log-row"><strong>${lesson.title}</strong><time datetime="${esc(entry.date)}">${new Date(entry.date).toLocaleDateString()}</time>
          <span class="${entry.score >= lesson.check.target ? "met" : ""}">${entry.phrase === undefined ? entry.score + "/" + lesson.check.total : "Phrase · " + esc(lesson.steps[2].phrases[entry.phrase].title) + " · " + entry.score + "/1"} · ${entry.bpm} BPM</span>
          ${entry.note ? `<p>${esc(entry.note)}</p>` : ""}</article>`;
      }).join("") : progress.songReviews.length ? "" : "<p>Save a self-check or song recall to start your history.</p>"}
    ${progress.phraseReviews.length ? `<h3>Hot Cross Buns · Opening</h3>
      ${[...progress.phraseReviews].reverse().map(({ day, bpm, result }) => `<article class="log-row">
        <strong>${recallResults[result]}</strong><time datetime="${esc(day)}">${new Date(`${day}T12:00:00`).toLocaleDateString()}</time>
        <span>${bpm} BPM</span></article>`).join("")}` : ""}
    </details>
    <details class="content-panel log-fold" id="backup-tools" ${HarpProgress.storageError ? "open" : ""}>
      <summary>Backup &amp; transfer</summary>
      ${progress.pieces.some(piece => piece.passage) ? "<p>Includes saved studies, recording details and notes. Your favorites list and audio stay here. Keep this file private.</p>" : ""}
      <div class="form-actions"><button class="button" id="export" type="button">Export progress</button>
        <button class="button" id="import" type="button">Import progress</button>
        <input id="import-file" type="file" accept=".json,application/json" hidden></div>
      <p id="storage-message" role="status">${HarpProgress.storageError ? "Browser storage is unavailable. Export before closing this tab." : ""}</p>
    </details>`;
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
      $("backup-tools").open = true;
      $("storage-message").textContent = stored ? "Progress imported." : "Imported for this tab. Export before closing.";
    } catch {
      if ($("import-file") === input) $("storage-message").textContent = "Choose a valid Harmonica Studio progress export.";
    }
  });
}

window.addEventListener("hashchange", () => setRoute(true));
document.addEventListener("keydown", (event) => {
  if (view?.guideMode === "echo") {
    if (event.key === "Escape") $("echo-drill").querySelector("[data-echo-back]").click();
    return;
  }
  if (event.key === "Escape" && main.classList.contains("player-only")) {
    $("focus-exit").click();
    return;
  }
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

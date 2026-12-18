"use strict";

(() => {
  const { lessons, stages, songs, listening, noteName } = HarpCourse;
  const plannedLessons = [
    { title: "Sustain a gentle blow and draw", stage: 1, skill: "Posture and steady breath", range: "4", detail: "Practice a relaxed sustained note, then repeat the check on a second day." },
    { title: "Clean switches on holes 1–4", stage: 1, skill: "Low-hole retrieval", range: "1–4", detail: "Work left from the stamped 4 and confirm clean blow → draw → blow patterns." },
    { title: "First tongue-blocked note", stage: 1, skill: "Tongue-block introduction", range: "1–4", detail: "Begin on 4 and compare with the lip-pursed note after the basic single note is reliable." },
    { title: "A steadier first-tune run", stage: 2, skill: "Pulse and two-day retrieval", range: "4–5", detail: "Try a starting count, keep the same tempo through the tune and recall it on a later day." },
    { title: "Switch between tongue block and lip pursing", stage: 3, skill: "Embouchure switching", range: "4–6", detail: "Alternate techniques within one simple phrase." },
    { title: "Hold a controlled vibrato", stage: 3, skill: "Even tone movement", range: "4", detail: "Use a held reference tone to compare a plain note with a measured wavering tone." },
    { title: "Hole 2 and 3 draw bends", stage: 3, skill: "Later draw bends", range: "2–3", detail: "Hear the target and practice a controlled return after clean full-range notes and the first bend." },
    { title: "A shuffle through twelve bars", stage: 4, skill: "Blues groove", range: "4–6", detail: "Carry a shuffle pulse through the chord changes at a steady tempo." },
    { title: "Hear a call, play an answer", stage: 4, skill: "Call and response", range: "4–6", detail: "Listen to a short model, take the next count and play the answering phrase." },
    { title: "Find a familiar melody by ear", stage: 5, skill: "Ear training", detail: "Hum a familiar hook, find its first hole and map one phrase at a time." },
  ];
  const plannedSongs = [
    { title: "Oh! Susanna", family: "Starter", detail: "Follow-on starter candidate for jumps. Check a short F♯ arrangement before adding." },
    { title: "You Are My Sunshine", family: "Starter", detail: "Archived repertoire candidate. Check the source, permissions and F♯ fit for the intended version." },
    { title: "Jān-e Maryam", family: "Persian", detail: "Check the score version, ornaments and F♯ playability before making a short study.", aliases: "Jaan-e Maryam جان مریم" },
    { title: "Morgh-e Sahar", family: "Persian", detail: "Pick the intended version and check which pitches and ornaments the F♯ harp can preserve.", aliases: "مرغ سحر" },
    { title: "A learner-chosen Googoosh melody", family: "Persian", detail: "Select a recognizable phrase, then check its exact pitch fit and an optional adaptation.", aliases: "گوگوش" },
    { title: "Blowin’ in the Wind", family: "Folk rock", detail: "Check the lead melody separately from the original recording’s harmonica part.", aliases: "Blowin in the Wind Bob Dylan" },
    { title: "Knockin’ on Heaven’s Door", family: "Folk rock", detail: "Select the recording and passage, then verify note range and arrangement.", aliases: "Knockin on Heavens Door Bob Dylan" },
    { title: "Roadhouse Blues", family: "Blues rock", detail: "Check position and required techniques before offering a playable excerpt.", aliases: "The Doors" },
    { title: "A learner-chosen 90s or 00s hook", family: "Rock · 90s/00s", detail: "Find a short recognizable passage and classify its exact or transposed fit." }
  ];
  const relatedLessons = {
    "hot-cross-buns": "first-tune", mary: "mary-steady", twinkle: "twinkle-rhythm", ode: "ode-to-joy",
    "amazing-grace": "amazing-grace-phrasing",
    "rock-pulse": "rock-call-response", "twelve-bar-track": "twelve-bar-blues", "sari-gelin-motif": "sari-gelin"
  };
  const studyTypes = {
    "rock-pulse": "Original exercise", "twelve-bar-track": "Original exercise", "sari-gelin-motif": "Opening study",
    "gol-e-gandom": "Opening study"
  };
  const stageName = (id) => stages.find((stage) => stage.id === id)?.title || "";
  const parts = (...values) => values.filter(Boolean).join(" · ");
  const holeLabel = (range) => {
    if (!range) return "";
    return (range.includes("–") ? "Holes " : "Hole ") + range;
  };

  function rangeHoles(range) {
    if (!range) return [];
    const [low, high = low] = range.split("–").map(Number);
    return Array.from({ length: high - low + 1 }, (_, step) => low + step);
  }

  function songEntry(song) {
    const info = HarpStudySearch.songInfo(song);
    const category = song.category === "Imported" ? song.origin : parts(song.category, studyTypes[song.id] || "Complete melody");
    return {
      ...info, meta: parts(category, holeLabel(song.range), info.bends ? "Uses bends" : "No bends", song.bpm + " BPM"),
      refs: song.refs, notes: song.phrases[0].events.filter((note) => note.midi !== null).slice(0, 5),
      links: [["Open tab", "index.html#song/" + song.id],
        ...(relatedLessons[song.id] ? [["Related lesson", "index.html#lesson/" + relatedLessons[song.id]]] : [])]
    };
  }

  const saved = { title: "My studies", kind: "song", status: "ready", items: [] };
  const archived = { title: "Archived studies", kind: "song", status: "archived", items: [] };
  const groups = [
    saved, archived,
    {
      title: "Lessons", kind: "lesson", status: "ready",
      items: lessons.map((lesson, i) => ({
        title: lesson.title, meta: parts("Session " + (i + 1), stageName(lesson.stage), holeLabel(lesson.range), lesson.bpm + " BPM"),
        detail: lesson.goal, target: lesson.check.target + "/" + lesson.check.total + " self-check target",
        links: [["Open lesson", "index.html#lesson/" + lesson.id],
          ...(lesson.id === "repertoire-review" ? [["My set", "index.html#sets"]] : [])], refs: lesson.refs,
        hints: parts(lesson.skill, lesson.check.instruction),
        ...HarpStudySearch.noteInfo(lesson.steps.flatMap((step) => step.phrases))
      }))
    },
    {
      title: "Songs", kind: "song", status: "ready",
      items: songs.map(songEntry)
    },
    {
      title: "Listening and score references", kind: "song", status: "reference",
      items: listening.map((entry) => ({
        title: entry.title, meta: parts(entry.category, "Reference"), detail: entry.detail,
        links: [["Open reference", entry.href]]
      }))
    },
    {
      title: "Lesson candidates", kind: "lesson", status: "candidate",
      items: plannedLessons.map((entry) => ({
        title: entry.title, meta: parts(stageName(entry.stage), entry.skill, holeLabel(entry.range)), detail: entry.detail, holes: rangeHoles(entry.range)
      }))
    },
    {
      title: "Song candidates", kind: "song", status: "candidate",
      items: plannedSongs.map((entry) => ({
        title: entry.title, meta: entry.family, detail: entry.detail, hints: entry.aliases
      }))
    }
  ];
  const escape = (text) => String(text).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
  function link(text, href, label = text) {
    const online = /^https?:/.test(href);
    const target = online ? ' target="_blank" rel="noopener noreferrer"' : "";
    const suffix = online ? '<span class="online-label">Online ↗</span>' : "→";
    return `<a href="${escape(href)}" aria-label="${escape(label)}${online ? " · Online" : ""}"${target}>${escape(text)} ${suffix}</a>`;
  }

  function itemMarkup(item) {
    const preview = item.notes?.map((note) => {
      const direction = note.breath === "blow" ? "↑" : "↓";
      const bend = "′".repeat(note.bend || 0);
      return `<span class="${note.breath}" role="img" aria-label="Hole ${note.hole} ${note.breath}${bend ? " bend" : ""}, ${noteName(note.midi)}">${note.hole}${direction}${bend}<small>${noteName(note.midi)}</small></span>`;
    }).join("");
    return `<article class="content-panel library-item">
      <div class="library-meta">${escape(item.meta)}</div><h3>${escape(item.title)}</h3>
      ${item.refs?.length ? "" : `<p>${escape(item.detail)}${item.target ? " · " + escape(item.target) : ""}</p>`}
      ${preview ? `<div class="library-tab" role="group" aria-label="Opening notes">${preview}</div>` : ""}
      ${item.links?.length ? `<div class="library-links">${item.links.map(([text, href]) => link(text, href, text + " · " + item.title)).join("")}</div>` : ""}
      ${item.refs?.length ? `<details><summary>Details &amp; sources</summary><p>${escape(item.detail)}${item.target ? " · " + escape(item.target) : ""}</p><ul>${item.refs.map((ref) => `<li>${link(ref.title, ref.href)}</li>`).join("")}</ul></details>` : ""}
    </article>`;
  }

  const form = document.getElementById("library-filters");
  const search = document.getElementById("library-search");
  const kind = document.getElementById("library-kind");
  const status = document.getElementById("library-status");
  const bends = document.getElementById("library-bends");
  const count = document.getElementById("library-count");
  const results = document.getElementById("library-results");

  function render() {
    const matchesSearch = HarpStudySearch.matcher(search.value, bends.value);
    let matches = 0;
    results.innerHTML = groups.map((group) => {
      if (kind.value !== "all" && group.kind !== kind.value) return "";
      if (status.value === "all" ? group === archived : group.status !== status.value) return "";
      const items = group.items.filter(matchesSearch);
      if (!items.length) return "";
      matches += items.length;
      const title = group.title + " (" + items.length + ")";
      const grid = `<div class="library-grid">${items.map(itemMarkup).join("")}</div>`;
      if (group.status === "reference" || group.status === "candidate") {
        const open = search.value.trim() || status.value !== "all";
        return `<details class="library-group content-panel" ${open ? "open" : ""}><summary>${title}</summary>${grid}</details>`;
      }
      return `<section class="library-group"><h2>${title}</h2>${grid}</section>`;
    }).join("") || '<p class="content-panel">No library entries match these filters.</p>';
    count.textContent = (matches === 1 ? "1 entry" : matches + " entries") +
      (HarpProgress.storageError ? " · Could not read saved studies on this device." : "");
  }

  function refreshStudies() {
    HarpProgress.refresh();
    const { progress } = HarpProgress;
    const archiveIds = new Set(progress.archived);
    saved.items = [];
    archived.items = [];
    for (const clip of progress.pieces) {
      const group = archiveIds.has(clip.id) ? archived : saved;
      group.items.push(songEntry(HarpAudioWorkshop.toSong(clip)));
    }
    render();
  }

  form.addEventListener("submit", (event) => event.preventDefault());
  form.addEventListener("reset", () => requestAnimationFrame(render));
  search.addEventListener("input", render);
  kind.addEventListener("change", render);
  status.addEventListener("change", render);
  bends.addEventListener("change", render);
  window.addEventListener("pageshow", (event) => { if (event.persisted) refreshStudies(); });
  window.addEventListener("storage", refreshStudies);
  refreshStudies();
})();

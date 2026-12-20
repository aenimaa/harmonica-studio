"use strict";

const HarpSongRecall = (() => {
  const part = (index, song) => song?.isPassage ? "Saved passage" : index < 0 ? "Whole song" : "Phrase " + (index + 1);
  const scopeFor = index => view.entry.phrases.length === 1 ? -1 : index;
  const playable = (song, i) => i === -1 || song.phrases[i]?.events.some(note => note.midi !== null);
  const status = (index = view.recallPart) => HarpProgress.songStatus(view.entry.id, index);
  const when = next => next.toLocaleDateString(undefined, {month:"short",day:"numeric"});
  const link = (song, index) => "#memory/" + song.id + "/" + index;

  function mount() {
    const guide = $("phrase-guide");
    guide.insertAdjacentHTML("beforeend", '<div id="song-attempt" hidden></div><div id="song-feedback" role="status" hidden></div>');
    $("phrase-guide-actions").querySelector('[data-guide="memory"]').insertAdjacentHTML("beforebegin",
      '<button class="button toggle" id="fade-cues" aria-pressed="false" title="Show the first note of each phrase and the rhythm">Fewer cues</button>');
    $("fade-cues").onclick = () => fade(!main.classList.contains("less-help"));
    $("phrase-guide-reveal").textContent = "Reveal without scoring";
    $("song-feedback").onclick = e => {
      if (!e.target.closest("[data-retry-song]")) return;
      select(Number(e.target.closest("[data-retry-song]").dataset.retrySong));
      $("play").focus();
    };
  }

  function fade(hidden) {
    main.classList.toggle("less-help", hidden);
    $("fade-cues").setAttribute("aria-pressed", String(hidden));
    $("fade-cues").textContent = hidden ? "Full tab" : "Fewer cues";
    let first = true;
    for (const tile of $("lane").children) {
      const note = view.events[Number(tile.dataset.note)];
      if (!note) continue;
      const masked = hidden && !first && note.midi !== null;
      if (masked) {
        tile.dataset.label = tile.getAttribute("aria-label");
        tile.setAttribute("aria-label", "Hidden note, " + Number(note.beats.toFixed(2)) + " beats");
      } else if (tile.dataset.label) {
        tile.setAttribute("aria-label", tile.dataset.label);
        delete tile.dataset.label;
      }
      if (note.midi !== null) first = false;
      if (note.phraseEnd) first = true;
    }
  }

  function select(index) {
    $("phrase").value = String(index);
    loadPhrase(index);
  }

  function start(index, tempo) {
    const target = Number.isInteger(index) && playable(view.entry, index) ? index : -1;
    select(target);
    const latest = status().latest;
    if (Number.isInteger(tempo) && tempo >= 20 && tempo <= 240) engine.setTempo(tempo);
    else if (latest) engine.setTempo(latest.bpm);
    choosePhraseGuide($('phrase-guide-actions').querySelector('[data-guide="memory"]'));
  }

  function scope(index) {
    view.recallPart = scopeFor(index);
    const feedback = $("song-feedback");
    const {latest, next, label} = status();
    feedback.hidden = !latest;
    if (!latest) return;
    feedback.textContent = label + " · " + latest.bpm + " BPM · " + (label === "Due" ? "Review now" : "Next " + when(next));
    if (latest.trouble >= 0 && playable(view.entry, latest.trouble)) {
      const retry = document.createElement("button");
      retry.className = "text-button";
      retry.dataset.retrySong = latest.trouble;
      retry.textContent = "Retry phrase " + (latest.trouble + 1);
      feedback.append(retry);
    }
  }

  function show(hidden) {
    const box = $("song-attempt");
    const feedback = $("song-feedback");
    const reveal = $("phrase-guide-reveal");
    box.hidden = !hidden;
    if (!hidden) {
      box.replaceChildren();
      feedback.hidden = !status().latest;
      return;
    }
    feedback.hidden = true;
    const phrase = view.recallPart;
    const {latest} = status();
    const recorded = latest?.day === localDay();
    const song = view.entry;
    const bpm = engine.state.bpm;
    const phrases = song.phrases.map((_, i) => playable(song, i) ?
      '<option value="' + i + '">' + part(i) + '</option>' : "").join("");
    reveal.before(box);
    reveal.textContent = recorded ? "Reveal the tab" : "Reveal without scoring";
    box.innerHTML = `<strong>${part(phrase, song)} · ${bpm} BPM</strong>
      ${recorded ? '<p>Today · ' + recallResults[latest.result] + '</p>' :
        `<form><fieldset><legend>How was your first try?</legend>
          <label><input type="radio" name="result" value="clean" required> Played from memory</label>
          <label><input type="radio" name="result" value="cues"> Needed a cue</label>
          ${phrase === -1 && song.phrases.length > 1 ? '<label hidden>Retry <select name="trouble"><option value="-1">Whole song</option>' + phrases + '</select></label>' : ""}
        </fieldset><button class="button primary">Save &amp; reveal</button></form>`}`;
    if (recorded) return;
    const form = box.querySelector("form");
    form.onchange = () => {
      if (form.elements.trouble) form.elements.trouble.parentElement.hidden = form.elements.result.value !== "cues";
    };
    form.onsubmit = event => {
      event.preventDefault();
      const result = form.elements.result.value;
      const trouble = result === "cues" ? Number(form.elements.trouble?.value ?? phrase) : -1;
      const now = new Date();
      const ok = saveProgress({ songReview: {song:song.id, phrase, day:localDay(now), date:now.toISOString(), bpm, result, trouble} });
      choosePhraseGuide(reveal);
      scope(phrase);
      if (!ok) feedback.append(" · Save a backup before closing.");
    };
  }

  function overview() {
    const rows = new Map();
    const active = new Map(library().filter(song => !progress.archived.includes(song.id)).map(song => [song.id, song]));
    for (const attempt of progress.songReviews) {
      const song = active.get(attempt.song);
      if (song && playable(song, attempt.phrase)) rows.set(song.id + "/" + attempt.phrase, {song, phrase:attempt.phrase});
    }
    const first = HarpProgress.firstTuneReview();
    if (first?.pending) rows.delete("hot-cross-buns/-1");
    const items = [...rows.values()].map(({song, phrase}) => ({song, phrase, ...HarpProgress.songStatus(song.id, phrase)}));
    if (first?.pending) items.push({song:active.get("hot-cross-buns"), phrase:-1, ...first,
      label:first.due ? "Due" : "First recall", latest:{bpm:first.bpm}});
    items.sort((a,b) => a.next - b.next);
    const count = items.filter(item => item.due).length;
    const links = items.map(({song, phrase, label, streak, latest, next, due, pending}) =>
      `<a href="${link(song, phrase)}${pending ? "/" + latest.bpm : ""}"><span><strong>${esc(song.title)}</strong><small>${part(phrase, song)} · ${latest.bpm} BPM${latest.trouble >= 0 && playable(song,latest.trouble) ? " · Retry " + part(latest.trouble).toLowerCase() : ""}</small></span>
        <span class="${due ? 'due' : streak >= 2 ? 'met' : ''}">${label}<small>${due ? 'Recall →' : when(next)}</small></span></a>`);
    const html = links.length ? `<section class="content-panel memory-list"><h2>Song memory</h2>
      ${links.slice(0,3).join("")}
      ${links.length > 3 ? `<details><summary>Show ${links.length - 3} more</summary>${links.slice(3).join("")}</details>` : ""}
      </section>` : "";
    return {html,count};
  }
  return {mount, show, scope, fade, start, overview, link};
})();

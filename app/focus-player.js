"use strict";

// Lessons and songs reuse the same controls and their listeners.
const HarpFocusPlayer = (() => {
  const icons = {
    hear: "M3 15v-3a9 9 0 0 1 18 0v3 M3 14a2 2 0 0 1 2-2h2v8H5a2 2 0 0 1-2-2z M21 14a2 2 0 0 0-2-2h-2v8h2a2 2 0 0 0 2-2z",
    try: "M3 12h3l3-8 5 16 3-8h4",
    memory: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12 M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M3 3l18 18",
    ear: "M4 10a8 8 0 0 1 16 0c0 5-5 5-5 8a4 4 0 0 1-8 0 M8 10a4 4 0 0 1 8 0c0 3-4 3-4 5"
  };
  function group(className, ...children) {
    const node = document.createElement("div");
    node.className = className;
    node.append(...children);
    return node;
  }

  function mount(main, song = false) {
    main.classList.add("focus-session");
    const id = name => document.getElementById(name);
    const heading = main.querySelector(".lesson-heading");
    const context = heading.querySelector(".lesson-context");
    if (context && !song) {
      context.querySelector("span").textContent = "Preview";
      context.querySelector("a").textContent = "Back to practice";
      heading.before(context);
    }
    if (song) {
      heading.classList.add("song-heading");
      heading.before(context);
      heading.prepend(id("lesson-title"));
      id("tip").hidden = true;
    } else {
      const mobile = main.querySelector(".mobile-sessions");
      const selector = id("mobile-session");
      selector.setAttribute("aria-label", "Switch session");
      mobile.replaceChildren(selector);
      heading.prepend(group("focus-title", id("lesson-title"), mobile));
    }
    id("lesson-goal").classList.add("sr-only");
    id("prompt").append(id("foundation-toggle"));

    const player = id("practice-player");
    const tools = id("practice-tools");
    const lane = id("lane");
    const bench = id("practice-bench");
    const guide = id("phrase-guide");
    tools.querySelector(".practice-tools-row").prepend(main.querySelector(".toggles"));
    // Keep an uncluttered holes-only view one action away, without adding
    // another permanent control to the transport or changing stored settings.
    const enter = document.createElement("button");
    enter.id = "focus-enter";
    enter.className = "button";
    enter.textContent = "Focus mode";
    enter.type = "button";
    const exit = enter.cloneNode();
    exit.id = "focus-exit";
    exit.textContent = "Exit focus";
    exit.hidden = true;
    tools.querySelector(".practice-tools-row").append(enter);
    heading.append(exit);
    function setFocus(on) {
      main.classList.toggle("player-only", on);
      tools.open = false;
      exit.hidden = !on;
      window.scrollTo(0,0);
      const returnTo = id("practice-player").hidden ? id("phrase-guide-reveal") : id("play");
      (on ? exit : returnTo).focus({preventScroll:true});
    }
    enter.onclick = () => setFocus(true);
    exit.onclick = () => setFocus(false);
    const phraseControl = id("phrase-control");
    const phraseProgress = document.createElement("span");
    phraseProgress.className = "phrase-position";
    phraseProgress.setAttribute("aria-hidden", "true");
    phraseControl.append(phraseProgress);
    player.append(phraseControl);
    id("lane-title").classList.add("sr-only");
    id("lane-hint").classList.add("sr-only");
    id("tempo").setAttribute("aria-label", "Tempo");
    id("restart").textContent = "↺";
    player.querySelector(".player-heading").classList.add("sr-only");
    player.prepend(lane);
    for (const button of guide.querySelectorAll("#phrase-guide-actions button")) {
      button.insertAdjacentHTML("afterbegin", `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[button.dataset.guide]}"/></svg>`);
    }
    const extras = group("focus-extras", id("tip"), tools, id("lesson-action"));
    const deck = group("focus-deck", bench, group("focus-controls", player, guide));
    id("prompt").after(deck, extras);
    const references = id("reference-panel");
    const links = group("lesson-links");
    references.before(links);
    links.append(references, id("onboarding-launcher"));

    function showStep(step, drilling) {
      const button = id("foundation-toggle");
      button.hidden = !step.drill;
      button.setAttribute("aria-pressed", String(drilling));
      button.title = drilling ? "Return to the lesson pattern" : step.drill?.title || "";
      button.textContent = drilling ? "Back to pattern" : "Play drill";
      button.setAttribute("aria-label", drilling ? button.title : "Play drill · " + button.title);
      id("step-cue").textContent = drilling ? step.drill.cue : step.cue;
      lane.scrollLeft = 0;
    }

    // Give each held count a separate tick. Two attacks per beat share a
    // beat number, but the engine's note index lights each attack independently.
    let starts = [];
    let segments = [];
    function drawRhythm(events, drilling) {
      starts = [];
      segments = [];
      let phrase = Math.max(0, Number(id("phrase").value));
      let start = 0;
      for (const tile of lane.children) {
        const index = Number(tile.dataset.note);
        const { beats, midi, phraseEnd } = events[index];
        starts.push(start);
        segments.push(phrase);
        if (phraseEnd) phrase++;
        tile.style.setProperty("--duration", beats);
        tile.classList.toggle("half-beat", beats === 0.5);
        if (tile.querySelector("b").textContent.length > 2) tile.classList.add("wide-tab");
        if (midi === null) tile.querySelector("b").textContent = "Rest";
        const counts = group("beat-marks");
        counts.setAttribute("aria-hidden", "true");
        // A MIDI rest can span minutes. Bound the number of visible ticks.
        for (let i = 0; i < Math.min(8, beats); i++) {
          const tick = document.createElement("span");
          if (drilling) {
            tick.dataset.drillBeat = start + i;
            tick.textContent = i + 1;
          }
          counts.append(tick);
        }
        tile.append(counts);
        start += beats;
      }
      starts.push(start);
    }

    function updateBeat(state, index, first, last, preview) {
      const playingNote = state.countIn === null && !preview;
      const duration = starts[last + 1] - starts[first];
      const elapsed = state.beat ?? 0;
      if (playingNote) id("cue-label").textContent = state.finished ? "Complete"
        : `Beat ${elapsed + 1} of ${Math.ceil(duration)}`;
      const tile = lane.children[index];
      if (!phraseControl.hidden) {
        const label = `Phrase ${segments[index] + 1} / ${id("phrase").options.length - 1}`;
        if (phraseProgress.textContent !== label) phraseProgress.textContent = label;
      }
      const tickIndex = Math.max(0, Math.floor(elapsed + starts[first] - starts[index]));
      const active = playingNote && !state.finished ? tile.querySelector(".beat-marks").children[Math.min(tickIndex, 7)] : null;
      const old = lane.querySelector(".beat-marks [aria-current]");
      if (old !== active) {
        old?.removeAttribute("aria-current");
        active?.setAttribute("aria-current", "step");
      }
      if (!preview) {
        const bounds = tile.getBoundingClientRect();
        const track = lane.getBoundingClientRect();
        if (bounds.left < track.left + 4) lane.scrollLeft -= track.left + 4 - bounds.left;
        if (bounds.right > track.right - 4) lane.scrollLeft += bounds.right - track.right + 4;
      }
    }

    function hideNotes(hidden) {
      main.classList.toggle("no-tab", hidden);
      extras.hidden = hidden;
      for (const name of ["listening-drill", "move-example"]) id(name).inert = hidden;
    }
    return { showStep, drawRhythm, updateBeat, hideNotes };
  }

  return { mount };
})();

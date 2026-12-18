"use strict";

const HarpEarDrill = (() => {
  let onPlayback = () => {};
  const player = new HarmonicaPlayback({ onChange: (state) => onPlayback(state) });
  const symbol = ({ breath }) => breath === "blow" ? "↑" : "↓";
  const label = ({ hole, breath }) => `Hole ${hole} ${breath}`;

  function render(container, notes, bpm) {
    const choices = [...new Set(notes.map(({ hole }) => hole))].sort((a, b) => a - b)
      .flatMap((hole) => ["blow", "draw"].map((breath) => ({ hole, breath })));
    let answer = [];
    let wasRevealed = false;
    let generation = 0;
    let active = true;

    container.innerHTML = `
      <p>Listen to three notes, then tap a hole and breath direction for each one.</p>
      <button class="button primary" type="button" data-ear-play>Play three notes</button>
      <p class="message" role="status" data-ear-audio></p>
      <p class="ear-caption">Your notes</p>
      <ol class="ear-slots" aria-label="Your three choices">${notes.map(() => "<li></li>").join("")}</ol>
      <div class="ear-choices" role="group" aria-label="Choose a hole and breath direction" data-ear-choices>
        ${choices.map((note, i) => `<button class="button ${note.breath}" type="button" data-ear-choice="${i}" aria-label="${label(note)}">
          <strong>${note.hole}${symbol(note)}</strong><span>${note.breath === "blow" ? "Blow" : "Draw"}</span></button>`).join("")}
      </div>
      <div class="form-actions" data-ear-actions>
        <button class="button" type="button" data-ear-undo>Undo</button>
        <button class="button primary" type="button" data-ear-check>Check &amp; reveal</button>
        <button class="text-button" type="button" data-ear-reveal>Show answer</button>
      </div>
      <div data-ear-result hidden>
        <p data-ear-score role="status"></p>
        <p class="ear-caption">Correct tab</p>
        <ol class="ear-slots" aria-label="Correct notes" data-ear-solution></ol>
        <button class="button" type="button" data-ear-retry>Try again</button>
      </div>`;

    const find = (name) => container.querySelector(`[data-ear-${name}]`);
    const play = find("play");
    const buttons = [...container.querySelectorAll("[data-ear-choice]")];
    const slots = [...container.querySelectorAll('.ear-slots[aria-label="Your three choices"] li')];
    const matches = (guess, note) => guess?.hole === note.hole && guess.breath === note.breath;

    function update() {
      const full = answer.length === notes.length;
      slots.forEach((slot, i) => {
        const note = answer[i];
        slot.className = note?.breath || "";
        slot.textContent = note ? `${note.hole}${symbol(note)}` : "–";
        slot.setAttribute("aria-label", `Note ${i + 1}, ${note ? label(note) : "empty"}`);
      });
      buttons.forEach((button) => { button.disabled = full || wasRevealed; });
      find("undo").disabled = !answer.length || wasRevealed;
      find("check").disabled = !full || wasRevealed;
      find("actions").hidden = wasRevealed;
      find("choices").hidden = wasRevealed;
      find("result").hidden = !wasRevealed;
    }

    function reveal(scored) {
      wasRevealed = true;
      update();
      const correct = notes.filter((note, i) => matches(answer[i], note)).length;
      if (scored) {
        slots.forEach((slot, i) => {
          const right = matches(answer[i], notes[i]);
          slot.dataset.match = right ? "yes" : "no";
          slot.setAttribute("aria-label", `${slot.getAttribute("aria-label")}, ${right ? "correct" : "try again"}`);
          const marker = document.createElement("small");
          marker.setAttribute("aria-hidden", "true");
          marker.textContent = right ? "✓" : "×";
          slot.append(marker);
        });
      }
      find("score").textContent = scored
        ? (correct === notes.length ? "Correct. All three notes match." : `${correct} of ${notes.length} match. Compare your choices with the answer.`)
        : "Here are the three notes.";
      find("solution").innerHTML = notes.map((note) => `<li class="${note.breath}" aria-label="${label(note)}">${note.hole}${symbol(note)}</li>`).join("");
      find("retry").focus();
    }

    onPlayback = ({ finished }) => { if (finished) find("audio").textContent = "Playback finished."; };
    play.addEventListener("click", async () => {
      const request = ++generation;
      player.load(notes);
      find("audio").textContent = "Playing three notes…";
      play.textContent = "Replay notes";
      const started = await player.play({ requireAudio: true }).catch(() => false);
      if (active && request === generation && !started) {
        find("audio").textContent = "Audio is unavailable. You can show the answer.";
      }
    });
    player.setTempo(bpm);
    buttons.forEach((button, i) => button.addEventListener("click", () => {
      if (answer.length >= notes.length || wasRevealed) return;
      answer.push(choices[i]);
      update();
      if (answer.length === notes.length) find("check").focus();
    }));
    find("undo").addEventListener("click", () => {
      answer.pop();
      update();
      if (find("undo").disabled) buttons[0].focus();
    });
    find("check").addEventListener("click", () => reveal(true));
    find("reveal").addEventListener("click", () => reveal(false));
    find("retry").addEventListener("click", () => {
      answer = [];
      wasRevealed = false;
      slots.forEach((slot) => { delete slot.dataset.match; });
      find("solution").replaceChildren();
      update();
      play.focus();
    });
    update();
    play.focus();

    return () => {
      active = false;
      onPlayback = () => {};
      player.stop();
      container.replaceChildren();
    };
  }

  // The call and silent answer share the playback clock. A held last note
  // occupies two beats in both halves, with no second attack or timer drift.
  function echo(container, bpm, leave) {
    const {blow, draw} = HarpCourse;
    const out = hole => ({hole, breath:"blow", midi:blow[hole - 1], beats:1});
    const into = hole => ({hole, breath:"draw", midi:draw[hole - 1], beats:1});
    const choices = [out(4), into(4), out(5), into(5)];
    const levels = [
      [out(4), into(4)],
      [out(4), into(4), out(5)],
      [out(5), into(4), {...out(4), beats:2}]
    ];
    let level = 0;
    let notes, answer, slots, beats;
    let generation = 0;
    const get = name => container.querySelector(`[data-echo-${name}]`);
    const caption = note => note.hole + symbol(note);
    const setPhase = (phase, message) => {
      container.dataset.phase = phase;
      get("status").textContent = message;
      update();
    };
    function update() {
      const locked = ["listen", "revealed"].includes(container.dataset.phase);
      const full = answer.length === notes.length;
      for (const button of get("choices").children) button.disabled = locked || full;
      get("undo").disabled = locked || !answer.length;
      get("check").disabled = locked || !full;
      get("reveal").disabled = locked;
      slots.forEach((slot, i) => {
        const note = answer[i];
        slot.textContent = note ? caption(note) : "?";
        slot.className = note?.breath || "";
        slot.setAttribute("aria-label", `Note ${i+1}, ${note ? label(note) : "empty"}`);
      });
    }
    function pulse(index = -1, beat = -1) {
      slots.forEach((slot, i) => slot.classList.toggle("pulse", i === index));
      Array.from(get("beats").children).forEach((tick, i) => tick.classList.toggle("pulse", i === beat));
    }
    function stop() {
      generation++;
      player.stop();
      pulse();
    }
    onPlayback = state => {
      if (state.finished && get("status")) {
        pulse();
        setPhase("ready", "Tap your answer or reveal the tab.");
      } else if (state.playing) {
        if (state.index >= notes.length && container.dataset.phase === "listen") {
          setPhase("answer", "Your turn");
        }
        pulse(state.index % notes.length, state.beat % beats);
      }
    };
    function reveal(scored) {
      stop();
      setPhase("revealed", "");
      get("actions").hidden = get("choices").hidden = get("play").hidden = true;
      get("result").hidden = false;
      const solution = get("solution");
      let correct = 0;
      notes.forEach((note, i) => {
        if (scored) {
          const right = caption(answer[i]) === caption(note);
          if (right) correct++;
          slots[i].dataset.match = right ? "yes" : "no";
          slots[i].textContent += right ? " ✓" : " ×";
          slots[i].setAttribute("aria-label", label(answer[i]) + (right ? ", correct" : ", try again"));
        }
        const li = document.createElement("li");
        li.className = note.breath;
        li.textContent = caption(note);
        li.setAttribute("aria-label", label(note) + ", " + note.beats + (note.beats > 1 ? " beats" : " beat"));
        if (note.beats > 1) {
          const duration = document.createElement("small");
          duration.textContent = note.beats + " beats";
          li.append(duration);
        }
        solution.append(li);
      });
      get("slots").hidden = !scored;
      const missed = scored && notes.find((note, i) => caption(note) !== caption(answer[i]));
      get("score").textContent = scored
        ? `${correct} of ${notes.length} · ${missed ? "Try " + label(missed).toLowerCase() : "All correct"}`
        : "Compare with your playing";
      get(correct === notes.length || !scored ? "next" : "retry").focus({preventScroll:true});
    }
    function round() {
      generation++;
      player.stop();
      answer = [];
      notes = levels[level];
      beats = notes.reduce((sum, n) => sum + n.beats, 0);
      container.innerHTML = `
        <div class="echo-heading">Round ${level + 1} of ${levels.length} · ${bpm} BPM</div>
        <p data-echo-status role="status"></p>
        <div data-echo-beats aria-label="${beats} beats">${"<i></i>".repeat(beats)}</div>
        <button type="button" class="button primary" data-echo-play>▶ Play call</button>
        <ol class="ear-slots" data-echo-slots aria-label="Your notes">${'<li data-echo-slot></li>'.repeat(notes.length)}</ol>
        <div class="ear-choices" data-echo-choices>${choices.map((n,i) =>
          `<button class="button ${n.breath}" data-echo-choice="${i}" aria-label="${label(n)}"><strong>${caption(n)}</strong>${n.breath === "blow" ? "Blow" : "Draw"}</button>`
        ).join("")}</div>
        <div data-echo-actions class="form-actions">
          <button class="text-button" data-echo-undo>Undo</button>
          <button class="button primary" data-echo-check>Check</button>
          <button class="text-button" data-echo-reveal>Reveal tab</button>
        </div>
        <div data-echo-result hidden>
          <strong role="status" data-echo-score></strong>
          <div class="echo-heading">Correct tab</div>
          <ol class="ear-slots" data-echo-solution aria-label="Correct tab"></ol>
          <div class="form-actions">
            <button class="button" data-echo-retry>Try again</button>
            <button class="button primary" data-echo-next>${level === levels.length - 1 ? "Start over" : "Next round →"}</button>
          </div>
        </div>
        <button class="text-button" data-echo-back>← Back to lesson</button>`;
      slots = [...container.querySelectorAll("[data-echo-slot]")];
      get("play").onclick = async () => {
        const request = ++generation;
        player.load([...notes, ...notes.map(n => ({midi:null, beats:n.beats}))], {trackBeats:true});
        setPhase("listen", "Listen");
        get("play").textContent = "↻ Replay";
        const started = await player.play({requireAudio:true}).catch(() => false);
        if (!started && request === generation) {
          pulse();
          setPhase("ready", "Audio unavailable. Reveal the tab to practice.");
        }
      };
      get("choices").onclick = event => {
        const button = event.target.closest("[data-echo-choice]");
        if (!button || button.disabled) return;
        answer.push(choices[Number(button.dataset.echoChoice)]);
        update();
        if (answer.length === notes.length) get("check").focus({preventScroll:true});
      };
      get("undo").onclick = () => {
        answer.pop();
        update();
        if (!answer.length) get("choice").focus({preventScroll:true});
      };
      get("check").onclick = () => reveal(true);
      get("reveal").onclick = () => reveal(false);
      get("retry").onclick = round;
      get("next").onclick = () => {
        level = (level + 1) % levels.length;
        round();
      };
      get("back").onclick = leave;
      setPhase("idle", "Listen, then play it back or tap the holes.");
      get("play").focus({preventScroll:true});
      container.closest(".focus-deck").scrollIntoView({block:"nearest"});
    }
    function pauseWhenHidden() {
      if (document.hidden && ["listen", "answer"].includes(container.dataset.phase)) {
        stop();
        setPhase("ready", "Replay when you’re ready.");
      }
    }
    player.setTempo(bpm);
    round();
    document.addEventListener("visibilitychange", pauseWhenHidden);
    return () => {
      document.removeEventListener("visibilitychange", pauseWhenHidden);
      onPlayback = () => {};
      stop();
      container.replaceChildren();
    };
  }

  return { render, echo };
})();

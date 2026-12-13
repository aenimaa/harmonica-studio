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

  return { render };
})();

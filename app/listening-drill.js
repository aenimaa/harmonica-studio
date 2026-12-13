"use strict";

const HarpListeningDrill = (() => {
  const duration = 0.72;
  const exampleLabels = ["A", "B"];
  const clean = [4];
  const adjacent = [3, 4];
  const mounts = new WeakMap();
  let audio;

  function startSample(context, midis, onEnded) {
    const level = 0.16 / Math.sqrt(midis.length);
    const start = context.currentTime + 0.015;
    const end = start + duration;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(level, start + 0.02);
    envelope.gain.setValueAtTime(level, end - 0.08);
    envelope.gain.linearRampToValueAtTime(0, end);
    envelope.connect(context.destination);

    const voices = midis.map((midi) => {
      const tone = context.createOscillator();
      tone.type = "triangle";
      tone.frequency.value = 440 * 2 ** ((midi - 69) / 12);
      tone.connect(envelope);
      return tone;
    });
    const disconnect = () => {
      voices.forEach((tone) => tone.disconnect());
      envelope.disconnect();
    };
    voices[0].onended = () => {
      disconnect();
      onEnded();
    };
    for (const tone of voices) {
      tone.start(start);
      tone.stop(end);
    }
    return () => {
      voices[0].onended = null;
      voices.forEach((tone) => tone.stop());
      disconnect();
    };
  }

  function render(element, { onPlayback = () => {} } = {}) {
    mounts.get(element)?.();
    const examples = Math.random() < 0.5 ? [clean, adjacent] : [adjacent, clean];
    const { blow, noteName } = HarpCourse;
    const cleanIndex = examples.indexOf(clean);
    const cleanLabel = exampleLabels[cleanIndex];
    const adjacentLabel = exampleLabels[1 - cleanIndex];

    element.innerHTML = `<details class="listening-drill">
      <summary>Hear one note vs. two</summary>
      <div class="listening-drill-body">
        <p>Listen to A and B. Which one is hole 4 by itself?</p>
        <div class="listening-drill-actions">
          <button type="button" class="button" data-listen="0">Hear A</button>
          <button type="button" class="button" data-listen="1">Hear B</button>
        </div>
        <p class="listening-drill-status" role="status" data-listening-status></p>
        <div class="listening-drill-actions">
          <button type="button" class="button" data-pick="0">A is one note</button>
          <button type="button" class="button" data-pick="1">B is one note</button>
          <button type="button" class="text-button" data-show-diagrams>Show diagrams</button>
        </div>
        <p class="listening-drill-status" role="status" data-pick-status></p>
        <div class="listening-drill-result" data-listening-result hidden>
          <div class="listening-drill-examples">${examples.map((holes, index) => `<figure>
            <figcaption><strong>${exampleLabels[index]} · ${holes.length === 1 ? "Hole 4 only" : "Holes 3 and 4"}</strong>
              <span>${holes.map((hole) => noteName(blow[hole - 1])).join(" + ")}</span></figcaption>
            <div class="listening-drill-holes" aria-hidden="true">${[2, 3, 4, 5].map((hole) => (
              `<span${holes.includes(hole) ? ' class="sounding"' : ""}>${hole}</span>`
            )).join("")}</div>
          </figure>`).join("")}</div>
          <p>Center your relaxed lips on the stamped 4. If you hear a second pitch, pause and shift the harp a tiny amount until you hear just one.</p>
        </div>
      </div>
    </details>`;

    const drill = element.querySelector(".listening-drill");
    const audioStatus = drill.querySelector("[data-listening-status]");
    const pickStatus = drill.querySelector("[data-pick-status]");
    const result = drill.querySelector("[data-listening-result]");
    let version = 0;
    let stopSample;

    function cancel() {
      version++;
      stopSample?.();
      stopSample = undefined;
      audioStatus.textContent = "";
    }

    async function listen(index) {
      cancel();
      const request = version;
      try {
        onPlayback();
        const AudioContext = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!AudioContext) throw new Error("Audio unavailable");
        audio ||= new AudioContext();
        if (audio.state !== "running") await audio.resume();
        if (request !== version) return;
        if (audio.state !== "running") throw new Error("Audio unavailable");
        stopSample = startSample(audio, examples[index].map((hole) => blow[hole - 1]), () => {
          stopSample = undefined;
          audioStatus.textContent = `Example ${exampleLabels[index]} finished.`;
        });
      } catch {
        if (request === version) audioStatus.textContent = "Audio is unavailable. Use Show diagrams to compare the examples.";
      }
    }

    function reveal(choice) {
      result.hidden = false;
      pickStatus.textContent = choice === undefined
        ? `${cleanLabel} is hole 4 alone. ${adjacentLabel} is both holes together.`
        : choice === cleanIndex
          ? `Yes. ${cleanLabel} is hole 4 alone.`
          : `${cleanLabel} is hole 4 alone. Listen again for the extra pitch in ${adjacentLabel}.`;
    }

    drill.querySelectorAll("[data-listen]").forEach((button) => {
      button.addEventListener("click", () => listen(Number(button.dataset.listen)));
    });
    drill.querySelectorAll("[data-pick]").forEach((button) => {
      button.addEventListener("click", () => reveal(Number(button.dataset.pick)));
    });
    drill.querySelector("[data-show-diagrams]").addEventListener("click", () => reveal());
    drill.addEventListener("toggle", () => { if (!drill.open) cancel(); });
    mounts.set(element, cancel);
    return cancel;
  }

  return { render };
})();

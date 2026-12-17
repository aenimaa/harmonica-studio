"use strict";

const HarpChecks = (() => {
  const beats = phrases => phrases.reduce((sum, p) => sum + p.events.reduce((s,n) => s + n.beats, 0), 0);
  // Reserve seven minutes for three 64-beat takes at the slowest supported tempo.
  const reviewMinutes = minutes => ({ 5: 1, 10: 3, 20: 7 })[minutes];

  function plan(lesson, bpm, minutes, phrase = 0) {
    const phrases = lesson.steps[2].phrases;
    // Some checks score individual returns, holes, changes or tunes within one run.
    const single = ["first-sound", "full-range", "twelve-bar-blues", "repertoire-review"];
    const runs = single.includes(lesson.id) ? 1 : lesson.check.total;
    let pattern = beats(phrases);
    if (lesson.id === "same-hole") pattern = 4; // blow, draw, blow, rest
    if (lesson.id === "one-hole-over") pattern = beats(lesson.steps[1].phrases);
    if (lesson.id === "twinkle-rhythm") pattern = beats([phrases[0]]);
    const starts = lesson.id === "repertoire-review" ? 3 : runs;
    const seconds = Math.ceil((pattern * runs + 4 * starts) * 60 / bpm);
    const shortSeconds = Math.ceil((beats([phrases[phrase]]) + 4) * 60 / bpm);
    const required = [5,10,20].find(m => seconds <= reviewMinutes(m) * 60);
    return { seconds, shortSeconds, required, fits: minutes >= required, phrase: phrases[phrase] };
  }
  return { plan, reviewMinutes };
})();

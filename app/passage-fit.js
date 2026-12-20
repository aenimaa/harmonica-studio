"use strict";

const HarpPassageFit = (() => {
  const shifts = [0, ...Array.from({ length: 24 }, (_, i) => [i + 1, -i - 1]).flat()];
  const candidateLimit = 12;
  const epsilon = 1e-8;

  function compareFits(a, b) {
    return b.playable - a.playable || a.bends - b.bends || a.maxJump - b.maxJump ||
      a.travel - b.travel || a.combined - b.combined || a.quickCombined - b.quickCombined ||
      Math.abs(a.shift) - Math.abs(b.shift) || b.shift - a.shift;
  }

  function fit(notes, matches, shift, duration, includeBends) {
    const result = { shift, playable: 0, straight: 0, bends: 0, unavailable: 0, total: notes.length,
      travel: 0, combined: 0, maxJump: 0, quickCombined: 0, speed: notes.length / duration, peakSpeed: 0,
      low: null, high: null, first: [] };
    let previous = null;
    for (const note of notes) {
      const match = matches[note.midi];
      if (result.first.length < 4) result.first.push(match ? { ...match } : null);
      if (!match) result.unavailable++;
      else if (match.bend) result.bends++;
      else result.straight++;
      if (!match || (match.bend && !includeBends)) {
        previous = null;
        continue;
      }
      result.playable++;
      result.low = result.low === null ? match.hole : Math.min(result.low, match.hole);
      result.high = result.high === null ? match.hole : Math.max(result.high, match.hole);
      if (previous) {
        const jump = Math.abs(previous.match.hole - match.hole);
        const onsetGap = Math.max(0.001, note.start - previous.start);
        result.peakSpeed = Math.max(result.peakSpeed, 1 / onsetGap);
        result.travel += jump;
        result.maxJump = Math.max(result.maxJump, jump);
        if (jump && previous.match.breath !== match.breath) {
          result.combined++;
          if (onsetGap < 0.3 - epsilon) result.quickCombined++;
        }
      }
      previous = { match, start: note.start };
    }
    result.status = result.playable === result.total && result.total > 0 ? (shift ? "shifted" : "exact") :
      !result.unavailable && result.bends ? "needs-technique" : "unavailable";
    return result;
  }

  function compareCandidates(a, b) {
    const x = a.best;
    const y = b.best;
    return y.playable / y.total - x.playable / x.total || x.bends / x.total - y.bends / y.total ||
      x.maxJump - y.maxJump || x.travel / x.total - y.travel / y.total ||
      x.combined / x.total - y.combined / y.total || x.quickCombined / x.total - y.quickCombined / y.total ||
      x.peakSpeed - y.peakSpeed || x.speed - y.speed || Math.abs(x.shift) - Math.abs(y.shift) || b.bars - a.bars || a.start - b.start;
  }

  function analyze(clip, { start = 0, end = clip.duration, bpm = clip.bpm || 72,
    beatsPerBar = clip.beatsPerBar || 4, pickup = 0, includeBends = false,
    identify = HarpAudioWorkshop.identify } = {}) {
    if (!Array.isArray(clip.notes) || !Number.isFinite(clip.duration) || clip.duration <= 0 ||
      !Number.isFinite(bpm) || bpm < 20 || bpm > 240 || ![2, 3, 4].includes(beatsPerBar) ||
      !Number.isFinite(pickup) || pickup < 0 || pickup > clip.duration ||
      !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end > clip.duration + epsilon || end <= start) {
      throw new Error("Check passage timing, tempo and meter.");
    }
    const notes = [...clip.notes].sort((a, b) => a.start - b.start);
    let previousEnd = 0;
    for (const note of notes) {
      if (!Number.isInteger(note.midi) || note.midi < 0 || note.midi > 127 ||
        !Number.isFinite(note.start) || !Number.isFinite(note.end) || note.start < 0 ||
        note.start < previousEnd - 0.001 || note.end <= note.start || note.end > clip.duration + 0.001) {
        throw new Error("Check the reviewed melody's note times.");
      }
      previousEnd = note.end;
    }
    // The full chart has only 128 source pitches. Reuse these mappings for every window.
    const mappings = shifts.map(shift => Array.from({ length: 128 }, (_, midi) => identify(midi + shift)));
    const bar = beatsPerBar * 60 / bpm;
    const duration = Math.max(clip.duration, notes.at(-1)?.end || 0);

    function window(from, to, bars) {
      const content = notes.filter(note => note.end > from + epsilon && note.start < to - epsilon);
      // Include intersecting notes in their entirety, without trimming pickups or held endings.
      const first = content[0];
      const last = content.at(-1);
      if (first) from = Math.min(from, first.start);
      if (last) to = Math.max(to, last.end);
      return { start: from, end: to, duration: to - from, bars: bars ?? (to - from) / bar, content };
    }

    function rankedFits(passage) {
      return shifts.map((shift, index) => fit(passage.content, mappings[index], shift,
        passage.duration, includeBends)).sort(compareFits);
    }

    function complete(passage, fits = rankedFits(passage)) {
      const { content, ...bounds } = passage;
      return { ...bounds, notes: content.map(note => ({ midi: note.midi,
        start: Math.max(0, note.start - bounds.start), end: note.end - bounds.start,
        confidence: note.confidence })), best: fits[0], original: fits.find(f => f.shift === 0), fits };
    }

    const selected = complete(window(start, end));
    const whole = complete(window(0, duration));
    const candidates = [];
    const seen = new Set([`${selected.start}:${selected.end}`, `${whole.start}:${whole.end}`]);
    // Only consider complete windows of 2–8 bars anchored to the specified first downbeat.
    // The first window also includes any pickup or silence from the beginning of the clip.
    const completeBars = Math.floor((duration - pickup + epsilon) / bar);
    for (let firstBar = 0; firstBar < completeBars - 1; firstBar++) {
      for (let bars = 2; bars <= 8 && firstBar + bars <= completeBars; bars++) {
        const from = firstBar === 0 ? 0 : pickup + firstBar * bar;
        const to = Math.min(duration, pickup + (firstBar + bars) * bar);
        const passage = window(from, to, bars);
        const key = `${passage.start}:${passage.end}`;
        if (!passage.content.length || seen.has(key)) continue;
        seen.add(key);
        const fits = rankedFits(passage);
        const candidate = { ...passage, best: fits[0], fits };
        candidates.push(candidate);
        candidates.sort(compareCandidates);
        if (candidates.length > candidateLimit) candidates.pop();
      }
    }
    return { selected, whole, candidates: candidates.map(({ best, fits, ...passage }) => complete(passage, fits)) };
  }

  return { analyze };
})();

if (typeof module !== "undefined") module.exports = HarpPassageFit;

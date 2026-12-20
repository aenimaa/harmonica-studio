// Offline, single-line estimate for a prominent melody above lower accompaniment.
// This is spectral pitch tracking, not a vocal stem separator.
(() => {
  "use strict";

  const size = 2048;
  const minMidi = 41;
  const maxMidi = 100;
  const bins = maxMidi + 1;
  const floor = 0.003;
  const tick = 0.012;

  // Average small blocks of source samples so the analysis stays near 16 kHz.
  // Reuse a single window, twiddle table and scratch buffers for the whole clip.
  function analyzer(samples, sampleRate) {
    const stride = Math.max(1, Math.round(sampleRate / 16000));
    const rate = sampleRate / stride;
    const half = Math.round(rate * 0.032);
    const window = Float64Array.from({ length: 2 * half }, (_, i) =>
      (1 - Math.cos(Math.PI * i / half)) / (half * stride));
    const cos = Float64Array.from({ length: size / 2 }, (_, i) => Math.cos(2 * Math.PI * i / size));
    const sin = Float64Array.from({ length: size / 2 }, (_, i) => -Math.sin(2 * Math.PI * i / size));
    const reverse = new Uint16Array(size);
    for (let i = 1; i < size; i++) reverse[i] = (reverse[i >> 1] >> 1) | ((i & 1) * size / 2);
    const re = new Float64Array(size);
    const im = new Float64Array(size);
    const spectrum = new Float64Array(size / 2);

    function transform(center) {
      im.fill(0);
      re.fill(0);
      let loud = false;
      for (let i = 0, pos = center - half * stride; i < window.length; i++, pos += stride) {
        if (pos < 0 || pos + stride > samples.length) continue;
        let sum = 0;
        for (let j = 0; j < stride; j++) sum += samples[pos + j];
        if (Math.abs(sum) > floor * stride) loud = true;
        re[reverse[i]] = sum * window[i];
      }
      if (!loud) return false;
      for (let len = 2; len <= size; len *= 2) {
        for (let i = 0; i < size; i += len) {
          for (let j = i, k = 0; j < i + len / 2; j++, k += size / len) {
            const b = j + len / 2;
            const real = re[b] * cos[k] - im[b] * sin[k];
            const imag = re[b] * sin[k] + im[b] * cos[k];
            re[b] = re[j] - real;
            im[b] = im[j] - imag;
            re[j] += real;
            im[j] += imag;
          }
        }
      }
      for (let i = 0; i < spectrum.length; i++) spectrum[i] = Math.hypot(re[i], im[i]);
      return true;
    }

    return (center, scores) => {
      if (!transform(center)) return 0;
      const scale = size / rate;
      let power = 0;
      for (const amplitude of spectrum) power += amplitude * amplitude;
      // Reject diffuse broadband noise. Keep peaks above the nearby backing.
      const threshold = Math.max(floor, Math.sqrt(power * half / (3 * size)) * 0.12);
      let best = 0;
      for (let i = Math.floor(83 * scale); i <= Math.ceil(2690 * scale); i++) {
        const a = spectrum[i - 1], b = spectrum[i], c = spectrum[i + 1];
        if (b < threshold || b < a || b <= c) continue;
        const peak = i + 0.5 * (a - c) / (a - 2 * b + c);
        const hz = peak / scale;
        const pitch = 69 + 12 * Math.log2(hz / 440);
        const midi = Math.round(pitch);
        if (midi < minMidi || midi > maxMidi) continue;

        // A harmonic normally has a stronger fundamental below it. Downweight
        // such peaks rather than deleting octave doublings outright.
        let lower = 0, support = 0;
        for (let h = 2; h <= 5; h++) {
          if (hz / h >= 60) lower = Math.max(lower, spectrum[Math.round(peak / h)]);
          const bin = Math.round(peak * h);
          if (bin < spectrum.length) support += Math.min(b, spectrum[bin]) / h;
        }
        const clarity = lower > b ? 0.28 : 1;
        const register = Math.min(1.25, (hz / 360) ** 1.35);
        const score = (b + support) * register * clarity;
        scores[midi] = Math.max(scores[midi], score);
        best = Math.max(best, score);
      }
      return best;
    };
  }

  // Smooth the lead across brief distractions. Rest is a real competing state:
  // a held bass or chord should not automatically fill a gap in the lead.
  async function track(scores, levels, duration, check, onProgress) {
    const frames = levels.length;
    const decay = Math.exp(-tick / 1.2);
    const reference = new Float32Array(frames);
    for (let i = 0, level = 0; i < frames; i++) {
      level = Math.max(level * decay, levels[i]);
      reference[i] = level;
    }
    for (let i = frames - 1, level = 0; i >= 0; i--) {
      level = Math.max(level * decay, levels[i]);
      reference[i] = Math.max(reference[i], level, floor);
    }

    const parents = new Uint8Array(scores.length);
    let prior = new Float64Array(bins);
    let current = new Float64Array(bins);
    let winner = 0, checkpoint = performance.now();
    for (let i = 0; i < frames; i++) {
      if (i % 256 === 0 && performance.now() - checkpoint > 12) {
        onProgress?.(0.94 + 0.05 * i / frames);
        await new Promise(resolve => setTimeout(resolve, 0));
        check();
        checkpoint = performance.now();
      }
      const row = i * bins;
      // Allow expressive leads about 10 dB below nearby peaks. Strong dips
      // favor a rest even between repeated attacks of the very same note.
      const limit = reference[i] * (levels[i] < reference[i] * 0.17 ? 0.6 : 0.31);
      let best = 0;
      for (let m = 0; m <= maxMidi; m++) {
        if (m && m < minMidi) continue;
        // A constant cost per pitch change prevents single-frame switches.
        const jump = prior[winner] - (m && winner ? 1.65 : 0.92);
        parents[row + m] = prior[m] >= jump ? m : winner;
        const emission = m ? (scores[row + m] - limit) / reference[i] : 0;
        current[m] = Math.max(jump, prior[m]) + emission;
        if (current[m] > current[best]) best = m;
      }
      winner = best;
      [prior, current] = [current, prior];
    }
    const path = new Uint8Array(frames);
    for (let i = frames - 1; i >= 0; i--) {
      path[i] = winner;
      winner = parents[i * bins + winner];
    }
    const notes = [];
    for (let i = 0; i < frames;) {
      const midi = path[i];
      const first = i;
      let confidence = 0;
      do {
        confidence += Math.min(1, scores[i * bins + midi] / Math.max(levels[i], floor));
      } while (++i < frames && path[i] === midi);
      const start = first * tick;
      const end = Math.min(duration, i * tick);
      if (midi && end - start >= 0.075) {
        notes.push({ midi, start, end, confidence: confidence / (i - first) });
      }
    }
    return notes;
  }

  async function detect(samples, sampleRate, { onProgress, signal } = {}) {
    const check = () => {
      if (signal?.aborted) throw new DOMException("Audio analysis canceled.", "AbortError");
    };
    check();
    if (!(samples instanceof Float32Array) || !Number.isInteger(sampleRate) || sampleRate < 8000 || sampleRate > 192000)
      throw new TypeError("Use mono Float32 PCM at a sample rate from 8 to 192 kHz.");
    const duration = samples.length / sampleRate;
    if (duration > 240) throw new RangeError("Choose audio no longer than 4 minutes.");
    const frames = Math.ceil(duration / tick);
    const scores = new Float32Array(frames * bins);
    const levels = new Float32Array(frames);
    const analyze = analyzer(samples, sampleRate);
    onProgress?.(0);
    check();
    let checkpoint = performance.now();
    for (let i = 0; i < frames; i++) {
      const center = Math.round((i + 0.5) * tick * sampleRate);
      levels[i] = analyze(center, scores.subarray(i * bins, (i + 1) * bins));
      if (i % 8 === 0 && performance.now() - checkpoint > 12) {
        onProgress?.(0.94 * i / frames);
        await new Promise(resolve => setTimeout(resolve, 0));
        check();
        checkpoint = performance.now();
      }
    }
    check();
    const notes = await track(scores, levels, duration, check, onProgress);
    check();
    onProgress?.(1);
    return {duration,notes};
  }

  globalThis.HarpLead = Object.freeze({detect});
  if (typeof module !== "undefined") module.exports = globalThis.HarpLead;
})();

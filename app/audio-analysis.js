(() => {
  "use strict";

  const maxFileMiB = 60;
  const maxMinutes = 4;
  const limits = Object.freeze({ maxFileBytes: maxFileMiB * 1024 ** 2, maxDurationSeconds: maxMinutes * 60 });
  const durationError = () => new RangeError(`Choose audio no longer than ${maxMinutes} minutes.`);
  const ANALYSIS_RATE = 16000;
  const MIN_FREQUENCY = 80;
  const MAX_FREQUENCY = 3200;
  const MIN_RMS = 0.0025;
  const MAX_DIFFERENCE = 0.18;
  const MIN_NOTE_SECONDS = 0.075;

  function abortError() {
    return new DOMException("Audio analysis canceled.", "AbortError");
  }

  function checkAbort(signal) {
    if (signal?.aborted) throw abortError();
  }

  function waitOrAbort(promise, signal) {
    if (!signal) return promise;
    return new Promise((resolve, reject) => {
      const canceled = () => reject(abortError());
      signal.addEventListener("abort", canceled, { once: true });
      if (signal.aborted) canceled();
      promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", canceled));
    });
  }

  function progressReporter(callback) {
    let last = -1;
    return (fraction) => {
      const percent = Math.floor(fraction * 100);
      if (percent === last || !callback) return;
      last = percent;
      callback(fraction);
    };
  }

  function readDuration(file, signal) {
    return new Promise((resolve, reject) => {
      checkAbort(signal);
      const audio = new Audio();
      const url = URL.createObjectURL(file);

      function finish(error) {
        clearTimeout(timeout);
        signal?.removeEventListener("abort", canceled);
        audio.onloadedmetadata = null;
        audio.ondurationchange = null;
        audio.onerror = null;
        audio.removeAttribute("src");
        audio.load();
        URL.revokeObjectURL(url);
        if (error) reject(error);
        else resolve();
      }

      function metadata() {
        if (audio.duration > limits.maxDurationSeconds && Number.isFinite(audio.duration)) {
          finish(durationError());
        } else if (audio.duration > 0 && Number.isFinite(audio.duration)) {
          finish();
        }
      }

      const canceled = () => finish(abortError());
      const timeout = setTimeout(
        () => finish(new Error("Audio duration could not be read. Try a short WAV or MP3.")),
        8000
      );
      signal?.addEventListener("abort", canceled, { once: true });
      audio.onloadedmetadata = metadata;
      audio.ondurationchange = metadata;
      audio.onerror = () => finish(new Error("The browser could not read this audio. Try a WAV or MP3."));
      audio.preload = "metadata";
      audio.src = url;
    });
  }

  function monoChannel(buffer) {
    const left = buffer.getChannelData(0);
    if (buffer.numberOfChannels === 1) return left;
    const right = buffer.getChannelData(1);
    const mono = new Float32Array(left.length);
    let leftPower = 0;
    let rightPower = 0;
    let monoPower = 0;
    for (let i = 0; i < mono.length; i++) {
      mono[i] = (left[i] + right[i]) * 0.5;
      if (i % 17 === 0) {
        leftPower += left[i] ** 2;
        rightPower += right[i] ** 2;
        monoPower += mono[i] ** 2;
      }
    }
    // A stereo mix can cancel a melody when the left and right channels are out of phase.
    const louder = Math.max(leftPower, rightPower);
    if (monoPower < louder * 0.12) return leftPower >= rightPower ? left : right;
    return mono;
  }

  async function analyzeFile(file, { onProgress, signal, detector = analyzePcm } = {}) {
    checkAbort(signal);
    if (!file || typeof file.arrayBuffer !== "function" || !file.size) {
      throw new TypeError("Choose a nonempty audio file.");
    }
    if (file.size > limits.maxFileBytes) {
      throw new RangeError(`Choose an audio file no larger than ${maxFileMiB} MiB.`);
    }
    const OfflineContext = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
    if (!OfflineContext || typeof Audio !== "function") {
      throw new Error("Audio decoding is unavailable in this browser.");
    }

    const report = progressReporter(onProgress);
    report(0);
    await readDuration(file, signal);
    const bytes = await waitOrAbort(file.arrayBuffer(), signal);
    checkAbort(signal);
    report(0.08);
    let decoded;
    try {
      // Decoding into this context resamples the audio before it reaches JavaScript.
      decoded = await waitOrAbort(new OfflineContext(1, 1, ANALYSIS_RATE).decodeAudioData(bytes), signal);
    } catch (error) {
      if (error.name === "AbortError") throw error;
      throw new Error("The browser could not decode this audio. Try a WAV or MP3.");
    }
    checkAbort(signal);
    if (decoded.duration > limits.maxDurationSeconds) {
      throw durationError();
    }
    if (decoded.numberOfChannels > 2) {
      throw new Error("Choose mono or stereo audio.");
    }
    report(0.18);
    return detector(monoChannel(decoded), decoded.sampleRate, {
      onProgress: (fraction) => report(0.18 + fraction * 0.82),
      signal,
    });
  }

  function yieldToBrowser(signal) {
    return new Promise((resolve) => setTimeout(resolve, 0)).then(() => checkAbort(signal));
  }

  async function downsample(samples, ratio, signal, report) {
    if (ratio === 1) return samples;
    const reduced = new Float32Array(Math.floor(samples.length / ratio));
    let checkpoint = performance.now();

    for (let i = 0; i < reduced.length; i++) {
      // Average source samples over the exact target interval to attenuate aliases.
      const left = i * ratio;
      const right = Math.min(samples.length, (i + 1) * ratio);
      const first = Math.floor(left);
      const last = Math.floor(right);
      let weighted = samples[first] * (first + 1 - left);
      for (let j = first + 1; j < last; j++) weighted += samples[j];
      if (last < samples.length) weighted += samples[last] * (right - last);
      reduced[i] = weighted / (right - left);

      if (i % 4096 === 0 && performance.now() - checkpoint > 12) {
        report(0.12 * i / reduced.length);
        await yieldToBrowser(signal);
        checkpoint = performance.now();
      }
    }
    return reduced;
  }

  function measurePitch(samples, start, size, minLag, maxLag, difference) {
    let mean = 0;
    let energy = 0;
    const end = start + size;
    for (let i = start; i < end; i += 2) {
      const value = samples[i];
      mean += value;
      energy += value * value;
    }
    const count = size / 2;
    if (!(energy / count - (mean / count) ** 2 > MIN_RMS ** 2)) return null;

    // YIN's cumulative mean emphasizes the first convincingly periodic lag.
    let cumulative = 0;
    difference[0] = 1;
    for (let lag = 1; lag <= maxLag + 1; lag++) {
      let sum = 0;
      for (let i = start; i < end; i += 2) {
        const error = samples[i] - samples[i + lag];
        sum += error * error;
      }
      cumulative += sum;
      difference[lag] = cumulative > 0 ? sum * lag / cumulative : 1;
      if (lag <= minLag) continue;

      const left = difference[lag - 2];
      const center = difference[lag - 1];
      const right = difference[lag];
      if (center >= left || center > right) continue;

      // Estimate a fractional period at the bottom of the three-point valley.
      const refinement = 0.5 * (left - right) / (left - 2 * center + right);
      const minimum = Math.max(0, center + 0.25 * (right - left) * refinement);
      if (minimum <= MAX_DIFFERENCE) {
        return { period: lag - 1 + refinement, confidence: 1 - minimum };
      }
    }
    return null;
  }

  function collectNotes(pitches, confidence, hopSeconds, duration) {
    const notes = [];
    let start = 0;
    let current = -1;
    let weight = 0;

    function close(end) {
      const onset = start * hopSeconds;
      const offset = Math.min(end * hopSeconds, duration);
      if (current >= 0 && offset - onset >= MIN_NOTE_SECONDS) {
        notes.push({ midi: current, start: onset, end: offset, confidence: weight / (end - start) });
      }
    }

    for (let i = 0; i < pitches.length; i++) {
      let pitch = pitches[i];
      let certainty = confidence[i];
      // Bridge only an isolated frame between two matching pitches.
      if (i > 0 && i < pitches.length - 1 && pitches[i - 1] >= 0 && pitches[i - 1] === pitches[i + 1]
          && pitch !== pitches[i - 1]) {
        pitch = pitches[i - 1];
        certainty = Math.min(confidence[i - 1], confidence[i + 1]);
      }

      if (pitch !== current) {
        close(i);
        start = i;
        current = pitch;
        weight = 0;
      }
      weight += certainty;
    }

    close(pitches.length);
    return notes;
  }

  async function analyzePcm(samples, sampleRate, { onProgress, signal } = {}) {
    checkAbort(signal);
    if (!(samples instanceof Float32Array) || !Number.isInteger(sampleRate) || sampleRate < 8000 || sampleRate > 192000) {
      throw new TypeError("Use mono Float32 PCM at a sample rate from 8 to 192 kHz.");
    }
    const duration = samples.length / sampleRate;
    if (duration > limits.maxDurationSeconds) {
      throw durationError();
    }

    const report = progressReporter(onProgress);
    report(0);
    await yieldToBrowser(signal);
    const rate = Math.min(sampleRate, ANALYSIS_RATE);
    const filtered = await downsample(samples, sampleRate / rate, signal, report);
    const hop = Math.round(rate * 0.016);
    const size = Math.round(rate * 0.010) * 2;
    const minLag = Math.max(4, Math.floor(rate / MAX_FREQUENCY));
    const maxLag = Math.ceil(rate / MIN_FREQUENCY);
    const span = size + maxLag + 1;
    if (filtered.length < span) {
      report(1);
      return { duration, notes: [] };
    }

    const frames = Math.ceil(filtered.length / hop);
    const pitches = new Int16Array(frames).fill(-1);
    const confidence = new Float32Array(frames);
    const difference = new Float32Array(maxLag + 2);
    let checkpoint = performance.now();
    for (let i = 0; i < frames; i++) {
      const center = (i + 0.5) * hop;
      const start = Math.max(0, Math.min(filtered.length - span, Math.round(center - span / 2)));
      const reading = measurePitch(filtered, start, size, minLag, maxLag, difference);
      if (reading) {
        const hz = rate / reading.period;
        if (hz >= MIN_FREQUENCY && hz <= MAX_FREQUENCY) {
          pitches[i] = Math.round(69 + 12 * Math.log2(hz / 440));
          confidence[i] = reading.confidence;
        }
      }
      if (i % 8 === 0 && performance.now() - checkpoint > 12) {
        report(0.12 + 0.87 * i / frames);
        await yieldToBrowser(signal);
        checkpoint = performance.now();
      }
    }

    checkAbort(signal);
    const notes = collectNotes(pitches, confidence, hop / rate, duration);
    report(1);
    return { duration, notes };
  }

  globalThis.HarpAudioAnalysis = Object.freeze({ analyzeFile, analyzePcm, limits });
})();

(() => {
  "use strict";

  const LOOKAHEAD_SECONDS = 0.18;
  const TICK_MS = 25;
  const START_LEAD_SECONDS = 0.035;
  const LOOP_BOUNDARY_EPSILON = 1e-8;
  const DEFAULT_COUNT_IN_BEATS = 4;

  class HarmonicaPlayback {
    #onChange;
    #events = [];
    #totalBeats = 0;
    #index = 0;
    #positionBeat = 0;
    #entryBeat = 0;
    #trackBeats = false;
    #beat = null;
    #resuming = false;
    #countIn = null;
    #countInTotal = DEFAULT_COUNT_IN_BEATS;
    #countInMode = "off";
    #completedCycles = 0;
    #crossed = 0;
    #bpm = 72;
    #loop = false;
    #muted = false;
    #playing = false;
    #starting = false;
    #finished = false;
    #version = 0;
    #originTime = 0;
    #scheduledBeat = 0;
    #timer;
    #context;
    #output;
    #audioClock = false;
    #voices = new Set();
    #previewVoice;
    #previewVersion = 0;

    constructor({ onChange = () => {} } = {}) {
      this.#onChange = onChange;
    }

    get state() {
      return {
        index: this.#index,
        beat: this.#beat,
        playing: this.#playing,
        bpm: this.#bpm,
        loop: this.#loop,
        muted: this.#muted,
        finished: this.#finished,
        countIn: this.#countIn,
        countInTotal: this.#countInTotal,
        countInMode: this.#countInMode,
        completedCycles: this.#completedCycles,
      };
    }

    load(events, options = {}) {
      let totalBeats = 0;
      const timeline = events.map(({ midi, beats }) => {
        if (midi !== null && (!Number.isInteger(midi) || midi < 0 || midi > 127)) {
          throw new TypeError("Each playback event needs a MIDI note or null for a rest.");
        }
        if (!Number.isFinite(beats) || beats <= 0) {
          throw new TypeError("Each playback event needs a positive beat length.");
        }
        const start = totalBeats;
        totalBeats += beats;
        return { midi, start, end: totalBeats };
      });

      this.#halt();
      this.#events = timeline;
      this.#totalBeats = totalBeats;
      this.#positionBeat = 0;
      this.#entryBeat = 0;
      this.#trackBeats = options?.trackBeats === true;
      this.#beat = this.#trackBeats ? 0 : null;
      this.#resuming = false;
      this.#countIn = null;
      const countInBeats = options?.countInBeats;
      this.#countInTotal = countInBeats === 2 || countInBeats === 3 ? countInBeats : DEFAULT_COUNT_IN_BEATS;
      this.#completedCycles = 0;
      this.#index = 0;
      this.#finished = false;
      this.#emit();
    }

    async play({ requireAudio = false } = {}) {
      if (this.#playing || this.#starting || !this.#events.length) return false;

      const version = ++this.#version;
      this.#starting = true;
      const useAudio = await this.#enableAudio();
      // Loading, seeking, or stopping can happen while permission to play audio resolves.
      if (version !== this.#version) return false;

      this.#starting = false;
      if (requireAudio && !useAudio) return false;
      this.#cancelPreview();
      if (this.#finished) this.#positionBeat = 0;
      if (!this.#resuming) {
        this.#entryBeat = this.#positionBeat;
        this.#positionBeat -= this.#leadBeats();
      }
      this.#start(useAudio);
      return true;
    }

    pause() {
      if (!this.#playing) {
        if (this.#starting) this.#halt();
        return;
      }
      const { beat, entry } = this.#capture();
      this.#halt();
      this.#positionBeat = beat;
      this.#entryBeat = entry;
      this.#finished = !this.#loop && beat >= this.#totalBeats;
      this.#resuming = !this.#finished;
      this.#countIn = this.#countAt(beat, entry);
      this.#beat = this.#displayBeat(beat, this.#countIn);
      this.#index = this.#finished ? this.#events.length - 1 : this.#eventIndex(Math.max(beat, entry));
      this.#emit();
    }

    stop() {
      if (this.#playing) this.#capture();
      this.#halt();
      this.#positionBeat = 0;
      this.#entryBeat = 0;
      this.#resuming = false;
      this.#countIn = null;
      this.#beat = this.#trackBeats ? 0 : null;
      this.#index = 0;
      this.#finished = false;
      this.#emit();
    }

    seek(index) {
      if (!Number.isInteger(index) || !this.#events.length) return;
      if (this.#playing) this.#capture();
      else this.#halt();
      this.#index = Math.max(0, Math.min(this.#events.length - 1, index));
      this.#finished = false;
      this.#resuming = false;
      this.#countIn = null;
      const beat = this.#events[this.#index].start;
      this.#moveTo({ beat, entry: beat });
    }

    setTempo(bpm) {
      if (!Number.isFinite(bpm)) return;
      const bounded = Math.max(20, Math.min(240, bpm));
      if (bounded === this.#bpm) return;
      const position = this.#capture();
      this.#bpm = bounded;
      this.#moveTo(position);
    }

    setLoop(enabled) {
      const loop = Boolean(enabled);
      if (loop === this.#loop) return;
      const position = this.#capture();
      this.#loop = loop;
      this.#moveTo(position);
    }

    setCountIn(mode) {
      if (!["off", "visual", "sound"].includes(mode) || mode === this.#countInMode) return;
      const position = this.#capture();
      this.#countInMode = mode;
      if (mode === "off") position.beat = Math.max(position.beat, position.entry);
      this.#moveTo(position);
    }

    setMuted(enabled) {
      const muted = Boolean(enabled);
      if (muted === this.#muted) return;
      this.#muted = muted;
      if (this.#output) {
        const gain = this.#output.gain;
        const now = this.#context.currentTime;
        gain.cancelScheduledValues(now);
        gain.setTargetAtTime(muted ? 0 : 1, now, 0.008);
      }
      this.#emit();
    }

    async preview(midi) {
      if (this.#playing || this.#starting || this.#muted ||
          !Number.isInteger(midi) || midi < 0 || midi > 127) return false;

      this.#cancelPreview();
      const version = this.#previewVersion;
      if (!await this.#enableAudio() || version !== this.#previewVersion ||
          this.#playing || this.#starting || this.#muted) return false;
      this.#previewVoice = this.#tone(midi, this.#context.currentTime + 0.01, 0.48, (voice) => {
        if (this.#previewVoice === voice) this.#previewVoice = undefined;
      });
      return true;
    }

    #emit() {
      this.#onChange(this.state);
    }

    #moveTo({ beat, entry }) {
      if (this.#playing && beat >= this.#totalBeats) {
        if (!this.#loop) {
          this.#finish();
          return;
        }
        // A control can run just after the phrase ends and before the next timer tick.
        beat = -this.#leadBeats();
        entry = 0;
      }
      this.#positionBeat = beat;
      this.#entryBeat = entry;
      if (this.#playing) {
        const useAudio = this.#audioClock && this.#context.state === "running";
        this.#halt();
        this.#start(useAudio);
      } else {
        if (this.#resuming) this.#countIn = this.#countAt(beat, entry);
        this.#beat = this.#displayBeat(beat, this.#countIn);
        this.#emit();
      }
    }

    #start(useAudio) {
      this.#audioClock = useAudio;
      this.#originTime = this.#clock() + (useAudio ? START_LEAD_SECONDS : 0);
      this.#scheduledBeat = this.#positionBeat;
      this.#crossed = 0;
      this.#resuming = false;
      this.#playing = true;
      this.#finished = false;
      this.#timer = globalThis.setInterval(() => this.#tick(), TICK_MS);
      this.#tick(true);
    }

    #halt() {
      ++this.#version;
      this.#starting = false;
      this.#playing = false;
      globalThis.clearInterval(this.#timer);
      this.#timer = undefined;
      for (const voice of this.#voices) voice.stop();
      this.#voices.clear();
      this.#cancelPreview();
    }

    #cancelPreview() {
      ++this.#previewVersion;
      if (this.#previewVoice) {
        this.#previewVoice.stop();
        this.#previewVoice = undefined;
      }
    }

    #position() {
      if (!this.#playing) return this.#positionBeat;
      const elapsed = Math.max(0, this.#clock() - this.#originTime);
      return this.#positionBeat + elapsed * this.#bpm / 60;
    }

    #clock() {
      return this.#audioClock ? this.#context.currentTime : globalThis.performance.now() / 1000;
    }

    #leadBeats() {
      return this.#countInMode === "off" ? 0 : this.#countInTotal;
    }

    #phaseAt(position) {
      const lead = this.#leadBeats();
      const length = this.#totalBeats + lead;
      const cycle = this.#loop && length > 0
        ? Math.max(0, Math.floor((position + lead + Math.min(LOOP_BOUNDARY_EPSILON, length / 1000000)) / length))
        : 0;
      const start = cycle * length;
      // The first pass may start at a manual selection. Repeated passes always start at the first event.
      return { cycle, start, entry: cycle === 0 ? this.#entryBeat : 0 };
    }

    #countAt(beat, entry) {
      if (this.#countInMode === "off" || beat >= entry - LOOP_BOUNDARY_EPSILON) return null;
      return Math.max(1, Math.floor(beat - entry + this.#countInTotal + LOOP_BOUNDARY_EPSILON) + 1);
    }

    #displayBeat(beat, count) {
      return this.#trackBeats && count === null && !this.#finished ? Math.floor(Math.max(0, beat)) : null;
    }

    #recordCrossings(position, cycle) {
      const crossed = this.#loop ? cycle : Number(position >= this.#totalBeats);
      if (crossed <= this.#crossed) return;
      const partial = this.#crossed === 0 && this.#entryBeat > 0 ? 1 : 0;
      this.#completedCycles += crossed - this.#crossed - partial;
      this.#crossed = crossed;
    }

    #capture() {
      if (!this.#playing) return { beat: this.#positionBeat, entry: this.#entryBeat };
      const position = this.#position();
      const { cycle, start, entry } = this.#phaseAt(position);
      this.#recordCrossings(position, cycle);
      const beat = Math.max(-this.#leadBeats(), Math.min(position - start, this.#totalBeats));
      return { beat, entry };
    }

    #eventIndex(beat, cycleStart = 0) {
      let low = 0;
      let high = this.#events.length;
      while (low < high) {
        const mid = Math.floor((low + high) / 2);
        if (beat < cycleStart + this.#events[mid].end) high = mid;
        else low = mid + 1;
      }
      return low;
    }

    #tick(force = false) {
      const position = this.#position();
      const { cycle, start, entry } = this.#phaseAt(position);
      const previousCycles = this.#completedCycles;
      this.#recordCrossings(position, cycle);
      const count = this.#countAt(position - start, entry);
      const index = this.#eventIndex(count === null ? position : start + entry, start);
      if (index >= this.#events.length) {
        this.#finish();
        return;
      }

      if (this.#audioClock) this.#schedule(position);
      const beat = this.#displayBeat(position - start, count);
      if (force || index !== this.#index || beat !== this.#beat || count !== this.#countIn || previousCycles !== this.#completedCycles) {
        this.#index = index;
        this.#beat = beat;
        this.#countIn = count;
        this.#emit();
      }
    }

    #finish() {
      this.#halt();
      this.#index = this.#events.length - 1;
      this.#positionBeat = this.#totalBeats;
      this.#countIn = null;
      this.#beat = null;
      this.#finished = true;
      this.#emit();
    }

    // The audio clock schedules precise note starts even when UI ticks arrive late.
    #schedule(position) {
      const secondsPerBeat = 60 / this.#bpm;
      const horizon = position + LOOKAHEAD_SECONDS / secondsPerBeat;
      let cursor = Math.max(this.#scheduledBeat, position);

      // Cap the work per tick even if a caller supplies a phrase with very short events.
      for (let scheduled = 0; cursor < horizon && scheduled < 128; scheduled++) {
        const { start, entry } = this.#phaseAt(cursor);
        const count = this.#countAt(cursor - start, entry);
        let end;
        if (count !== null) {
          const onset = start + entry - this.#countInTotal + count - 1;
          end = count === this.#countInTotal ? start + entry : onset + 1;
          // A late tick may skip a click, but must never play a stack of outdated clicks.
          if (this.#countInMode === "sound" && Math.abs(cursor - onset) <= LOOP_BOUNDARY_EPSILON) {
            this.#scheduleVoice(count === 1 ? 84 : 79, cursor, 0.044, secondsPerBeat);
          }
        } else {
          const event = this.#events[this.#eventIndex(cursor, start)];
          if (!event) break;
          end = start + event.end;
          const length = (end - cursor) * secondsPerBeat;
          if (event.midi !== null && length >= 0.012) {
            const duration = length - Math.min(0.026, length * 0.12);
            this.#scheduleVoice(event.midi, cursor, duration, secondsPerBeat);
          }
        }
        if (end <= cursor) break;
        this.#scheduledBeat = end;
        cursor = end;
      }
    }

    #scheduleVoice(midi, beat, duration, secondsPerBeat) {
      const time = this.#originTime + (beat - this.#positionBeat) * secondsPerBeat;
      const voice = this.#tone(midi, Math.max(time, this.#context.currentTime), duration,
        (ended) => this.#voices.delete(ended));
      this.#voices.add(voice);
    }

    async #enableAudio() {
      const AudioContext = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AudioContext) return false;
      try {
        if (!this.#context) {
          this.#context = new AudioContext();
          this.#output = this.#context.createGain();
          this.#output.gain.value = this.#muted ? 0 : 1;
          this.#output.connect(this.#context.destination);
        }
        if (this.#context.state !== "running") await this.#context.resume();
        return this.#context.state === "running";
      } catch {
        return false;
      }
    }

    #tone(midi, start, duration, onEnded) {
      const voice = this.#context.createOscillator();
      const envelope = this.#context.createGain();
      const attack = Math.min(0.014, duration * 0.25);
      const release = Math.min(0.05, duration * 0.4);
      voice.type = "triangle";
      voice.frequency.value = 440 * 2 ** ((midi - 69) / 12);
      envelope.gain.setValueAtTime(0.0001, start);
      envelope.gain.exponentialRampToValueAtTime(0.2, start + attack);
      envelope.gain.linearRampToValueAtTime(0.15, start + duration - release);
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      voice.connect(envelope);
      envelope.connect(this.#output);
      voice.onended = () => {
        voice.disconnect();
        envelope.disconnect();
        onEnded(voice);
      };
      voice.start(start);
      voice.stop(start + duration);
      return voice;
    }
  }

  globalThis.HarmonicaPlayback = HarmonicaPlayback;
})();

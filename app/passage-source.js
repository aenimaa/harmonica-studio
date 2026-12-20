"use strict";

const HarpPassageSource = (() => {
  const { normalize } = typeof module === "undefined"
    ? HarpFavoriteImport : require("./favorite-import.js");
  const pitchClasses = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

  function matches(favorite, songs) {
    const title = normalize(favorite?.title);
    if (!title) return [];
    // A name match suggests a candidate. It says nothing about the recording or arrangement.
    return songs.filter(song => normalize(song.title) === title);
  }

  function timedNotes(events, bpm, beatsPerBar) {
    if (!Number.isInteger(bpm) || bpm < 20 || bpm > 240) {
      throw new Error("Enter a whole-number tempo from 20 to 240 BPM.");
    }
    if (![2, 3, 4].includes(beatsPerBar)) {
      throw new Error("Choose 2, 3 or 4 beats per bar.");
    }
    const notes = [];
    let beat = 0;
    for (const [index, event] of events.entries()) {
      const { midi, beats } = event ?? {};
      if (!Number.isFinite(beats) || beats <= 0) {
        throw new Error(`Event ${index + 1} needs a positive duration in beats.`);
      }
      const start = beat * 60 / bpm;
      beat += beats;
      const end = beat * 60 / bpm;
      if (end > 240.01) throw new Error("Choose a passage no longer than four minutes.");
      if (midi === null) continue;
      if (!Number.isInteger(midi) || midi < 0 || midi > 127) {
        throw new Error(`Event ${index + 1} is outside the MIDI pitch range (C-1 to G9).`);
      }
      if (end - start < 0.015 - 1e-9) {
        throw new Error(`Event ${index + 1} is too short. Increase its duration to at least 0.015 seconds.`);
      }
      notes.push({ midi, start, end, confidence: 1 });
      if (notes.length > 1000) throw new Error("Choose a passage with at most 1,000 notes.");
    }
    if (!notes.length) throw new Error("Enter at least one sounding note for this passage.");
    return { notes, duration: beat * 60 / bpm, bpm, beatsPerBar };
  }

  function fromSong(song) {
    if (!Array.isArray(song?.phrases) || song.phrases.some(phrase => !Array.isArray(phrase?.events))) {
      throw new Error("This song has no melody notes. Choose another source or enter a melody yourself.");
    }
    const events = song.phrases.flatMap(phrase => phrase.events);
    return timedNotes(events, song.bpm, song.beatsPerBar ?? 4);
  }

  function fromText(text, bpm, beatsPerBar = 4) {
    if (typeof text !== "string" || !text.trim()) throw new Error("Enter some notes, for example A#5 G#5 F#5:2 R:2.");
    const events = text.trim().split(/\s+/).map((token, index) => {
      const match = /^(R|[A-G][#b♯♭]?-?\d+)(?::(\d+(?:\.\d+)?|\.\d+))?$/i.exec(token);
      if (!match) {
        throw new Error(`Entry ${index + 1} (${token}) needs a pitch with an octave, or R for a rest, and optional beats, e.g. F#5:2.`);
      }
      const [, pitch, length] = match;
      const beats = length === undefined ? 1 : Number(length);
      if (pitch.toUpperCase() === "R") return { midi: null, beats };
      const [, letter, accidental, octave] = /^([A-G])([#b♯♭]?)(-?\d+)$/i.exec(pitch);
      const alter = accidental === "#" || accidental === "♯" ? 1 : accidental ? -1 : 0;
      const midi = (Number(octave) + 1) * 12 + pitchClasses[letter.toUpperCase()] + alter;
      return { midi, beats };
    });
    return timedNotes(events, bpm, beatsPerBar);
  }

  return { matches, fromSong, fromText };
})();

if (typeof module !== "undefined") module.exports = HarpPassageSource;

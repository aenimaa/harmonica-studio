"use strict";

const HarpMidi = (() => {
  const maxBytes = 2 * 1024 * 1024;
  const roundTime = (time) => Math.round(time * 1000) / 1000;

  function decodeTitle(raw) {
    try { return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(raw, (char) => char.charCodeAt(0))); }
    catch { return raw; }
  }

  function read(bytes) {
    const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (data.byteLength < 14 || data.getUint32(0) !== 0x4d546864) throw new Error("Choose a Standard MIDI file (.mid or .midi).");
    if (data.byteLength > maxBytes) throw new Error("Choose a MIDI file up to 2 MB.");
    const format = data.getUint16(8);
    const tracks = data.getUint16(10);
    const division = data.getUint16(12);
    if (format > 1 || !division || (division & 0x8000)) throw new Error("Choose a format 0 or 1 MIDI file with beat-based timing.");
    const headerLength = data.getUint32(4);
    let offset = 8 + headerLength;
    if (headerLength < 6 || tracks < 1 || (format === 0 && tracks !== 1)) throw new Error("This MIDI file has an invalid header.");
    for (let index = 0; index < tracks; index++) {
      if (offset + 8 > data.byteLength || data.getUint32(offset) !== 0x4d54726b) throw new Error("This MIDI file is missing a track.");
      offset += 8 + data.getUint32(offset + 4);
      if (offset > data.byteLength) throw new Error("This MIDI file has a truncated track.");
    }

    let midi;
    try { midi = new Midi(bytes); } catch { throw new Error("Could not read the notes in this MIDI file."); }
    const parts = midi.tracks.filter((track) => track.notes.length && !track.instrument.percussion);
    if (!parts.length) throw new Error("This MIDI file has no pitched melody tracks.");
    const tempo = Math.round(midi.header.tempos.find(({ ticks }) => ticks === 0)?.bpm ?? 120);
    const meter = midi.header.timeSignatures.find(({ ticks }) => ticks === 0)?.timeSignature;
    return {
      title: decodeTitle(midi.name).trim().slice(0, 80).trim(),
      bpm: tempo >= 20 && tempo <= 240 ? tempo : 72,
      beatsPerBar: meter?.[1] === 4 && [2, 3, 4].includes(meter[0]) ? meter[0] : 4,
      parts: parts.map((track, i) => ({
        label: `Part ${i + 1} · ${(decodeTitle(track.name).trim() || track.instrument.name).slice(0, 60)} · ${track.notes.length} notes`,
        duration: roundTime(Math.max(track.duration, midi.header.ticksToSeconds(track.endOfTrackTicks ?? 0))),
        notes: track.notes
      }))
    };
  }

  function melody(part) {
    const notes = [];
    let simplified = false;
    const ordered = part.notes.map((note) => ({ midi: note.midi, start: roundTime(note.time), end: roundTime(note.time + note.duration), confidence: 1 }))
      .sort((a, b) => a.start - b.start || b.midi - a.midi || b.end - a.end);
    for (const note of ordered) {
      const previous = notes.at(-1);
      if (!Number.isFinite(note.start) || !Number.isFinite(note.end) || note.end - note.start < 0.015 - 1e-9 || previous?.start === note.start) {
        simplified = true;
        continue;
      }
      if (previous && previous.end > note.start) {
        simplified = true;
        previous.end = note.start;
        if (previous.end - previous.start < 0.015 - 1e-9) notes.pop();
      }
      notes.push(note);
    }
    return { duration: part.duration, notes, simplified };
  }

  function encode(song, bpm) {
    const midi = new Midi();
    const title = Array.from(new TextEncoder().encode(song.title), (byte) => String.fromCharCode(byte)).join("");
    midi.name = title;
    midi.header.timeSignatures = [{ ticks: 0, timeSignature: [song.beatsPerBar ?? 4, 4] }];
    midi.header.setTempo(bpm);
    const track = midi.addTrack();
    track.name = title;
    track.instrument.number = 22;
    let position = 0;
    let lastEnd = 0;
    for (const note of song.phrases.flatMap((phrase) => phrase.events)) {
      const onset = Math.round(position * midi.header.ppq);
      position += note.beats;
      if (note.midi === null) continue;
      lastEnd = Math.round(position * midi.header.ppq);
      track.addNote({ midi: note.midi, ticks: onset, durationTicks: Math.max(1, lastEnd - onset), velocity: 0.8 });
    }
    const end = Math.round(position * midi.header.ppq);
    if (end > lastEnd) track.addCC({ number: 123, ticks: end, value: 0 });
    return midi.toArray();
  }

  function download(song, bpm) {
    const bytes = encode(song, bpm);
    const url = URL.createObjectURL(new Blob([bytes], { type: "audio/midi" }));
    const link = document.createElement("a");
    const name = song.title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-").trim() || "Harmonica study";
    link.href = url;
    link.download = `${name}.mid`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return { maxBytes, read, melody, encode, download };
})();

"use strict";

// Only a reviewed arrangement crosses from the private shortlist into practice data.
const HarpPassage = (() => {
  const fail = message => { throw Error(message || "Check the saved passage."); };
  const clean = (value, limit = 300) => typeof value === "string" && value.trim().length <= limit
    ? value.trim() : fail("Shorten the recording details.");
  const kinds = ["Score", "Songbook", "MIDI", "Audio"];
  function publicLink(value) {
    if (!value) return "";
    try {
      const url = new URL(value);
      if (url.protocol !== "https:" || url.username || url.password) return "";
      const video = url.searchParams.get("v");
      const scoreId = url.searchParams.get("id");
      url.search = "";
      url.hash = "";
      if (/^(www\.|music\.|m\.)?youtube\.com$/.test(url.hostname) && url.pathname === "/watch") {
        if (!/^[\w-]{6,20}$/.test(video || "")) return "";
        url.searchParams.set("v", video);
      }
      if (/^(www\.)?flutetunes\.com$/.test(url.hostname) && url.pathname === "/tunes.php" && /^\d+$/.test(scoreId || "")) {
        url.searchParams.set("id", scoreId);
      }
      return url.href.length <= 1024 ? url.href : "";
    } catch { return ""; }
  }

  function recording(item) {
    const {title, artist, version, album, isrc, source, sourceId} = HarpFavoriteImport.validate({
      ...item, url:undefined
    });
    const data = {title:clean(title), artist:clean(artist)};
    if (version) data.version = clean(version);
    if (album) data.album = clean(album);
    if (/^[A-Za-z0-9]{12}$/.test(isrc || "")) data.isrc = isrc;
    if (/^spotify$/i.test(source || "") && /^(spotify:track:)?[a-zA-Z0-9]{1,30}$/.test(sourceId || "")) {
      data.source = "Spotify";
      data.sourceId = sourceId;
    }
    const url = publicLink(item.url);
    if (url) data.url = url;
    return data;
  }

  function linked(item, pieces) {
    if (!item) return;
    return pieces.find(piece => piece.passage && HarpFavoriteImport.sameRecording(item, piece.passage.recording));
  }

  function timeline(notes, duration) {
    if (!Array.isArray(notes) || !notes.length || notes.length > 1000) fail("Add a melody first.");
    let previous = 0;
    return notes.map(({midi, start, end, confidence}) => {
      if (!Number.isInteger(midi) || midi < 0 || midi > 127 ||
        !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start < previous - 0.001 ||
        end - start < 0.015 - 1e-9 || end > duration + 0.001 ||
        !Number.isFinite(confidence) || confidence < 0 || confidence > 1) fail("Check pitch, timing and overlapping notes.");
      previous = end;
      return {midi, start, end, confidence};
    });
  }

  function excerpt(notes, start, end) {
    const rows = notes.filter(n => n.end > start + 1e-8 && n.start < end - 1e-8);
    if (!rows.length || rows[0].start < start - 1e-8 || rows.at(-1).end > end + 1e-8) fail("Choose a passage with complete notes.");
    return rows.map(({midi, start:at, end:off, confidence}) =>
      ({midi, start:Math.max(0, at - start), end:off - start, confidence}));
  }

  function changedPitches(original, edited, start, end) {
    const pitches = rows => rows.filter(n => n.end > start + 1e-8 && n.start < end - 1e-8).map(n => n.midi);
    return pitches(original).join() !== pitches(edited).join();
  }

  function validate(p, clip) {
    const {start, end, sourceDuration, pickup, practiceBpm, kind, line, review} = p;
    if (clip.source !== "passage" || review !== "checked" || !kinds.includes(kind) ||
      !["Vocal", "Riff", "Harmonica", "Melody"].includes(line) ||
      !Number.isInteger(practiceBpm) || practiceBpm < 20 || practiceBpm > 240 ||
      ![start,end,sourceDuration,pickup].every(Number.isFinite) || sourceDuration > 240.01 ||
      start < 0 || end <= start || end > sourceDuration + 1e-8 || pickup < 0 || pickup >= sourceDuration ||
      Math.abs(clip.duration - (end - start)) > 1e-8) fail();
    const section = clean(p.section, 48);
    const edition = clean(p.edition, 120);
    const reference = publicLink(p.reference);
    if (!section || !edition) fail("Identify the section and recording version.");
    if (p.reference && !reference) fail("Use a public HTTPS reference without credentials.");
    const original = timeline(p.original, sourceDuration);
    const edited = timeline(p.edited, sourceDuration);
    const selected = excerpt(edited, start, end);
    if (selected.length !== clip.notes.length || selected.some((n, i) =>
      Object.keys(n).some(key => n[key] !== clip.notes[i][key]))) fail("The study does not match the reviewed passage.");
    const changes = JSON.stringify(original) !== JSON.stringify(edited);
    const replaced = changedPitches(original, edited, start, end);
    if (replaced && p.acceptedEdits !== true) fail("Confirm the changed pitches in your passage.");
    const missing = selected.filter(n => {
      const hit = HarpAudioWorkshop.identify(n.midi + clip.shift);
      return !hit || (hit.bend && !clip.includeBends);
    }).length;
    if (missing && (!clip.keepRests || p.acceptedRests !== true)) fail("Confirm the missing notes as rests.");
    const part = clean(p.part || "", 160);
    if (/https?:\/\//i.test(part)) fail("Use the public link field for URLs.");
    return {recording:recording(p.recording), edition, reference, section, line, kind,
      part, review, start, end, sourceDuration, pickup, practiceBpm,
      original, edited, changes, missing, acceptedRests:!!missing, acceptedEdits:replaced};
  }

  function reopen(clip) {
    const {passage, ...draft} = clip;
    if (!passage) return draft;
    draft.notes = passage.edited.map(note => ({...note}));
    draft.duration = passage.sourceDuration;
    if (passage.kind === "Audio") delete draft.source;
    else draft.source = "midi";
    return draft;
  }

  function title(item, section, edition) {
    return [item.title.slice(0,30), item.artist.slice(0,18), edition.slice(0,12), section.slice(0,11)]
      .filter(Boolean).join(" · ").slice(0,80);
  }
  return {linked, recording, publicLink, validate, timeline, excerpt, changedPitches, reopen, title};
})();

"use strict";

const HarpProgress = (() => {
  const { lessons } = HarpCourse;
  const byId = (entries, id) => entries.find((entry) => entry.id === id);
  const recordKey = ({ lesson, date, score, bpm, note, phrase }) => JSON.stringify([lesson, date, score, bpm, note, phrase]);
  const mergeRecords = (a, b) => [...new Map([...a, ...b].map((record) => [recordKey(record), record])).values()];
  const mergePieces = (a, b) => [...new Map([...a, ...b].map((piece) => [piece.id, piece])).values()];
  const lengths = [5, 10, 20];
  const storageKey = "harmonica-studio-v1";
  const recallLessonId = "first-tune";
  const recallResults = { clean: "Clean on first try", cues: "Needed a cue on first try", revealed: "Revealed without scoring" };

  // Keep the first rating for each scope and local day, including across tabs and imports.
  function mergeSongReviews(...lists) {
    const seen = new Set();
    return lists.flat().sort((a, b) => Date.parse(a.date) - Date.parse(b.date)).filter(attempt => {
      const key = [attempt.song, attempt.phrase, attempt.day].join("/");
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  function songStatus(song, phrase = -1, now = new Date()) {
    const history = progress.songReviews.filter(r => r.song === song && r.phrase === phrase);
    const latest = history.at(-1);
    if (!latest) return { label: "New", due: false, streak: 0 };
    let streak = 0;
    for (let i = history.length - 1; i >= 0 && history[i].result === "clean"; i--) streak++;
    const next = new Date(latest.day + "T00:00:00");
    next.setDate(next.getDate() + [1, 1, 3, 7, 14][Math.min(4, streak)]);
    const due = now >= next;
    return { latest, next, due, streak, label: due ? "Due" : streak >= 2 ? "Learned" : "Improving" };
  }

  function mergePhraseReviews(...lists) {
    const firstByDay = new Map();
    for (const attempt of lists.flat().sort((a, b) => Date.parse(a.date) - Date.parse(b.date))) {
      if (!firstByDay.has(attempt.day)) firstByDay.set(attempt.day, attempt);
    }
    return [...firstByDay.values()];
  }

  function parseProgress(text) {
    const data = JSON.parse(text);
    if (!data || ![1, 2].includes(data.version) || !lengths.includes(data.duration)
      || (data.resume !== null && !byId(lessons, data.resume)) || !Array.isArray(data.records)) {
      throw new Error("Unrecognized backup");
    }
    const records = data.records.map((record) => {
      const lesson = record && byId(lessons, record.lesson);
      if (!lesson || typeof record.date !== "string" || !Number.isFinite(Date.parse(record.date))
        || !Number.isInteger(record.score) || record.score < 0 || record.score > lesson.check.total
        || !Number.isInteger(record.bpm) || record.bpm < 30 || record.bpm > 200
        || typeof record.note !== "string" || record.note.length > 500) throw new Error("Unrecognized practice entry");
      const { phrase } = record;
      if (phrase !== undefined && (!Number.isInteger(phrase) || !lesson.steps[2].phrases[phrase] || record.score > 1)) {
        throw new Error("Unrecognized phrase check");
      }
      return { lesson: record.lesson, date: record.date, score: record.score, bpm: record.bpm, note: record.note,
        ...(phrase !== undefined && { phrase }),
        ...(record.wholeRecall === true && lesson.id === recallLessonId && phrase === undefined
          && record.score >= lesson.check.target && { wholeRecall: true }) };
    });
    const phraseReviews = data.phraseReviews ?? [];
    if (!Array.isArray(phraseReviews) || !phraseReviews.every((attempt) =>
      attempt && typeof attempt.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(attempt.day)
      && typeof attempt.date === "string" && Number.isFinite(Date.parse(attempt.date))
      && Number.isInteger(attempt.bpm) && attempt.bpm >= 30 && attempt.bpm <= 200
      && typeof attempt.result === "string" && Object.hasOwn(recallResults, attempt.result))) throw new Error("Unrecognized opening review");
    if (data.version === 2 && !Array.isArray(data.pieces)) throw new Error("Unrecognized study backup");
    const pieces = (data.pieces || []).map(HarpAudioWorkshop.validateClip);
    const deletedStudyIds = data.deletedStudyIds ?? [];
    if (!Array.isArray(deletedStudyIds) || !deletedStudyIds.every(id => typeof id === "string"
      && /^clip-[a-f0-9-]{12,50}$/.test(id) && !byId(pieces, id))) {
      throw new Error("Unrecognized deleted studies");
    }
    const ids = new Set([...HarpCourse.songs, ...pieces].map(item => item.id));
    const set = data.setlist ?? [];
    if (!Array.isArray(set) || set.length > 5 || new Set(set.map(item => item?.id)).size !== set.length) {
      throw Error("Invalid performance set");
    }
    const setlist = set.map(({id, bpm}) => {
      if (!ids.has(id) || !Number.isInteger(bpm) || bpm < 20 || bpm > 240) throw Error("Invalid set tune");
      return {id, bpm};
    });
    const reviews = data.songReviews ?? [];
    if (!Array.isArray(reviews)) throw Error("Invalid song reviews");
    const songReviews = reviews.map(({song, phrase, day, date, bpm, result, trouble}) => {
      // Older attempts can reference a phrase removed by a later edit.
      const index = value => Number.isInteger(value) && value >= -1 && value < 1000;
      if (!ids.has(song) || !index(phrase) || !index(trouble)
        || typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)
        || new Date(day).toISOString().slice(0, 10) !== day
        || typeof date !== "string" || !Number.isFinite(Date.parse(date))
        || !Number.isInteger(bpm) || bpm < 20 || bpm > 240
        || typeof result !== "string" || !Object.hasOwn(recallResults, result)) throw Error("Invalid song review");
      return {song, phrase, day, date, bpm, result, trouble};
    });
    const archive = data.archived ?? [];
    if (!Array.isArray(archive) || !archive.every((id) => typeof id === "string" && byId(pieces, id))) {
      throw new Error("Unrecognized study archive");
    }
    const position = data.position;
    if (position != null && (!Number.isInteger(position.step) || !byId(lessons, data.resume)?.steps[position.step]
      || !Number.isInteger(position.bpm) || position.bpm < 30 || position.bpm > 200)) {
      throw new Error("Unrecognized lesson position");
    }
    return { version: 2, ...(position && { position: { step: position.step, bpm: position.bpm } }), duration: data.duration, resume: data.resume, records, pieces, archived: [...new Set(archive)],
      ...(deletedStudyIds.length && { deletedStudyIds: [...new Set(deletedStudyIds)] }),
      setlist, songReviews: mergeSongReviews(songReviews),
      phraseReviews: mergePhraseReviews(phraseReviews.map(({ day, date, bpm, result }) => ({ day, date, bpm, result }))) };
  }

  const progress = { version: 2, duration: 10, resume: null, records: [], pieces: [], archived: [], phraseReviews: [], songReviews: [], setlist: [] };
  const passed = (lesson) => progress.records.some((entry) => entry.phrase === undefined && entry.lesson === lesson.id && entry.score >= lesson.check.target);
  const resumeLesson = () => byId(lessons, progress.resume) || lessons.find((lesson) => !passed(lesson)) || lessons[0];

  let storageError = false;
  let pendingPlaceBase;
  let pendingDuration;
  const pendingStudies = new Map();
  const pendingArchivedImports = new Set();
  let pendingNewStudy = false;
  let pendingSetBase;

  function readStored() {
    const value = localStorage.getItem(storageKey);
    return value ? parseProgress(value) : null;
  }

  function copyPlace(source) {
    progress.resume = source.resume;
    if (source.position) progress.position = { ...source.position };
    else delete progress.position;
  }

  function refresh() {
    if (storageError) return;
    try {
      const saved = readStored();
      if (saved) {
        delete progress.position;
        delete progress.deletedStudyIds;
        Object.assign(progress, saved);
      }
    } catch {
      storageError = true;
    }
  }

  function placeKey(data) {
    return JSON.stringify([data?.resume, data?.position]);
  }

  // A stale tab or old backup must not bring a permanently deleted study back.
  function removeDeleted(snapshot, ids) {
    snapshot.pieces = snapshot.pieces.filter(piece => !ids.has(piece.id));
    snapshot.archived = snapshot.archived.filter(id => !ids.has(id));
    snapshot.setlist = snapshot.setlist.filter(item => !ids.has(item.id));
    snapshot.songReviews = snapshot.songReviews.filter(review => !ids.has(review.song));
    if (ids.size) snapshot.deletedStudyIds = [...ids];
  }

  // Only the lesson currently saved can advance. An explicit switch is the exception.
  function applyLessonChange({ activate, edit, record, activeCheck }) {
    const current = resumeLesson();
    if (activate) {
      progress.resume = activate.lesson;
      progress.position = { step: activate.step, bpm: activate.bpm };
    } else if (edit?.lesson === current.id) {
      progress.resume = current.id;
      progress.position = {
        step: edit.step ?? progress.position?.step ?? 0,
        bpm: edit.bpm ?? progress.position?.bpm ?? current.bpm
      };
    }
    if (!record) return;
    // Pin the inferred place before the new score changes which lessons count as passed.
    progress.resume ??= current.id;
    progress.records.push(record);
    const next = lessons[lessons.indexOf(current) + 1];
    if (activeCheck && record.phrase === undefined && record.lesson === current.id && record.score >= current.check.target && next) {
      // Only a full pass in the current lesson unlocks the guided handoff.
      // A preview or a stale tab can still save a score without changing the path.
      if (current.id === recallLessonId) record.wholeRecall = true;
      progress.resume = next.id;
      delete progress.position;
    }
  }

  function saveProgress(change = {}) {
    const { study, archiveChange, backup, duration, opening, deleteStudy } = change;
    let saved = null;
    let unreadable = false;
    try {
      saved = readStored();
    } catch {
      unreadable = true;
    }

    // A transfer merges studies. Another device's deletions never erase this device's work.
    const deleted = new Set([...(saved?.deletedStudyIds ?? []), ...(progress.deletedStudyIds ?? [])]);
    if (deleteStudy && (unreadable || !saved?.archived.includes(deleteStudy) || !byId(saved.pieces, deleteStudy))) return false;
    removeDeleted(progress, deleted);
    for (const id of deleted) {
      pendingStudies.delete(id);
      pendingArchivedImports.delete(id);
    }
    if (study && deleted.has(study.id)) return false;
    if (archiveChange && deleted.has(archiveChange.id)) return false;
    if (study) {
      pendingNewStudy ||= !byId(progress.pieces, study.id);
      pendingStudies.set(study.id, study);
    }

    // Retry unsaved edits unless a different tab has since moved the learner.
    if (saved) {
      if (pendingPlaceBase !== placeKey(saved)) copyPlace(saved);
      if (pendingDuration !== saved.duration) progress.duration = saved.duration;
    }
    const storedPieces = saved?.pieces ?? [];
    const existingPieces = mergePieces(progress.pieces, storedPieces);
    // Unrelated saves in an older tab must not undo newer set edits.
    const base = JSON.stringify(saved?.setlist ?? []);
    if (change.setlist) progress.setlist = change.setlist;
    else if (saved && pendingSetBase !== base) progress.setlist = saved.setlist;
    if (backup && !progress.setlist.length) progress.setlist = backup.setlist ?? [];
    const knownStored = new Set(storedPieces.map((piece) => piece.id));
    if (backup) {
      const known = new Set(existingPieces.map((piece) => piece.id));
      for (const id of backup.archived) {
        if (!known.has(id)) pendingArchivedImports.add(id);
      }
      const newDevice = !saved && !progress.records.length && !progress.phraseReviews.length && !progress.songReviews.length && !existingPieces.length
        && progress.resume === null && progress.duration === 10;
      progress.records = mergeRecords(progress.records, backup.records);
      progress.pieces = mergePieces(backup.pieces, existingPieces);
      if (newDevice) {
        copyPlace(backup);
        progress.duration = backup.duration;
      }
    } else progress.pieces = existingPieces;

    progress.records = mergeRecords(saved?.records ?? [], progress.records);
    progress.songReviews = mergeSongReviews(saved?.songReviews ?? [], progress.songReviews, backup?.songReviews ?? [], change.songReview ? [change.songReview] : []);
    progress.phraseReviews = mergePhraseReviews(saved?.phraseReviews ?? [], progress.phraseReviews, backup?.phraseReviews ?? [], opening ? [opening] : []);
    progress.pieces = mergePieces(progress.pieces, [...pendingStudies.values()]);
    if (duration !== undefined) progress.duration = duration;
    applyLessonChange(change);
    const archived = new Set(saved?.archived ?? progress.archived);
    for (const id of pendingArchivedImports) {
      if (!knownStored.has(id)) archived.add(id);
    }
    // Imported progress stays available for export even if browser storage is full.
    progress.archived = [...archived];
    if (archiveChange?.hide) archived.add(archiveChange.id);
    else if (archiveChange) archived.delete(archiveChange.id);

    removeDeleted(progress, deleted);

    if (unreadable) {
      storageError = true;
      return false;
    }
    try {
      const snapshot = { ...progress, archived: [...archived] };
      // Apply a new permanent deletion only after storage accepts it.
      if (deleteStudy) deleted.add(deleteStudy);
      removeDeleted(snapshot, deleted);
      localStorage.setItem(storageKey, JSON.stringify(snapshot));
      Object.assign(progress, snapshot);
      pendingStudies.clear();
      pendingArchivedImports.clear();
      pendingPlaceBase = undefined;
      pendingDuration = undefined;
      pendingSetBase = undefined;
      storageError = false;
    } catch {
      pendingSetBase = JSON.stringify(progress.setlist) === base ? undefined : base;
      pendingPlaceBase = placeKey(saved) !== placeKey(progress) ? placeKey(saved) : undefined;
      pendingDuration = saved?.duration !== progress.duration ? saved?.duration : undefined;
      storageError = true;
    }
    if (!storageError && pendingNewStudy) {
      pendingNewStudy = false;
      HarpOnboarding.record("import");
    }
    return !storageError;
  }

  function firstTuneReview(now = new Date()) {
    const pass = progress.records.reduce((last, entry) =>
      entry.wholeRecall && (!last || Date.parse(entry.date) > Date.parse(last.date)) ? entry : last, null);
    if (!pass) return null;
    const memory = songStatus("hot-cross-buns", -1, now);
    if (memory.latest && Date.parse(memory.latest.date) >= Date.parse(pass.date)) {
      return { due: memory.due, bpm: memory.latest.bpm, next: memory.next };
    }
    const next = new Date(pass.date);
    next.setHours(0, 0, 0, 0);
    next.setDate(next.getDate() + 1);
    return { due: now >= next, bpm: pass.bpm, next, pending: true };
  }

  function dueReviews(records, now = Date.now()) {
    const whole = records.some(entry => entry.wholeRecall);
    return lessons.flatMap((lesson) => {
      if (whole && lesson.id === recallLessonId) return [];
      const recentDays = new Map();
      for (const entry of records) {
        if (entry.phrase !== undefined || entry.lesson !== lesson.id) continue;
        const date = new Date(entry.date);
        date.setHours(0, 0, 0, 0);
        if (!recentDays.has(date.getTime())) recentDays.set(date.getTime(), entry);
      }
      const days = [...recentDays.values()];
      if (!days.length) return [];
      const firstMiss = days.findIndex((entry) => entry.score < lesson.check.target);
      const streak = firstMiss < 0 ? days.length : firstMiss;
      const gap = [1, 1, 3, 7, 14][Math.min(4, streak)];
      const target = new Date(days[0].date);
      target.setHours(0, 0, 0, 0);
      const due = target.setDate(target.getDate() + gap);
      return due <= now ? [{ lesson, due, bpm: days[0].bpm }] : [];
    }).sort((a, b) => a.due - b.due);
  }

  return { progress, lengths, recallLessonId, recallResults, parseProgress, saveProgress, passed, resumeLesson,
    dueReviews, firstTuneReview, songStatus, refresh, get storageError() { return storageError; } };
})();

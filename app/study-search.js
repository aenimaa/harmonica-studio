"use strict";

const HarpStudySearch = (() => {
  const fold = (text) => text.normalize("NFKD").replace(/[\p{M}’']/gu, "").replace(/ı/g, "i").toLowerCase();

  // Use the playable tab after transposition and rest substitution. A range can skip holes.
  function noteInfo(phrases) {
    const holes = new Set();
    let bends = false;
    for (const { events } of phrases) {
      for (const note of events) {
        if (note.midi === null || !note.hole) continue;
        holes.add(note.hole);
        if (note.bend) bends = true;
      }
    }
    return { holes: [...holes], bends };
  }

  function songInfo(song) {
    return {
      title: song.title, detail: song.description, hints: [song.category, song.origin].join(" "),
      ...noteInfo(song.phrases)
    };
  }

  function matcher(query, technique) {
    const requested = new Set();
    const words = fold(query).replace(/\bholes?\s+(\d+)(?:\s*[-–—]\s*(\d+))?\b/g, (_, first, last = first) => {
      const low = Math.min(Number(first), Number(last));
      const high = Math.max(Number(first), Number(last));
      if (low < 1 || high > 10) requested.add(0);
      else for (let hole = low; hole <= high; hole++) requested.add(hole);
      return " ";
    }).trim().split(/\s+/).filter(Boolean);

    return (item) => {
      if (technique === "straight" && item.bends !== false) return false;
      if (technique === "bends" && item.bends !== true) return false;
      for (const hole of requested) if (!item.holes?.includes(hole)) return false;
      if (!words.length) return true;
      const text = fold([item.title, item.meta, item.detail, item.hints].join(" "));
      return words.every((word) => text.includes(word));
    };
  }

  return { noteInfo, songInfo, matcher };
})();

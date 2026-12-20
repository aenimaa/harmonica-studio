"use strict";

const HarpMelodyBackup = (() => {
  const version = "harp-melody-progress-1";
  const limit = 256 * 1024;
  const defaults = {star:false, mastered:false, stage:0, speed:1, line:-1, index:0, last:0};
  const between = (n, low, high) => Number.isSafeInteger(n) && low <= n && n <= high;
  function check(ok) {
    if (!ok) throw Error("Invalid progress");
  }
  function shape(obj, fields) {
    check(obj && typeof obj === "object" && !Array.isArray(obj) &&
      Object.keys(obj).length === fields.length && fields.every(key => Object.hasOwn(obj, key)));
  }

  // Local IDs may contain titles. Use the same anonymous slots as the phone.
  // Check slot order and phrase boundaries before applying any saved positions.
  async function edition(songs) {
    const pitches = songs.map(song => song.lines.map(line => line.map(event => event.midi)));
    const data = new TextEncoder().encode(JSON.stringify(pitches));
    const bytes = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2, "0")).join("");
  }

  function validate(song, value) {
    shape(value, Object.keys(defaults));
    const {star, mastered, stage, speed, line, index, last} = value;
    check(typeof star === "boolean" && typeof mastered === "boolean");
    check(between(stage, 0, 4) && [.5, .7, .85, 1].includes(speed));
    check(between(line, -1, song.lines.length - 1));
    const length = line < 0 ? song.lines.reduce((sum, arr) => sum + arr.length, 0) : song.lines[line].length;
    check(between(index, 0, length - 1) && between(last, 0, Date.now() + 86400000));
    return value;
  }

  async function serialize(songs, progress) {
    const entries = {};
    for (const [i, song] of songs.entries()) {
      if (!Object.hasOwn(progress, song.id)) continue;
      const local = {...defaults, ...progress[song.id]};
      const data = Object.fromEntries(Object.keys(defaults).map(key => [key, local[key]]));
      entries["track-" + (i + 1)] = validate(song, data);
    }
    return JSON.stringify({version, edition:await edition(songs), entries});
  }

  async function restore(songs, text, read) {
    check(typeof text === "string" && text.length <= limit);
    const backup = JSON.parse(text);
    shape(backup, ["version", "edition", "entries"]);
    check(backup.version === version && backup.edition === await edition(songs));
    const entries = backup.entries;
    check(entries && typeof entries === "object" && !Array.isArray(entries));
    const next = {...read()};
    for (const [slot, entry] of Object.entries(entries)) {
      check(/^track-[1-9]\d*$/.test(slot));
      const song = songs[Number(slot.slice(6)) - 1];
      check(song);
      validate(song, entry);
      const old = next[song.id];
      next[song.id] = {
        ...old, ...(old && old.last >= entry.last ? old : entry),
        star:entry.star || !!old?.star,
        mastered:entry.mastered || !!old?.mastered
      };
    }
    return next;
  }

  function mount(container, songs, read, commit) {
    const panel = document.createElement("details");
    panel.id = "mb-panel";
    panel.innerHTML = `
      <summary style="cursor:pointer;color:var(--quiet);font-size:14px;padding-block:10px">Back up progress</summary>
      <p>Save stars, mastery and your place. The file uses track numbers and contains no music. Restore keeps the latest position and combines stars and mastery.</p>
      <section>
        <button type="button" id="mb-export">Save backup</button>
        <button type="button" id="mb-import">Restore backup</button>
        <input type="file" id="mb-file" hidden accept=".json,application/json">
      </section>
      <p role="status"></p>`;
    const heading = container.querySelector(".ml-heading");
    if (heading) heading.after(panel);
    else container.append(panel);
    const status = panel.querySelector("[role=status]");
    const file = panel.querySelector("input");
    const save = panel.querySelector("#mb-export");
    const open = panel.querySelector("#mb-import");
    save.onclick = async () => {
      try {
        const text = await serialize(songs, read());
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([text], {type:"application/json"}));
        a.download = "melody-progress.json";
        panel.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
        status.textContent = "Backup ready. Keep the file private.";
      } catch {
        status.textContent = "Couldn’t save the backup.";
      }
    };
    open.onclick = () => file.click();
    file.onchange = async () => {
      const selected = file.files[0];
      if (!selected) return;
      file.value = "";
      let next;
      try {
        check(selected.size <= limit);
        next = await restore(songs, await selected.text(), read);
      } catch {
        status.textContent = "Choose a progress backup from this melody collection.";
        return;
      }
      if (!panel.isConnected || container.hidden) return;
      try {
        commit(next);
      } catch {
        status.textContent = "Storage unavailable. Progress was not restored.";
        return;
      }
      const current = container.querySelector("#mb-panel");
      current.open = true;
      current.querySelector("[role=status]").textContent = "Progress restored.";
      current.querySelector("#mb-import").focus();
    };
  }
  return {mount, serialize, restore};
})();

if (typeof module !== "undefined") module.exports = HarpMelodyBackup;

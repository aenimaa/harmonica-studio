"use strict";

const HarpMelodyGuide = (() => {
  const stages = [
    ["Listen", "Hear the tune once. Find where it breathes."],
    ["Watch", "Trace the holes and breath changes."],
    ["Follow", "Play along. Match the length of each note."],
    ["Play alone", "Sound off. Play with the moving highlight."],
    ["Recall", "Sound off. Play from memory, then check the tab."]
  ];

  function mount(container, api) {
    let active = true;
    let finished = false;
    let revealed = false;
    let usedHint = false;
    let started = false;
    let cleanRecall = false;
    let previousLine = api.read().line;
    const root = document.createElement("div");
    root.className = "melody-guide";
    const strip = document.createElement("div");
    strip.className = "mg-stages";
    strip.setAttribute("role", "group");
    strip.setAttribute("aria-label", "Practice stage");
    const cue = document.createElement("p");
    cue.setAttribute("role", "status");
    const actions = document.createElement("div");
    actions.className = "mg-actions";
    root.append(strip, cue, actions);
    container.replaceChildren(root);

    function button(parent, action, text, click) {
      const el = document.createElement("button");
      el.type = "button";
      el.dataset.guide = action;
      el.textContent = text;
      el.onclick = click;
      parent.append(el);
      return el;
    }

    const tabs = stages.map(([label], i) => {
      const el = button(strip, "stage", label, () => move(i));
      el.dataset.stage = i;
      return el;
    });

    const again = button(actions, "again", "Repeat", () => {
      api.stop();
      reset();
      api.play();
    });
    const reveal = button(actions, "reveal", "Reveal tab", () => {
      revealed = !revealed;
      if (revealed && !finished) {
        usedHint = true;
        cleanRecall = false;
      }
      refresh();
    });
    const next = button(actions, "next", "Next", () => {
      const { stage, line } = api.read();
      if (stage < 4) {
        move(stage + 1);
      } else if (line >= 0) {
        const nextLine = line + 1 < api.song.lines.length ? line + 1 : -1;
        api.choose(nextLine);
        move(nextLine < 0 ? 4 : 0);
      }
    });
    const master = button(actions, "master", "I played it from memory", () => {
      const { stage, line } = api.read();
      if (!active || stage !== 4 || line !== -1 || !finished || !cleanRecall) return;
      api.update({ mastered: true });
      refresh();
    });

    function move(stage) {
      api.stop();
      api.loop(false);
      clearAttempt();
      const { stage: prior, speed } = api.read();
      api.update({ stage });
      // Slow the demonstration, then build speed as the learner advances.
      if (stage === 1) api.setSpeed(.5);
      else if (stage === prior + 1 && stage >= 2) {
        api.setSpeed(Math.min([1, .5, .7, .85, 1][stage],
          [.5, .7, .85, 1].find(rate => rate > speed) || 1));
      }
      refresh();
    }

    function refresh() {
      if (!active) return;
      const { stage, line, mastered } = api.read();
      if (line !== previousLine) {
        previousLine = line;
        clearAttempt();
      }
      const recall = stage === 4;
      const whole = line === -1;
      tabs.forEach((tab, i) => tab.setAttribute("aria-pressed", String(i === stage)));
      again.textContent = whole ? "Repeat" : "Repeat line";
      reveal.hidden = !recall;
      reveal.textContent = revealed ? "Hide tab" : "Reveal tab";
      next.hidden = recall && whole;
      next.textContent = !recall ? "Next · " + stages[stage + 1][0] :
        line + 1 < api.song.lines.length ? "Next line" : "Recall all";
      master.hidden = !recall || !whole || !finished || mastered || !cleanRecall;
      cue.textContent = recall && whole && mastered ? "✓ Mastered · Play again to keep it fresh." :
        recall && usedHint ? "Hint used. Repeat to try again from memory." :
        recall && finished && whole && !cleanRecall ? "Repeat from the start to check your memory." :
        recall && finished ? whole ? "Did you play the whole tune from memory?" : "Check this line or move on." :
        recall && revealed ? "Compare the notes. Repeat to try again from memory." : stages[stage][1];
      api.display({ hidden: recall && !revealed, muted: stage >= 3, listen: stage === 0 });
    }

    function clearAttempt() {
      finished = revealed = usedHint = started = cleanRecall = false;
    }

    function reset() {
      if (!active) return;
      clearAttempt();
      refresh();
    }

    function begin(index) {
      if (!active || started) return;
      const { stage, line } = api.read();
      if (finished) usedHint = revealed;
      finished = false;
      started = true;
      cleanRecall = stage === 4 && line === -1 && index === 0 && !usedHint && !revealed;
      refresh();
    }

    function finish() {
      if (!active || finished) return;
      started = false;
      finished = true;
      refresh();
    }

    refresh();
    return {
      begin, reset, finish, refresh,
      destroy() {
        active = false;
        root.remove();
      }
    };
  }
  return { mount };
})();

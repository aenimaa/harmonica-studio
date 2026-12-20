"use strict";

const HarpLessonCues = (() => {
  const sharedCues = new Map([
    ["two-blows", "isolate"], ["anchor-feel", "anchor"], ["scale-top", "reverse-seven"]
  ]);

  function element(document, tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function grip(document, diagram) {
    const hold = element(document, "div", "lesson-cue-grip");
    const instrument = element(document, "span", "lesson-cue-instrument");
    instrument.append(element(document, "span", "", "1"), element(document, "strong", "", "4"), element(document, "span", "", "10"));
    hold.append(
      element(document, "span", "lesson-cue-finger lesson-cue-index", "Index"),
      instrument,
      element(document, "span", "lesson-cue-finger lesson-cue-thumb", "Thumb")
    );
    diagram.append(hold);
    return "Numbers face up. Index finger above the left end, thumb below.";
  }

  const paths = new Map([
    ["isolate", [[3, 4, 5], [4], "Keep the airflow on 4. Neighboring holes 3 and 5 stay quiet."]],
    ["anchor", [[1, 2, 3, 4], [4], "Find the stamped 4 by counting from the left edge."]],
    ["right-and-back", [[4, "→", 5, "↩", 4], [4, 5], "Play 4, slide the harp left for 5, then return to 4. Pause your breath during each move."]],
    ["right", [[4, "→", 5], [4, 5], "Find stamped 4, then move one hole right to start on 5."]],
    ["reach-six", [[4, "→", 5, "→", 6], [4, 6], "From stamped 4, count two spaces to 6."]],
    ["five-to-six", [[5, "→", 6], [5, 6], "Practice the move from 5 to 6 on its own."]],
    ["skip-five", [[4, "→", 5, "→", 6], [4, 6], "Move from 4 to 6 without sounding hole 5."]]
  ]);

  function showPath(document, diagram, [holes, landmarks, caption]) {
    for (const hole of holes) {
      const style = typeof hole === "string" ? "arrow" : landmarks.includes(hole) ? "landmark" : "neighbor";
      diagram.append(element(document, "span", "lesson-cue-tile lesson-cue-" + style, String(hole)));
    }
    return caption;
  }

  function showTabs(document, diagram, events) {
    const spoken = [];
    for (const { hole, breath, beats = 1 } of events) {
      const arrow = breath === "blow" ? "↑" : "↓";
      const tile = element(document, "span", "lesson-cue-tile lesson-cue-" + (hole ? breath : "rest"), hole ? hole + arrow : "–");
      if (beats > 1) tile.append(element(document, "small", "lesson-cue-count", String(beats)));
      diagram.append(tile);
      const event = hole ? "hole " + hole + " " + breath : "rest";
      spoken.push(beats === 1 ? event : event + " for " + beats + " beats");
    }
    return spoken.join(", ");
  }

  function pulse(document, diagram, kind) {
    const counts = kind === "short-attacks" ? ["1", "&", "2", "&"] : ["1", "2", "3", "4"];
    if (kind === "four-count") diagram.classList.add("lesson-cue-hold");
    for (const count of counts) diagram.append(element(document, "span", "lesson-cue-tile lesson-cue-beat", count));
    return kind === "short-attacks"
      ? "Make four gentle starts over two beats: one and, two and."
      : "Keep 4 blow sounding for all four counts.";
  }

  function hands(document, diagram, kind) {
    for (let count = 1; count <= 4; count++) {
      const open = kind !== "hand-cup" && count > 2;
      const cell = element(document, "span", "lesson-cue-tile hand-count" + (open ? " hand-open" : ""), count);
      cell.append(element(document, "small", "", open ? "Open" : "Cup"));
      diagram.append(cell);
    }
    return kind === "hand-cup" ? "Keep a loose cup for four counts on 4 blow. Rest for four."
      : "On the four-count 4 blow, keep the cup closed for 1 and 2. Open it for 3 and 4.";
  }

  function pitches(document, diagram, events) {
    const labels = [];
    for (const note of events.filter(event => event.hole)) {
      const name = HarpCourse.noteName(note.midi);
      const cell = element(document, "span", "lesson-cue-tile pitch-point" + (note.bend ? " lowered" : ""), name);
      cell.append(element(document, "small", "", note.bend ? "4↓′" : "4↓"));
      diagram.append(cell);
      labels.push(name);
    }
    return "Draw on 4 for two counts per pitch · " + labels.join(" → ") + ".";
  }

  function blues(document, diagram, kind) {
    // Chord roots mark the form. Passing notes in bars 4 and 8 differ from the root.
    const roots = ["I", "I", "I", "I", "IV", "IV", "I", "I", "V", "IV", "I", "I"];
    const tabs = { I: "6↑", IV: "4↑", V: "4↓" };
    const changes = [];
    diagram.classList.add("blues-grid");
    for (let bar = kind === "blues-ending" ? 9 : 1; bar <= 12; bar++) {
      const root = roots[bar - 1];
      const change = bar > 1 && root !== roots[bar - 2];
      if (change) changes.push(bar + " · " + tabs[root]);
      const cell = element(document, "span", "lesson-cue-tile" + (change ? " lesson-cue-blow" : ""), bar);
      cell.append(element(document, "small", "", root), element(document, "strong", "", change ? tabs[root] : "·"));
      diagram.append(cell);
    }
    return "Four beats per bar. Change on beat 1 of bars " + changes.join(", ") + ".";
  }

  function motionDrill(document, figure) {
    const drill = element(document, "div", "lesson-motion-drill");
    drill.dataset.motionDrill = "";
    const controls = element(document, "div", "lesson-motion-controls");
    const rows = element(document, "div", "lesson-motion-rows");
    rows.setAttribute("role", "status");
    const buttons = ["phrase", "movement"].map((mode) => {
      const button = element(document, "button", "button toggle", mode === "phrase" ? "Song opening" : "Movement only");
      button.type = "button";
      button.dataset.motionMode = mode;
      button.addEventListener("click", () => selectMode(mode));
      return button;
    });
    controls.append(...buttons);

    function move(notes, label, instruction) {
      const row = element(document, "div", "lesson-motion-row");
      const diagram = element(document, "div", "lesson-cue-visual");
      diagram.setAttribute("aria-hidden", "true");
      const spoken = showTabs(document, diagram, notes.slice(0, 1));
      diagram.append(element(document, "span", "lesson-cue-tile lesson-cue-arrow", "→"));
      const target = showTabs(document, diagram, notes.slice(1));
      row.append(diagram, element(document, "span", "sr-only", spoken + " to " + target + ". "),
        element(document, "strong", "", label), element(document, "span", "lesson-motion-instruction", instruction));
      rows.append(row);
    }

    function selectMode(mode) {
      buttons.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.motionMode === mode)));
      rows.replaceChildren();
      if (mode === "movement") {
        move([{ hole: 5, breath: "blow" }, { hole: 4, breath: "blow" }], "Just the slide", "Pause, slide the harp right one hole, then blow again. Switch back to Song opening to add the draw.");
      } else {
        move([{ hole: 5, breath: "blow" }, { hole: 4, breath: "draw" }], "Move and reverse", "Keep your lips still. Slide the harp right one hole and draw.");
        move([{ hole: 4, breath: "draw" }, { hole: 4, breath: "blow", beats:2 }], "Reverse in place", "Stay on 4. Blow for two counts.");
      }
    }

    drill.append(controls, rows);
    figure.append(drill);
    selectMode("phrase");
  }

  function render(step, container) {
    if (!container) return;
    container.replaceChildren();
    if (!step) return;

    const document = container.ownerDocument;
    const figure = element(document, "figure", "lesson-cue");
    const diagram = element(document, "div", "lesson-cue-visual");
    diagram.setAttribute("aria-hidden", "true");
    const kind = sharedCues.get(step.cueId) || step.cueId;
    const events = step.phrases.flatMap(phrase => phrase.events);
    figure.dataset.cueId = step.cueId;
    let caption;
    if (kind === "grip") {
      caption = grip(document, diagram);
    } else if (paths.has(kind)) {
      caption = showPath(document, diagram, paths.get(kind));
    } else if (kind.startsWith("hand-")) {
      caption = hands(document, diagram, kind);
    } else if (kind.startsWith("bend-") || kind === "draw-reference") {
      caption = pitches(document, diagram, events);
    } else if (kind === "blues-ending" || kind === "blues-bars") {
      caption = blues(document, diagram, kind);
    } else if (kind === "one-hole-breath" || kind === "repeat-switch") {
      caption = "Keep the harp still · " + showTabs(document, diagram, events.slice(0, 3)) + ".";
    } else if (kind === "reverse-seven" || kind === "six-breath") {
      caption = "Stay on one hole · " + showTabs(document, diagram, events.slice(kind === "six-breath" ? -3 : -2)) + ".";
    } else if (["high-hold", "verse-hold", "twinkle-hold", "buns-return", "mary-finish", "ode-return", "rock-answer"].includes(kind)) {
      const phrase = kind === "high-hold" ? step.phrases[0] : step.phrases.at(-1);
      caption = "Landing · " + showTabs(document, diagram, phrase.events.slice(-3)) + ".";
    } else if (kind === "compare-endings" || kind.startsWith("set-")) {
      const ending = kind === "compare-endings" || kind === "set-endings";
      const notes = step.phrases.map(p => p.events.at(ending ? -1 : 0));
      caption = (ending ? "Last" : "First") + " notes · " + showTabs(document, diagram, notes) + ".";
    } else if (kind === "four-count" || kind === "short-attacks") {
      caption = pulse(document, diagram, kind);
    } else {
      caption = "Starting notes · " + showTabs(document, diagram, events.slice(0, 4)) + ".";
    }
    figure.append(diagram, element(document, "figcaption", "lesson-cue-caption", caption));
    if (kind === "slide-draw" || kind === "right") motionDrill(document, figure);
    container.append(figure);
  }

  function renderRetry(issue, note, container) {
    const { hole, breath } = note;
    const document = container.ownerDocument;
    const figure = element(document, "figure", "lesson-cue");
    const diagram = element(document, "div", "lesson-cue-visual");
    diagram.setAttribute("aria-hidden", "true");
    let caption;
    let instruction;

    if (issue === "neighbors") {
      const holes = [hole - 1, hole, hole + 1].filter((number) => number >= 1 && number <= 10);
      caption = showPath(document, diagram, [holes, [hole], "Hole " + hole + " sounds. Adjacent holes stay quiet."]);
      diagram.append(element(document, "span", "lesson-cue-tile lesson-cue-arrow", "↔"));
      instruction = "Line up on " + hole + ". Nudge the harp slightly sideways, then try the same note again.";
    } else {
      const retryNote = { hole, breath: issue === "draw" ? "draw" : breath };
      showTabs(document, diagram, [retryNote]);
      const direction = retryNote.breath === "blow" ? "breathe out" : "breathe in";
      diagram.append(element(document, "span", "lesson-cue-caption", direction + " gently"));
      caption = "Hole " + hole + " · " + direction + " gently.";
      instruction = issue === "draw"
        ? "Let your jaw drop slightly and breathe in gently for one count."
        : "Rest the cover plates a little farther inside your relaxed lips. Try the same note again.";
    }
    figure.append(diagram, element(document, "figcaption", "lesson-cue-caption", caption));
    container.replaceChildren(figure);
    return instruction;
  }

  function renderMovement(movement, container) {
    container.replaceChildren();
    container.hidden = !movement;
    if (!movement) return;

    const { from, to } = movement;
    const slide = to > from ? "left" : "right";
    const document = container.ownerDocument;
    const title = element(document, "h3", "", "See the move");
    title.id = "move-example-title";
    const picture = element(document, "div", "move-example-picture");
    picture.setAttribute("aria-hidden", "true");
    const lips = element(document, "span", "move-example-lips", "Lips stay here");
    const holes = element(document, "div", "move-example-holes");
    const direction = element(document, "span", "move-example-direction");
    picture.append(lips, holes, direction);
    const caption = element(document, "p", "move-example-caption");
    caption.setAttribute("role", "status");
    const controls = element(document, "div", "move-example-controls");
    const frames = [from, to];
    const buttons = frames.map((hole, index) => {
      const button = element(document, "button", "button toggle", (index === 0 ? "Start on " : "Slide to ") + hole);
      button.type = "button";
      button.addEventListener("click", () => selectFrame(index));
      return button;
    });
    controls.append(...buttons);
    const explanation = element(document, "div", "move-example-explanation");
    explanation.append(caption, controls);
    container.append(title, picture, explanation);

    function selectFrame(index) {
      const hole = frames[index];
      buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
      holes.replaceChildren();
      for (const number of [hole - 1, hole, hole + 1]) {
        const active = number === hole;
        const label = active ? number + "↑" : number >= 1 && number <= 10 ? String(number) : "";
        holes.append(element(document, "span", "lesson-cue-tile lesson-cue-" + (active ? "blow" : "neighbor"), label));
      }
      direction.textContent = index === 0 ? "Harp in starting position" : (slide === "left" ? "←" : "→") + " Harp slides " + slide;
      caption.textContent = index === 0
        ? "Line up hole " + from + " with your lips and blow gently."
        : "Keep your lips still. Slide the harp " + slide + " until " + to + " lines up, then blow gently.";
    }
    selectFrame(0);
  }

  return { render, renderRetry, renderMovement };
})();

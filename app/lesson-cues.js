"use strict";

const HarpLessonCues = (() => {
  const visualForStep = new Map([
    ["Hold the harp", "grip"],
    ["Make one sound", "isolate"],
    ["Find 4 again", "anchor"],
    ["Start with a blow", "isolate"],
    ["Reverse your breath", "one-hole-breath"],
    ["Keep the harp still", "one-hole-breath"],
    ["Find 4 by feel", "anchor"],
    ["Move one space", "right-and-back"],
    ["Recall the opening", "right"],
    ["Add the middle", "short-attacks"],
    ["Find the three holes", "reach-six"],
    ["Add the answer", "five-to-six"],
    ["Learn the ending", "four-count"],
    ["Reverse on 7", "reverse-seven"],
    ["Climb the scale", "reverse-seven"],
    ["Aim across one hole", "skip-five"],
    ["Connect the opening", "six-breath"]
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
    instrument.append(element(document, "span", "", "1"), element(document, "span", "", "10"));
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

  const breathPatterns = new Map([
    ["one-hole-breath", [[4, "blow"], [4, "draw"], [4, "blow"]]],
    ["reverse-seven", [[7, "draw"], [7, "blow"]]],
    ["six-breath", [[6, "draw"], [6, "draw"], [6, "blow"]]]
  ]);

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

  function render(step, container) {
    if (!container) return;
    container.replaceChildren();
    if (!step) return;

    const document = container.ownerDocument;
    const figure = element(document, "figure", "lesson-cue");
    const diagram = element(document, "div", "lesson-cue-visual");
    diagram.setAttribute("aria-hidden", "true");
    const kind = step.tipVisual || visualForStep.get(step.title);
    let caption;
    if (kind === "grip") {
      caption = grip(document, diagram);
    } else if (paths.has(kind)) {
      caption = showPath(document, diagram, paths.get(kind));
    } else if (breathPatterns.has(kind)) {
      const events = breathPatterns.get(kind).map(([hole, breath]) => ({ hole, breath }));
      caption = "Stay on one hole · " + showTabs(document, diagram, events) + ".";
    } else if (kind === "four-count" || kind === "short-attacks") {
      caption = pulse(document, diagram, kind);
    } else {
      const events = step.phrases?.[0]?.events?.slice(0, 4);
      if (!events?.length) return;
      caption = "Starting notes · " + showTabs(document, diagram, events) + ".";
    }
    figure.append(diagram, element(document, "figcaption", "lesson-cue-caption", caption));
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
      instruction = "Use the stamped " + hole + " to line up. Nudge the harp a tiny amount until you hear one note.";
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

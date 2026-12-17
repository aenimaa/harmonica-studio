"use strict";

const HarpCourse = (() => {
  const blow = [66, 70, 73, 78, 82, 85, 90, 94, 97, 102];
  const draw = [68, 73, 77, 80, 83, 87, 89, 92, 95, 99];
  const names = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
  const noteName = (midi) => {
    const pitch = midi === 77 || midi === 89 ? "E♯" : names[midi % 12];
    return pitch + (Math.floor(midi / 12) - 1);
  };
  const events = (pattern) => pattern.trim().split(/\s+/).map((token) => {
    const [sign, length = "1"] = token.split(":");
    const beats = Number(length);
    if (sign === "r") return { midi: null, beats };
    const [signedHole, bendValue = "0"] = sign.split("~");
    const hole = Math.abs(Number(signedHole));
    const bend = Number(bendValue);
    const breath = Number(signedHole) > 0 ? "blow" : "draw";
    return { hole, breath, midi: (breath === "blow" ? blow : draw)[hole - 1] - bend, beats, bend };
  });
  const phrase = (title, pattern) => ({ title, events: events(pattern) });
  const ref = (title, href) => ({ title, href });
  const references = {
    single: ref("Tomlin Leckie · Clean single notes (video)", "https://www.tomlinharmonicalessons.com/how-to-play-single-notes-on-harmonica/"),
    breath: ref("Harmonica.com · Your very first lesson (video)", "https://www.harmonica.com/your-very-first-harmonica-lesson/"),
    gentle: ref("Tomlin Leckie · Relax and play gently", "https://www.tomlinharmonicalessons.com/the-most-important-harmonica-lesson-relax-and-play-gently/"),
    rhythm: ref("Tomlin Leckie · Rhythmic harmonica (lesson)", "https://www.tomlinharmonicalessons.com/solo-rhythmic-harmonica-playing-beginners/"),
    hohner: ref("HOHNER · Richter note layout (F♯ chart)", "https://hohner.de/fileadmin/documents/instruments/harmonicas/hohner-harmonicas-catalog.pdf#page=30"),
    guide: ref("MuseScore · Read hole tabs and note names", "https://musescore.com/articles/materials/harmonica/how-to-play-harmonica"),
    buns: ref("Harptabs · Hot Cross Buns reference tab", "https://harptabs.com/tab/35/hot-cross-buns"),
    mary: ref("Learn the Harmonica · Mary tab and demo", "https://www.learntheharmonica.com/post/mary-had-a-little-lamb-harmonica"),
    twinkle: ref("MakeAudio · Twinkle tab and note chart", "https://makeaudio.app/harmonica-notes"),
    ode: ref("Mutopia · Beethoven melody score", "https://www.ibiblio.org/mutopia/ftp/BeethovenLv/ode/ode-let.pdf"),
    rock: ref("Will Wilde · Rock harmonica lesson", "https://www.tomlinharmonicalessons.com/introduction-to-rock-harmonica-with-will-wilde/")
  };

  const songs = [
    {
      id: "hot-cross-buns", title: "Hot Cross Buns", origin: "Traditional", category: "Starter", range: "4–5",
      description: "Three notes. One small slide.", bpm: 64, refs: [references.buns, ref("Carnegie Hall · Hot Cross Buns score", "https://www.carnegiehall.org/uploadedFiles/Resources_and_Components/PDF/WMI/Toolbox_Grade3_FormativeAssessment_FormandDesign.pdf#page=5")],
      phrases: [
        phrase("Opening", "5 -4 4:2 5 -4 4:2"),
        phrase("Little pulses", "4:0.5 4:0.5 4:0.5 4:0.5 -4:0.5 -4:0.5 -4:0.5 -4:0.5"),
        phrase("Return", "5 -4 4:2")
      ]
    },
    {
      id: "mary", title: "Mary Had a Little Lamb", origin: "Traditional", category: "Starter", range: "4–6",
      description: "Add hole 6 and keep a steady pulse.", bpm: 70, refs: [references.mary, references.guide],
      phrases: [
        phrase("Opening", "5 -4 4 -4 5 5 5:2"),
        phrase("Answer", "-4 -4 -4:2 5 6 6:2"),
        phrase("Return", "5 -4 4 -4 5 5 5 5"),
        phrase("Ending", "-4 -4 5 -4 4:4")
      ]
    },
    {
      id: "twinkle", title: "Twinkle, Twinkle, Little Star", origin: "Traditional French melody", category: "Starter", range: "4–6",
      description: "Make the jump from hole 4 to hole 6.", bpm: 68, refs: [references.twinkle],
      phrases: [
        phrase("Opening", "4 4 6 6 -6 -6 6:2"),
        phrase("Step down", "-5 -5 5 5 -4 -4 4:2"),
        phrase("Middle (twice)", "6 6 -5 -5 5 5 -4:2 6 6 -5 -5 5 5 -4:2"),
        phrase("Return", "4 4 6 6 -6 -6 6:2 -5 -5 5 5 -4 -4 4:2")
      ]
    },
    {
      id: "ode", title: "Ode to Joy", origin: "Ludwig van Beethoven", category: "Starter", range: "3–6",
      description: "Connect longer phrases and add 5 draw.", bpm: 76, refs: [references.ode, ref("Every Instrument · Ode to Joy tab", "https://everyinstrument.com/ode-to-joy/harmonica/")],
      phrases: [
        phrase("Opening", "5 5 -5 6 6 -5 5 -4 4 4 -4 5 5:1.5 -4:0.5 -4:2"),
        phrase("Second ending", "5 5 -5 6 6 -5 5 -4 4 4 -4 5 -4:1.5 4:0.5 4:2"),
        phrase("Bridge", "-4 -4 5 4 -4 5:0.5 -5:0.5 5 4 -4 5:0.5 -5:0.5 5 -4 4 -4 3:2"),
        phrase("Final return", "5 5 -5 6 6 -5 5 -4 4 4 -4 5 -4:1.5 4:0.5 4:2")
      ]
    },
    {
      id: "rock-pulse", title: "Rock Pulse", origin: "Original exercise · C♯ / second position", category: "Rock", range: "4–6",
      description: "A no-bend riff with a rock backbeat feel.", bpm: 76, refs: [references.rock],
      phrases: [
        phrase("Call", "6:2 6 6 -5 -4 6:2"),
        phrase("Answer", "4 -4 -5 6 r 6 -5 6")
      ]
    }
  ];
  const song = (id) => songs.find((entry) => entry.id === id);
  const step = (cueId, title, cue, tip, ...phrases) => ({ cueId, title, cue, tip, phrases });
  const check = (target, total, instruction) => ({ target, total, instruction });
  const lessons = [
    {
      id: "first-sound", stage: 1, title: "Your first clean note", skill: "Hold & breathe", range: "4", bpm: 56,
      goal: "Find the stamped 4 and make one clear sound.",
      check: check(4, 5, "Lift the harp and return to hole 4. Count each clear blow out of five."),
      refs: [references.single, references.gentle],
      steps: [
        step("grip", "Hold the harp", "Numbers up. Put hole 1 on your left, then find the stamped 4.", "Hold it with a relaxed thumb and index finger. Bring the harp to you and keep your shoulders loose.", phrase("Find your anchor", "4:2 r:2 4:2")),
        {
          ...step("isolate", "Make one sound", "Rest the harp inside relaxed lips. Breathe gently out through 4.",
            "Hear two pitches? Move a tiny amount left or right until the sound clears. Use a little less air.", phrase("Gentle blows", "4:2 r:2 4:2 r:2 4:2")),
          drill: {
            title: "Hold a clean note",
            cue: "Keep one gentle tone for three counts, then rest for two.",
            phrase: phrase("Hold and rest", "4:3 r:2")
          }
        },
        step("anchor", "Find 4 again", "Lift off, look away, and use the position of 4 to return.", "Look once to reset. Count from the left edge to four and try again with your eyes off the screen.", phrase("Listen, then try five", "4:2 r 4:2 r 4:2 r 4:2 r 4:2"))
      ]
    },
    {
      id: "same-hole", stage: 1, title: "Two sounds on hole 4", skill: "Blow & draw", range: "4", bpm: 58,
      goal: "Change the direction of your breath on one hole.",
      check: check(4, 5, "Try five blow → draw → blow patterns on 4. Count each clean pattern."),
      refs: [references.breath, references.gentle],
      steps: [
        step("two-blows", "Start with a blow", "Find 4 by its stamp, then make two gentle blows.", "Let the lips stay soft and lower the airflow if the tone wavers.", phrase("Find your anchor", "4:2 r 4:2")),
        {
          ...step("one-hole-breath", "Reverse your breath", "Stay on 4. Breathe in for draw and out for blow.",
            "If a neighbor sounds, reset the harp on the same spot before changing your breath.", phrase("Blow · draw · blow", "4:2 -4:2 4:2 r:2")),
          drill: {
            title: "Switch from blow to draw",
            cue: "Keep the harp still on 4. Breathe out for two counts, pause, then breathe in for two.",
            phrase: phrase("Blow, pause, draw", "4:2 r -4:2 r:2")
          },
          reference: ref("Tomlin Leckie · Draw notes at 4:22 (C harp demo)", "https://www.youtube.com/watch?v=9w8QYW5Wsh0&t=262s")
        },
        step("repeat-switch", "Keep the harp still", "Try the full pattern with your eyes off the lane.", "If the inhale feels rushed, lower the tempo and leave a count of rest.", phrase("Repeat the switch", "4 -4 4 r 4 -4 4"))
      ]
    },
    {
      id: "one-hole-over", stage: 1, title: "One hole to the right", skill: "Slide to 5", range: "4–5", bpm: 58,
      goal: "Move one hole from your anchor, then return.",
      check: check(3, 5, "Try five 4 blow → 5 blow → 4 blow patterns. Count clean returns to 4."),
      refs: [references.single, references.buns],
      steps: [
        {
          ...step("anchor-feel", "Find 4 by feel", "Match the first model sound with a soft blow on 4.",
            "Check the number once, then look away and try again.", phrase("Home on 4", "4:2 r 4:2")),
          drill: {
            title: "Warm up on holes 4 and 5",
            cue: "Hold 4 blow, pause, then draw on 4. During the next rest, slide the harp left for 5 blow. Return to 4 during the final rest.",
            phrase: phrase("Hold, switch, and slide", "4:3 r -4:2 r 5:2 r:2")
          }
        },
        {
          ...step("right-and-back", "Move one space", "Keep your lips still and slide the harp left to reach 5. Then return to 4.",
            "Pause your breath while the harp slides. Use the stamped numbers to check where you land.", phrase("4 · 5 · 4", "4:2 5:2 4:2 r:2")),
          movement: { from: 4, to: 5 },
          reference: ref("Tomlin Leckie · Shift to the next hole at 5:00 (C harp demo)", "https://www.youtube.com/watch?v=9w8QYW5Wsh0&t=300s")
        },
        step("slide-draw", "Play a first phrase", "Start on 5 blow, then slide to 4 draw and stay for 4 blow.", "Learn the slide and the breath change separately, then put them together.", phrase("Hot Cross Buns opening", "5 -4 4:2 5 -4 4:2"))
      ]
    },
    {
      id: "first-tune", stage: 2, title: "Hot Cross Buns", skill: "First full tune", range: "4–5", bpm: 64,
      goal: "Put three short phrases together at your own tempo.",
      check: check(2, 2, "Play the whole tune twice at a steady tempo. Count the takes you finished without stopping."),
      refs: song("hot-cross-buns").refs,
      steps: [
        step("right", "Recall the opening", "Start at 5. Follow the three-note descent.", "Find 4, then move one hole right to set up the first note.", song("hot-cross-buns").phrases[0]),
        step("short-attacks", "Add the middle", "Play two short notes per beat: four blows, then four draws on 4.", "Try four gentle 'ta' starts on one breath before switching direction.", song("hot-cross-buns").phrases[1]),
        step("buns-return", "Play the full tune", "Join all three phrases. Hold the last note of each three-note descent for two beats.", "Loop the phrase where you paused, then play the whole tune again.", ...song("hot-cross-buns").phrases)
      ]
    },
    {
      id: "mary-phrases", stage: 2, title: "Mary’s two phrases", skill: "Reach hole 6", range: "4–6", bpm: 64,
      goal: "Play the opening and answer using holes 4, 5 and 6.",
      check: check(2, 3, "Try the opening and answer three times. Count the clean pairs."),
      refs: song("mary").refs,
      steps: [
        step("reach-six", "Find the three holes", "Blow on 4, then 5, then 6. Return to 4.", "Use the stamped 4 and count two spaces to 6.", phrase("4 through 6", "4 5 6:2 5 4:2")),
        step("mary-opening", "Learn the opening", "Start on 5. Drop to 4 and come back to repeat 5.", "Isolate the first four notes before adding the repeated blows.", song("mary").phrases[0]),
        step("five-to-six", "Add the answer", "Play the opening, then finish the answer on 6 blow.", "Play 5 → 6 twice by itself before connecting the phrases.", ...song("mary").phrases.slice(0, 2))
      ]
    },
    {
      id: "mary-steady", stage: 2, title: "Mary, start to finish", skill: "Steady pulse", range: "4–6", bpm: 68,
      goal: "Play a complete melody without dropping the beat.",
      check: check(2, 2, "Try two full takes. Count the ones you finished at a steady pace without stopping."),
      refs: [references.mary, references.rhythm],
      steps: [
        step("mary-pulse", "Reconnect the opening", "Tap the beat softly while the opening plays.", "Loop the opening at a tempo you can follow easily.", song("mary").phrases[0]),
        step("four-count", "Learn the ending", "Keep the last blow on 4 for four counts.", "Count silently through the held note and let the next breath wait.", ...song("mary").phrases.slice(2)),
        step("mary-finish", "Try a full take", "Run the whole tune. Turn sound off for a visual guide.", "Repeat this check on another day to see if the tune sticks.", ...song("mary").phrases)
      ]
    },
    {
      id: "scale", stage: 2, title: "The middle octave", skill: "F♯ major scale", range: "4–7", bpm: 60,
      goal: "Play the eight notes from 4 blow to 7 blow.",
      check: check(2, 3, "Play the scale three times. Count clean runs with the correct breath order."),
      refs: [references.hohner, references.guide],
      steps: [
        step("scale-breath", "Begin on 4", "Alternate blow and draw on both 4 and 5.", "Say the direction before playing. Let the ear hear four steps upward.", phrase("Lower half", "4 -4 5 -5:2")),
        step("reverse-seven", "Reverse on 7", "On 7 the rising order is draw, then blow.", "Loop 6 draw → 7 draw → 7 blow until the direction feels natural.", phrase("Upper half", "6 -6 -7 7:2")),
        step("scale-top", "Climb the scale", "Connect both halves, holding the final 7 blow.", "Keep the last draw and blow in one spot on 7.", phrase("F♯ major", "4 -4 5 -5 6 -6 -7 7:2"))
      ]
    },
    {
      id: "twinkle-rhythm", stage: 2, title: "Twinkle with a steady beat", skill: "Larger jumps", range: "4–6", bpm: 66,
      goal: "Play the jump from 4 to 6 and keep the longer notes.",
      check: check(2, 3, "Try three openings. Count the ones where the jump and the final two-count note land cleanly."),
      refs: song("twinkle").refs,
      steps: [
        step("skip-five", "Aim across one hole", "Play 4 blow, skip 5, and land on 6 blow.", "Start on 4 and count two spaces. Practice the silent move before sounding 6.", phrase("The jump", "4:2 6:2 4:2 6:2")),
        step("six-breath", "Connect the opening", "Stay on 6 through both draw notes and the long blow.", "Trace the breath arrows on 6 while the model plays once.", song("twinkle").phrases[0]),
        step("twinkle-hold", "Try the full melody", "Hold the final note of each line for two counts.", "Work on one phrase at a time, then return to the whole song.", ...song("twinkle").phrases)
      ]
    }
  ];

  const stages = [
    { id: 1, title: "Foundations", outcome: "Find holes by feel and play clean blow and draw notes." },
    { id: 2, title: "Core skills", outcome: "Play full tunes, keep a pulse and learn the middle octave." },
    { id: 3, title: "Expression", outcome: "Shape tone and add controlled bends after clean notes." },
    { id: 4, title: "Blues basics", outcome: "Use second position and follow a 12-bar form." },
    { id: 5, title: "Repertoire & routine", outcome: "Build a personal set and revisit it with spaced practice." }
  ];
  const listening = [
    { title: "Heart of Gold", category: "Rock", detail: "Neil Young · Original harmonica part on a G harp", href: "https://www.tomlinharmonicalessons.com/heart-of-gold-by-neil-young-beginner-harmonica-lesson/" },
    { title: "Twelve Persian folk songs", category: "Persian", detail: "Sibley Music Library · Historical scores", href: "https://urresearch.rochester.edu/institutionalPublicationPublicView.action?institutionalItemId=24198" }
  ];
  if (typeof HarpExpansion !== "undefined") {
    const expansion = HarpExpansion.build({ phrase, step, check, ref, references, song });
    songs.push(...expansion.songs);
    lessons.push(...expansion.lessons);
    listening.push(...expansion.listening);
  }
  return { blow, draw, noteName, songs, lessons, stages, listening, references };
})();

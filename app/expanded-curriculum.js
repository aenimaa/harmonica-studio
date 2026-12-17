"use strict";

const HarpExpansion = {
  build({ phrase, step, check, ref, references, song }) {
    const hold = ref("Tomlin Leckie · Hold and cup the harp (video)", "https://www.tomlinharmonicalessons.com/how-to-hold-the-harmonica/");
    const bend = ref("Liam Ward · Find the 4 draw bend (video)", "https://www.learntheharmonica.com/post/7-tips-for-bending-on-harmonica-beginner-lesson");
    const blues = ref("Tomlin Leckie · Easy 12-bar blues (C harp)", "https://www.tomlinharmonicalessons.com/easy-12-bar-blues-harmonica-lesson/");
    const runAround = ref("Blues Traveler · Run-Around (official video)", "https://www.youtube.com/watch?v=ousaiByU1ko");
    const sariNotes = ref("Porte-Notes · Traditional Sarı Gelin melody, Erzurum variant", "https://portenotes.lacultureataporte.fr/saz/repertoire/sari-gelin");
    const sariRecording = ref("Alizadeh and Gasparyan · A related Sari Galin version", "https://www.youtube.com/watch?v=_djhsNy0FQo");

    const amazingGrace = {
      id: "amazing-grace", title: "Amazing Grace", origin: "New Britain · Excell setting in B major", category: "Starter", range: "4–7",
      description: "Four phrases in 3/4 with long holds and a one-beat pickup. No bends.", bpm: 72, beatsPerBar: 3, pickupBeats: 1,
      refs: [
        ref("Open Hymnal Project · New Britain score (G major)", "https://openhymnal.org/Pdf/Amazing_Grace-New_Britain.pdf"),
        ref("The Word · Excell melody and timing in ABC notation", "https://thewordalone.org/worship/amazing-grace-new-britain"),
        ref("Harmonica.com · Level 2, 12th position (C harp)", "https://www.harmonica.com/4-levels-of-amazing-grace/")
      ],
      phrases: [
        phrase("Opening", "4 -5:2 -6:0.5 -5:0.5 -6:2 6 -5:2 -4 4:2"),
        phrase("Rise to 7 blow", "4 -5:2 -6:0.5 -5:0.5 -6:2 6 7:5"),
        phrase("High answer", "-6 7:1.5 -6:0.5 7:0.5 -6:0.5 -5:2 4 -4:1.5 -5:0.5 -5:0.5 -4:0.5 4:2"),
        phrase("Return to 5 draw", "4 -5:2 -6:0.5 -5:0.5 -6:2 6 -5:5")
      ]
    };

    const golEGandom = {
      id: "gol-e-gandom", title: "Gol-e Gandom", origin: "گل گندم · Iranian folk melody in G♯ minor", category: "Persian", range: "4–7",
      description: "Eight bars in 3/4. Loop the opening at a gentle pace. No bends.", bpm: 56, beatsPerBar: 3,
      refs: [
        ref("Kanoon e Chang · Piano score in E minor", "https://kanoon-chang.com/sheet/gole_gandom.pdf"),
        ref("Mu-Tech · Folk melody and listening versions", "https://mu-tech.org/Traditional/wheat_flower.html")
      ],
      phrases: [phrase("Opening · 8 bars", "r:2 -5 6 -6:2 -6:2 -6 7 -6:2 r:2 -5 6 -6:2 -6:3 -4:3")]
    };

    const form = {
      id: "twelve-bar-track", title: "Twelve-bar change points", origin: "Original exercise · C♯ / second position", category: "Blues", range: "4–6",
      description: "Twelve bars, three roots and an easy way to hear the changes.", bpm: 66, refs: [blues],
      phrases: [
        phrase("Bars 1–4 · C♯ · I", "6:2 r:2 6 -5 6:2 6:2 r:2 -4 -5 6:2"),
        phrase("Bars 5–8 · F♯ · F♯ · C♯ · C♯", "4:2 r:2 4 -4 4:2 6:2 r:2 -4 -5 6:2"),
        phrase("Bars 9–12 · G♯ · F♯ · C♯ · C♯", "-4:2 r:2 4:2 r:2 6 -5 6:2 6:2 r:2")
      ]
    };

    const sariGelin = {
      id: "sari-gelin-motif", title: "Sarı Gelin · opening study", origin: "Shared regional folk tune · known in Iran as Dâman Kešân", category: "Persian repertoire", range: "4–6",
      description: "Three opening figures from the Erzurum variant in a steady practice rhythm.", bpm: 62, refs: [sariNotes, sariRecording],
      phrases: [
        phrase("Three draws", "-6 -6 -6 5:2 r:3"),
        phrase("The answer", "5 -4:2 5 -4 5:2 r"),
        phrase("Down to hole 4", "5 5 5 -4 -4 4 -4 5")
      ]
    };

    const ode = song("ode");
    const rock = song("rock-pulse");
    const mary = song("mary");
    const twinkle = song("twinkle");
    const lo = phrase("Low holes · 4 to 1", "4 -4 4 r 3 -3 3 r 2 -2 2 r 1 -1 1 r");
    const mid = phrase("Middle holes · 5 to 7", "5 -5 5 r 6 -6 6 r 7 -7 7 r");
    const hi = phrase("High holes · 8 to 10", "8 -8 8 r 9 -9 9 r 10 -10 10 r");

    const lessons = [
      {
        id: "amazing-grace-phrasing", stage: 2, title: "Amazing Grace in three", skill: "Pickups and sustained notes", range: "4–7", bpm: 72,
        beatsPerBar: amazingGrace.beatsPerBar, pickupBeats: amazingGrace.pickupBeats,
        goal: "Keep a three-beat pulse through the pickup, quick pairs and long endings.",
        check: check(2, 3, "Try three full verses. Count the ones where the pickups and held endings stay in time."),
        refs: amazingGrace.refs,
        steps: [
          step("pickup-three", "Start on count three", "Count ‘1, 2’, then blow 4 on 3. Land on 5 draw for the next 1.", "Hold 5 draw for two beats. The two quick draws on 6 and 5 share one beat.", amazingGrace.phrases[0]),
          step("high-hold", "Reach up and hold", "Finish the second phrase with 7 blow for five beats. Start the answer on 6 draw.", "Loop each phrase at a comfortable pace. Use a gentle stream of air on the long note.", ...amazingGrace.phrases.slice(1, 3)),
          step("verse-hold", "Play the whole verse", "Return to the opening pickup and end with five steady beats on 5 draw.", "Count each long hold through the next measure. Play with sound once, then try the visual guide.", ...amazingGrace.phrases)
        ]
      },
      {
        id: "ode-to-joy", stage: 2, title: "Ode to Joy, one ending at a time", skill: "Dotted rhythm", range: "3–6", bpm: 60,
        goal: "Play the contrasting endings and return from the bridge in time.",
        check: check(2, 3, "Try three full runs. Count the ones with the right endings and a steady finish."),
        refs: ode.refs,
        steps: [
          step("compare-endings", "Compare the endings", "The first line ends on 4 draw. The second ends on 4 blow.", "The last three notes take one and a half, half, then two beats. Tap them before you play.", phrase("First ending", "5:1.5 -4:0.5 -4:2"), phrase("Second ending", "-4:1.5 4:0.5 4:2")),
          step("low-three", "Land on low 3", "The bridge ends one hole left of your usual anchor, on 3 blow.", "Play 4 blow → 4 draw → 3 blow once by itself. Then count through the bridge's two quick pairs.", phrase("Bridge landing", "4 -4 3:2"), ode.phrases[2]),
          step("ode-return", "Play the whole melody", "Follow the opening, new ending, bridge and return.", "Loop either ending by itself if both sound the same in a full run.", ...ode.phrases)
        ]
      },
      {
        id: "full-range", stage: 2, title: "All ten holes", skill: "Clean notes across the harp", range: "1–10", bpm: 52,
        goal: "Play each hole cleanly in both breath directions.",
        check: check(10, 10, "Visit all ten holes. Count a hole if both blow and draw are clear, then repeat another day."),
        refs: [references.hohner, references.single],
        steps: [
          step("low-holes", "Go left from 4", "Play out, in, out on 4. Step left for each new pattern.", "Pause on 3 if the draw dips. Reset your lips on that hole and breathe more gently.", lo),
          step("mid-holes", "Go right from 4", "Find 4 again, then visit 5, 6 and 7 in order.", "Use the same out-in-out pattern on each position. On 7, the draw sounds lower than the blow.", mid),
          step("high-holes", "Visit the top end", "Use light breaths on 8, 9 and 10, then review all three groups.", "At 10, use the right edge to check your landing. Use a smaller stream of air if a high reed stalls.", hi, lo, mid)
        ]
      },
      {
        id: "shape-volume", stage: 3, title: "One note, two volumes", skill: "Dynamics", range: "4–5", bpm: 56,
        goal: "Change volume while keeping hole, pitch and timing steady.",
        check: check(3, 4, "Compare four pairs. Count pairs with clear soft and firmer sounds at the same pitch."),
        refs: [references.gentle, references.breath],
        steps: [
          step("soft-note", "Find your soft note", "Play the quietest clear 4 blow you can repeat.", "Use the same mouth shape each time. If the note drops out, add a small amount of air.", phrase("Quiet start", "4:2 r:2 4:2 r:2")),
          step("soft-pair", "Make the next note fuller", "On each pair, start softly and play the second note a little fuller.", "Keep the harp still and leave air for your next note. The model gives you the pitch and rhythm.", phrase("Soft · fuller", "4:2 4:2 r:2 -4:2 -4:2 r:2")),
          step("soft-phrase", "Shape a phrase", "Play these four notes softly, then repeat with a fuller sound.", "Use the rest to reset your breath. Aim for two clear levels at the same tempo.", phrase("Two versions", "4 -4 5 4:2 r 4 -4 5 4:2"))
        ]
      },
      {
        id: "cup-and-open", stage: 3, title: "Shape tone with your hands", skill: "Hand wah", range: "4–5", bpm: 56,
        goal: "Make a steady note change color with one small hand movement.",
        check: check(3, 4, "Try four held notes. Count the ones where the tone opens clearly and the breath stays steady."),
        refs: [hold, references.gentle],
        steps: [
          step("hand-cup", "Make a loose cup", "Rest your free hand around the back of the harmonica.", "Let the hand holding the harp stay still. Start with a loose cup so you can open it easily.", phrase("Anchor note", "4:4 r:4")),
          step("hand-open", "Open on beat 3", "Keep 4 blow steady. Open the cup after two counts.", "Listen for a brighter tone as it opens. Keep blowing at the same easy volume.", phrase("Closed for 2 · open for 2", "4:4 r:2 4:4 r:2")),
          step("hand-wah", "Color the final note", "Play the short phrase, then open your cup halfway through its last note.", "The model plays a plain held note. Follow its four counts while you change the tone yourself.", phrase("Wah ending", "4 -4 5 4 4:4"))
        ]
      },
      {
        id: "first-draw-bend", stage: 3, title: "Your first draw bend", skill: "4 draw down a half-step", range: "4", bpm: 50,
        goal: "Hear 4 draw drop from G♯5 toward G5 and return smoothly.",
        check: check(3, 5, "Try five gentle drops and returns. Count the ones that approach the G5 reference without losing the note."),
        refs: [bend, references.gentle],
        steps: [
          step("draw-reference", "Recall a clean draw", "Start here once all ten holes play clearly in both directions.", "Find 4 by feel. Hear two steady, unbent G♯ notes using relaxed breath.", phrase("G♯5 reference", "-4:2 r:2 -4:2 r:2")),
          step("bend-drop", "Find the lower pitch", "Compare the two tones. While drawing gently, move the middle of your tongue back a little.", "Keep the lips on 4. Try small changes in the tongue shape until you hear the pitch lower, then release.", phrase("G♯5 to G5 reference", "-4:2 -4~1:2 r:4")),
          step("bend-return", "Drop and release", "Start clean, find the lower tone briefly, then bring the pitch back up.", "Reset between tries. The sound can glide between the two pitches as your tongue moves.", phrase("Natural · bent · natural", "-4:2 -4~1:2 -4:2 r:2"))
        ]
      },
      {
        id: "rock-call-response", stage: 4, title: "Rock Pulse", skill: "Second-position phrasing", range: "4–6", bpm: 70,
        goal: "Use 6 blow as home and give the answer room to land.",
        check: check(2, 3, "Play three call-and-answer pairs. Count the ones where you held the rest and landed on 6 in time."),
        refs: [...rock.refs, runAround],
        steps: [
          step("rock-home", "Find a new home", "Play 6 blow. That C♯ is home for this rock exercise.", "Tap four beats, then play two of them and leave the other two quiet.", phrase("Root and space", "6:2 r:2 6:2 r:2")),
          step("rock-call", "Play the call", "Start and finish the call on 6. Use light tongue taps on the repeated notes.", "Tap beats 2 and 4 while listening, then keep the same pulse when you play.", rock.phrases[0]),
          step("rock-answer", "Answer in time", "In the answer, count the silent beat before you play 6 again.", "Follow the whole riff, then do a visual-only run and see if you keep the same groove.", ...rock.phrases)
        ]
      },
      {
        id: "twelve-bar-blues", stage: 4, title: "Follow twelve bars", skill: "I, IV and V change points", range: "4–6", bpm: 62,
        goal: "Land on the new root at bars 5, 7, 9, 10 and 11.",
        check: check(4, 5, "Play one chorus. Count the change points you hit on time: 5, 7, 9, 10 and 11."),
        refs: form.refs,
        steps: [
          step("blues-roots", "Learn three roots", "6 blow is C♯, 4 blow is F♯, and 4 draw is G♯.", "Say ‘one, four, five’ above each note. Hear the blow-to-draw change on the same hole.", phrase("I · IV · V · I", "6:2 4:2 -4:2 6:2")),
          step("blues-ending", "Catch the last four bars", "Play G♯, then F♯, then return to C♯ for the last two bars.", "Check one downbeat at a time. Leave the silent counts so each new root lands exactly on beat 1.", form.phrases[2]),
          step("blues-bars", "Play one chorus", "Play the three four-bar groups in order. Count each group ‘1, 2, 3, 4’ in bars.", "The melody marks the roots of the change points. Count four beats inside each bar.", ...form.phrases)
        ]
      },
      {
        id: "sari-gelin", stage: 5, title: "Sarı Gelin by phrase", skill: "Folk melody study", range: "4–6", bpm: 62,
        goal: "Remember the opening and connect three folk-melody figures.",
        check: check(2, 3, "Try three runs through the study. Count the ones with a steady landing from 6 draw to 5 blow."),
        refs: sariGelin.refs,
        steps: [
          step("folk-start", "Start with three draws", "Open on 6 draw three times, then land on 5 blow.", "Tap the three starts quietly first. Hold 5 for two counts, then breathe during the rest.", sariGelin.phrases[0]),
          step("folk-switch", "Trade breaths", "Go from 5 blow to 4 draw and back, then touch 4 blow in the next figure.", "Loop each figure. Keep the harp on 4 as you alternate draw, blow and draw on the last line.", ...sariGelin.phrases.slice(1)),
          step("folk-memory", "Try the opening from memory", "Hum the first four notes, find 6 draw and play all three figures.", "The practice rhythm is even. Listen to the related Iranian performance to hear a different phrasing.", ...sariGelin.phrases)
        ]
      },
      {
        id: "repertoire-review", stage: 5, title: "Build a three-song set", skill: "Recall and routine", range: "3–6", bpm: 66,
        goal: "Play three known tunes in sequence and find your starting hole for each.",
        check: check(2, 3, "Play Mary, Twinkle and Ode. Count tunes you can start and finish steadily. Repeat the check tomorrow."),
        refs: [references.mary, references.twinkle, references.ode],
        steps: [
          step("set-starts", "Recall each starting hole", "Say each tune’s starting hole and breath before you look at its first phrase.", "Touch the stamp on 4 for your anchor. Try humming the opening before you pick up the harp.", mary.phrases[0], twinkle.phrases[0], ode.phrases[0]),
          step("set-rough", "Visit one rough spot", "Pick one tricky transition. Loop its short phrase at a comfortable tempo.", "Count a clean try only when the notes and the pulse both feel steady.", mary.phrases.at(-1), twinkle.phrases[2], ode.phrases[2]),
          step("set-endings", "Play the set", "Play the three tunes in order. Give yourself a breath and a fresh count between songs.", "Spend ten minutes tomorrow on another set and give the roughest phrase one short loop first.", ...mary.phrases, ...twinkle.phrases, ...ode.phrases)
        ]
      }
    ];

    const listening = [
      { title: "Run-Around", category: "Rock · ’90s", detail: "Blues Traveler · Listen for the short harmonica answers around the vocal", href: runAround.href },
      { title: "Sari Galin · Endless Vision", category: "Persian", detail: "Alizadeh and Gasparyan · Recorded live in Tehran", href: sariRecording.href }
    ];

    return { lessons, songs: [amazingGrace, form, sariGelin, golEGandom], listening };
  }
};

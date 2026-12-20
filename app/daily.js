"use strict";

// A day is a checklist. Only the normal review forms can write lesson scores.
const HarpDaily = (() => {
  const key = "harp-daily-v1";
  let memory;
  let volatile = false;

  function read(name) {
    try { return JSON.parse(localStorage.getItem(name)); } catch { return null; }
  }

  function state() {
    const data = (volatile ? memory : read(key)) || {};
    const day = localDay();
    if (data.day !== day || !byId(lessons, data.lesson) || !byId(lessons, data.review))
      return {day, done:0, started:0};
    return {day, lesson:data.lesson, review:data.review, whole:data.whole === true,
      track:typeof data.track==="string" && /^track-[1-9]\d*$/.test(data.track) ? data.track : null,
      done:data.done & 15, started:data.started & 15};
  }

  function save(plan, n, done) {
    if (localDay() !== plan.day) return;
    const latest = state();
    memory = {...(latest.lesson ? latest : plan), track:n===2 ? plan.track : latest.track,
      started:latest.started | (1 << n),
      done:latest.done | (done ? 1 << n : 0)};
    try { localStorage.setItem(key, JSON.stringify(memory)); volatile = false; }
    catch { volatile = true; }
  }

  function privateTrack(plan) {
    if (location.protocol === "file:") return;
    const saved=read("harp-melodies-progress-v1") || {};
    // Keep today's choice fixed after opening, even if it just became mastered.
    if (plan.started & 4) return plan.track && saved[plan.track] ? [plan.track,saved[plan.track]] : null;
    return Object.entries(saved)
      .filter(([id, s]) => /^track-[1-9]\d*$/.test(id) && s && !s.mastered && (s.star || s.last > 0))
      .sort(([, a], [, b]) => Number(!!b.star) - Number(!!a.star) || b.last - a.last)[0];
  }

  function launch(meta) {
    const plan = state();
    const link = document.createElement("a");
    link.className = "today-link";
    link.href = "#daily";
    link.textContent = plan.done === 15 ? "Today ✓" : "Today";
    link.setAttribute("aria-label", plan.done === 15 ? "Today’s practice complete" :
      plan.started ? "Resume today’s practice" : "Today’s practice · 8 min");
    meta.prepend(link);
  }

  function render(id) {
    const plan = state();
    const active = byId(lessons, plan.lesson) || resumeLesson();
    const rank = lessons.indexOf(active);
    const warm = lessons[Math.min(rank, 2)];
    const step = rank < 2 ? 1 : 0;
    const drill = warm.steps[step].drill;
    const due = dueReviews(sortedPractice())[0];
    const whole = HarpProgress.firstTuneReview();
    if (!plan.lesson) {
      plan.lesson = active.id;
      plan.review = due?.lesson.id || active.id;
      plan.whole = !!whole?.due;
    }
    const review = byId(lessons, plan.review);
    const track = privateTrack(plan);
    plan.track = track?.[0] || null;
    const title = track?.[1].star ? "Starred melody" : "Recent melody";
    const song = byId(songs, rank >= 7 ? "twinkle" : rank >= 4 ? "mary" : "hot-cross-buns");
    const rows = [
      ["Warm up", drill.title, 1],
      ["Learn", active.title, 3],
      [track ? "My melodies" : rank < 3 ? "Listen" : "Play along", track ? title : song.title, 3],
      [plan.whole || review !== active ? "Recall" : "Self-check", plan.whole ? "Hot Cross Buns" : review.title, 1]
    ];
    const finished = n => !!(plan.done & (1 << n));
    const next = rows.findIndex((_, n) => !finished(n));
    const n = /^[1-4]$/.test(id) ? Number(id) - 1 : -1;
    const url = i => i === 2 && track ? "melodies.html?daily=1#" + track[0] : "#daily/" + (i + 1);
    const start = i => save(plan, i, false);
    const finish = i => {
      save(plan, i, true);
      if (location.hash === "#daily") setRoute(true);
      else location.hash = "daily";
    };
    if (n < 0) {
      main.innerHTML = '<section class="day-plan"><header><a href="#practice">← Practice</a><span>About 8 min</span></header>' +
        '<div class="day-cover"><h1>Today’s practice</h1>' +
        '<div class="day-meter" aria-label="Session progress">' +
        rows.map((row,i)=>'<i class="'+(finished(i)?"complete":i===next?"up-next":"")+'"></i>').join("") +
        '<span>'+rows.filter((row,i)=>finished(i)).length+' / 4 done</span></div></div>' +
        '<ol>' + rows.map(([label, name, minutes], i) =>
          '<li><a href="' + url(i) + '" data-today="' + i + '"' +
          (i === next ? ' aria-current="step"' : '') + '><b>' + (finished(i) ? '✓' : i + 1) +
          '</b><span><small>' + label + '</small>' + esc(name) + '</span><time>' + minutes + ' min</time></a></li>'
        ).join("") + '</ol>' +
        (next < 0 ? '<p role="status">All four done. Come back tomorrow.</p>' :
          '<a class="button primary" href="' + url(next) + '" data-today="' + next + '">' +
          (plan.started ? "Continue" : "Start") + ' · ' + rows[next][0] + ' →</a>') +
        (track && (plan.started & 4) && !finished(2) ?
          '<button class="button" id="day-track-done">I practiced my melody ✓</button>' : '') +
        (volatile ? '<p role="status">Kept in this tab only.</p>' : '') + '</section>';
      main.querySelectorAll("[data-today]").forEach(a => a.onclick = () => start(Number(a.dataset.today)));
      if ($("day-track-done")) $("day-track-done").onclick = () => finish(2);
      return;
    }
    start(n);
    if (n === 0) {
      // A detached preview keeps the active lesson, step and tempo unchanged.
      renderPractice({...warm}, false);
      openStep(step);
      loadPhrase(-1, true);
      $("lesson-title").textContent = drill.title;
      $("foundation-toggle").hidden = true;
      $("steps").hidden = true;
      $("lesson-meta").hidden = true;
      $("lesson-action").hidden = true;
      main.querySelector(".mobile-sessions").hidden = true;
      main.querySelector(".lesson-context").remove();
    } else if (n === 1) {
      renderPractice(active, false);
      $("lesson-meta").hidden = true;
      view.dailyLesson = true;
      renderSteps();
    } else if (n === 2 || plan.whole) {
      renderPractice(n === 2 ? song : byId(songs, "hot-cross-buns"), true);
      if (n === 3) HarpSongRecall.start(-1, whole?.bpm || 64);
      else if (rank < 3) loadPhrase(0);
    } else {
      renderReview(review, review !== active, null);
    }
    controls(n);

    function controls(i) {
      const strip = document.createElement("div");
      strip.className = "day-controls";
      strip.innerHTML = '<a href="#daily">← Today · ' + (i + 1) + '/4 · ' + rows[i][2] + ' min</a>' +
        '<button type="button" class="button">Done · ' + rows[i][0] + ' ✓</button>';
      strip.querySelector("button").onclick = () => finish(i);
      main.prepend(strip);
    }
  }

  return { launch, render };
})();

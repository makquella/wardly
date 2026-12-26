// The landing page's three things to touch: Juggernaut's health in the first screen,
// the match by minute in the review and the Windows warning to try. The numbers are a
// demo match of the app (its review page draws the same ones). Shared site behaviour
// (language, downloads, menu) is in app.js.
(() => {
  const EN = document.documentElement.lang === "en";
  // path: [second, x, y] on a 900x900 map; alld: seconds of deaths; lh and goal: last hits by minute.
  const MATCH = {path: [[0, 274.2, 804.3], [15, 358.7, 802.2], [30, 443.1, 800.2], [45, 507.1, 798.0], [60, 530.2, 795.5], [75, 553.3, 793.0], [90, 576.3, 790.6], [105, 559.9, 792.7], [120, 543.4, 794.7], [135, 538.4, 795.2], [150, 556.6, 792.8], [165, 574.7, 790.3], [180, 592.8, 787.8], [195, 580.0, 789.6], [210, 567.2, 791.5], [225, 554.4, 793.3], [270, 113.5, 814.6], [285, 185.7, 809.5], [300, 257.7, 804.3], [315, 354.5, 802.2], [330, 451.4, 800.2], [345, 527.6, 797.4], [360, 562.6, 793.3], [375, 597.7, 789.2], [390, 620.3, 785.7], [405, 636.8, 782.7], [450, 112.2, 814.6], [465, 182.2, 809.5], [480, 252.2, 804.3], [495, 342.9, 802.2], [510, 433.5, 800.2], [525, 504.9, 797.8], [540, 537.9, 794.7], [555, 570.8, 791.6], [570, 568.1, 791.9], [585, 547.5, 794.0], [600, 526.9, 796.1], [615, 508.8, 774.6], [630, 490.6, 753.2], [645, 472.5, 731.8], [660, 453.3, 714.8], [675, 433.5, 699.9], [690, 413.7, 685.1], [705, 394.1, 671.5], [720, 374.9, 660.6], [735, 355.7, 649.6], [750, 336.5, 638.6], [765, 320.0, 636.8], [780, 309.0, 653.2], [795, 298.0, 669.7], [810, 287.0, 686.2], [825, 286.6, 700.4], [840, 307.2, 710.0], [855, 327.8, 719.6], [870, 348.4, 729.2], [885, 369.3, 729.1], [900, 390.7, 709.3], [915, 412.1, 689.5], [930, 433.5, 669.7], [945, 428.0, 650.5], [960, 422.5, 631.3], [975, 417.0, 612.0], [990, 411.5, 592.8], [1005, 434.6, 581.3], [1020, 457.7, 569.8], [1035, 480.8, 558.2], [1050, 496.7, 545.2], [1065, 509.1, 531.5], [1080, 521.4, 517.7], [1095, 533.8, 504.0], [1110, 543.4, 486.3], [1125, 551.6, 466.5], [1140, 559.9, 446.7], [1155, 569.9, 430.8], [1170, 583.6, 422.5], [1185, 597.4, 414.3], [1200, 611.1, 406.1], [1215, 620.3, 395.1], [1230, 620.3, 378.6], [1245, 620.3, 362.1], [1260, 620.3, 345.6], [1275, 630.6, 358.0], [1290, 640.9, 370.3], [1320, 65.5, 818.0], [1335, 114.9, 776.8], [1350, 164.4, 735.6], [1365, 211.0, 694.4], [1380, 252.2, 653.2], [1395, 293.4, 612.0], [1410, 325.0, 580.5], [1425, 351.8, 553.7], [1440, 378.6, 526.9], [1455, 419.8, 466.5], [1470, 461.0, 406.1], [1485, 491.2, 334.6], [1530, 113.5, 813.9], [1545, 185.7, 807.7], [1560, 257.7, 801.6], [1575, 340.1, 799.9], [1590, 422.5, 798.3], [1605, 504.9, 796.6], [1620, 558.3, 794.9], [1635, 597.2, 793.1], [1650, 636.0, 791.3], [1665, 674.8, 789.6], [1680, 713.7, 787.8], [1695, 732.9, 774.8], [1710, 752.1, 761.7], [1725, 771.4, 748.7], [1740, 790.6, 735.6], [1755, 791.9, 709.6], [1770, 793.3, 683.5], [1785, 794.7, 657.4], [1800, 796.1, 631.3], [1815, 776.8, 625.8], [1830, 757.6, 620.3], [1845, 738.4, 614.8], [1860, 719.2, 609.3], [1875, 705.4, 625.8], [1890, 691.7, 642.3], [1905, 678.0, 658.7], [1920, 664.2, 675.2], [1935, 648.9, 669.3], [1950, 633.6, 663.5], [1965, 618.3, 657.6], [1980, 603.0, 651.7], [1995, 591.4, 643.6], [2010, 587.3, 631.3], [2025, 583.2, 618.9], [2040, 579.1, 606.6], [2055, 578.8, 596.1], [2070, 586.2, 589.5], [2085, 593.6, 582.9], [2130, 113.5, 813.9], [2145, 185.7, 807.7], [2160, 257.7, 801.6], [2175, 383.4, 798.5], [2190, 509.1, 795.4], [2205, 624.0, 787.4], [2220, 717.4, 769.5], [2235, 783.7, 661.5], [2280, 65.5, 818.0]], alld: [240, 420, 1300, 1420, 1500, 2000, 2100, 2200, 2250], lh: [0, 3, 7, 10, 14, 18, 21, 25, 28, 32, 36, 39, 43, 46, 50, 54, 54, 55, 55, 56, 56, 57, 57, 61, 64, 68, 71, 75, 79, 82, 86, 89, 93, 97, 100, 104, 107, 111, 115], goal: [0, 6, 11, 16, 22, 28, 33, 38, 44, 50, 55, 60, 66, 72, 77, 82, 88, 94, 99, 104, 110, 116, 121, 126, 132, 138, 143, 148, 154, 160, 165, 170, 176, 182, 187, 192, 198, 204, 209]};
  const $ = (s, r = document) => r.querySelector(s);
  // Juggernaut's health. 35% is his line in the app: below it the card is urgent.
  const hp = $("#hp"), hand = $("#hand"), stage = $("#stage");
  const health = () => {
    const v = +hp.value, s = v < 35 ? "low" : v < 90 ? "mid" : "full";
    stage.style.setProperty("--hp", v);
    $("#hpn").textContent = v;
    hp.setAttribute("aria-valuetext", `${v}%`);
    if (hand.dataset.s === s) return;
    hand.dataset.s = s;
    hand.querySelectorAll("[data-c]").forEach((c) => { c.hidden = c.dataset.c !== s; });
  };
  hp.addEventListener("input", health); health();

  // The marker on the match line shows the minute you are reading.
  const play = $("#play"), track = $(".track");
  let asked = false;
  const follow = () => {
    asked = false;
    if (!track.offsetHeight) return;
    const f = Math.max(0, Math.min(1, play.offsetTop / (track.offsetHeight - play.offsetHeight)));
    const sec = Math.round((-2 / 3 + f * (38 + 2 / 3)) * 60), a = Math.abs(sec);
    play.style.visibility = f === 0 ? "hidden" : "";
    play.firstChild.textContent = `${sec < 0 ? "−" : ""}${Math.floor(a / 60)}:${String(a % 60).padStart(2, "0")}`;
    play.style.setProperty("--x", at(MATCH.lh, Math.max(0, sec)) / 212);
  };
  const ask = () => { if (!asked) { asked = true; requestAnimationFrame(follow); } };
  addEventListener("scroll", ask, { passive: true }); addEventListener("resize", ask);

  // The match by minute: one slider moves the map, the counters and the chart.
  const M = MATCH, scrub = $("#scrub");
  const clock = (t) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
  const events = [
    [0, "Матч почався. Juggernaut іде на нижню лінію.", "The match starts. Juggernaut goes to the bottom lane."],
    [240, "Смерть від Shadow Fiend на нижній лінії, 900 невитраченого золота.", "Killed by Shadow Fiend in the bottom lane with 900 unspent gold."],
    [420, "Друга смерть від Shadow Fiend на тій самій лінії.", "The second death to Shadow Fiend in the same lane."],
    [600, "36 добивань проти 65 в Anti-Mage.", "36 last hits against Anti-Mage's 65."],
    [900, "Фарм зупинився: до 22:00 лише 3 добивання.", "Farm stopped: only 3 last hits until 22:00."],
    [1300, "Смерть від Axe в лісі на половині ворога, 900 невитраченого золота.", "Killed by Axe in the enemy jungle with 900 unspent gold."],
    [1420, "Смерть від Shadow Fiend.", "Killed by Shadow Fiend."],
    [1500, "Смерть від Shadow Fiend в лісі на половині ворога.", "Killed by Shadow Fiend in the enemy jungle."],
    [1560, "Maelstrom куплено. З таким таймінгом герой виграє 40% ігор замість\u00a050%.", "Maelstrom is bought. With that timing the hero wins 40% of games instead of\u00a050%."],
    [2000, "Смерть від Axe. Далі ще три за 5 хвилин.", "Killed by Axe. Three more deaths follow in 5 minutes."],
    [2280, "Поразка. Оцінка матчу 31.", "Defeat. The match scores 31."]
  ].map(([t, uk, en]) => [t, EN ? en : uk]);
  const done = document.querySelectorAll(".map .done, .map .done-o"), me = $(".me");
  const marks = document.querySelectorAll(".map [data-t]"), keys = document.querySelectorAll(".keys button");
  const at = (list, t) => { const i = Math.min(Math.floor(t / 60), list.length - 1), n = list[i + 1] ?? list[i]; return Math.round(list[i] + (n - list[i]) * ((t % 60) / 60)); };
  function show(t) {
    let d = "", last = null, x = 0, y = 0;
    for (const [pt, px, py] of M.path) {
      if (pt > t) break;
      d += `${last === null || pt - last > 20 ? "M" : "L"}${px} ${py}`;
      last = pt; x = px; y = py;
    }
    done.forEach((p) => p.setAttribute("d", d));
    me.style.left = `${x / 9}%`; me.style.top = `${y / 9}%`;
    me.classList.toggle("dead", t - last >= 20);
    marks.forEach((m) => m.classList.toggle("later", +m.dataset.t > t));
    const c = clock(t);
    $("#clock").textContent = c;
    $("#v-lh").textContent = at(M.lh, t);
    $("#v-goal").textContent = at(M.goal, t);
    $("#v-d").textContent = M.alld.filter((x) => x <= t).length;
    const e = events.filter((x) => x[0] <= t).pop()[1];
    if ($("#event").textContent !== e) $("#event").textContent = e;
    $("#head").style.left = `${(t / 2280) * 100}%`;
    scrub.setAttribute("aria-valuetext", c);
    const on = [...keys].filter((k) => +k.dataset.t <= t).pop();
    keys.forEach((k) => { k.classList.toggle("on", k === on); k.setAttribute("aria-pressed", k === on); });
  }
  let raf = 0;
  scrub.addEventListener("input", () => { cancelAnimationFrame(raf); show(+scrub.value); });
  // A key moment plays the match up to its minute, so the path is seen being walked.
  keys.forEach((k) => k.addEventListener("click", () => {
    cancelAnimationFrame(raf);
    const from = +scrub.value, to = +k.dataset.t, start = performance.now(), ms = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 900;
    const step = (now) => {
      const p = ms ? Math.min(1, (now - start) / ms) : 1, v = Math.round((from + (to - from) * (1 - (1 - p) ** 3)) / 15) * 15;
      scrub.value = p === 1 ? to : v; show(+scrub.value);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }));
  show(+scrub.value); follow();

  // The Windows warning, to try before installing.
  const win = $("#sswin"), more = $(".ss-more", win), hint = $(".ss-hint", win);
  const say = (open, text) => { win.classList.toggle("open", open); more.setAttribute("aria-expanded", open); hint.textContent = text; };
  more.addEventListener("click", () => say(true, EN ? "Now “Run anyway” is here" : "Тепер видно «Однаково запустити»"));
  $(".ss-run", win).addEventListener("click", () => say(true, EN ? "That is it. A normal install follows" : "Саме так. Далі звичайне встановлення"));
  $(".ss-no", win).addEventListener("click", () => say(false, EN ? "The window closes and Wardly is not installed. Try “More info”" : "Вікно закриється, Wardly не встановиться. Спробуй «Докладніше»"));
})();

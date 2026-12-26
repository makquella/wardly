"use strict";

// «How the match went» of a review: the minute-by-minute chart against a good
// pace, the moments of the match with the map, and the game by stages.
// Everything drawn here comes from the review itself (analysis.series, moments,
// death_review, map, build); a missing signal leaves its place out.
(function () {
  // Last hits and gold are compared stage by stage: a lane lost by 20 last hits
  // and a stalled middle game look the same on a running total.
  const STAGES = [
    { id: "lane", from: 0, to: 10 },
    { id: "mid", from: 10, to: 25 },
    { id: "late", from: 25, to: Infinity }
  ];
  // The path drawn for a moment: the walk of the last minute before it.
  const TRACE_LEAD = 60;
  // A stage shorter than this says nothing about its pace.
  const STAGE_MIN_MINUTES = 2;
  const AFTER_MINUTES = 3;
  // Two deaths this close: the hero went straight back.
  const AGAIN_SECONDS = 120;
  // Map units, as in the backend's map_analysis.py.
  const MAP_CENTER = 16384;
  const RIVER_BAND = 1400;
  // What a death teaches, the most useful first (death_review.py's notes).
  const TIPS = ["saver_ready", "soon_after_respawn", "enemy_half", "unspent_gold", "burst"];

  const known = (value) => typeof value === "number" && Number.isFinite(value);

  /** Gained between two minutes of a running total; null when either is unknown. */
  function gained(values, from, to) {
    const a = from === 0 ? (known(values?.[0]) ? values[0] : 0) : values?.[from];
    const b = values?.[to];
    return known(a) && known(b) ? b - a : null;
  }

  /** The minute a finding is about, in seconds; null when it is about the whole match. */
  function findingTime(finding) {
    const params = finding?.params || {};
    if (finding?.id === "farm_stall" && known(params.from)) return params.from * 60;
    if (finding?.id === "death_streak" && known(params.from)) return params.from;
    if (finding?.id === "build_timing_late" && known(params.t)) return params.t;
    if (finding?.id === "lane_deaths" && known(params.times?.[0])) return params.times[0];
    return finding?.section === "laning" ? 0 : null;
  }

  /** Deaths of the match whose time is not known (null: the total is unknown). */
  function untimedDeaths(analysis) {
    const total = analysis?.headline?.deaths;
    return known(total) ? Math.max(0, total - (analysis?.series?.deaths || []).length) : null;
  }

  /** [{id, from, to, lh, lhPace, gold, goldPace, deaths, wards, items, findings}]; deaths
   *  is null when some of them have no time: a stage must not claim «0». */
  function stages(analysis) {
    const series = analysis?.series || {};
    const deathsKnown = !untimedDeaths(analysis);
    const last = Math.max((series.last_hits || []).length, (series.gold || []).length) - 1;
    const inside = (seconds, from, to) => seconds >= from * 60 && (seconds < to * 60 || to === last);
    return STAGES.flatMap((stage) => {
      const to = Math.min(stage.to, last);
      if (to - stage.from < STAGE_MIN_MINUTES) return [];
      const { from } = stage;
      return [{
        id: stage.id,
        from,
        to,
        lh: gained(series.last_hits, from, to),
        lhPace: gained(series.last_hits_target, from, to),
        gold: gained(series.gold, from, to),
        goldPace: gained(series.gold_target, from, to),
        deaths: deathsKnown ? (series.deaths || []).filter((t) => inside(t, from, to)).length : null,
        wards: (analysis.map?.wards || []).filter((ward) => inside(ward.t, from, to)).length,
        items: (series.items || []).filter((item) => inside(item.t, from, to)),
        findings: (analysis.improvements || []).filter((finding) => {
          const at = findingTime(finding);
          return at !== null && inside(at, from, to);
        })
      }];
    });
  }

  /** The match's events in time order, each death with what its review knows. */
  function storyMoments(analysis) {
    const deaths = analysis?.death_review?.deaths || [];
    const other = (analysis?.moments || []).filter((moment) => moment.type !== "death" || !deaths.length);
    return [...deaths.map((death) => ({ ...death, type: "death" })), ...other]
      .filter((moment) => known(moment.t))
      .sort((a, b) => a.t - b.t)
      .map((moment) => ({ ...moment, key: `${moment.type}-${moment.t}` }));
  }

  /** The moment shown first: the death with the most to say, else a stall. */
  function firstMoment(moments) {
    const weight = (moment) => {
      if (moment.type === "death") return 2 + 2 * (moment.notes || []).length + (moment.last ? 1 : 0);
      return moment.type === "farm_stall" ? 4 : moment.type === "buyback" ? 1 : 0;
    };
    return moments.reduce((best, moment) => (!best || weight(moment) > weight(best) ? moment : best), null);
  }

  /** The one thing to say first: {finding, from, to (seconds, null without a
   *  stretch of the match), behind}. A stretch of the game beats a verdict on the
   *  whole match: «3 last hits from 15:00 to 22:00» shows where it was lost. */
  function verdict(analysis) {
    const focus = (analysis?.focus || [])
      .map((id) => (analysis.improvements || []).find((finding) => finding.id === id))
      .filter(Boolean);
    const stretch = focus.find((finding) => ["farm_stall", "death_streak"].includes(finding.id));
    const finding = stretch || focus[0];
    if (!finding) return null;
    if (!stretch) {
      const times = finding.id === "lane_deaths" ? finding.params?.times || [] : [];
      return { finding, from: times.length > 1 ? times[0] : null, to: times.length > 1 ? times.at(-1) : null, behind: null };
    }
    const minutes = finding.id === "farm_stall" ? 60 : 1;
    const from = finding.params.from * minutes;
    const to = finding.params.to * minutes;
    const series = analysis.series || {};
    const own = finding.id === "farm_stall" ? gained(series.last_hits, from / 60, to / 60) : null;
    const pace = finding.id === "farm_stall" ? gained(series.last_hits_target, from / 60, to / 60) : null;
    return { finding, from, to, behind: own !== null && pace !== null && pace > own ? pace - own : null };
  }

  /** The moment a finding starts at, when the match has one. */
  function momentOf(analysis, finding) {
    const at = findingTime(finding);
    return at ? storyMoments(analysis).find((moment) => moment.t === at) || null : null;
  }

  /** Last hits in the three minutes after a death against the pace: what it cost. */
  function aftermath(series, seconds) {
    const from = Math.ceil(seconds / 60);
    const lh = gained(series?.last_hits, from, from + AFTER_MINUTES);
    const pace = gained(series?.last_hits_target, from, from + AFTER_MINUTES);
    return lh === null || !(pace > 0) ? null : { lh, pace, minutes: AFTER_MINUTES };
  }

  /** The hero most of the deaths are from: {hero, count, total}; null without one. */
  function mainKiller(deaths) {
    const count = new Map();
    for (const { killer } of deaths || []) if (killer) count.set(killer, (count.get(killer) || 0) + 1);
    const [hero, most] = [...count].sort((a, b) => b[1] - a[1])[0] || [];
    return most >= 2 && most * 2 > deaths.length ? { hero, count: most, total: deaths.length } : null;
  }

  /** A running total at any second, between its minutes. */
  function valueAt(values, seconds) {
    const at = seconds / 60;
    const [a, b] = [values?.[Math.floor(at)], values?.[Math.ceil(at)]];
    if (!known(a)) return null;
    return known(b) ? Math.round(a + (b - a) * (at - Math.floor(at))) : a;
  }

  /** Minutes of a walk on each half of the map (map_analysis.map_side). */
  function halves(points, isRadiant) {
    const count = { own: 0, river: 0, enemy: 0 };
    if (typeof isRadiant !== "boolean") return null;
    for (const point of points) {
      const towardsDire = point.x + point.y - 2 * MAP_CENTER;
      count[Math.abs(towardsDire) <= RIVER_BAND ? "river" : towardsDire > 0 === isRadiant ? "enemy" : "own"] += 1;
    }
    const total = points.length;
    if (total < 8) return null;
    const minutes = (points[total - 1].t - points[0].t) / 60;
    return Object.fromEntries(Object.entries(count).map(([side, n]) => [side, Math.round((n / total) * minutes)]));
  }

  /** The part of the recorded path that leads to a moment (a stall: all of it). */
  function trace(path, moment) {
    if (!moment || !Array.isArray(path)) return [];
    const [from, to] = moment.type === "farm_stall" ? [moment.t, moment.to] : [moment.t - TRACE_LEAD, moment.t];
    return path.filter((point) => point.t >= from && point.t <= to);
  }

  function create(ports) {
    const {
      h, t, tOptional, icon, clock, number, card, hydrate, itemPic, timingLine, deathLast,
      watchButton, mapBackground, getDetail, getMetric, setMetric, relativeTime, goalButton, openPart
    } = ports;
    // The chosen moment outlives a quiet refresh of the same match.
    let chosen = { matchId: null, key: null };
    let current = null;

    const signed = (value) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${number(Math.abs(value))}`;
    const place = (death) => [
      death.zone ? t(`deathZone.${death.zone}`) : null,
      death.side ? t(`mapSide.${death.side}`) : null
    ].filter(Boolean).join(", ");

    function begin(analysis) {
      const matchId = String(getDetail()?.match_id ?? "");
      const moments = storyMoments(analysis);
      if (chosen.matchId !== matchId || !moments.some((moment) => moment.key === chosen.key)) {
        chosen = { matchId, key: (momentOf(analysis, verdict(analysis)?.finding) || firstMoment(moments))?.key ?? null };
      }
      current = { analysis, moments };
      return moments;
    }

    const chosenMoment = () => current?.moments.find((moment) => moment.key === chosen.key) || null;

    // --- the chart ---------------------------------------------------------

    function metricsOf(series) {
      return [
        { key: "lh", label: t("chartLh"), values: series.last_hits, target: series.last_hits_target, best: "last_hits" },
        { key: "gold", label: t("chartGold"), values: series.gold, target: series.gold_target, best: "gold" },
        { key: "xp", label: t("chartXp"), values: series.xp, target: series.xp_target, best: "xp" }
      ].filter(({ values }) => Array.isArray(values) && values.length > 2);
    }

    function chartCard(analysis) {
      begin(analysis);
      const metrics = metricsOf(analysis.series || {});
      if (!metrics.length) return null;
      if (!metrics.some(({ key }) => key === getMetric())) {
        // A support is not judged by last hits first.
        setMetric((analysis.role === "support" && metrics.find(({ key }) => key === "gold") ? "gold" : metrics[0].key));
      }
      const host = h("div", { class: "chart-host", dataset: { chart: "match" } });
      const toggle = h(
        "div",
        { class: "segmented", role: "radiogroup", "aria-label": t("chartTitle") },
        metrics.map(({ key, label }) =>
          h("button", {
            type: "button",
            role: "radio",
            "aria-checked": String(key === getMetric()),
            text: label,
            onclick: (event) => {
              setMetric(key);
              for (const button of event.currentTarget.parentElement.children) {
                button.setAttribute("aria-checked", String(button === event.currentTarget));
              }
              drawChart(host, analysis);
            }
          })
        )
      );
      const best = getDetail()?.best_on_hero;
      const note = best?.self_best ? t("bestOnHeroSelf", best.of) : "";
      return h(
        "section",
        { class: "card story-chart" },
        verdictBlock(analysis),
        h("header", { class: "story-head" }, h("h2", { class: "visually-hidden", text: t("chartTitle") }), toggle, h("p", { class: "story-read num", dataset: { read: "" } })),
        h("div", { class: "card-body" }, host, note ? h("p", { class: "muted small chart-note", text: note }) : null)
      );
    }

    /** The conclusion above the chart that shows it: what happened, what to do. */
    function verdictBlock(analysis) {
      const main = verdict(analysis);
      if (!main) return null;
      const { finding, from, to, behind } = main;
      const title = finding.id === "farm_stall" && behind !== null
        ? t("verdictStall", clock(from), clock(to), finding.params.last_hits, behind)
        : finding.id === "lane_deaths" && from !== null
          ? t("verdictLane", finding.params.count, finding.params.times.map(clock))
          : from !== null ? firstSentence(finding.text).replace(/\.$/, "") : finding.title;
      const drill = (from !== null && stallTip(analysis, finding, from, to)) || finding.drill;
      const good = analysis.strengths?.[0];
      return h(
        "div",
        { class: "verdict" },
        h(
          "div",
          { class: "verdict-text" },
          h("h2", { text: title }),
          from === null ? h("p", { text: finding.text }) : null,
          drill ? h("p", {}, h("b", { text: `${t("drill")}: ` }), drill) : null,
          good ? h("p", {}, h("b", { text: `${t("wentWell")}: ` }), firstSentence(good.text)) : null
        ),
        h(
          "div",
          { class: "verdict-actions no-print" },
          goalButton(finding, true),
          h("button", { type: "button", class: "btn btn-ghost btn-sm", text: t("verdictAll"), onclick: () => openPart("fix") })
        )
      );
    }

    /** Advice from the player's own walk: the stall spent on the enemy half and ended there. */
    function stallTip(analysis, finding, from, to) {
      if (finding.id !== "farm_stall") return "";
      const walk = halves(trace(analysis.map?.path, { type: "farm_stall", t: from, to }), analysis.map?.is_radiant);
      const deaths = (analysis.death_review?.deaths || []).filter((death) => death.side === "enemy" && death.t >= from && death.t <= to);
      return walk?.enemy >= 2 && deaths.length ? t("stallTip", walk.enemy, deaths.map((death) => clock(death.t)).join(", ")) : "";
    }

    const firstSentence = (text) => String(text || "").split(/(?<=[.!?])\s/)[0];

    function readout(host, metric, seconds) {
      const line = host.closest(".story-chart")?.querySelector("[data-read]");
      if (!line) return;
      const you = valueAt(metric.values, seconds);
      const pace = valueAt(metric.target, seconds);
      const parts = [h("time", { text: clock(seconds) }), h("b", { text: number(known(you) ? you : null) })];
      if (known(pace)) {
        parts.push(h("span", { text: t("storyPace", number(pace)) }));
        if (known(you) && seconds >= 60) {
          parts.push(h("b", { "data-state": you >= pace ? "good" : "bad", text: signed(you - pace) }));
        }
      }
      line.replaceChildren(...parts);
    }

    // Whose pace it is: the player's role in this match.
    const targetLabel = (analysis) => {
      const role = analysis.peers?.role_label || analysis.role_label;
      return role ? `${t("target")} (${role})` : t("target");
    };

    function drawChart(host, analysis) {
      const series = analysis.series || {};
      const metric = metricsOf(series).find(({ key }) => key === getMetric());
      if (!metric) return;
      const best = getDetail()?.best_on_hero;
      const bestValues = best?.series?.[metric.best];
      window.LauncherCharts.timeline(host, {
        values: metric.values,
        target: metric.target,
        best: Array.isArray(bestValues) && bestValues.length > 2 ? bestValues : null,
        deaths: (series.deaths || []).map((at) => ({ t: at, label: `${t("deathsMarker")} ${clock(at)}` })),
        items: (series.items || []).map((item) => {
          const name = window.DotaIcons?.itemName(item.key) || item.key;
          return { t: item.t, src: `dota-asset://item/${item.key}`, label: `${name}, ${clock(item.t)}` };
        }),
        selected: chosenMoment()?.t ?? null,
        mark: markOf(verdict(analysis)),
        labels: { you: t("you"), target: targetLabel(analysis), best: best?.score ? t("storyBest", best.score, relativeTime(best.start_time)) : "", death: t("deathsMarker"), night: t("storyNight") },
        xLabel: (minute) => t("minuteLabel", minute),
        onMinute: (_minute, seconds) => readout(host, metric, seconds),
        onPick: (at) => {
          const moment = current.moments.find((item) => item.type === "death" && item.t === at);
          if (moment) choose(moment.key);
        },
        ariaLabel: `${t("chartTitle")}: ${metric.label}`
      });
    }

    /** The verdict's stretch of the match, named on the chart. */
    function markOf(main) {
      if (!main || main.from === null) return null;
      const { finding, from, to } = main;
      const label = finding.id === "farm_stall" ? t("markStall", finding.params.last_hits) : t("markDeaths", finding.params.count);
      return { from, to, label };
    }

    // --- the moments and the map -------------------------------------------

    function momentTitle(moment) {
      if (moment.type === "death") return t("momentDeath", moment.killer);
      if (moment.type === "item") return t("momentItem", moment.item);
      if (moment.type === "buyback") return t("momentBuyback");
      return moment.type === "farm_stall" ? t("momentStall", clock(moment.to)) : "";
    }

    function momentSub(moment) {
      if (moment.type === "death") return place(moment);
      const built = moment.type === "item" ? builtItem(moment) : null;
      return built?.timing ? t("storyUsually", clock(built.timing.typical_bucket)) : "";
    }

    const builtItem = (moment) => (current.analysis.build?.items || []).find((item) => item.t === moment.t && item.name === moment.item);

    function momentDetail(moment) {
      const { analysis } = current;
      const parts = [
        h("div", { class: "story-detail-head" }, h("time", { class: "story-time num", text: clock(moment.t) }), stepButtons(moment)),
        h("h3", { text: momentTitle(moment) })
      ];
      if (moment.type === "death") {
        const facts = [
          place(moment) || null,
          known(moment.gold) ? t("deathGold", number(moment.gold)) : null,
          known(moment.after_respawn) ? t("deathAfterRespawn", moment.after_respawn) : null
        ].filter(Boolean);
        if (facts.length) parts.push(h("p", { class: "story-facts", text: facts.join(", ") }));
        const last = deathLast(moment);
        if (last) parts.push(last);
        const since = sincePrevious(moment);
        const lines = [since === null ? null : t("deathSince", since), ...repeats(moment), afterDeath(moment)].filter(Boolean);
        if (lines.length) parts.push(h("ul", { class: "story-lines" }, lines.map((line) => h("li", { text: line }))));
        else if (!facts.length) parts.push(h("p", { class: "story-facts", text: t("deathNoFacts") }));
        const notes = since === null ? moment.notes || [] : ["soon_after_respawn", ...(moment.notes || [])];
        const tip = TIPS.find((note) => notes.includes(note)) || (moment.phase === "laning" ? "lane" : nthTo(moment) > 2 ? "killer" : null);
        if (tip) parts.push(whatToDo(t(`deathTip.${tip}`)));
        if (moment.warning) parts.push(h("p", { class: "story-warned", text: t("deathWarned", clock(moment.warning.t), moment.warning.action || "") }));
      } else if (moment.type === "item") {
        const built = builtItem(moment);
        parts.push(h("span", { class: "story-item" }, itemPic(built?.key || moment.item, "lg")));
        if (built?.timing) parts.push(h("p", { text: timingLine(built.timing) }));
      } else if (moment.type === "farm_stall") {
        const finding = (analysis.improvements || []).find((item) => item.id === "farm_stall");
        if (finding) {
          // The conclusion over the chart has already said it when the stall leads.
          const said = verdict(analysis)?.finding === finding;
          if (!said) parts.push(h("p", { text: finding.text }));
          const series = analysis.series || {};
          const [gold, pace] = [series.gold, series.gold_target].map((values) => gained(values, moment.t / 60, moment.to / 60));
          if (gold !== null && pace > 0) parts.push(h("p", { text: t("stallGold", number(gold), number(pace)) }));
          const sides = halves(trace(analysis.map?.path, moment), analysis.map?.is_radiant);
          if (sides) parts.push(h("p", { class: "story-facts", text: t("stallHalves", sides) }));
          const deaths = current.moments.filter((item) => item.type === "death" && item.t >= moment.t && item.t <= moment.to);
          if (deaths.length) parts.push(h("p", { class: "story-facts", text: t("stallDeaths", deaths.map((item) => clock(item.t)).join(", ")) }));
          if (finding.drill && (!said || stallTip(analysis, finding, moment.t, moment.to))) parts.push(whatToDo(finding.drill));
        }
      }
      const watch = watchButton(analysis, moment.t);
      if (watch) parts.push(watch);
      return h("div", { class: "story-detail" }, parts);
    }

    const whatToDo = (text) => h("p", { class: "finding-drill" }, h("strong", { text: t("drill") }), h("span", { text }));

    const nthTo = (moment) => current.moments
      .filter((item) => item.type === "death" && item.killer && item.killer === moment.killer && item.t <= moment.t).length;

    /** The same killer or the same place earlier in the match. */
    function repeats(moment) {
      const nth = nthTo(moment);
      const spot = (current.analysis.map?.spots || []).find((item) => (item.times || []).includes(moment.t));
      const earlier = (spot?.times || []).filter((at) => at < moment.t);
      return [
        nth > 1 ? t("deathNth", nth, moment.killer) : null,
        earlier.length ? t("deathSamePlace", earlier.map(clock).join(", ")) : null
      ];
    }

    /** Seconds since the previous death when the two are one mistake, else null. */
    function sincePrevious(moment) {
      const earlier = current.moments.filter((item) => item.type === "death" && item.t < moment.t).at(-1);
      return earlier && moment.t - earlier.t <= AGAIN_SECONDS ? moment.t - earlier.t : null;
    }

    function afterDeath(moment) {
      const after = aftermath(current.analysis.series, moment.t);
      return after && current.analysis.role !== "support" ? t("deathAfter", after.lh, after.pace) : null;
    }

    /** To the moment before and after this one. */
    function stepButtons(moment) {
      const at = current.moments.findIndex((item) => item.key === moment.key);
      const button = (step, iconName, label) => {
        const next = current.moments[at + step];
        return h("button", { type: "button", class: "btn btn-ghost btn-sm btn-icon", disabled: !next, "aria-label": label, title: label, onclick: () => {
          choose(next.key);
          document.querySelector(`.story-grid > .story-detail [data-step="${step}"]`)?.focus();
        }, dataset: { step: String(step) } }, icon(iconName));
      };
      return h("span", { class: "story-steps no-print" }, button(-1, "chevron-left", t("momentPrev")), button(1, "chevron-right", t("momentNext")));
    }

    function choose(key, root = document.getElementById("match-root")) {
      chosen.key = key;
      const box = root?.querySelector(".story-moments");
      const moment = chosenMoment();
      if (!box || !moment) return;
      for (const button of box.querySelectorAll("[data-moment]")) {
        const on = button.dataset.moment === key;
        button.setAttribute("aria-pressed", String(on));
        if (on) {
          const list = button.closest("ol");
          const row = button.parentElement;
          const top = row.offsetTop - list.offsetTop;
          if (top < list.scrollTop || top + row.offsetHeight > list.scrollTop + list.clientHeight) {
            list.scrollTop = top - (list.clientHeight - row.offsetHeight) / 2;
          }
        }
      }
      const detail = momentDetail(moment);
      // The list holds a print copy of every moment: only the panel changes.
      box.querySelector(".story-grid > .story-detail").replaceWith(detail);
      hydrate(detail);
      const map = box.querySelector("[data-chart='map']");
      if (map) drawMap(map, current.analysis.map);
      root.querySelectorAll("[data-chart='match']").forEach((host) => window.LauncherCharts.timelineSelect(host, moment.t));
    }

    function hasMap(data) {
      return Boolean(data && ((data.deaths || []).length || (data.wards || []).length || (data.path || []).length > 1 || (data.lane || []).length));
    }

    /** What the deaths and wards of the match add up to, one short line each. */
    function patterns(analysis) {
      const lines = [];
      const deaths = analysis.death_review?.deaths || [];
      const notes = Object.entries(analysis.death_review?.notes || {}).filter(([, count]) => count > 0);
      if (notes.length) {
        lines.push(`${t("storyOfDeaths", deaths.length)}: ${notes.map(([note, count]) => `${count} ${t(`deathNote.${note}`)}`).join(", ")}.`);
      }
      const killer = mainKiller(deaths);
      if (killer) lines.push(t("deathsKiller", killer.count, killer.total, killer.hero));
      const untimed = untimedDeaths(analysis);
      if (untimed) lines.push(t("deathsUntimed", untimed));
      const spots = (analysis.map?.spots || []).filter((spot, _, all) => spot.label && spot.count === all[0].count);
      if (spots.length) lines.push(`${t("mapSpotLine")}: ${spots.map((spot) => t("mapSpotCount", spot.label, spot.count)).join(", ")}.`);
      if (deaths.length > 1 && !lines.length) lines.push(t("deathsNoPattern"));
      const wards = analysis.map?.wards || [];
      if (wards.length) {
        const obs = wards.filter((ward) => ward.kind === "obs").length;
        lines.push(`${t("mapWards")}: ${t("mapWardsLine", obs, wards.length - obs)}.`);
      }
      return lines;
    }

    function momentsCard(analysis) {
      const moments = begin(analysis);
      const withMap = hasMap(analysis.map);
      if (!moments.length && !withMap) {
        return card(t("momentsTitle"), "map", h("p", { class: "muted", text: t("mapEmpty") }));
      }
      const moment = chosenMoment();
      const list = moments.length
        ? h(
            "ol",
            { class: "story-list" },
            moments.map((item) =>
              h(
                "li",
                {},
                h(
                  "button",
                  { type: "button", dataset: { moment: item.key, type: item.type }, "aria-pressed": String(item.key === moment?.key), onclick: () => choose(item.key) },
                  h("time", { class: "num", text: clock(item.t) }),
                  h("span", {}, h("b", { text: momentTitle(item) }), momentSub(item) ? h("small", { text: momentSub(item) }) : null)
                ),
                // The PDF has no buttons: every moment on paper keeps its facts.
                h("div", { class: "story-print print-only" }, momentDetail(item))
              )
            )
          )
        : null;
      const lines = patterns(analysis).map((line) => h("p", { text: line }));
      const map = withMap
        ? h("div", { class: "story-map" }, h("div", { class: "chart-host", dataset: { chart: "map" } }), lines.length ? h("div", { class: "story-foot" }, lines) : null)
        : null;
      return h(
        "section",
        { class: "card story-moments", dataset: { map: String(withMap), moments: String(moments.length > 0) } },
        h("header", { class: "card-head" }, h("h2", { text: t("momentsTitle") })),
        h("div", { class: "story-grid" }, list, map, moment ? momentDetail(moment) : null),
        withMap ? null : h("div", { class: "story-foot" }, lines, h("p", { class: "muted", text: t("mapEmpty") }))
      );
    }

    function drawMap(host, data) {
      const moment = chosenMoment();
      const near = moment && moment.type !== "death" ? trace(data.path, moment).at(moment.type === "farm_stall" ? 0 : -1) : null;
      window.LauncherCharts.map(host, {
        background: mapBackground,
        bounds: data.bounds,
        path: data.path,
        lane: data.lane,
        wards: data.wards,
        // Places where the deaths repeat (map_analysis.death_spots), with their times.
        spots: (data.spots || []).map((spot) => ({
          ...spot,
          title: t("mapSpotTitle", spot.count, spot.label || ""),
          detail: (spot.times || []).map(clock).join(", ")
        })),
        deaths: (data.deaths || []).map((death) => ({ ...death, killer: death.killer ? t("killedBy", death.killer) : "" })),
        focus: moment ? { t: moment.t, trace: trace(data.path, moment), at: near } : null,
        onDeath: (at) => {
          const death = current.moments.find((item) => item.type === "death" && item.t === at);
          if (death) choose(death.key);
        },
        labels: { ...t("mapLabels"), ...(moment?.type === "farm_stall" ? { trace: t("mapTraceStall") } : {}) },
        clock,
        ariaLabel: t("mapTitle")
      });
    }

    // --- the game by stages ------------------------------------------------

    function paceCell(label, value, pace) {
      if (value === null) return h("div", { class: "stage-pace" }, h("span", { class: "stage-label", text: label }), h("b", { class: "num", text: "—" }));
      const share = pace > 0 ? value / pace : null;
      const state = share === null ? "" : share >= 1 ? "good" : share >= 0.8 ? "warn" : "bad";
      return h(
        "div",
        { class: "stage-pace", "data-state": state },
        h("span", { class: "stage-label", text: label }),
        h("span", { class: "stage-value num" }, h("b", { text: number(value) }), pace > 0 ? h("span", { text: t("stageOf", number(pace)) }) : null),
        share === null ? null : h("span", { class: "stage-bar", "aria-hidden": "true" }, h("i", { style: `width:${Math.min(100, share * 80).toFixed(1)}%` }))
      );
    }

    const plainCell = (label, value) => h("div", { class: "stage-deaths" }, h("span", { class: "stage-label", text: label }), h("b", { class: "num", text: value === null ? "—" : String(value) }));

    function stagesCard(analysis) {
      const rows = stages(analysis);
      if (!rows.length) return null;
      const support = analysis.role === "support";
      return h(
        "section",
        { class: "card stages" },
        h("header", { class: "card-head" }, h("h2", { text: t("stagesTitle") }), h("p", { class: "card-sub", text: t("stagesHint") })),
        h(
          "ol",
          {},
          rows.map((row) =>
            h(
              "li",
              { class: "stage" },
              h("div", { class: "stage-name" }, h("h3", { text: t(`stageName.${row.id}`) }), h("span", { class: "num", text: t("stageRange", row.from, row.to) })),
              support && analysis.map?.wards?.length
                ? plainCell(t("mapWards"), row.wards)
                : paceCell(t("chartLh"), row.lh, row.lhPace),
              paceCell(t("chartGold"), row.gold, row.goldPace),
              plainCell(t("mapDeaths"), row.deaths),
              h(
                "div",
                { class: "stage-notes" },
                row.items.length ? h("span", { class: "stage-items" }, row.items.map((item) => h("span", { class: "stage-item num" }, itemPic(item.key, "sm"), clock(item.t)))) : null,
                row.findings.map((finding) => h("p", { text: finding.title }))
              )
            )
          )
        )
      );
    }

    /** The moment a finding is about, to jump to it from the advice; null without one. */
    return { chartCard, drawChart, momentsCard, drawMap, stagesCard, choose, momentOf };
  }

  const api = { create, stages, storyMoments, firstMoment, trace, verdict, aftermath, halves, untimedDeaths, mainKiller, valueAt };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else window.WardlyMatchStory = api;
})();

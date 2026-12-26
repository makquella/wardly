// Home: what to do in the next game, how the wins differ from the losses, the
// last matches with the main problem of each, the day and the week.
// matches.js asks the backend and passes the data; this module only draws it.
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.WardlyHomeView = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  /** Matches asked for the form charts, shown on them and in the list. */
  const LOAD = 20;
  const FORM = 12;
  const LIST = 10;
  /** Fewer matches of a kind say nothing about the difference. */
  const MIN_SIDE = 2;
  /** Under this many last hits by 10:00 (median) the player supports: assists instead. */
  const SUPPORT_LH10 = 25;

  /** Streak goals of the status (app/player_goals.py). */
  const GOAL_TEXT = { few_deaths: "streakFewDeaths", good_score: "streakGoodScore" };

  const finite = (value) => typeof value === "number" && Number.isFinite(value);

  function median(values) {
    const sorted = values.filter(finite).sort((a, b) => a - b);
    return sorted.length ? sorted[Math.floor((sorted.length - 1) / 2)] : null;
  }

  function average(values) {
    const numbers = values.filter(finite);
    return numbers.length < MIN_SIDE ? null : numbers.reduce((sum, value) => sum + value, 0) / numbers.length;
  }

  /** A match row's one line: what to fix and when («Провал у фармі, 15:00–22:00»). */
  function mainLine(row, t, clock) {
    const { title, from, to } = row.main || {};
    if (!title) return t(finite(row.score) ? "recentClean" : "recentNoReview");
    return finite(from) && finite(to) ? `${title}, ${clock(from)}–${clock(to)}` : title;
  }

  /** The matches of the form charts, oldest first: those with a known result. */
  function formMatches(rows) {
    return (rows || []).filter((row) => typeof row.win === "boolean").slice(0, FORM).reverse();
  }

  /** The three numbers compared in wins and losses; [] when one side is missing. */
  function formMetrics(rows) {
    const matches = formMatches(rows);
    const sides = [true, false].map((win) => matches.filter((row) => row.win === win));
    if (sides.some((side) => side.length < MIN_SIDE)) return [];
    const lh10 = median(matches.map((row) => row.lh_10));
    const keys = [lh10 === null || lh10 < SUPPORT_LH10 ? "assists" : "lh_10", "gpm", "deaths"];
    return keys
      .map((key) => ({
        key,
        less: key === "deaths",
        max: Math.max(0, ...matches.map((row) => (finite(row[key]) ? row[key] : 0))),
        win: average(sides[0].map((row) => row[key])),
        loss: average(sides[1].map((row) => row[key])),
        bars: matches.map((row) => ({ row, value: finite(row[key]) ? row[key] : null }))
      }))
      .filter((metric) => metric.max > 0 && metric.win !== null && metric.loss !== null);
  }

  /** What the next game is about: the chosen goal, else the problem the backend
   *  names (home_summary.next_tip), else what went well. */
  function nextGame(summary) {
    if (!summary?.last) return null;
    const { last, focus, tip } = summary;
    if (focus) {
      const same = tip?.id === focus.id ? tip : null;
      return { kind: "focus", action: focus.drill || same?.drill || null, title: focus.title, focus };
    }
    if (tip) {
      return { kind: "tip", action: tip.drill || null, title: tip.title, why: tip.text, tip };
    }
    return { kind: "good", action: null, title: last.strength?.title || null, why: last.strength?.text || null };
  }

  function create(ports) {
    const {
      h, t, icon, clock, number, decimal, hydrate, combatScore, relativeTime,
      scoreRing, openMatch, setView, setFocus, getLocale, plural
    } = ports;

    const byId = (id) => document.getElementById(id);
    const heroPic = (hero, size) => (window.DotaIcons?.hero(hero) ? window.DotaIcons.heroPicture(document, hero, size) : null);
    const resultWord = (win) => (win === true ? t("win") : win === false ? t("loss") : "—");
    const resultKey = (win) => (win === true ? "win" : win === false ? "loss" : "unknown");

    /** Shows the card with its content, or hides it. */
    function fill(id, ...content) {
      const card = byId(id);
      const parts = content.filter(Boolean);
      card?.classList.toggle("hidden", !parts.length);
      card?.replaceChildren(...parts);
      if (card && parts.length) hydrate(card);
    }

    function marks(focus) {
      return h("div", { class: "goal-marks" }, focus.results.map((row) => {
        const label = `${row.hero || "—"}: ${row.met ? t("goalMet") : t("goalMissed")}`;
        return h("button", { type: "button", class: "goal-mark", dataset: { met: String(row.met) }, title: label, "aria-label": label, onclick: () => openMatch(row.match_id) });
      }));
    }

    function drawNext(summary) {
      const next = nextGame(summary);
      // During a match the goal stays in sight; praise for the last one waits.
      if (!next || (live && next.kind === "good")) return fill("summary-card");
      const { last } = summary;
      const from = next.tip || last;
      const art = live ? null : window.DotaIcons?.heroArt?.(document, from.hero_id || from.hero) || null;
      const progress = next.kind === "focus"
        ? h("div", { class: "next-goal" },
            h("p", {}, h("b", { text: `${t("nextGoal")}: ` }), next.title),
            next.focus.results.length
              ? h("div", { class: "next-marks" }, marks(next.focus), h("span", { class: "num", text: t("summaryFocusProgress", next.focus.met, next.focus.total) }))
              : h("p", { class: "next-why", text: t("goalWaiting") }))
        : null;
      const repeat = next.tip?.repeat;
      const why = next.why && h("p", { class: "next-why" },
        h("b", { text: repeat ? t("nextRepeat", next.title, repeat.count, repeat.of) : `${t(next.kind === "good" ? "nextGood" : "nextWhy", from.hero || "—")}:` }),
        ` ${repeat ? t("nextLatest", from.hero || "—", next.why) : next.why}`);
      const goal = next.tip?.focusable
        ? h("button", { type: "button", class: "btn", onclick: (event) => { event.currentTarget.disabled = true; setFocus(next.tip.id); } }, icon("target"), h("span", { text: t("goalSet") }))
        : next.kind === "focus"
          ? h("button", { type: "button", class: "btn", onclick: () => setView("progress") }, h("span", { text: t("nextGoalChange") }))
          : null;
      fill(
        "summary-card",
        art,
        h("div", { class: `next-body${live ? " is-live" : ""}` },
          h("h2", { text: t(live ? "nextLive" : next.kind === "good" ? "nextKeep" : "nextTitle") }),
          h("p", { class: "next-action", text: next.action || next.title || "" }),
          why,
          progress,
          live ? null : h("div", { class: "next-actions" },
            h("button", { type: "button", class: "btn btn-primary", onclick: () => openMatch(from.match_id) }, h("span", { text: t("nextOpen") })),
            goal))
      );
    }

    const shown = (metric, value) => (metric.key === "gpm" ? number(Math.round(value)) : decimal(value, value < 20 ? 1 : 0));

    function chart(metric) {
      const name = t(`form.${metric.key}`);
      const averages = t("formAverages", shown(metric, metric.win), shown(metric, metric.loss));
      return h("div", { class: "form-metric" },
        h("h3", { text: name }),
        h("p", { class: "form-averages num" },
          h("span", { "data-side": "win" }, h("b", { text: shown(metric, metric.win) }), ` ${t("formWins")}`),
          h("span", { "data-side": "loss" }, h("b", { text: shown(metric, metric.loss) }), ` ${t("formLosses")}`)),
        h("div", { class: "form-bars", role: "img", "aria-label": `${name}. ${averages}` }, metric.bars.map(({ row, value }) => {
          const bar = h("i", { dataset: { result: resultKey(row.win) } });
          bar.style.height = `${value === null ? 0 : Math.max(3, Math.round((value / metric.max) * 100))}%`;
          return h("span", { title: `${row.hero || "—"}, ${relativeTime(row.start_time)}: ${value === null ? "—" : number(value)}`, onclick: () => openMatch(row.match_id) }, bar);
        })));
    }

    function drawForm(rows) {
      const metrics = formMetrics(rows);
      fill(
        "form-card",
        metrics.length ? h("header", { class: "home-head" }, h("h2", { text: t("formTitle") }), h("p", { text: t("formHint", ...[true, false].map((win) => formMatches(rows).filter((row) => row.win === win).length)) })) : null,
        metrics.length ? h("div", { class: "form-grid" }, metrics.map(chart)) : null
      );
    }

    function matchRow(row) {
      const when = [row.duration ? clock(row.duration) : null, relativeTime(row.start_time, "short")].filter(Boolean).join(", ");
      return h("li", {}, h(
        "button",
        {
          type: "button", class: "recent-item", dataset: { result: resultKey(row.win) },
          "aria-label": [row.hero, resultWord(row.win), row.main && mainLine(row, t, clock)].filter(Boolean).join(", "),
          onclick: () => openMatch(row.match_id)
        },
        heroPic(row.hero_id || row.hero, "md") || h("span"),
        h("span", { class: "recent-text" },
          h("span", { class: "recent-hero" },
            h("span", { text: row.hero || "—" }),
            row.note ? h("span", { class: "row-note", title: row.note, "aria-label": `${t("noteLabel")}: ${row.note}` }, icon("sticky-note")) : null),
          h("span", { class: "recent-main", title: row.main?.text || "", text: mainLine(row, t, clock) })),
        h("span", { class: "recent-result" }, h("b", { text: resultWord(row.win) }), h("span", { class: "num", text: when })),
        h("span", { class: "recent-kda num", text: combatScore(row, "/") }),
        scoreRing(row.score, "sm")
      ));
    }

    function drawRecent(rows) {
      const list = (rows || []).slice(0, LIST);
      fill(
        "recent-card",
        list.length
          ? h("header", { class: "home-head" }, h("h2", { text: t("recentTitle") }),
              h("button", { type: "button", class: "btn btn-ghost btn-sm", onclick: () => setView("matches") }, h("span", { text: t("recentAll") })))
          : null,
        list.length ? h("ul", { class: "recent-list" }, list.map(matchRow)) : null
      );
    }

    const fact = (label, value, extra) => h("div", {}, h("dt", { text: label }), h("dd", {}, value, extra ? h("span", { text: extra }) : null));
    const games = (n) => (getLocale() === "uk" ? `${n} ${plural(n, "матч", "матчі", "матчів")}` : `${n} ${n === 1 ? "match" : "matches"}`);
    const record = (row) => t("homeRecord", row.wins, row.losses);

    function dayBlock(summary) {
      const { today, tilt, goals } = summary;
      const streaks = (goals || []).filter((goal) => GOAL_TEXT[goal.id]);
      return h("section", { class: "home-side-part" },
        h("h2", { text: t("summaryToday") }),
        today
          ? h("dl", { class: "home-facts" },
              fact(t("homeGames"), games(today.games), record(today)),
              today.avg_score == null ? null : fact(t("tiles.score"), String(today.avg_score)))
          : h("p", { text: t("summaryNoGames") }),
        tilt ? h("p", { class: "tilt-line", role: "status", text: tilt.reason === "losses" ? t("tiltLosses", tilt.losses) : t("tiltScore", tilt.scores[0], tilt.scores[1], tilt.usual) }) : null,
        streaks.length ? h("h3", { text: t("homeGoals") }) : null,
        streaks.length
          ? h("ul", { class: "home-streaks" }, streaks.map((goal) => h("li", { "data-met": String(Boolean(goal.met)), title: t("streakBest", goal.best) },
              h("span", { text: t(GOAL_TEXT[goal.id], goal.target) }),
              h("b", { class: "num", text: goal.met ? t("streakMet", goal.current) : t("streakProgress", goal.current, goal.target) }))))
          : null);
    }

    function weekBlock(week) {
      const change = finite(week.score_change) && week.score_change !== 0
        ? `${week.score_change > 0 ? "+" : "−"}${Math.abs(week.score_change)} ${t("weekVsPrevious")}`
        : null;
      const heroes = (week.heroes || []).filter((hero) => hero?.hero).slice(0, 3);
      const { best, top_problem: problem } = week;
      return h("section", { class: "home-side-part" },
        h("h2", { text: t("homeWeek") }),
        h("dl", { class: "home-facts" },
          fact(t("homeGames"), games(week.games), record(week)),
          week.avg_score == null ? null : fact(t("tiles.score"), String(week.avg_score), change),
          best ? fact(t("weekBest"), h("button", { type: "button", class: "home-link", text: `${best.hero || "—"}, ${best.score}`, onclick: () => openMatch(best.match_id) })) : null,
          problem ? fact(t("homeProblem"), problem.title, t("homeProblemCount", problem.count, problem.of)) : null),
        heroes.length > 1
          ? h("ul", { class: "home-heroes" }, heroes.map((hero) => h("li", { title: t("weekHeroTitle", hero.hero, hero.games, hero.wins) },
              heroPic(hero.hero, "sm"), h("span", { text: hero.hero }), h("span", { class: "num", text: `${hero.wins}–${hero.games - hero.wins}` }))))
          : null);
    }

    let live = false;
    let day = null;
    let week = null;
    const drawSide = () => fill("week-card", day && dayBlock(day), week && weekBlock(week));

    return {
      setLive(inMatch) {
        if (live === inMatch) return;
        live = inMatch;
        drawNext(day);
      },
      renderSummary(summary) {
        day = summary;
        drawNext(summary);
        drawSide();
      },
      renderWeek(next) {
        week = next;
        drawSide();
      },
      renderMatches(rows) {
        drawForm(rows);
        drawRecent(rows);
      }
    };
  }

  return { create, formMetrics, formMatches, nextGame, mainLine, GOAL_TEXT, LOAD };
});

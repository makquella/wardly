// Progress: the numbers of the last matches, then one part at a time — what to
// fix, the matches, the heroes, the comparisons. matches.js loads the career
// and owns the cards; this module composes the page and draws the problems.
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.WardlyProgressView = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  /** Fewer matches of a kind say nothing about the difference. */
  const MIN_SIDE = 2;

  /** How often a problem comes in the losses and in the wins; [] when a side is
   *  too small to compare. */
  function sides(item) {
    return [["loss", item.in_losses, item.losses], ["win", item.in_wins, item.wins]]
      .filter(([, , of]) => of >= MIN_SIDE)
      .map(([side, count, of]) => ({ side, count, of, share: Math.round((100 * count) / of) }));
  }

  /** What clearly moved against the matches before: {better: [key], worse: [key]}. */
  function moves(trend) {
    const keys = ["winrate", "score", "gpm", "lh_10", "deaths"];
    const side = (better) => keys.filter((key) => trend?.[key]?.better === better && trend[key].delta);
    return { better: side(true), worse: side(false) };
  }

  function create(ports) {
    const {
      h, t, icon, number, decimal, hydrate, card, zone, pageHead, emptyState, linkPerks,
      trendDelta, sparkline, resultStrip, streakText, heroSelect, shareButton, pdfButton,
      goalBody, setGoal, streaksCard, coachCard, askCard, adviceMarksCard, scoreCard, deathMapCard,
      lanesCard, heroesCard, heroPoolCard, careerRankCard, rankHistoryCard, opponentsCard, openMatch,
      friendCard, selfCompareCard, heroBuildCard, drawCharts, stickToolbar, getTab, setTab
    } = ports;

    const metric = (label, value, delta, extra) =>
      h("div", { class: "progress-number" }, h("dt", { text: label }), h("dd", {}, h("b", { class: "num", text: value }), delta || null, extra || null));

    function numbers(career) {
      const avg = career.averages || {};
      const trend = career.trend || {};
      const series = career.series || [];
      const line = (key) => sparkline(series.map((match) => match[key]));
      const round = (value) => Math.round(value);
      const { better, worse } = moves(trend);
      // «−10%» over ten matches is one game: said, or the calm headline looks wrong.
      const oneGame = Math.round(Math.abs(trend.winrate?.delta || 0) * trend.window / 100) === 1;
      const names = (keys) => keys.map((key) => t(`trendNames.${key}`)).join(", ");
      const verdict = trend.enough
        ? [better.length ? t("trendBetter", names(better)) : null, worse.length ? t("trendWorse", names(worse)) : null].filter(Boolean).join(". ") || t("trendFlat", trend.window)
        : null;
      return h("section", { class: "card progress-numbers" },
        verdict ? h("h2", { class: "progress-verdict", text: verdict }) : null,
        h("dl", {},
          metric(t("tiles.winrate"), career.winrate == null ? "—" : `${career.winrate}%`, trendDelta(trend, "winrate", (value) => `${round(value)}%`), resultStrip(series)),
          metric(t("tiles.score"), avg.score == null ? "—" : String(round(avg.score)), trendDelta(trend, "score", round), line("score")),
          metric(t("tiles.gpm"), number(avg.gpm), trendDelta(trend, "gpm", round), line("gpm")),
          metric(t("tiles.lh10"), number(avg.lh_10), trendDelta(trend, "lh_10", round), line("lh_10")),
          metric(t("tiles.deaths"), decimal(avg.deaths), trendDelta(trend, "deaths", (value) => decimal(value)), line("deaths"))),
        h("p", { class: "progress-about", text: trend.enough ? [t("trendAbout", streakText(career), t("trendWindow", trend.window)), oneGame ? t("trendOneGame") : null].filter(Boolean).join(" ") : `${streakText(career)}.` }));
    }

    function problem(item, main) {
      const compare = sides(item);
      const bars = compare.length === 2
        ? h("dl", { class: "problem-sides" }, compare.map((row) =>
            h("div", { dataset: { side: row.side } },
              h("dt", { text: t(row.side === "loss" ? "inLosses" : "inWins") }),
              h("dd", {},
                h("span", { class: "problem-bar", "aria-hidden": "true" }, h("i", { style: `width: ${row.share}%` })),
                h("span", { class: "num", text: t("countOf", row.count, row.of) })))))
        : h("p", { class: "muted small", text: item.text });
      return h("li", { class: main ? "problem is-main" : "problem" },
        h("div", { class: "problem-text" },
          h("h3", { text: item.title }),
          item.drill ? h("p", { text: item.drill }) : null,
          h("div", { class: "goal-actions no-print" },
            h("button", { class: main ? "btn btn-sm btn-primary" : "btn btn-sm", type: "button", onclick: (event) => setGoal(item.id, event.currentTarget) }, icon("target"), h("span", { text: t("goalSet") })),
            item.match_id ? h("button", { class: "btn btn-ghost btn-sm", type: "button", text: t("problemMatch"), onclick: () => openMatch(item.match_id) }) : null)),
        bars);
    }

    // The chosen goal has its own card above: here is what comes after it.
    function problemsCard(career) {
      const plan = (career.focus_plan || []).filter((item) => item.id !== career.focus?.id);
      if (!plan.length && career.focus) {
        return null;
      }
      return card(t(career.focus ? "planNext" : "planTitle"), "target", plan.length
        ? [career.focus ? null : h("p", { class: "muted small", text: t("planHint") }), h("ol", { class: "problems" }, plan.map((item, index) => problem(item, !career.focus && index === 0)))]
        : h("p", { class: "muted", text: t("planEmpty") }));
    }

    function strengthsCard(career) {
      const items = career.recurring_strengths || [];
      const known = (item) => item.wins >= MIN_SIDE && item.losses >= MIN_SIDE;
      const onlyWins = items.every((item) => known(item) && !item.in_losses);
      return items.length
        ? card(t(onlyWins ? "strengthsWins" : "strengthsRecurring"), "sparkles", h("ul", { class: "progress-strengths" }, items.map((item) =>
            h("li", {}, h("b", { text: item.title }), h("span", { text: known(item) ? t("strengthSides", item.in_wins, item.wins, item.in_losses, item.losses) : item.text })))))
        : null;
    }

    const pair = (first, second) => (first && second ? h("div", { class: "review-pair" }, first, second) : first || second);
    const stack = (...cards) => (cards.some(Boolean) ? h("div", { class: "review-stack" }, cards.filter(Boolean)) : null);

    function empty(root, career) {
      root.replaceChildren(
        pageHead(t("progressTitle"), t("progressSub")),
        h("section", { class: "card" }, h("div", { class: "card-body" }, emptyState("chart-line", t("progressEmptyTitle"), t("progressEmptyHint")), linkPerks("progress", "progressSoon"))),
        (career && coachCard(career.coach, "career")) || ""
      );
      hydrate(root);
    }

    function draw({ root, career, allHeroes }) {
      if (!career || !career.matches) {
        empty(root, career);
        return;
      }
      const sharePanel = h("section", { class: "card share-panel no-print", hidden: true });
      const head = pageHead(t("progressTitle"), t("analyzed", career.analyzed, career.matches), [
        heroSelect(career),
        // Progress over all heroes only: that is what the page shows.
        allHeroes && career.analyzed ? shareButton(sharePanel, career, "progress") : null,
        pdfButton("career")
      ].filter(Boolean));
      const top = numbers(career);
      root.replaceChildren(...[
        head,
        sharePanel,
        top,
        zone(t("zoneFix"), "", [
          career.focus ? card(t("goalTitle"), "target", goalBody(career.focus)) : null,
          problemsCard(career),
          coachCard(career.coach, "career"),
          pair(strengthsCard(career), streaksCard()),
          // Asking needs at least one review (the backend answers not_enough without one).
          allHeroes && career.analyzed ? askCard(career, true) : null,
          allHeroes ? adviceMarksCard(career.advice_feedback) : null
        ], { id: "career-fix", label: t("navFix") }),
        zone(t("navGames"), "", [
          scoreCard(career),
          deathMapCard(career.death_map),
          lanesCard(career.lanes)
        ], { id: "career-games", label: t("navGames") }),
        zone(t("navHeroes"), "", [
          heroesCard(career),
          pair(
            stack(selfCompareCard(career.self_compare), allHeroes ? heroPoolCard(career.hero_pool, career.heroes?.[0]?.hero_id) : null),
            stack(heroBuildCard(career.hero_build), opponentsCard(career.opponents))
          )
        ], { id: "career-heroes", label: t("navHeroes") }),
        zone(t("zoneCompare"), "", [
          careerRankCard(career),
          allHeroes ? rankHistoryCard(career.rank_history) : null,
          allHeroes ? friendCard() : null
        ], { id: "career-compare", label: t("navCompare") })
      ].filter(Boolean));
      hydrate(root);
      // All charts are drawn while every part is on the page (the PDF needs
      // each), then again as a part opens: they measure their container.
      drawCharts(root, career);
      const parts = window.WardlyPartTabs.attach({
        h, page: root, lead: null, label: t("sectionNav"), setTab,
        onShow: (part) => drawCharts(part, career)
      });
      if (parts) {
        top.after(parts.bar);
        stickToolbar(parts.bar, top);
        parts.show(getTab());
      }
    }

    return { draw };
  }

  return { create, moves, sides };
});

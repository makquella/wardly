"use strict";

// Match-detail composition is separate from career/profile and request owners.
// Cards/DOM/action ports stay explicit; this controller neither fetches data nor
// owns navigation/account state. Caller supplies the accepted current detail.
(function () {
  function create(ports) {
    const {
      reviewBackButton, h, neighbourButtons, shareButton, pdfButton, card, t,
      skeletonRows, hydrate, tOptional, emptyState, openMatch, getMatchId, icon,
      reviewHeader, reviewAbout, toolbarMatch, zone, coachCard, focusCard, findingsCard, askCard,
      story, laneCard, adviceLogCard, sectionsCard, rankCard,
      draftCard, baselineCard, buildCard, popularCard, skillsCard, scoreboardCard, stickToolbar, drawMatchCharts, getTab, setTab
    } = ports;
    let detailShown = null;
    let shown = null;
    function openPart(id) {
      shown?.show(`zone-${id}`, {focus: true});
    }

    function draw({root, detail}) {
      detailShown = detail;
      shown = null;
      const backButton = reviewBackButton();
      const sharePanel = h("section", { class: "card share-panel no-print", hidden: true });
      const back = h(
        "div",
        { class: "review-toolbar no-print" },
        h("span", { class: "review-nav" }, backButton, neighbourButtons()),
        detail && detail.analysis
          ? h("span", { class: "toolbar-actions" }, shareButton(sharePanel, detail), pdfButton("match"))
          : null
      );
      if (!detail) {
        root.replaceChildren(back, card(t("reviewLoading"), "activity", skeletonRows(6)));
        hydrate(root);
        return;
      }
      if (detail.error) {
        // A readable reason and a retry, never the bare code («request_failed»).
        const reason = tOptional(`matchErrors.${detail.error}`) || t("matchErrors.request_failed");
        const retry = detail.error === "match_not_found" ? null : h("button", { class: "btn btn-sm", type: "button", onclick: () => openMatch(getMatchId()) }, icon("refresh-cw"), h("span", { text: t("reviewRetry") }));
        root.replaceChildren(back, card(t("reviewError"), "circle-alert", emptyState("circle-alert", reason, "", retry)));
        hydrate(root);
        return;
      }
      const analysis = detail.analysis;
      const summary = detail.summary || {};
      const header = reviewHeader(detail, analysis, summary);
      const parts = [back, sharePanel, header];
      if (!analysis) {
        parts.push(card(t("reviewLoading"), "hourglass", emptyState("hourglass", t("reviewPending"), tOptional(`parseStatus.${detail.parse_status}`) || "")));
      } else {
        // The match as it went, then what to change, then the build and the
        // comparisons. Two cards share a row only when both have something to say.
        const pair = (first, second) => (first && second ? h("div", { class: "review-pair" }, first, second) : first || second);
        const stack = (...cards) => (cards.some(Boolean) ? h("div", { class: "review-stack" }, cards.filter(Boolean)) : null);
        const strengths = analysis.strengths || [];
        parts.push(
          zone(t("zoneStory"), "", [
            story.chartCard(analysis),
            story.momentsCard(analysis),
            story.stagesCard(analysis),
            laneCard(analysis)
          ], { id: "story", label: t("navStory") }),
          zone(t("zoneFix"), "", [
            focusCard(analysis, detail),
            coachCard(detail.coach, "match"),
            strengths.length ? findingsCard(t("strengthsTitle"), "sparkles", strengths, "", false) : null,
            adviceLogCard(analysis),
            askCard(detail)
          ], { id: "fix", label: t("navFix") }),
          zone(t("zoneBuild"), "", [pair(buildCard(analysis), stack(skillsCard(analysis), popularCard(analysis)))], { id: "build", label: t("navBuild") }),
          zone(t("zoneScores"), "", [pair(rankCard(analysis), baselineCard(detail.baseline)), pair(sectionsCard(analysis), draftCard(analysis))], { id: "scores", label: t("navScores") })
        );
      }
      if (detail.scoreboard) {
        parts.push(zone(t("zoneTeams"), "", [scoreboardCard(detail.scoreboard, analysis?.headline?.win ?? summary.win)], { id: "teams", label: t("navTeams") }));
      }
      parts.push(reviewAbout(detail, analysis, summary));
      root.replaceChildren(...parts.filter(Boolean));
      hydrate(root);
      // Charts measure their container: all of them are drawn while every part
      // is still on the page (the PDF needs each), then again as a part opens.
      drawMatchCharts(root, analysis);
      // The chosen part stays for the next match, so a player can go through the
      // builds of several games in a row.
      shown = window.WardlyPartTabs.attach({
        h, page: root, lead: toolbarMatch(detail, analysis, summary), label: t("sectionNav"), setTab,
        onShow: (part) => drawMatchCharts(part, detailShown?.analysis)
      });
      if (shown) {
        header.after(shown.bar);
        hydrate(shown.bar);
        stickToolbar(shown.bar, header);
        shown.show(getTab());
      }
    }

    return {draw, openPart};
  }
  const api = {create};
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else window.WardlyMatchDetail = api;
})();

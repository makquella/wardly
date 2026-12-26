"""
weekly_summary.py - the last seven days on the home screen.

From the stored match table and reviews (no network): games, wins and losses,
the average review score and how it moved against the seven days before, the
best match of the week, the mistake that came back most often this week, and
the focus as a short training plan: the last PLAN_MATCHES matches judged by it
(match_result) with the drill to repeat, and every match of the week with its
score (`matches`, oldest first) for the chart on Home. `now` may be a past moment (the end of
a calendar week for the Discord post): matches after it are left out.
"""

from __future__ import annotations

from collections import Counter
from typing import Any

from app.analysis_texts import lead_finding, render_finding
from app.focus_goal import GENERAL_TITLES, NOT_FOCUSABLE, focus_summary

WEEK_SECONDS = 7 * 24 * 3600
PLAN_MATCHES = 3
# Findings that describe one lineup, not a habit.
NOT_A_HABIT = {"draft_better_pick", *NOT_FOCUSABLE}
MIN_REPEATS = 2
TOP_HEROES = 3


def _scores(rows: list[dict[str, Any]]) -> list[float]:
    return [float(r["score"]) for r in rows if isinstance(r.get("score"), (int, float))]


def repeated_problem(matches: list[dict[str, Any]], lang: str) -> dict[str, Any] | None:
    """The problem that most often comes first in the reviews of `matches` (newest
    first), or None when none repeats. Counted by the lead finding, so it agrees
    with the line under each match in the list, and out of the reviewed matches
    only. `finding` and `match` are its newest case."""
    reviewed = [m for m in matches if m.get("analysis")]
    counts: Counter[str] = Counter()
    latest: dict[str, tuple[dict[str, Any], dict[str, Any]]] = {}
    for match in reviewed:
        finding = lead_finding(match["analysis"])
        if finding is None or finding["id"] in NOT_A_HABIT:
            continue
        counts[finding["id"]] += 1
        latest.setdefault(finding["id"], (finding, match))
    if not counts:
        return None
    finding_id, count = counts.most_common(1)[0]
    if count < MIN_REPEATS:
        return None
    finding, match = latest[finding_id]
    # A title that names one match's hero or item would be wrong for the others.
    general = GENERAL_TITLES.get(finding_id)
    title = (
        general["uk" if lang == "uk" else "en"]
        if general
        else render_finding(finding, lang).get("title")
    )
    return {
        "id": finding_id,
        "title": title,
        "count": count,
        "of": len(reviewed),
        "finding": finding,
        "match": match,
    }


def weekly_summary(
    matches: list[dict[str, Any]],
    now: float,
    lang: str,
    focus: dict[str, Any] | None = None,
    since: float | None = None,
) -> dict[str, Any] | None:
    """`matches`: newest first with their analysis (PlayerStore.matches_for_career).
    The week is [since, now): `since` defaults to seven days before `now` (a
    local calendar week can be an hour longer or shorter around a clock change).
    None when no match was played in it."""
    start = now - WEEK_SECONDS if since is None else since
    # Nothing after the week's end, the focus plan included.
    matches = [m for m in matches if (m.get("start_time") or 0) < now]
    week = [m for m in matches if start <= (m.get("start_time") or 0)]
    if not week:
        return None
    before = [m for m in matches if start - WEEK_SECONDS <= (m.get("start_time") or 0) < start]
    decided = [m for m in week if m.get("win") is not None]
    wins = sum(1 for m in decided if m["win"])
    scores, previous = _scores(week), _scores(before)
    summary: dict[str, Any] = {
        "games": len(week),
        "wins": wins,
        "losses": len(decided) - wins,
        "avg_score": round(sum(scores) / len(scores)) if scores else None,
        "prev_avg_score": round(sum(previous) / len(previous)) if previous else None,
    }
    summary["prev_games"] = len(before)
    # Every match of the week, oldest first: the score chart on Home.
    summary["matches"] = [
        {
            "match_id": m["match_id"],
            "start_time": m.get("start_time"),
            "hero": m.get("hero"),
            "hero_id": m.get("hero_id"),
            "win": m.get("win"),
            "score": m.get("score") if isinstance(m.get("score"), (int, float)) else None,
        }
        for m in reversed(week)
    ]
    if summary["avg_score"] is not None and summary["prev_avg_score"] is not None:
        summary["score_change"] = summary["avg_score"] - summary["prev_avg_score"]
    else:
        # Why the score tile has no comparison: the side that is missing.
        summary["score_note"] = (
            "no_score"
            if summary["avg_score"] is None
            else "no_previous"
            if not before
            else "no_previous_score"
        )
    scored = [m for m in week if isinstance(m.get("score"), (int, float))]
    if scored:
        best = max(scored, key=lambda m: (m["score"], m.get("start_time") or 0))
        summary["best"] = {
            "match_id": best["match_id"],
            "hero": best.get("hero"),
            "hero_id": best.get("hero_id"),
            "score": best["score"],
            "win": best.get("win"),
        }
    heroes: dict[str, dict[str, Any]] = {}
    for match in week:
        if not match.get("hero"):
            continue
        row = heroes.setdefault(
            match["hero"],
            {"hero": match["hero"], "hero_id": match.get("hero_id"), "games": 0, "wins": 0},
        )
        row["games"] += 1
        row["wins"] += 1 if match.get("win") else 0
    summary["heroes"] = sorted(heroes.values(), key=lambda h: (-h["games"], -h["wins"]))[
        :TOP_HEROES
    ]
    problem = repeated_problem(week, lang)
    if problem:
        summary["top_problem"] = {key: problem[key] for key in ("id", "title", "count", "of")}
    if focus is not None:
        plan = focus_summary(focus, matches, lang)
        last = plan["results"][-PLAN_MATCHES:]
        summary["focus"] = {
            "id": plan["id"],
            "title": plan["title"],
            "drill": plan["drill"],
            "results": last,
            "met": sum(1 for r in last if r["met"]),
            "plan": PLAN_MATCHES,
        }
    return summary

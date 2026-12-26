"""The card at the top of Home: the last reviewed match, the day, the goals, the focus."""

from __future__ import annotations

from app.focus_goal import new_focus
from app.home_summary import home_summary, last_match
from app.weekly_summary import repeated_problem

NOW = 2_000_000_000


def _match(match_id, hours_ago, score, win, improvements=(), strengths=(), analysis=True):
    return {
        "match_id": match_id,
        "hero": "Lion",
        "hero_id": 26,
        "start_time": NOW - hours_ago * 3600,
        "duration": 35 * 60,
        "score": score,
        "win": win,
        "kills": 2,
        "deaths": 7,
        "assists": 15,
        "analysis": {
            "role": "support",
            "improvements": [{"id": i, "section": "survival", "params": {}} for i in improvements],
            "strengths": [
                {"id": s, "section": "vision", "params": {"obs": 12, "sen": 4}} for s in strengths
            ],
            "problems": list(improvements),
            "sections": {"survival": {}, "vision": {}},
        }
        if analysis
        else None,
    }


def test_the_last_reviewed_match_with_its_top_tip_and_strength():
    matches = [
        _match(3, 1, None, None, analysis=False),  # not reviewed yet: skipped
        _match(2, 2, 58, False, improvements=["death_streak"], strengths=["wards_high"]),
        _match(1, 30, 70, True),
    ]
    last = last_match(matches, "uk")
    assert last["match_id"] == 2 and last["hero"] == "Lion" and last["win"] is False
    assert (last["kills"], last["deaths"], last["assists"]) == (2, 7, 15)
    assert last["role"] == "support"
    assert last["tip"]["id"] == "death_streak" and last["tip"]["title"]
    assert last["strength"]["id"] == "wards_high" and last["strength"]["title"]
    assert last_match([_match(1, 1, None, None, analysis=False)], "en") is None


def test_the_summary_carries_the_day_goals_tilt_and_focus():
    focus = new_focus("death_streak", "survival", {})
    focus["since_ts"] = NOW - 100 * 3600
    matches = [
        _match(3, 1, 60, True),
        _match(2, 2, 58, False, improvements=["death_streak"]),
        _match(1, 3, 70, True),
    ]
    today = {"games": 3, "wins": 2, "losses": 1, "avg_score": 63}
    goals = [{"id": "few_deaths", "current": 1, "best": 3, "target": 5, "met": False}]
    summary = home_summary(matches, "en", today=today, goals=goals, tilt=None, focus=focus)
    assert summary["last"]["match_id"] == 3
    assert summary["today"] == today and summary["goals"] == goals and summary["tilt"] is None
    assert [r["met"] for r in summary["focus"]["results"]] == [True, False, True]
    assert (summary["focus"]["met"], summary["focus"]["total"]) == (2, 3)
    assert summary["focus"]["title"]
    no_focus = home_summary(matches, "en", today=None, goals=[], tilt=None, focus=None)
    assert no_focus["focus"] is None
    assert home_summary([], "en", today=None, goals=[], tilt=None, focus=None) is None


def test_the_next_game_is_about_what_repeats_in_the_losses():
    def tip(matches):
        return home_summary(matches, "en", today=None, goals=[], tilt=None, focus=None)["tip"]

    losses = [_match(i, 10 - i, 30, False, improvements=["death_streak"]) for i in (3, 2)]
    lane = _match(5, 1, 80, True, improvements=["lane_deaths"])
    # The last match was won with another problem: the habit of the losses leads.
    habit = tip([lane, *losses, _match(1, 20, 40, False)])
    assert habit["id"] == "death_streak" and habit["match_id"] == 3
    assert habit["repeat"] == {"count": 2, "of": 3} and habit["focusable"] is True
    # One loss is no habit, nor is a problem in a minority of them.
    single = tip([lane, losses[0]])
    assert (single["id"], single["match_id"], single["repeat"]) == ("lane_deaths", 5, None)
    clean = [_match(i, 30 + i, 40, False) for i in range(20, 24)]
    assert tip([lane, *losses, *clean])["id"] == "lane_deaths"
    assert tip([_match(9, 1, 90, True)]) is None


def test_a_repeated_problem_is_not_named_after_one_enemy():
    matches = [_match(i, i, 40, False, improvements=["killed_by_one"]) for i in (1, 2)]
    for match, enemy in zip(matches, ("Shadow Fiend", "Lina"), strict=True):
        match["analysis"]["improvements"][0]["params"] = {"hero": enemy, "count": 4, "total": 5}
    matches.append(_match(3, 3, None, None, analysis=False))
    problem = repeated_problem(matches, "en")
    assert problem is not None and "Fiend" not in problem["title"]
    assert (problem["count"], problem["of"]) == (2, 2)  # the unreviewed one is not counted


def test_summary_endpoint(client):
    assert client.get("/player/summary?lang=uk").json() == {"summary": None}

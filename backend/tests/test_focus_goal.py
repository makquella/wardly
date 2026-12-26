"""The focus goal: one recurring problem the player works on, checked per match."""

from __future__ import annotations

import copy
import time

from match_fixtures import MATCH_ID, ME, gsi_match_stream

from app.focus_goal import focus_summary, match_result, new_focus
from app.player_api import PLAYER_SERVICE


def _analysis(problems, sections=("laning", "farm", "survival"), **blocks):
    return {"problems": problems, "sections": {name: {} for name in sections}, **blocks}


def test_twins_count_as_the_same_problem():
    focus = new_focus("deaths_high", "survival", {})
    assert match_result(_analysis(["peer_deaths_more"]), focus) is False
    assert match_result(_analysis(["deaths_high"]), focus) is False
    assert match_result(_analysis(["gpm_low"]), focus) is True
    gpm = new_focus("peer_gpm_behind", "farm", {})
    assert match_result(_analysis(["gpm_low_static"]), gpm) is False


def test_a_match_that_cannot_show_the_problem_does_not_count():
    vision = new_focus("wards_low", "vision", {})
    assert match_result(_analysis([]), vision) is None
    warned = new_focus("died_after_warning", "survival", {})
    assert match_result(_analysis([]), warned) is None
    assert match_result(_analysis([], advice=[{"t": 60}]), warned) is True
    assert match_result(None, warned) is None


def test_problems_beyond_the_visible_list_still_count():
    focus = new_focus("lane_deaths", "laning", {})
    analysis = _analysis(["lane_deaths"])
    analysis["improvements"] = []  # cut by the per-section cap
    assert match_result(analysis, focus) is False
    # Reviews stored before `problems` existed fall back to the visible list.
    old = {"improvements": [{"id": "lane_deaths"}], "sections": {"laning": {}}}
    assert match_result(old, focus) is False


def test_summary_counts_matches_after_the_focus_was_set():
    focus = new_focus("death_streak", "survival", {})
    since = focus["since_ts"]
    matches = [  # newest first
        {"match_id": 4, "start_time": since + 300, "analysis": _analysis([])},
        {"match_id": 3, "start_time": since + 200, "analysis": _analysis([])},
        {"match_id": 2, "start_time": since + 100, "analysis": _analysis(["death_streak"])},
        {"match_id": 1, "start_time": since - 100, "analysis": _analysis([])},
    ]
    summary = focus_summary(focus, matches, "uk")
    assert [r["match_id"] for r in summary["results"]] == [2, 3, 4]
    assert (summary["met"], summary["total"], summary["streak"]) == (2, 3, 2)
    assert summary["title"] == "Не помирати кілька разів поспіль"


def _next_second():
    """Match start and focus times are whole seconds: a match played in the same
    second as the focus was set would count as played after it."""
    time.sleep(1.001 - time.time() % 1)


def _play(client, match_id, death_minutes):
    for payload in gsi_match_stream(match_id=match_id, death_minutes=death_minutes):
        client.post("/gsi", json=payload)


def test_focus_end_to_end(client, tmp_path):
    PLAYER_SERVICE.configure(tmp_path / "svc", client=None, auto_start=False)
    _play(client, MATCH_ID, (7, 18, 19, 20))
    career = client.get("/player/career?lang=uk").json()
    assert career["focus"] is None

    _next_second()
    bad = client.post("/player/focus", json={"finding_id": "nope"})
    assert bad.status_code == 400 and bad.json()["code"] == "bad_focus"
    focus = client.post("/player/focus?lang=uk", json={"finding_id": "death_streak"}).json()
    assert focus["title"] == "Не помирати кілька разів поспіль" and focus["total"] == 0

    # Played after the focus was set: one with the death streak, one clean.
    _play(client, MATCH_ID + 1, (7, 18, 19, 20))
    _play(client, MATCH_ID + 2, ())
    focus = client.get("/player/career?lang=uk").json()["focus"]
    assert [r["met"] for r in focus["results"]] == [False, True]
    assert (focus["met"], focus["total"], focus["streak"]) == (1, 2, 1)

    # The "review ready" notice knows the focus result of the latest match.
    assert client.get("/player").json()["last_review"]["focus_met"] is True

    detail = client.get(f"/player/matches/{MATCH_ID + 2}?lang=en").json()
    assert detail["focus"] == {"id": "death_streak", "title": "No deaths in a row", "met": True}
    assert detail["focus_id"] == "death_streak"
    # The match before the focus is not judged.
    assert client.get(f"/player/matches/{MATCH_ID}?lang=en").json()["focus"] is None

    # The in-game plan reminds of the chosen focus.
    payload = copy.deepcopy(gsi_match_stream(match_id=MATCH_ID + 3, minutes=1)[0])
    payload["map"]["clock_time"] = -15
    client.post("/gsi", json=payload)
    plan = client.get("/overlay/recommendation?lang=uk").json()["game_plan"]
    assert plan["lines"][-1] == "Ваша ціль: не помирати кілька разів поспіль"

    assert client.delete("/player/focus").json() == {"status": "ok"}
    assert client.get("/player/career").json()["focus"] is None
    assert client.get("/player").json()["account_id"] == ME


def test_today_summary_on_the_home_screen(client, tmp_path):
    PLAYER_SERVICE.configure(tmp_path / "svc", client=None, auto_start=False)
    assert client.get("/player").json()["today"] is None
    _play(client, MATCH_ID, (7, 18, 19, 20))
    _next_second()
    client.post("/player/focus", json={"finding_id": "death_streak"})
    _play(client, MATCH_ID + 1, ())
    today = client.get("/player").json()["today"]
    assert today["games"] == 2 and today["wins"] == 2 and today["losses"] == 0
    assert isinstance(today["avg_score"], int)
    assert (today["focus_met"], today["focus_total"]) == (1, 1)


def test_a_goal_is_something_to_do_and_names_no_single_item():
    focus = new_focus("build_timing_late", "items", {"item": "Battle Fury", "t": 1500})
    summary = focus_summary(focus, [], "uk")
    assert summary["title"] == "Ключовий предмет вчасно"
    assert summary["drill"] and "Battle Fury" not in summary["drill"]
    assert focus_summary(new_focus("killed_by_one", "survival", {}), [], "en")["title"] == (
        "No repeat deaths to the same enemy"
    )


def test_lineup_advice_cannot_become_a_focus(client, tmp_path):
    from app.focus_goal import can_focus

    assert not can_focus("draft_better_pick") and can_focus("death_streak")
    PLAYER_SERVICE.configure(tmp_path / "svc", client=None, auto_start=False)
    _play(client, MATCH_ID, (7, 18, 19, 20))
    bad = client.post("/player/focus", json={"finding_id": "draft_better_pick"})
    assert bad.status_code == 400
    detail = client.get(f"/player/matches/{MATCH_ID}?lang=en").json()
    assert set(detail["focusable"]) <= set(detail["analysis"]["focus"])
    assert "draft_better_pick" not in detail["focusable"]


def test_every_problem_that_can_be_a_goal_has_its_own_wording():
    from app.analysis_texts import FINDINGS
    from app.focus_goal import GOAL_TITLES, can_focus

    drills = [key for key, words in FINDINGS.items() if words["en"].get("drill") and can_focus(key)]
    assert not [key for key in drills if key not in GOAL_TITLES and key != "lane_won"]
    assert all(set(words) == {"uk", "en"} for words in GOAL_TITLES.values())

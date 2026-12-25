"""The facts panel under the overlay's card (app/overlay_panel.py)."""

from __future__ import annotations

import pytest
from test_live_tracker_snapshot import _seen_packet

from app import main
from app.advice_context import build_advice_context, good_pace
from app.overlay_panel import creeps_row, item_row, overlay_panel, usual_minute

ITEM = {"key": "manta", "name": "Manta Style", "cost": 4650, "gold_left": 1250}
BUILD = [{"key": "bfury", "minute": 14}, {"key": "manta", "minute": 21}]


@pytest.mark.parametrize("hero", ["Juggernaut", "Axe"])
def test_the_pace_is_the_one_of_the_farm_advice(hero):
    for minute in (3, 7, 10, 18, 29):
        context = build_advice_context(
            {"hero": hero, "minute": minute, "extra_context": {"last_hits": 1}}
        )
        role = "carry" if hero == "Juggernaut" else "offlane"
        row = creeps_row(minute * 60, hero, role, 1)
        assert row["usual"] == context["expected_lh_range"][0]


def test_the_pace_moves_inside_a_minute_and_ends_where_the_range_does():
    assert good_pace(10 * 60) == 45 and good_pace(11 * 60) == 51
    assert good_pace(10 * 60 + 30) == 48
    assert good_pace(None) is None and good_pace(179) is None and good_pace(30 * 60) is None


def test_creeps_against_the_pace():
    def at(last_hits):
        return creeps_row(10 * 60, "Juggernaut", "carry", last_hits)

    assert at(45) == {"last_hits": 45, "usual": 45, "diff": 0, "state": "ahead"}
    assert at(40)["state"] == "near" and at(39)["state"] == "behind"
    assert at(62)["diff"] == 17
    # Not known or not a farming role: no row, never a zero.
    assert at(None) is None and at(True) is None
    assert creeps_row(10 * 60, "Juggernaut", None, 45) is None
    assert creeps_row(10 * 60, "Crystal Maiden", "support", 12) is None
    # A usual support played as a core is held to the live role's pace.
    assert creeps_row(10 * 60, "Crystal Maiden", "mid", 40)["usual"] == 45


def test_the_usual_minute_is_the_one_the_late_tip_names():
    late = {"key": "manta", "typical_t": 1200}
    assert usual_minute("manta", late, BUILD) == 20
    assert usual_minute("manta", {"key": "bfury", "typical_t": 900}, BUILD) == 21
    assert usual_minute("manta", {"key": "manta", "typical_t": None}, []) is None


def test_the_item_row_keeps_only_what_is_known():
    assert item_row(ITEM, None, BUILD) == {
        "key": "manta",
        "name": "Manta Style",
        "gold_left": 1250,
        "usual_minute": 21,
    }
    assert item_row({"key": "manta", "name": "Manta Style"}, None, [])["gold_left"] is None
    assert item_row(None, None, BUILD) is None and item_row({"key": "manta"}, None, BUILD) is None


def test_no_facts_no_panel():
    assert (
        overlay_panel(
            clock=60, hero="", role=None, last_hits=None, next_item=None, key_item=None, build=[]
        )
        is None
    )


def test_the_panel_reaches_the_overlay_without_touching_the_advice(client, monkeypatch):
    client.post("/settings/advice", json={"role": "carry"})
    packet = _seen_packet("juggernaut", clock=600)
    packet["player"]["last_hits"] = 40
    client.post("/gsi", json=packet)
    monkeypatch.setattr(main.PLAYER_SERVICE, "next_item", lambda *a, **k: dict(ITEM))
    answer = client.get("/overlay/recommendation?lang=uk").json()
    assert answer["panel"]["creeps"]["diff"] == -5
    assert answer["panel"]["next_item"]["name"] == "Manta Style"

    def broken(*args, **kwargs):
        raise RuntimeError("no build")

    monkeypatch.setattr(main.PLAYER_SERVICE, "usual_build", broken)
    without = client.get("/overlay/recommendation?lang=uk").json()
    assert "panel" not in without
    assert without["recommendation"] == answer["recommendation"]

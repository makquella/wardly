"""scripts/hero_item_stats.py: what a spent OpenDota request limit does (no network)."""

from __future__ import annotations

import io
import json
import sys
import urllib.error
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))

import hero_item_stats as script  # noqa: E402
import lane_matchups  # noqa: E402


def limited(day: str):
    return urllib.error.HTTPError(
        "https://x", 429, "Too Many Requests", {"x-rate-limit-remaining-day": day}, io.BytesIO()
    )


def answers(monkeypatch, *items):
    queue, slept = list(items), []

    def urlopen(_request, timeout):
        item = queue.pop(0)
        if isinstance(item, Exception):
            raise item
        return io.BytesIO(json.dumps(item).encode())

    monkeypatch.setattr(script.urllib.request, "urlopen", urlopen)
    monkeypatch.setattr(script.time, "sleep", slept.append)
    return slept


def test_a_minute_limit_waits_and_a_day_limit_stops(monkeypatch):
    slept = answers(monkeypatch, limited("900"), {"rows": [1]})
    assert script._get("https://x") == {"rows": [1]}
    assert slept == [script.RATE_LIMIT_PAUSE]
    slept = answers(monkeypatch, limited("0"))
    with pytest.raises(script.RateLimited):
        script._get("https://x")
    assert slept == []
    answers(monkeypatch, *[limited("900")] * 9)
    with pytest.raises(script.RateLimited):
        script._get("https://x")


def test_other_failures_are_retried_and_explorer_errors_are_not(monkeypatch):
    slept = answers(monkeypatch, {"err": "statement timeout"}, TimeoutError(), {"rows": []})
    assert script._get("https://x") == {"rows": []}
    assert slept == [5, 20]
    answers(monkeypatch, {"err": "syntax error"})
    with pytest.raises(SystemExit, match="syntax error"):
        script._get("https://x")


def stats_dir(tmp_path, monkeypatch):
    monkeypatch.setattr(script, "OUT_DIR", tmp_path)
    monkeypatch.setattr(script, "ROOT", tmp_path)
    from app import schemas

    monkeypatch.setattr(schemas, "_SUPPORTED_HERO_LOOKUP", {h: h for h in ("Axe", "Lina", "Lion")})
    for key, day in (("axe", "2026-12-20"), ("lion", "2026-10-01")):
        (tmp_path / f"{key}.json").write_text(json.dumps({"generated": day}), encoding="utf-8")


def test_a_cut_short_run_keeps_its_heroes_and_starts_from_the_oldest(tmp_path, monkeypatch, capsys):
    stats_dir(tmp_path, monkeypatch)
    asked = []

    def hero_stats(hero, *_args):
        asked.append(hero)
        if len(asked) == 3:
            raise script.RateLimited("OpenDota: request limit reached")
        return {"hero": hero, "games": 400, "generated": "2026-12-25"}

    monkeypatch.setattr(script, "hero_stats", hero_stats)
    monkeypatch.setattr(sys, "argv", ["hero_item_stats.py", "--all", "--write"])
    monkeypatch.delenv("GITHUB_STEP_SUMMARY", raising=False)
    assert script.main() == 0
    assert asked == ["Lina", "Lion", "Axe"]  # no file, then the oldest
    assert json.loads((tmp_path / "lion.json").read_text())["games"] == 400
    assert "Not refreshed this time: Axe" in capsys.readouterr().err


def test_a_run_that_got_nothing_fails(tmp_path, monkeypatch):
    stats_dir(tmp_path, monkeypatch)

    def hero_stats(*_args):
        raise script.RateLimited("OpenDota: request limit reached")

    monkeypatch.setattr(script, "hero_stats", hero_stats)
    monkeypatch.setattr(sys, "argv", ["hero_item_stats.py", "--all", "--write"])
    with pytest.raises(script.RateLimited):
        script.main()


def test_lane_matchups_stop_asking_at_the_limit(tmp_path, monkeypatch, capsys):
    heroes = [(key, tmp_path / key, {}) for key in ("axe", "lina", "lion")]
    monkeypatch.setattr(lane_matchups, "core_heroes", lambda: list(heroes))
    monkeypatch.setattr(lane_matchups, "OUT_DIR", tmp_path)
    asked = []

    def matchups(stats):
        asked.append(stats)
        raise lane_matchups.RateLimited("OpenDota: request limit reached")

    monkeypatch.setattr(lane_matchups, "hero_matchups", matchups)
    monkeypatch.setattr(sys, "argv", ["lane_matchups.py", "--all"])
    monkeypatch.delenv("GITHUB_STEP_SUMMARY", raising=False)
    assert lane_matchups.main() == 0
    assert len(asked) == 1
    assert "axe, lina, lion" in capsys.readouterr().err

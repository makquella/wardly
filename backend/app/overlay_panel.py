"""The facts panel under the overlay's card: the next item of the build with its
usual minute, and the player's last hits against a good pace for the position.

Facts only: it picks no advice and changes no timing. The next item is the one
the gold tips already use (PlayerService.next_item), its minute is the one the
player sees elsewhere (the «item is late» tip, then the plan card's build), the
pace is the one of the farm advice (advice_context.good_pace). Whatever is not
known is left out, so the overlay draws only the rows it got.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

from app.advice_context import good_pace
from app.hero_profiles import POSITION_PACE, farm_pace, get_hero_position

CORE_ROLES = ("carry", "mid", "offlane")
# Under the pace by up to this many last hits (or this share of it) is «close».
NEAR_CREEPS = 5
NEAR_SHARE = 0.08


def overlay_panel(
    *,
    clock: int | None,
    hero: str,
    role: str | None,
    last_hits: Any,
    next_item: Mapping[str, Any] | None,
    key_item: Mapping[str, Any] | None,
    build: list[dict[str, Any]],
) -> dict[str, Any] | None:
    """{next_item?, creeps?} for the overlay, None with neither."""
    panel: dict[str, Any] = {}
    item = item_row(next_item, key_item, build)
    if item is not None:
        panel["next_item"] = item
    creeps = creeps_row(clock, hero, role, last_hits)
    if creeps is not None:
        panel["creeps"] = creeps
    return panel or None


def item_row(
    next_item: Mapping[str, Any] | None,
    key_item: Mapping[str, Any] | None,
    build: list[dict[str, Any]],
) -> dict[str, Any] | None:
    """{key, name, gold_left, usual_minute}; the minute is None when no source
    has one for this item."""
    if not next_item or not isinstance(next_item.get("key"), str) or not next_item.get("name"):
        return None
    left = next_item.get("gold_left")
    return {
        "key": next_item["key"],
        "name": str(next_item["name"]),
        "gold_left": left if isinstance(left, int) and not isinstance(left, bool) else None,
        "usual_minute": usual_minute(next_item["key"], key_item, build),
    }


def usual_minute(
    key: str, key_item: Mapping[str, Any] | None, build: list[dict[str, Any]]
) -> int | None:
    """The key item's typical time first: the «item is late» tip names that one."""
    if key_item and key_item.get("key") == key and _positive(key_item.get("typical_t")):
        return round(key_item["typical_t"] / 60)
    for row in build:
        if row.get("key") == key and _positive(row.get("minute")):
            return round(row["minute"])
    return None


def creeps_row(
    clock: int | None, hero: str, role: str | None, last_hits: Any
) -> dict[str, Any] | None:
    """{last_hits, usual, diff, state} for a core while the pace is known (3:00
    to 30:00); a support is not held to a farm pace."""
    if role not in CORE_ROLES or isinstance(last_hits, bool) or not isinstance(last_hits, int):
        return None
    # The hero's own pace, as in the farm advice; a hero with no core position
    # of its own (a support played as a core) is held to the live role's.
    own = get_hero_position(hero) in CORE_ROLES
    pace = farm_pace(hero) if own else POSITION_PACE.get(role, 1.0)
    usual = good_pace(clock, pace)
    if usual is None or last_hits < 0:
        return None
    diff = last_hits - usual
    near = max(NEAR_CREEPS, round(usual * NEAR_SHARE))
    state = "ahead" if diff >= 0 else "near" if diff >= -near else "behind"
    return {"last_hits": last_hits, "usual": usual, "diff": diff, "state": state}


def _positive(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and value > 0

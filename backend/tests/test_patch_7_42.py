"""What patch 7.42 changed for the coach: items, talents, abilities and the new hero."""

from __future__ import annotations

import json

import pytest
from match_fixtures import gsi_match_stream

from app.config import DATA_DIR
from app.dota_constants import hero_id_from_any, hero_key, hero_name, hero_name_from_npc
from app.enemy_heroes import visible_enemy_heroes
from app.gsi_state import normalize_gsi_payload
from app.hero_gameplay_texts import RULES
from app.hero_items import plan_for, plan_skills
from app.hero_profiles import load_hero_profile
from app.item_timing import (
    classify_item_timing,
    item_cost,
    load_item_timing_rules,
    normalize_item_name,
)
from app.live_plan import _major
from app.live_tools import ESCAPES
from app.map_hints import SAVE_ITEMS
from app.post_match_analysis import SAVE_ITEM_NAMES, big_items
from app.schemas import hero_coverage

PLANS = sorted((DATA_DIR / "heroes" / "item_plans").glob("*.json"))
REMOVED = {"javelin", "angels_demise", "helm_of_the_overlord", "revenants_brooch"}


def _plan(name: str) -> dict:
    return json.loads((DATA_DIR / "heroes" / "item_plans" / f"{name}.json").read_text("utf-8"))


@pytest.mark.parametrize("path", PLANS, ids=lambda p: p.stem)
def test_no_plan_names_an_item_that_left_the_game(path):
    plan = json.loads(path.read_text(encoding="utf-8"))
    named = {rule["item"] for rule in plan.get("rules") or []}
    named |= {step["item"] for step in plan.get("build") or []}
    named |= {step["item"] for step in (plan.get("tempo") or {}).get("items") or []}
    assert not named & REMOVED


@pytest.mark.parametrize("name", ["morphling", "phantom_lancer", "terrorblade"])
def test_butterfly_is_30_percent_evasion_in_both_languages(name):
    reasons = [r["reason"] for r in _plan(name)["rules"] if r["item"] == "butterfly"]
    assert reasons
    for reason in reasons:
        assert "30% evasion" in reason["en"] and "30 % ухилення" in reason["uk"]
        assert "35" not in reason["en"] + reason["uk"]


def test_no_basis_keeps_bloodthorns_old_pierce_or_price():
    for path in PLANS:
        text = path.read_text(encoding="utf-8")
        assert "pierces evasion on 40%" not in text and "6400" not in text, path.stem


@pytest.mark.parametrize(
    ("hero", "position", "tier", "name"),
    [
        ("Anti-Mage", "carry", 10, "special_bonus_unique_antimage_mana_break_damage"),
        ("Dazzle", "support", 10, "special_bonus_unique_dazzle_shadow_wave_cast_range"),
        ("Hoodwink", "support", 10, "special_bonus_hp_200"),
        ("Mars", "offlane", 10, "special_bonus_mp_regen_150"),
        ("Primal Beast", "offlane", 10, "special_bonus_attack_damage_25"),
        ("Witch Doctor", "support", 10, "special_bonus_hp_175"),
    ],
)
def test_a_replaced_talent_is_picked_from_the_heros_7_42_games(hero, position, tier, name):
    talent = plan_skills(plan_for(hero, position))["talents"][tier]
    assert talent["name"] == name
    assert talent["games"] >= 50 and talent["picked"] / talent["games"] >= 0.65


@pytest.mark.parametrize(
    ("name", "tiers"),
    [
        ("anti_mage", {"15"}),
        ("bounty_hunter", {"20", "25"}),
        ("clockwerk", {"10"}),
        ("dazzle", {"25"}),
        ("gyrocopter", {"10", "15"}),
        ("legion_commander", {"10"}),
        ("lifestealer", {"10"}),
        ("naga_siren", {"20", "25"}),
        ("nyx_assassin", {"25"}),
        ("ogre_magi", {"20"}),
        ("phantom_lancer", {"10", "15"}),
        ("shadow_fiend", {"10"}),
        ("slardar", {"15"}),
        ("slark", {"25"}),
        ("snapfire", {"15", "20"}),
    ],
)
def test_a_gone_talent_without_7_42_games_names_no_pick(name, tiers):
    """Once a row is filled again from 7.42 games, take it out of this list."""
    skills = _plan(name)["skills"]
    assert not tiers & set(skills["talents"]) and "7.42" in skills["basis"]


def test_swiftslash_is_gone_and_blade_fury_has_no_strong_dispel():
    assert all(rule.ability != "juggernaut_swift_slash" for rule in RULES)
    magic = _plan("juggernaut")["suppress"]["magic"]
    assert "basic dispel" in magic and "Black King Bar" in magic


def test_nyx_assassin_fights_with_mind_flare():
    abilities = load_hero_profile("Nyx Assassin")["key_fight_abilities"]
    assert "Mind Flare" in abilities and "Mana Burn" not in abilities


def test_item_costs_and_names_are_the_patchs():
    assert load_item_timing_rules()["patch"] == "7.42a"
    for name, cost in {
        "Bloodthorn": 6250,
        "Butterfly": 5000,
        "Manta Style": 4550,
        "Diffusal Blade": 2500,
        "Heaven's Halberd": 2400,
        "Skypiercer": 6000,
        "Caduceus": 5400,
    }.items():
        assert item_cost(name) == cost, name
    assert normalize_item_name("item_berserkers_sabatons") == "Sabatons of Mordiggian"
    assert normalize_item_name(1948) == "Skypiercer"


def test_new_items_count_as_big_items_and_cheap_ones_do_not():
    log = [
        {"t": 300, "item": "bloodslinger"},
        {"t": 600, "item": "quarterstaff"},
        {"t": 1500, "item": "berserkers_sabatons"},
        {"t": 1900, "item": "skypiercer"},
    ]
    assert [row["item"] for row in big_items(log)] == ["Sabatons of Mordiggian", "Skypiercer"]


def test_items_that_left_stay_readable_in_older_matches():
    lists = load_item_timing_rules()["meaningful_items"].values()
    for name in ("Khanda", "Helm of the Overlord", "Revenant's Brooch"):
        assert all(name not in names for names in lists)
        assert classify_item_timing(name)["is_meaningful"], name
    # In a live match the Brooch is a neutral artifact now: no plan around it.
    assert not _major("item_revenants_brooch") and _major("item_skypiercer")


def test_caduceus_is_a_save_like_the_force_staff_in_it():
    assert "item_caduceus" in SAVE_ITEMS and "Caduceus" in SAVE_ITEM_NAMES
    assert ESCAPES.index("item_force_staff") < ESCAPES.index("item_caduceus")


def test_bex_and_bogg_has_a_name_everywhere():
    for value in ("npc_dota_hero_bex", "Bex & Bogg", "bex"):
        assert hero_id_from_any(value) == 150
    assert hero_name(150) == "Bex & Bogg" and hero_key(150) == "bex"
    assert hero_name_from_npc("npc_dota_hero_bex") == "Bex & Bogg"
    # No profile yet: survival advice only, like every hero without one.
    assert hero_coverage("Bex & Bogg") == "safety"


def test_bex_and_bogg_is_named_from_gsi_as_the_player_and_as_an_enemy():
    payload = gsi_match_stream(minutes=10, death_minutes=())[-2]
    payload["hero"].update({"name": "npc_dota_hero_bex", "id": 150})
    assert normalize_gsi_payload(payload)["hero"] == "Bex & Bogg"
    minimap = {
        "o1": {"unitname": "npc_dota_hero_bex", "team": 3, "image": "minimap_enemyicon"},
    }
    assert visible_enemy_heroes(minimap, "radiant", hero_name_from_npc) == ["Bex & Bogg"]

"""
focus_goal.py - one problem the player chose to work on, checked in every match after.

The player picks a recurring problem on the Progress page. Every analysed match
played after that answers one question: did the problem come back?

- True (done): no finding of that problem, or of its twins, in the match;
- False: it is there again;
- None: the match could not show it (no data for it: no parsed replay for
  vision, no map positions, no advice given by the app during the match...).
"""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from app.analysis_texts import FINDINGS, render_finding

# Findings that say the same thing: a peer comparison replaces the generic one,
# and the static variants apply when no benchmark is known.
FAMILIES = {
    "gpm_low_static": "gpm_low",
    "peer_gpm_behind": "gpm_low",
    "peer_lh10_behind": "lh10_low",
    "peer_deaths_more": "deaths_high",
}
# The analysis block a finding needs; without it the match cannot show it.
REQUIRES = {
    "died_after_warning": "advice",
    "deaths_enemy_half": "map",
    "deaths_same_place": "map",
    "counter_item_missing": "draft",
    # The last seconds before deaths exist only for live-recorded matches.
    "died_with_saver_ready": "last_moments",
    "burst_deaths": "last_moments",
    # Needs the player's skill order and the pro one.
    "skill_first_max": "skills",
    # Needs a parsed replay with the lanes.
    "lane_lost": "lane",
}
MAX_RESULTS = 10
# Findings whose title and drill name one item or hero ("Late Battle Fury"). The check
# works on the finding, not on that item or hero, so what covers several matches gets
# general words.
GENERAL_WORDING = {
    "peer_gpm_behind": {
        "uk": {
            "drill": "Поки немає бійки, бийте кріпів: хвилю на лінії або найближчий табір у лісі. "
            "Подивіться в повторі, куди ходить між бійками ворожий гравець вашої ролі.",
        },
        "en": {
            "drill": "While there is no fight, hit creeps: a lane wave or the nearest camp. Watch "
            "the replay for where the enemy of your role goes between fights.",
        },
    },
    "lane_lost": {
        "uk": {"title": "Програєте лінію"},
        "en": {"title": "You lose the lane"},
    },
    "lane_won": {
        "uk": {"title": "Виграєте лінію"},
        "en": {"title": "You win the lane"},
    },
    "deaths_same_place": {
        "uk": {
            "title": "Кілька смертей в одному місці",
            "drill": "Після другої смерті в тому самому місці змініть маршрут: фарміть на іншому "
            "боці мапи, доки там не з'явиться вард.",
        },
        "en": {
            "title": "Several deaths in one place",
            "drill": "After the second death in the same place change your route: farm the other "
            "side of the map until there is a ward there.",
        },
    },
    "skill_first_max": {
        "uk": {
            "drill": "Перед грою подивіться, яке вміння на вашому герої качають першим: підказка в "
            "грі назве, куди вкласти кожне очко.",
        },
        "en": {
            "drill": "Before the game check which skill your hero maxes first: the in-game tip "
            "names where each point goes.",
        },
    },
    "build_off_meta": {
        "uk": {
            "drill": "Спробуйте стандартну збірку свого героя. Відступайте від неї, лише коли "
            "розумієте, проти чого збираєте.",
        },
        "en": {
            "drill": "Try your hero's standard build. Deviate only when you know what you are "
            "building against.",
        },
    },
    "died_with_saver_ready": {
        "uk": {
            "drill": "Тримайте рятівний предмет на зручній клавіші й вирішуйте заздалегідь: нижче "
            "половини здоров'я в бійці натискаю одразу.",
        },
        "en": {
            "drill": "Keep your save item on a key you reach easily and decide in advance: below "
            "half HP in a fight, press it at once.",
        },
    },
    "build_timing_good": {
        "uk": {"title": "Добрі таймінги предметів"},
        "en": {"title": "Good item timings"},
    },
    "counter_item_bought": {
        "uk": {"title": "Купуєте відповіді на ворожих героїв"},
        "en": {"title": "You buy answers to the enemy heroes"},
    },
    "build_timing_late": {
        "uk": {
            "title": "Пізні ключові предмети",
            "drill": "Оберіть перший великий предмет до початку гри й відкладайте золото лише на "
            "нього, а між бійками фарміть.",
        },
        "en": {
            "title": "Late key items",
            "drill": "Pick your first big item before the game starts, save gold only for it and "
            "farm between fights.",
        },
    },
    "counter_item_missing": {
        "uk": {
            "title": "Немає предметів проти ворожих героїв",
            "drill": "Після драфту назвіть собі одного небезпечного ворога й один предмет проти "
            "нього, і купіть його другим або третім.",
        },
        "en": {
            "title": "No answer to the enemy heroes",
            "drill": "After the draft name one dangerous enemy and one item against them, and buy "
            "it second or third.",
        },
    },
    "killed_by_one": {
        "uk": {
            "title": "Той самий ворог убиває вас знову й знову",
            "drill": "Після другої смерті від того самого героя знайдіть його на мапі, перш ніж "
            "виходити вперед. Якщо його не видно, фарміть біля своєї вежі або союзників.",
        },
        "en": {
            "title": "The same enemy keeps killing you",
            "drill": "After the second death to the same hero, find them on the map before "
            "stepping forward. While you cannot see them, farm next to your tower or allies.",
        },
    },
}
# The goal as something to do: "Your goal: Farm stall" reads as a wish to fail.
GOAL_TITLES = {
    "lh10_low": {"uk": "Більше добивань до 10:00", "en": "More last hits by 10:00"},
    "lane_eff_low": {"uk": "Зібрати більше золота на лінії", "en": "Get more of the lane's gold"},
    "lane_deaths": {"uk": "Не помирати на лінії", "en": "No deaths in the lane"},
    "gpm_low": {"uk": "Фармити швидше", "en": "Farm faster"},
    "gpm_low_static": {"uk": "Фармити швидше", "en": "Farm faster"},
    "farm_stall": {"uk": "Фармити без простоїв", "en": "Farm without pauses"},
    "deaths_high": {"uk": "Помирати рідше", "en": "Die less often"},
    "death_with_gold": {"uk": "Витрачати золото до бійки", "en": "Spend the gold before the fight"},
    "death_streak": {"uk": "Не помирати кілька разів поспіль", "en": "No deaths in a row"},
    "died_after_warning": {
        "uk": "Відходити одразу після попередження",
        "en": "Step back right after a warning",
    },
    "died_with_saver_ready": {
        "uk": "Натискати рятівний предмет вчасно",
        "en": "Press the save item in time",
    },
    "skill_first_max": {
        "uk": "Качати уміння в правильному порядку",
        "en": "Level skills in the right order",
    },
    "burst_deaths": {"uk": "Не потрапляти під миттєве вбивство", "en": "Do not get burst down"},
    "deaths_enemy_half": {
        "uk": "Не помирати на половині суперника",
        "en": "No deaths on the enemy half",
    },
    "deaths_same_place": {
        "uk": "Не помирати двічі в одному місці",
        "en": "No second death in the same place",
    },
    "killed_by_one": {
        "uk": "Не помирати від того самого ворога",
        "en": "No repeat deaths to the same enemy",
    },
    "kp_low": {"uk": "Бути поруч у бійках команди", "en": "Be there for the team's fights"},
    "damage_low": {"uk": "Завдавати більше шкоди в бійках", "en": "Deal more damage in fights"},
    "core_item_slow": {"uk": "Перший великий предмет раніше", "en": "First big item sooner"},
    "save_item_slow": {"uk": "Рятівний предмет раніше", "en": "Save item sooner"},
    "save_item_missing": {"uk": "Купувати рятівний предмет", "en": "Buy a save item"},
    "no_core_item": {"uk": "Купити перший великий предмет", "en": "Finish the first big item"},
    "wards_low": {"uk": "Ставити більше вардів", "en": "Place more wards"},
    "runes_low": {"uk": "Забирати більше рун", "en": "Take more runes"},
    "runes_behind": {
        "uk": "Забирати руни раніше за ворога",
        "en": "Take the runes before the enemy",
    },
    "stacks_low": {"uk": "Робити стаки", "en": "Stack camps"},
    "sentries_none": {"uk": "Купувати сентрі", "en": "Buy sentry wards"},
    "lane_lost": {"uk": "Не програвати лінію", "en": "Do not lose the lane"},
    "stuns_behind": {"uk": "Більше контролю в бійках", "en": "More control in fights"},
    "towers_behind": {"uk": "Ламати більше будівель", "en": "Take more buildings"},
    "counter_item_missing": {
        "uk": "Купувати предмет проти ворожого складу",
        "en": "Buy an item against the enemy lineup",
    },
    "build_timing_late": {"uk": "Ключовий предмет вчасно", "en": "Key item on time"},
    "build_off_meta": {"uk": "Грати за стандартною збіркою", "en": "Play the standard build"},
    "peer_gpm_behind": {
        "uk": "Фармити не гірше за суперника",
        "en": "Farm as much as your opponent",
    },
    "peer_lh10_behind": {
        "uk": "Не відставати за добиваннями на лінії",
        "en": "Keep up in last hits in the lane",
    },
    "peer_deaths_more": {"uk": "Помирати рідше за суперника", "en": "Die less than your opponent"},
}

# Advice about one match's lineup, not a habit (same as the career's NOT_RECURRING).
NOT_FOCUSABLE = {"draft_better_pick"}


def family(finding_id: str) -> str:
    return FAMILIES.get(finding_id, finding_id)


def can_focus(finding_id: str) -> bool:
    return (
        finding_id in FINDINGS
        and FINDINGS[finding_id].get("en") is not None
        and finding_id not in NOT_FOCUSABLE
    )


def goal_title(finding: dict[str, Any], lang: str) -> str:
    """What the player is going to do, for a goal on this finding."""
    named = GOAL_TITLES.get(finding["id"], {}).get("uk" if lang == "uk" else "en")
    return named or str(render_finding(finding, lang).get("title") or "")


def general_wording(finding_id: str, lang: str) -> dict[str, str]:
    """{title, drill} without one match's hero or item; {} when the finding names none."""
    return GENERAL_WORDING.get(finding_id, {}).get("uk" if lang == "uk" else "en", {})


def shared_finding(findings: list[dict[str, Any]], lang: str) -> dict[str, Any]:
    """One finding of several matches (newest first) as words: the newest one's, in
    general terms when the matches name different heroes or items."""
    wordings = [render_finding(finding, lang) for finding in findings]
    if len({(shown.get("title"), shown.get("drill")) for shown in wordings}) > 1:
        return {**wordings[0], **general_wording(findings[0]["id"], lang)}
    return wordings[0]


def new_focus(
    finding_id: str, section: str | None, params: dict[str, Any] | None
) -> dict[str, Any]:
    now = datetime.now(UTC)
    return {
        "id": finding_id,
        "family": family(finding_id),
        "section": section,
        "params": params or {},
        "since": now.isoformat(),
        "since_ts": int(now.timestamp()),
    }


def _required_block(finding_id: str) -> str | None:
    if finding_id in REQUIRES:
        return REQUIRES[finding_id]
    if finding_id.startswith("build_"):
        return "build"
    if finding_id.startswith("peer_"):
        return "peers"
    return None


def match_result(analysis: dict[str, Any] | None, focus: dict[str, Any]) -> bool | None:
    """Did the match avoid the focus problem? None when it could not show it."""
    if not analysis:
        return None
    problems = analysis.get("problems")
    if problems is None:  # stored before `problems` existed: the visible list
        problems = [f.get("id") for f in analysis.get("improvements") or []]
    if any(family(str(p)) == focus["family"] for p in problems):
        return False
    section = focus.get("section")
    if section and section not in (analysis.get("sections") or {}):
        return None
    block = _required_block(focus["id"])
    if block and not analysis.get(block):
        return None
    return True


def played_after(match: dict[str, Any], focus: dict[str, Any]) -> bool:
    start = match.get("start_time")
    return isinstance(start, (int, float)) and start >= focus.get("since_ts", 0)


def focus_summary(
    focus: dict[str, Any], matches: list[dict[str, Any]], lang: str
) -> dict[str, Any]:
    """`matches`: newest first, with their stored analysis (PlayerStore.matches_for_career)."""
    rendered = render_finding(
        {"id": focus["id"], "section": focus.get("section"), "params": focus.get("params") or {}},
        lang,
    )
    rendered.update(general_wording(focus["id"], lang), title=goal_title(focus, lang))
    results = []
    for match in matches:
        if not played_after(match, focus):
            continue
        met = match_result(match.get("analysis"), focus)
        if met is None:
            continue
        results.append({"match_id": match["match_id"], "hero": match.get("hero"), "met": met})
        if len(results) >= MAX_RESULTS:
            break
    results.reverse()  # oldest first, as a row of marks
    met_count = sum(1 for r in results if r["met"])
    streak = 0
    for result in reversed(results):
        if not result["met"]:
            break
        streak += 1
    return {
        "id": focus["id"],
        "title": rendered.get("title"),
        "drill": rendered.get("drill"),
        "section_label": rendered.get("section_label"),
        "since": focus.get("since"),
        "results": results,
        "met": met_count,
        "total": len(results),
        "streak": streak,
    }

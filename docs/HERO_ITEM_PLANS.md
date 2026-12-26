# Hero item plans

The live counter items (`backend/app/situational_items.py`) answer an enemy hero
by kind and position: a carry against evasion gets Monkey King Bar, whoever the
carry is. A hero item plan (`data/heroes/item_plans/<hero>.json`, loaded by
`backend/app/hero_items.py`) says what **this** hero buys instead. Terrorblade
is the first plan and the reference for the others.

The plan's counters come after the death patterns (BKB after deaths under stuns,
Linken's against a single-target disabler, Aeon Disk after bursts) and replace
the generic counters of the same family. `suppress` drops a generic counter that
does not fit the hero. Outside the plan's `positions` the generic counters stay.
The enemies come only from the enemy icon on the minimap (`enemy_heroes.py`):
allies and the player's own hero are never counted.

## How the 64 supported heroes get theirs

Three layers, so the same detail scales past one hero:

- **Numbers (automatic).** `.github/workflows/hero-stats.yml` runs
  `scripts/hero_item_stats.py --all --write` every Wednesday and by hand after a
  patch: `data/heroes/item_stats/<hero>.json` per supported hero in its usual
  position (OpenDota `lane_role`; a support's games are filtered, see Supports), from the open OpenDota
  Explorer (league games; a hero under 300 games in the patch is read from the
  previous patch on too). It holds the usual and tempo builds, the tempo net
  worth line, the skill build with talents, and for every enemy group each
  item's share against it and elsewhere, the lift and the win rates, with
  `candidates` (bought 2x+ as often against the group, 15%+ of 20+ games, a
  real item of 1500+ gold). A changed file is a pull request.
- **Mechanics (Valve).** Every item and ability a rule names is read from the
  Valve datafeed for the current patch (step 2 below).
- **Rules (judgement).** The candidates and the mechanics give a draft plan; the
  doubtful points (data against mechanics, thin samples, a minority with a
  better win rate) go to the player as 2-4 questions per hero. A hero's plan
  lands with its answers; `data/heroes/plan_coverage.json` lists the supported
  heroes still pending, and `tests/test_hero_plans.py` checks every plan the
  same way: each rule can fire and its family answers it, the minute gate holds,
  each reason renders in both languages on every screen, and no supported hero
  is left out of both lists.

## The checklist for a hero

0. **The numbers first.** `python scripts/hero_item_stats.py <hero>` prints the
   report (`--write` saves it): the win rate by the hero's gold at 20/25/30 min
   and the 85% line (the tempo curve), the item order in all won games and in
   the farmed ones, the skill build and each counter per enemy group. Every
   rule below is checked against it; a rule the high-rank games contradict
   needs a stated reason. `--draft` prints a plan skeleton from the same
   numbers (build, tempo curve, skills with names and talents); a part bought
   6+ minutes before its upgrade stays a step of its own (Slark's Diffusal
   Blade before the Disperser). The rules, `suppress` and the words are written
   by hand.
1. **The hero's build.** Read `data/meta/stratz_builds.json` (STRATZ
   Divine–Immortal, refreshed weekly) for the position: the core items and
   their minutes. A counter that is already in the build is "buy it earlier";
   one that is off the build needs a reason strong enough to change it.
2. **The mechanics, from Valve, for the current patch.** For every item the
   plan names, read `https://www.dota2.com/datafeed/itemdata?language=english&item_id=<id>`
   (ids from `/datafeed/itemlist`) and write the fact the rule depends on into
   its `basis`: e.g. Bloodthorn 7.41f gives True Strike to the hero's *controlled
   units* against the silenced target, which is why it suits an illusion hero.
   Hero abilities from `/datafeed/herodata?hero_id=<id>`. No rule from memory.
3. **The enemy groups.** Rules name groups from `hero_items.groups()`:
   `evasion`, `illusions`, `healing` (`draft_analysis.COUNTERS`),
   `evasion_break` (`draft_analysis.EVASION_PASSIVES`: evasion from a passive
   that break turns off, Phantom Assassin's Immaterial), `escape`
   (`draft_analysis.ESCAPES`: escapes a silence stops, spell names from
   `/herodata`), `break` (`situational_items.BREAK_PASSIVES`), `jumpers`
   (`draft_analysis.JUMPERS`: heroes who jump onto a carry), `targeted_jumpers`
   (`draft_analysis.TARGETED_JUMPERS`: the jumps cast on the target, which
   Linken's Sphere blocks), `invisibility`,
   `illusion_clearers` (`draft_analysis.ILLUSION_CLEARERS`), `magic`
   (`draft_analysis.MAGIC_DAMAGE`; a rule names it with `count: 3`, the lineup
   the generic counter needs too), `physical` (`draft_analysis.PHYSICAL_CARRIES`;
   `count: 2`, the lineup the save item needs). A new group goes into those tables with its
   own check, not into one plan.
4. **The rules**, in order; the first that holds wins its `family`:
   - `why` — a short id of the reason;
   - `reason` — `{en, uk}`: one clause each, no final period, with the
     placeholders `{enemy}`, `{escape}`, `{spell}`, `{item}` (the tempo
     reason: `{item}`, `{net_worth}`). The draft card shows it as is, the death
     screen after «Why <item>:», the farm advice as its reason; the Ukrainian is
     matched to the English by `advice_i18n` itself, so no code changes per
     rule;
   - `item` / `name` — the OpenDota item key and the English name;
   - `enemy` (and `also`, a second group that must be seen too);
   - `minute` — from when the live farm advice may name it (the draft card
     early in the match ignores it);
   - `count` (optional, default 1) — how many heroes of the group must be seen;
   - `basis` — the build line or the Valve fact behind it.
   Put the more specific rule first (Bloodthorn for evasion **and** an escape,
   then Monkey King Bar for evasion alone).
5. **What does not fit.** A family the plan answers replaces the generic
   counter (Terrorblade's illusions family: Butterfly, no Maelstrom);
   `suppress` maps a generic `why` the plan leaves unanswered to the reason it
   is wrong for the hero.
6. **The usual build** (optional). `build` lists the hero's order in all
   high-rank won games ({item, name, unless}); it replaces the all-ranks
   OpenDota popularity for the farm advice when no counter or tempo holds.
   `unless` skips an entry another item answered (Terrorblade: no Pike once the
   Dragon Lance went into Hydra's Breath).
6b. **The skill build** (optional). `skills` keeps the hero's order of maxing
   the basic abilities, the first point and the talent picks per row, with
   their counts (the skill tips quote them: «463 of 634 games»), from the same
   games; it replaces the 3-5 recent pro games of `skill_build.py`. Check the
   order against the enemy groups too: if it does not change, one order stays.
   A talent row may carry `instead` ({name, label, enemy group, min}) for the
   lineup that changes the pick, and `never` for a talent the hero should not
   take.
   `names` maps the ability keys of the order and the first point to their
   in-game names (OpenDota constants), so the game plan and the skill tips never
   show a raw key before the pro games are cached.
6b'. **Fight abilities** (optional). `fight` lists the abilities the fight
   summary names with their cooldowns («Metamorphosis — через 49 с»;
   fight_summary.py); without it the ultimate. Terrorblade: Metamorphosis.
6c. **Notes** (optional). `notes` ({id, enemy, minute, reason, basis}) is
   advice with no item, shown once per match on the overlay («Against
   <enemy>») from its minute on when its group is seen: Slark against illusions
   finds the real hero for Essence Shift and calls the team. The reason may name
   only `{enemy}`.
7. **Tempo** (optional). `tempo.net_worth` is a curve `[[minute, net worth], ...]`
   from high-rank games of the hero: above it the hero wins most games — 85%,
   or the hero's own 80% (75%) line when 85% holds at fewer than two of 20/25/30
   min (`hero_item_stats.WIN_TARGETS`; Luna, Slark) (read the
   gold timelines in OpenDota Explorer, `player_matches.gold_t`; net worth is
   ~0.96 of that gold). With the player's own net worth over it (gold plus the
   items carried, `next_item.net_worth`), the counters wait and `tempo.items`
   go on. A player's GSI has no enemy or team net worth: the hero's own farm is
   the observed sign.
8. **The words.** Write `reason` in English and Ukrainian with the same
   placeholders; `tests/test_hero_plans.py` renders it on all three screens and
   checks the Ukrainian farm advice. A generic counter keeps its words in code
   (`map_hints.TIPS`, `death_screen.TEXT`, `post_laning_coach.SITUATIONAL_BECAUSE`).
9. **The scenarios.** Add the hero's cases to `backend/tests/test_hero_items.py`:
   each rule, the rule that must *not* fire (Anti-Mage is no escape for a
   silence: Counterspell), an owned item that answers the family, the minute
   gate, the death patterns still first, other heroes unchanged, and one live
   `/gsi` run to the overlay card.
10. **A real match.** Replay a recording on the hero (Settings → Keep match
   recordings for a week) and read which counter the card names and when.

## Patch 7.42 (7.42a, checked 2026-12-25)

Every plan was read against `data/news/patches/2026-11-18-7.42.json` and
`2026-11-24-7.42a.json`; the numbers that changed were read again from the Valve
datafeed at 7.42a. A plan the patch touched carries `sources.patch_7_42`. No
rule, priority, minute or item order changed: the league numbers behind them are
still mostly 7.41 games.

- **Items.** No plan names a removed item (Javelin, Khanda, Helm of the Overlord;
  Revenant's Brooch is a neutral artifact now). Butterfly gives 30% evasion, not
  35% (the reason of Morphling, Phantom Lancer and Terrorblade says so in both
  languages). Bloodthorn lost its own pierce and costs 6250; its True Strike
  against the silenced target stays, which is what the rules rest on. Monkey King
  Bar's Pierce and Eye of Skadi's Cold Attack work on illusions.
- **Skills.** 26 talent rows of 19 heroes named a talent that is no longer in
  that row (Bounty Hunter, Lifestealer, Primal Beast, Slark and one row of Snapfire
  since before 7.42). A row is filled again only from 50+ of the hero's own games since
  7.42 with one pick in 65%+ of them: level 10 of Anti-Mage, Dazzle, Hoodwink,
  Mars, Primal Beast and Witch Doctor. The others are left out, and the skill tip
  then says only that a talent is due. The stats files count a talent by today's
  rows, so for a hero read from 7.41 on a replaced row counts only half of the
  old picks: never fill such a row from them.
- **Heroes.** Juggernaut has no Swiftslash (its gameplay rule is gone) and Blade
  Fury ends with a basic dispel. Nyx Assassin has Mind Flare, not Mana Burn.

**Waits for 7.42 games** (`python scripts/hero_item_stats.py <hero>` once
`since_patch` is 7.42):

- the talent rows left out: Anti-Mage 15, Bounty Hunter 20 and 25, Clockwerk 10,
  Dazzle 25, Gyrocopter 10 and 15, Legion Commander 10, Lifestealer 10, Naga
  Siren 20 and 25, Nyx Assassin 25, Ogre Magi 20, Phantom Lancer 10 and 15,
  Shadow Fiend 10, Slardar 15, Slark 25, Snapfire 15 and 20;
- skill orders that look different in the first 50-250 games: Anti-Mage
  (Counterspell second), Bounty Hunter (Shadow Walk first), Witch Doctor (Voodoo
  Restoration second), the first point of Slark, Timbersaw and Warlock, Kez (his
  damage was reworked);
- Bloodthorn or Monkey King Bar for the illusion heroes (Naga Siren, Phantom
  Lancer, Terrorblade), and Eye of Skadi for them now that illusions carry it;
- Aghanim's Scepter for Juggernaut (it upgrades Blade Fury now), and whether he
  still goes without Black King Bar against magic;
- the new items (Bloodslinger, Caduceus, Ristul's Devotion, Sabatons of
  Mordiggian, Skypiercer, Starforge): none is in a plan;
- every tempo line: passive gold no longer grows with the game time and towers,
  barracks and Roshan pay differently.

## Terrorblade (7.41f, checked 2026-10-17)

Rules in order (the first that holds wins its family; one item per family):

| Family | Enemy lineup | Item | Why |
|---|---|---|---|
| evasion | Phantom Assassin or Windranger, and Queen of Pain, Storm Spirit, Puck, Ember Spirit, Void Spirit, Weaver, Mirana, Morphling or Faceless Void | Bloodthorn | Soul Rend: 5 s silence stops the escape; True Strike for his attacks and his illusions against the silenced target (its passive pierce left it in 7.42) |
| evasion | Phantom Assassin or Windranger alone (or with Anti-Mage) | Monkey King Bar | 80% pierce, nothing to cast, 1250 gold cheaper |
| healing | Alchemist, Necrophos, Huskar, Oracle or Lifestealer | Eye of Skadi, from minute 20 | in his build; attacks cut health restoration by 50%; high-rank players buy it more often against them (70% vs 61%), at the same ~27 min |
| illusions | Phantom Lancer, Naga Siren, Chaos Knight, Meepo, Terrorblade | Butterfly | 30% evasion (35% before 7.42): nearly a third of the illusions' attacks miss |
| lance | the same illusion heroes | Hydra's Breath | the Dragon Lance goes here, not into Pike: in Metamorphosis 30% of ranged attacks hit up to 3 more enemies, Miasma poisons them |
| lance | Slark, Phantom Assassin, Spirit Breaker | Hurricane Pike | pushes the jumper 425 away, 5 attacks from range with +100 attack speed |
| (generic) | Bristleback, Spectre, Huskar (after Skadi) | Silver Edge | the generic break counter, unchanged |

**Usual build** (all 325 won games, share and median minute): Power Treads 100%
(6) → Falcon Blade 84% (8) → Manta Style 100% (16) → Aghanim's Shard 83% (17) → Dragon Lance 92% (19) →
Eye of Skadi 70% (27) → Hurricane Pike 44% (27, not after Hydra's Breath) →
Butterfly 48% (29) → Black King Bar 37% (33) → Daedalus 28% (35). The all-ranks
OpenDota popularity it replaces had no Falcon Blade, Shard or Dragon Lance step.

**Skill build** (634 games): max Conjure Image → Metamorphosis → Reflection (62%,
won 56%; Conjure Image first in 560); first point Conjure Image (463),
Metamorphosis at level 2 (82%); Sunder at 6 (49%) or 7-9 (45%) wins the same
(53%/52%), so the level-6 ultimate tip stays. Talents: 10 Conjure Image
Cooldown (623 of 632), 15 Metamorphosis Cooldown (409 of 584), 20 Conjure Image
Duration (347 of 445), 25 Metamorphosis Duration (40 of 63). Against illusion
heroes the order is the same. Level 15 never names Sunder Minimum HP Swap. Level
20 names +10 All Attributes instead with 2+ enemy heroes whose area damage or
Hex clears illusions (`draft_analysis.ILLUSION_CLEARERS`): his players take it in
11% of games with none of them, 31% with one, 44% with two or more.

**Tempo:** with his own net worth over 12.0k at 20:00, 16.8k at 25:00 and 21.1k
at 30:00 (linear between, the same slope after), the counters wait and the next
item is the tempo build's, in the order of his farmed won games — Manta Style
(100% of them, ~15 min), Aghanim's Shard (78%, 16), Dragon Lance (93%, 18), Eye
of Skadi (62%, 25), Butterfly (50%, 25), Daedalus (25%, 31) — then the Aegis and
the throne. In 617 league games of patch 7.41 (OpenDota
Explorer) he wins 86-100% with 12.5k+ gold by 20:00, 94% with 17.5k+ by 25:00 and
85% with 22k+ by 30:00, against 52-56% at 10-12k by 20:00.

The same games back the counters: Monkey King Bar in 45% of games against
Phantom Assassin or Windranger (12% otherwise); Bloodthorn 12% (5%) when an
escape hero is there too, won 67% against 50%; against illusion heroes Butterfly
51% (38%), Hurricane Pike 18% (44%) and Maelstrom never. Dragon Lance is in 87% of
his games. Silver Edge against Bristleback, Spectre or Huskar: 42% (7%), won 70%
against 43%. Samples are small (25-100 games per lineup) and a
bought item also means a farmed hero: these are checks, not proof.

The illusion, Pike and tempo rules come from a player's review (2026-10-17),
checked against the items' Valve data. Butterfly and other enemy items are not
visible to a player's GSI, so no rule may depend on them.

## Wave 1: Juggernaut, Phantom Lancer, Luna, Lifestealer, Slark (7.41f, 2026-10-18)

Drafted from `--draft` and the counters in `data/heroes/item_stats/`, then
settled with the player's answers (2026-10-18).

| Hero | Rules | Suppressed generic, notes | Tempo |
|---|---|---|---|
| Juggernaut | evasion: Monkey King Bar (43% vs 13%, won 62% vs 47%); break: Silver Edge (14% vs 2%, 21 games) | illusions (Battle Fury cleaves), magic (Blade Fury: debuff immunity, 80% magic resistance) | 85%: 11.0k at 20:00, 21.1k at 30:00 (the 25:00 point had 11 games) |
| Phantom Lancer | evasion: Bloodthorn (True Strike for his illusions on the silenced target; Orchid 65% vs 43%); illusions: Butterfly (57% vs 25%, won 75% vs 33%) | break (his illusions do not break; 0 of 18 games) | 85%: 15.4k at 25:00, 20.2k at 30:00 |
| Luna | break: Silver Edge (39% vs 7%, won 61% vs 41%); the generic Monkey King Bar stays (her low win rate there is the carry matchup) | illusions (Moon Glaives bounce to 6) | her 80%: 19.7k at 25:00, 22.1k at 30:00 |
| Lifestealer | evasion: Monkey King Bar (36% vs 12%); break: Silver Edge (27% vs 2%) | magic (Rage: debuff immunity, 80% magic resistance); illusions (Radiance is enough), note from 25 min: Mjollnir after a couple of items if they are very hard to kill | 85%: 14.9k at 25:00, 18.2k at 30:00 |
| Slark | evasion: Eye of Skadi first (bulk; 34% vs 15%, won 70% vs 37%), then Bloodthorn with an escape hero too, Silver Edge against Phantom Assassin (break turns off Immaterial), Bloodthorn against Windranger (Windrun is cast); each names Monkey King Bar as the cheaper, narrower answer; break: Silver Edge (Shadow Blade in his build) | illusions: no item; note from 10 min: find the real hero, stack Essence Shift on them, call the team | his 80%: 11.0k at 20:00, 16.3k at 30:00 |

Builds: Lifestealer takes Sange and Yasha or Manta Style, not both; Luna's
Crystalys step is the Daedalus it is built into.

## Wave 2: Anti-Mage, Medusa, Phantom Assassin, Spectre, Sven (7.41f, 2026-10-19)

From `--draft` and `data/heroes/item_stats/` (Anti-Mage, Medusa, Phantom
Assassin and Spectre from 7.40 on: 7.41 alone had under 300 games of them),
settled with the player's answers (2026-10-19).

| Hero | Rules | Suppressed generic | Tempo |
|---|---|---|---|
| Anti-Mage | evasion: Monkey King Bar (12% vs 5%, thin); healing: Eye of Skadi from 20:00 (Huskar at times) | illusions (Battle Fury), break (Abyssal), magic (Counterspell; BKB comes with two deaths under stuns or a Hex, the observed «a lot of control») | his 80%: 12.0k / 16.3k / 21.6k at 20/25/30 |
| Medusa | evasion: Monkey King Bar (28% vs 9%); illusions: Maelstrom, then Mjollnir from 20:00, then Aghanim's Scepter from 25:00 (Split Shot arrows carry on-hit effects); break: Silver Edge (44% vs 8%) | magic (Mana Shield) | her 75%: 12.5k at 20:00, 16.8k at 25:00 |
| Phantom Assassin | evasion: Monkey King Bar, the reason naming Nullifier as the wider answer against Ghost Scepter, Glimmer Cape or Force Staff saves; break: Aghanim's Scepter (Fan of Knives applies Break) | illusions (Battle Fury) | 85%: 17.3k at 25:00, 19.7k at 30:00 |
| Spectre | evasion: Eye of Skadi first (56% vs 33%, 27 games), then Bloodthorn with an escape hero too, else Monkey King Bar | illusions (Radiance, Dispersion) | her 80%: 10.6k / 13.9k / 17.3k (tempo items follow the usual build: 16 farmed games) |
| Sven | evasion: Monkey King Bar (26% vs 15%, won 67% vs 38%) | illusions (Great Cleave), break (Blink after Mask of Madness and Echo Sabre; Silver Edge hardly fits) | 85%: 12.0k / 17.3k / 20.6k |

Phantom Assassin's skill build maxes Stifling Dagger first (208 games, won
52%, against 238 and 46% for Phantom Strike first); with a hard lane the
lane-pressure tip (skill_tips) names Phantom Strike first, as the player does
when moving to the jungle early.

`fight` (fight_summary.py): Phantom Assassin's Blur and Phantom Lancer's
Doppelganger, since their ultimates are passive (a passive ultimate is never
named).

## Wave 3: Drow Ranger, Gyrocopter, Kez, Monkey King, Morphling, Muerta, Naga Siren, Sniper, Ursa (7.41f, 2026-10-19)

From `--draft` and `data/heroes/item_stats/` (Morphling, Naga Siren and Sniper
from 7.40 on: 7.41 alone had under 300 games of them), settled with the
player's answers (2026-10-19). Ember Spirit stays pending: 52 high-rank games
as a carry (he is mostly played mid), each enemy group under 15 of them and the
first maxed skill agreed in 18; he comes with the mid wave.

| Hero | Rules | Suppressed generic | Tempo |
|---|---|---|---|
| Drow Ranger | break: Silver Edge (52% vs 25%, won 71% vs 48%; Shadow Blade in her build) | evasion (Marksmanship procs have true strike), illusions (Multishot: 12 arrows in a cone, no Maelstrom in her games) | 85%: 12.5k / 15.4k / 19.7k |
| Gyrocopter | evasion: Monkey King Bar (33% vs 6%); break: Silver Edge (30% vs 2%, won 90% vs 35%) | illusions (Flak Cannon hits every enemy within 1050, 1250 before 7.42) | his 80%: 12.0k at 20:00, 19.7k at 30:00 |
| Kez | evasion: Monkey King Bar (36% vs 10%, won 59% vs 42%) | illusions (Echo Slash), break (Silver Edge 11% of 36 games, none won) | 85%: 11.0k / 14.9k / 18.7k |
| Monkey King | evasion: Monkey King Bar (33% vs 9%, won 77% vs 46%); break: Silver Edge (31% vs 7%) | illusions (Maelstrom 17%, won 25%; Mjollnir 15%, won 14%), note from 12 min: Battle Fury if they are hard to kill | 85%: 10.6k / 14.4k / 17.8k |
| Morphling | evasion: Monkey King Bar (19% vs 3%); break: Silver Edge (17% vs 3%); illusions: Butterfly, then Hydra's Breath from 22:00 | — | 85%: 15.8k at 25:00, 19.7k at 30:00 |
| Muerta | evasion: Monkey King Bar (29% vs 6%); break: Silver Edge (61% vs 37%, in her build) | — (Maelstrom → Mjollnir is her build) | 85%: 16.3k at 25:00, 19.2k at 30:00 |
| Naga Siren | evasion: Bloodthorn from 22:00 (True Strike for her illusions on the silenced target; in her build) | illusions (Mirror Image, Rip Tide) | 85%: 12.5k / 17.3k / 22.6k |
| Sniper | evasion: Monkey King Bar (29% vs 5%); break: Silver Edge (33% vs 7%); illusions: Hydra's Breath instead of Hurricane Pike (34% vs 16%) | — | 85%: 16.8k at 30:00 only (the 25:00 point had 12 games and lay above it) |
| Ursa | evasion: Monkey King Bar from 15:00, earlier than in his build (34% vs 20%, won 63% vs 31%) | illusions (Battle Fury), break (Abyssal Blade in his build) | his 80%: 15.4k at 25:00, 19.7k at 30:00 |

Builds: Drow's Yasha and Monkey King's Perseverance and Yasha are components
of later items; Drow's and Morphling's Crystalys step is the Daedalus it is
built into. Drow always buys Hurricane Pike (right after Manta Style), Linken's
Sphere only by the situation (the death patterns) and no Aghanim's Scepter after
its 7.41 cuts. `fight`: Drow Ranger's Gust, since Marksmanship is passive.

Kez's skill build comes from pro games instead (the player's pick): Yatoro's
and Satanic's 34 Kez games since 7.41 (OpenDota, won 26). His two stances share
the levels of paired abilities, so a pair counts as one: Kazurai Katana/Shodo
Sai, then Echo Slash/Falcon Rush, then Grappling Claw/Talon Toss in 33 of 34;
the order names the Katana stance's abilities and the in-game names show both
(«Kazurai Katana / Shodo Sai»); in the Sai stance the skill tip waits.

## Carry audit (2026-10-19)

All 20 carry plans run against ten typical drafts (evasion, illusions, healing,
break, magic, jumpers, invisibility, escape) at 20:00 and 30:00, with the
generic counters still applying checked against each hero's high-rank games.
Settled with the player:

- Heavy healing (Huskar, Alchemist, Necrophos, Oracle, Lifestealer…): Eye of
  Skadi from 20:00 for every carry with it in the build (Anti-Mage, Medusa,
  Monkey King, Naga Siren, Phantom Lancer, Slark, Spectre, Terrorblade).
- Naga Siren and Spectre: no generic BKB for a magic lineup (not in their
  builds; Naga won 33% with it), Spectre no generic Silver Edge; BKB still
  comes after two deaths under stuns.
- Lifestealer's fight card names Rage instead of Infest.
- Tempo points resting on under 20 games are left out (`PLAN_POINT_GAMES` in
  `scripts/hero_item_stats.py`, also for new drafts): Drow Ranger, Gyrocopter
  and Spectre from 25:00 or 30:00, Luna from 30:00.
- Kept as they are: no Monkey King Bar for Drow against Windranger either;
  Sniper's tempo build keeps Silver Edge and Monkey King Bar.

Open: jumpers, invisibility and escape heroes get no item for most carries (the
high-rank games barely change items there).

## Wave 4: mid and offlane (7.41f, 2026-10-20)

Ember Spirit and the 8 mids from `--draft` and `data/heroes/item_stats/` read in
lane_role 2, the 10 offlaners in lane_role 3 (`--position` reads a hero in
another position; the stats default to the plan's first position, so the weekly
refresh keeps Ember Spirit a mid). Dragon Knight, Outworld Destroyer and Templar
Assassin had under 300 games in 7.41: their items come from 7.40 on, their skill
builds from 7.41 alone (`SKILL_MIN_GAMES`), since 7.41 changed abilities
(Wyrm's Wrath, Objurgation). Shadow Fiend's three Shadowraze ids count as one
(`skill_build.ALIASES`).

The generic counters by position: a mid gets Silver Edge against break heroes and
Black King Bar against 3+ magic damage heroes; an offlaner Pipe of Insight
against 3+ magic damage heroes. Heavy healing has no generic item any more: none
of the 10 offlaners builds Spirit Vessel in high-rank games (a support's item;
the player review), so the generic offlane Vessel and the post-match draft
counter for an offlaner are gone. The plans keep what fits and replace the rest:

| Hero | Rules | Suppressed generic | Tempo |
|---|---|---|---|
| Ember Spirit (mid, also carry) | healing: Spirit Vessel from 8:00 (in his build, 62%) | break (no Silver Edge in his games), illusions as a carry (Sleight of Fist, Flame Guard) | 85%: 12.0k / 14.9k / 17.8k |
| Shadow Fiend | evasion: Monkey King Bar from 18:00 (26% vs 2%, won 67% vs 38%) | — (Silver Edge stays: won 64% vs 26%) | 85%: 18.2k at 25:00, 21.1k at 30:00 |
| Queen of Pain | targeted jumpers: Linken's Sphere from 18:00 (17% vs 9%, won 59% vs 51%) | break | 85%: 16.3k at 25:00 |
| Storm Spirit | targeted jumpers: Linken's Sphere from 18:00, earlier than in his build (20% vs 17%, won 61% vs 35%) | break | 85%: 14.9k / 16.8k at 25/30 |
| Puck | targeted jumpers: Linken's Sphere from 18:00, earlier than in his build (31% vs 19%, won 67% vs 42%) | break | 85%: 10.6k / 13.9k / 16.8k |
| Outworld Destroyer | — | break | his 75%: 14.4k at 25:00 |
| Templar Assassin | evasion: Monkey King Bar from 18:00, earlier than in her build | — | her 80%: 20.6k at 30:00 |
| Void Spirit | healing: Spirit Vessel from 8:00 (in his build, 57%); targeted jumpers: Linken's Sphere from 18:00 (21% vs 7%, won 63% vs 48%) | break | 85%: 10.6k / 13.9k / 18.2k |
| Dragon Knight | evasion: Bloodthorn from 20:00 (22% vs 14%, won 65% vs 42%); escape: Bloodthorn with an evasion hero too, else Orchid Malevolence from 14:00 (43% vs 22%) | — (Silver Edge stays: won 71% vs 43%) | his 80%: 18.7k at 30:00 |
| Axe, Legion Commander, Mars, Primal Beast, Slardar, Timbersaw | magic (3+ heroes): their own Black King Bar from 14:00 (in the build 50-86%), not the generic Pipe | — | Axe 16.8k / 19.7k; Mars 17.8k at 30; Primal Beast 13.4k / 15.8k; Slardar 10.6k at 20, 15.8k at 30; Timbersaw 12.0k / 16.3k / 20.6k; Legion Commander none (the 30:00 point had 13 games) |
| Centaur Warrunner | magic: Pipe of Insight with its own reason (49% vs 27%, won 56% vs 34%) | — | 85%: 11.0k / 14.9k / 17.8k |
| Pangolier | — | magic (Rolling Thunder and Roll Up: debuff immunity, 80% magic resistance) | his 75%: 15.4k at 30:00 |
| Bristleback, Tidehunter | — (the generic Pipe stays) | — | Bristleback's 80%: 12.5k / 14.9k; Tidehunter's 75%: 18.7k at 30:00 |

Linken's Sphere answers Phantom Assassin and Spirit Breaker only: Valve's
/herodata gives Phantom Strike and Charge of Darkness the unit-target behavior,
Slark's Pounce not. Axe levels Battle Hunger second (433 games, won 55%,
against 550 and 49% with Berserker's Call second; the player's pick); Templar
Assassin keeps Meld > Psi Blades > Refraction (33 of 99 games of 7.41).

A plan may have no rules when the high-rank games change no item (Outworld
Destroyer, Bristleback, Tidehunter, Pangolier): it still carries the build, the
skills and the tempo line;
`hero_items.validate` refuses a plan with nothing at all.

Checked against Valve 7.41f: Shiva's Guard no longer cuts health restoration
(Arctic Blast is damage and a slow), so no plan names it against healing; Spirit
Vessel's Soul Release cuts it by 70% for 8 s. The Blink Dagger and other items
bought whole are not in the assembled-item statistics, so no rule leans on them.

## Supports

A support carries the same kind of plan (`positions: ["support"]`): rules, build,
skills, `fight` and notes, with the same checklist. It has **no `tempo`**
(`validate` refuses one): a support's farm is not the sign of a won game. A
support plan may name the `physical` group (`count: 2`, like `magic` with 3).

What the live advice does with it, for the hero's own support plan only (a
support without a plan behaves as before):

- **Items only from the plan.** The plan's rules that hold (minute gate kept),
  then its `build` in order; no death-pattern items (BKB, Linken's Sphere, Aeon
  Disk), no generic counters, no OpenDota popularity.
- **Save item tip.** The first save item (`map_hints.SAVE_ITEMS`) the plan names
  (rules that hold now first, then the build), with its price. A plan that names
  no save item gives no save item tip: the hero's high-rank players do not buy
  one. Without a plan: the lineup save item (Glimmer Cape, Ghost Scepter), else
  the most bought.
- **Gold card.** Unspent gold names the plan's next item (and the part the gold
  buys), as for a core; with nothing to name, the generic support card.
- **Draft card, notes, skills, fight, death screen.** The same as for a core:
  the draft card names the plan's item early in the match, notes show once per
  match, the skill tips and the fight summary read the plan, and the death screen
  gives «Why <item>:» with the plan's reason.

The numbers: `scripts/hero_item_stats.py --position support` keeps only a
support's games (last hits under 2.5 a minute, `map_hints.SUPPORT_LH_PER_MIN`)
and whole items of 1000+ gold; it has no tempo line and counts the `physical`
lineup (`physical_lineup`) beside `magic_lineup`.

## Support wave: the 25 supports (7.41f, 2026-11-07)

Every supported hero has a plan now (`data/heroes/plan_coverage.json` lists
none pending). The numbers are the support games of `--position support` (7.41,
or from 7.40 on for a hero under 300 games); three batches drafted the plans from
the stats, STRATZ pos4/pos5 and the Valve datafeed, and the doubtful points
went to the player (2026-11-07):

- **The build order.** Where STRATZ (Divine–Immortal pubs, thousands of games)
  and the league games disagree, the STRATZ minute orders the items it lists
  (Blink Dagger earlier for Crystal Maiden, Lich, Snapfire, Witch Doctor;
  Aether Lens before Glimmer Cape for Rubick); the league minute orders the rest.
  No item is added from STRATZ alone.
- **Eul's Scepter against Phantom Strike and Charge of Darkness** (Jakiro,
  Rubick, Skywrath Mage, Tusk): the self-cast invulnerability answers the jump,
  the player's call (Valve's text gives only the 2.5 s invulnerability).
- **Rod of Atos for Hoodwink against escapes**: a root stops walking and blink
  escapes (826 games, 27% against 16%, won 52% against 47%).
- **Ghost Scepter against two physical carries** stays for Lich, Ogre Magi and
  Skywrath Mage on thin samples (6-14 games with the item): the mechanics fit.
- **Dropped:** Mirana's Solar Crest against evasion (its barrier and armor do
  nothing against evasion) and Shadow Shaman's Ghost Scepter against break
  heroes (no physical lineup: Huskar deals magic damage, which Ghost raises).
- Skill builds and talents are the most common ones; no `instead`/`never`.

Earthshaker and Earth Spirit are cores in most league games (Earthshaker: 51
support games from 7.40, his build leans on STRATZ pos4). Oracle and Vengeful
Spirit are read from 7.40 on. A plan with no rule still carries the build (for
the gold card and the save item tip), the skills and the fight abilities.

| Hero | Rules | Build | Notes |
|---|---|---|---|
| Bounty Hunter (pos 4, 421 games, from 7.40) | healing: Spirit Vessel from 14:00 | Drum of Endurance → Eul's → Boots of Bearing → Force Staff → Perseverance → Aghanim's Shard | invisibility |
| Clockwerk (pos 4, 1007 games) | — | Essence Distiller → Blink Dagger → Eul's → Force Staff → Aghanim's Shard → Ghost Scepter | invisibility |
| Crystal Maiden (pos 5, 476 games) | — | Aghanim's Shard → Blink Dagger → Glimmer Cape | jumpers |
| Dazzle (pos 5, 360 games) | — | Arcane Boots → Holy Locket → Mekansm → Glimmer Cape → Blink Dagger | — |
| Disruptor (pos 5, 1077 games) | — | Arcane Boots → Blink Dagger → Glimmer Cape → Aghanim's Scepter | escape |
| Earth Spirit (pos 4, 270 games, from 7.40) | — | Spirit Vessel → Blink Dagger → Eul's → Aether Lens → Aghanim's Shard | escape |
| Earthshaker (pos 4, 51 games, from 7.40) | — | Arcane Boots → Blink Dagger → Aghanim's Shard → Force Staff → Kaya | — |
| Hoodwink (pos 4, 1816 games) | healing: Spirit Vessel from 14:00; escape: Rod of Atos from 18:00 | Arcane Boots → Essence Distiller → Aghanim's Shard → Glimmer Cape → Force Staff → Blink Dagger | — |
| Jakiro (pos 5, 792 games) | magic ×3: Glimmer Cape from 18:00; targeted jumpers: Eul's Scepter from 19:00 | Arcane Boots → Glimmer Cape → Eul's → Force Staff → Aghanim's Scepter | — |
| Lich (pos 5, 1067 games) | magic ×3: Glimmer Cape from 16:00; physical ×2: Ghost Scepter from 22:00 | Glimmer Cape → Blink Dagger → Aghanim's Shard → Force Staff → Aghanim's Scepter | — |
| Lion (pos 5, 1581 games) | — | Blink Dagger → Glimmer Cape → Ghost Scepter → Aghanim's Shard | — |
| Mirana (pos 4, 410 games) | — | Arcane Boots → Essence Distiller → Eul's → Aghanim's Scepter | — |
| Nyx Assassin (pos 4, 494 games) | — | Arcane Boots → Eul's → Blink Dagger → Aghanim's Shard → Aghanim's Scepter | — |
| Ogre Magi (pos 5, 602 games) | physical ×2: Ghost Scepter from 20:00 | Arcane Boots → Hand of Midas → Glimmer Cape → Aether Lens → Solar Crest → Aghanim's Shard | — |
| Oracle (pos 5, 329 games, from 7.40) | — | Arcane Boots → Blink Dagger → Glimmer Cape → Aether Lens | — |
| Rubick (pos 4, 1943 games) | targeted jumpers: Eul's Scepter from 22:00 | Arcane Boots → Essence Distiller → Blink Dagger → Aether Lens → Glimmer Cape → Force Staff → Aghanim's Shard | — |
| Shadow Shaman (pos 5, 713 games) | — | Arcane Boots → Blink Dagger → Aghanim's Shard → Aether Lens → Glimmer Cape | — |
| Skywrath Mage (pos 4, 569 games) | targeted jumpers: Eul's Scepter from 20:00; magic ×3: Glimmer Cape from 18:00; physical ×2: Ghost Scepter from 21:00 | Arcane Boots → Rod of Atos → Aghanim's Shard → Kaya → Ghost Scepter → Blink Dagger | escape |
| Snapfire (pos 4, 453 games) | magic ×3: Glimmer Cape from 17:00 | Arcane Boots → Aghanim's Shard → Blink Dagger → Glimmer Cape → Force Staff | — |
| Spirit Breaker (pos 4, 694 games) | — | Phase Boots → Drum of Endurance → Shadow Blade | — |
| Treant Protector (pos 5, 612 games) | — | Arcane Boots → Solar Crest → Aghanim's Shard → Blink Dagger | escape |
| Tusk (pos 4, 1427 games) | magic ×3: Eul's Scepter from 24:00; targeted jumpers: Eul's Scepter from 24:00 | Blink Dagger → Aghanim's Scepter | — |
| Vengeful Spirit (pos 5, 600 games, from 7.40) | physical ×2: Solar Crest from 18:00 | Drum of Endurance → Solar Crest → Vladmir's Offering | — |
| Warlock (pos 5, 486 games) | — | Arcane Boots → Glimmer Cape → Aghanim's Shard → Aghanim's Scepter | — |
| Witch Doctor (pos 5, 637 games) | healing: Spirit Vessel from 18:00 | Arcane Boots → Glimmer Cape → Blink Dagger → Aghanim's Shard → Ghost Scepter → Aghanim's Scepter | — |

`tests/test_support_plans.py` runs the 101 scenarios of the batches
(`tests/support_plan_scenarios.json`: each rule firing, the one that must not,
the minute gate, an owned item answering its family, the notes). Every `fight`
ability now needs its in-game name in `skills.names` (`hero_items.validate`):
Phantom Assassin's fight summary showed the raw `phantom_assassin_blur`.

## Lane matchups

`scripts/lane_matchups.py` writes `data/heroes/lane_matchups/<hero>.json` for
every core hero (the 39 whose `item_stats` file has the position carry, mid or
offlane; supports are skipped), weekly with the item stats
(`.github/workflows/hero-stats.yml`). It reads the open OpenDota Explorer: the
hero's league games of the last 365 days in its usual lane role (carry 1, mid 2,
offlane 3) with parsed gold and last-hit series. In each game the enemies who
stood in the hero's physical lane (not roaming) are the lane; the enemy core is
the one with the most last hits at 10:00, and the lane is won, even or lost by the
gold difference at 10:00 against it (`lane_duel.GOLD_MARGIN`, the rule of the
review's lane card). Every enemy of the lane, core or support, gets the lane
counted. `baseline` is the hero's own won/even/lost over all counted lanes.

`opponents` keeps heroes with `lane_matchup.MIN_LANES` lanes or more;
`lane_matchup.classify` calls one «hard» or «easy» only when its share of lost
(won) lanes is `KIND_GAP` above the baseline, lost (won) outnumber the other and
the one-sided 95% Wilson lower bound of that share (`Z_ONE_SIDED`) is still at or
above the baseline share, so a thin row of noise (0 won / 10 even / 5 lost) is not
called. The 365-day window spans several patches, so a matchup can change with a
patch. Support rows can lean «easy»: when the enemy offlaner roamed, the support
becomes the lane's «core» (the most last hits) and the player wins that lane more
often. A broken file is read as «nothing known» live and in reviews (reported once
to diagnostics); `--all` keeps a failed hero's file as it was, lists it on stderr
and in the job summary and does not fail the run.
The file format, the thresholds and the lookup the advice uses are in
`backend/app/lane_matchup.py`. The data is for the hero in that position only.

    python scripts/lane_matchups.py juggernaut          # a report with each opponent's call
    python scripts/lane_matchups.py juggernaut --write
    python scripts/lane_matchups.py --all --write

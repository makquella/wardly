# Wardly — development instructions

Local-first Windows Dota coach: Python 3.11+ FastAPI, Electron, optional Worker.
Use the isolated cloud checkout; create a worktree only when requested.

## Owning code

- GSI scalar/ability normalization is pure in `gsi_values.py` / `ability_normalization.py`; skill helpers import it directly, with legacy exports retained.
- Live: `backend/app/gsi_state.py` (atomic publication: `gsi_snapshot.py`) → `match_memory.py` / `decision_points.py` → `recommender.py` / `advice_policy.py` → `advice_scheduler.py`; helpers in `backend/app/scheduler/`. Status source (own phase vs enemy disable): `status_source.py`; done actions: `action_feedback.py`; held-card revalidation/withdrawal: `advice_validity.py`; short-term plan (lane, stash, fight result, Aegis window, items received): `live_plan.py`; actions vs an assumed TP channel: `channel_rules.py`; allies who stay near: `team_context.py`; farm tip (visible wave or camp, minimap creeps): `farm_map.py`, camps `data/live/farm_map.json` from `scripts/build_farm_map.py`, walking distance `walk_grid.py` over `data/live/walk_grid.json` from `scripts/build_walk_grid.py`, offline check `scripts/farm_outcomes.py`; building attacks and enemy summons on the minimap: `minimap_events.py`; the overlay's small map: `overlay/map-marker.js`; the panel under the card (next item, last hits, timers): `overlay_panel.py` → `overlay/info-panel.js`; deaths follow the game's counter, reconciled when it is late or missing (Aegis/Reincarnation are `life_events`). Audit and replay review: [docs/LIVE_ADVICE_AUDIT.md](docs/LIVE_ADVICE_AUDIT.md); recorded uses after a card (offline only): `scripts/replay_outcomes.py`; one table per rule over all tune/holdout recordings with the holdout gate: `scripts/rule_table.py`.
- Hero plans (counter items, usual/tempo build, skills) for the player's own hero, cores and supports (a support's items come only from its plan, no tempo; its save tip names the plan's save item): `hero_items.py` + `data/heroes/item_plans/`, rule reasons in the plan (EN/UK); numbers from `scripts/hero_item_stats.py` → `data/heroes/item_stats/` (`hero-stats.yml`); pending heroes in `data/heroes/plan_coverage.json`; checklist [docs/HERO_ITEM_PLANS.md](docs/HERO_ITEM_PLANS.md). Generic counters stay in `situational_items.py`. Lane matchups of the cores (live «hard lane» without own history, the review's lane card): `lane_matchup.py` over `data/heroes/lane_matchups/` from `scripts/lane_matchups.py` (`hero-stats.yml`).
- Live hint mutations use the owned `MatchMemory.live_hints` facade (`live_hints.py`); prepare PlayerService metadata before ownership and avoid direct child-tracker access.
- History: `backend/app/player_api.py` (status/list/detail/progress/profile DTOs: `player_contracts.py`) → `player_service.py` → `player_store.py` (SQLite), `match_tracker.py`, `opendota.py`, `match_facts.py`, `post_match_analysis.py`. Queue execution/retries/shutdown: `backend/app/job_queue.py`.
- Desktop: `frontend/launcher/main.js`, `preload.js`; file/code transfer: `history-transfer.js`; panel: `renderer/app.js`/`app-texts.js`; history: `renderer/matches.js`, Home (next game, wins against losses, last matches, day and week): `renderer/home-view.js` + `home.css`, Progress (numbers, problems, games, heroes, comparison): `renderer/progress-view.js` + `progress.css`, Profile (rating, awards, friends, looks): `renderer/profile-view.js` + `profile.css`, Settings (tabs, the stage with the example card drawn by the overlay's own styles): `renderer/settings-view.js` + `settings.css`, tabs of the review, Progress, Profile and Settings: `renderer/part-tabs.js`, detail composition: `renderer/match-detail.js`, the match over time (verdict on the chart, moments + map, stages): `renderer/match-story.js`, review styles: `renderer/review.css` (UK/EN copy: `renderer/match-texts.js`); overlay in `overlay/` and `overlay-window.js`. Linux: startup switches (X11/XWayland), XDG autostart and the AppImage menu entry in `linux-desktop.js`; Dota focus/geometry via `xprop`/`xwininfo` in `dota-watcher.js`; pacman/deb only announce updates (`updater.js` `updateModeFor`); [docs/PACKAGING_LINUX.md](docs/PACKAGING_LINUX.md).
- What's New history/selection is in `renderer/whats-new.js`; add both locale entries there when bumping versions.
- Match back/forward history is private to `renderer/match-navigation.js`; view/scroll/DOM and IPC stay in `renderer/matches.js`.
- Review loads/quiet refreshes use `renderer/match-requests.js`; table loads/pages use `renderer/match-list-requests.js`. Progress loads/polls use `renderer/career-requests.js`. Leaving each view invalidates its pending results. Shared status reads use `renderer/player-status-requests.js`; account mutations invalidate them. Profile/MMR/shop and friends responses use independent `renderer/profile-requests.js` owners; account changes clear their view caches.
- Match recordings sent by consent: local files `match_records.py` → anonymized copy `match_record_upload.py` (`GET /match-records/<id>/upload`) → `frontend/launcher/match-upload.js` + the records list in `renderer/app.js` → Worker `services/api/src/session.js` (`POST /v1/session`, R2, 60 days) → `scripts/fetch_recordings.py` (tune/holdout); privacy `site/privacy.html`, [docs/DATA_PLAN.md](docs/DATA_PLAN.md) stage 5.
- Promo videos (Marketing Engine): `scripts/promo/` → approval/publishing in `services/api/src/promo.js` (networks: `src/social.js`), `.github/workflows/promo.yml`; nothing publishes without the Telegram button ([docs/MARKETING_ENGINE.md](docs/MARKETING_ENGINE.md)).
- Cloud: `services/api/src/` and `migrations/`. Shared OpenDota reference cache (R2, refreshed by the `*/5` cron): `services/api/src/opendota-cache.js` → `GET /v1/opendota/<path>` → `OpenDotaClient._reference_get` (cache first, then OpenDota, stale cache as last resort; player endpoints never use it), [docs/DATA_PLAN.md](docs/DATA_PLAN.md) stage 3. Static site: `site/`, generated by `scripts/build_site.py` / `build_changelog.py`; news (weekly meta, Valve patches, Telegram posts): `scripts/news.py` / `build_news.py`, `data/news/posts/`, `data/news/patches/`, `.github/workflows/news.yml` / `patch.yml`. Hero of the week page: `news_hero.py` (`hero-week.yml`); release posts: `news_release.py` (`data/news/releases/`, linked from the release Telegram card). Telegram cards/captions: `news_cards.py` (wording variants `news_voice.py`); a release's channel post is hand-written in `data/news/telegram/<version>.json` (`news_telegram.py`). Site changes on main deploy via `pages.yml`.

## Invariants

- Local rules own decisions, priorities, timing and safety. Missing signals stay unknown. Live defaults: `USE_LLM=false`, `LIVE_CONSERVATIVE_MODE=true`.
- GSI may report visible enemy coordinates and observed objective events; never infer hidden enemies or team readiness. Check `signal_capabilities.py`.
- Post-match AI (`coach_llm.py`, `coach_review.py`) is independent of `USE_LLM`; deterministic analysis supplies its facts.
- Live advice stays English internally; `advice_i18n.py` translates at the API edge. Changed visible copy needs Ukrainian coverage. Post-match findings use IDs + params and `analysis_texts.py`.
- Launcher owns one backend on a chosen port. Use one backend worker; globals hold cross-request live state. Do not start another uvicorn for launcher debugging.
- Frozen paths come from `config.py`: `RESOURCE_ROOT`, `DATA_DIR`, `WRITABLE_DIR`. Include new launcher modules in `package.json` `build.files`.
- Review `ANALYSIS_VERSION` / `TRIM_VERSION`, cache invalidation and old data when changing rules or formats. Preserve notes, history, account selection and consent.
- New uploads need matching privacy/redaction/retention checks and `site/privacy.html`. No keys or deletion tokens in logs/backups; never commit local DBs, recordings, secrets or build outputs.
- Fixes are patch versions of the current minor (`0.54.1`, `0.54.2`, …), not a new minor per PR; a new feature starts the next minor. Sync launcher package/lock and both backend versions; add UK/EN release notes and regenerate changelog. A minor release also needs its Telegram post `data/news/telegram/<version>.json` (for players, not the notes' headlines); fixes are not posted.

## Checks and workflow

Review selected paths/cwd/argv with `python scripts/dev.py check --changed --dry-run`; run with `--changed`, explicit `--scope`, `--target` or `--full`. Version gate: `python scripts/bump_version.py --check`. Runner/hooks: [docs/DEV_RUNNER.md](docs/DEV_RUNNER.md).

Check map: [docs/TESTING.md](docs/TESTING.md). Backend cwd: `backend/`; use the existing venv (`.venv/bin/python` or `.venv/Scripts/python.exe`).

- Backend: `python -m ruff check <changed paths>`; `python -m ruff format --check <changed paths>`; `python -m pytest <feature tests and consumers>`.
- Full backend: `python -m pytest`; `python ../scripts/check_types.py` blocks new debt and requires pruning resolved allowances. Report reviewed mypy debt separately. Keep intentional Ruff SIM exceptions.
- Desktop, from `frontend/launcher/`: `npm run check`; `npm test` or a relevant `node --test test/<feature>.test.js`.
- Worker, from `services/api/`: `npm test`; SQL/concurrency also needs real local D1 validation.
- Site, from root with backend venv: `python scripts/build_site.py --check`; release notes: `python scripts/build_changelog.py --check`.
- Packaging on Windows: `scripts/build-windows.ps1` then `scripts/smoke-windows.ps1`. `-SkipBackend` needs an existing valid backend build.
- Packaging on Linux (x86_64, CI on ubuntu-22.04): `scripts/build-linux.sh` then `scripts/smoke-linux.sh`. `--skip-backend` needs an existing backend build.

Tests reset globals in `tests/conftest.py` and usually disable threads/network; lifecycle changes need real thread/lifespan tests. Choose checks explicitly; Claude hooks are disabled. Format touched files only. Review the diff and `git diff --check`; report checks and limitations.

## Task-specific references

Live policy: [.agents/skills/advice-policy/SKILL.md](.agents/skills/advice-policy/SKILL.md); pytest: [.agents/skills/test-writer/SKILL.md](.agents/skills/test-writer/SKILL.md).
Architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md); commands: [docs/REFERENCE_COMMANDS.md](docs/REFERENCE_COMMANDS.md); priorities: [docs/ROADMAP.md](docs/ROADMAP.md).
Cloud/privacy: [docs/DATA_PLAN.md](docs/DATA_PLAN.md); packaging: [docs/PACKAGING_WINDOWS.md](docs/PACKAGING_WINDOWS.md); replay: [docs/REPLAY_DEMO.md](docs/REPLAY_DEMO.md).
Subsystem notes: [docs/reference/implementation-notes.md](docs/reference/implementation-notes.md); read the relevant section and verify against code. Search the owning subtree with `rg` before expanding.

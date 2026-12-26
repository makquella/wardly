// The Profile page: who the player is, then one part at a time — the rating, the
// awards, friends and the looks of the card. matches.js owns the requests and the
// loaded data; this file draws them and reports what the player asked for.
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.WardlyProfileView = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const KINDS = ["frame", "banner", "name", "title"];
  // Fewer games are counted, not turned into a win rate.
  const RATE_GAMES = 10;

  // Roughly how many games one more point of an award takes (a rating point is
  // 1/25 of a win more than losses); a streak starts again after a loss.
  const GAMES_PER_POINT = { app_games: 1, app_wins: 2, hero_master: 1.5, good_games: 3, few_deaths: 3, weeks: 5, mmr_gain: 0.3 };

  function gamesLeft(badge) {
    const left = Math.max(0, badge.target - badge.value);
    return badge.id === "win_streak" ? 2 ** Math.min(badge.target, 12) / 2 : left * (GAMES_PER_POINT[badge.id] || 2);
  }

  /** Awards from the one that takes the fewest games to the finished ones. */
  function awardOrder(list) {
    return [...list].sort((a, b) => Number(a.done) - Number(b.done) || gamesLeft(a) - gamesLeft(b) || b.tier - a.tier);
  }

  /** The graph's points: every game, and the value before the first of them.
      From a medal the numbers are a guess, so the line is the change from 0. */
  function ratingLine(rating) {
    const points = [...(rating?.points || [])];
    const first = points[0];
    if (first && !first.anchor) {
      points.unshift({ t: first.t, mmr: first.mmr + (first.win ? -rating.step : rating.step), before: true });
    }
    const zero = rating?.source === "medal" && points.length ? points[0].mmr : 0;
    return points.map((point) => ({ ...point, mmr: point.mmr - zero }));
  }

  /** What stands between the player and a look: worn, owned, level, award, short, open. */
  function lookState(item, balance) {
    if (item.equipped) return { is: "worn" };
    if (item.owned) return { is: "owned" };
    if (item.locked === "level") return { is: "level", level: item.level };
    if (item.locked) return { is: "award", ...(item.achievement || {}) };
    if (!item.affordable) return { is: "short", missing: Math.max(1, (item.price || 0) - balance) };
    return { is: "open", price: item.price };
  }

  function create(ports) {
    const {
      h, t, tOptional, icon, number, decimal, hydrate, card, zone, pageHead, skeletonRows, emptyState, stickToolbar,
      getLocale, act, saveMmr, clearMmr, friends, getTab, setTab
    } = ports;

    let shown = null; // {root, profile, friends} of the page on screen
    let tried = null; // {kind, id}: a look tried on, not bought or put on yet

    const percent = (value, of) => Math.max(0, Math.min(100, Math.round((100 * value) / Math.max(1, of))));
    const bar = (value, of) => h("div", { class: "pf-bar", "aria-hidden": "true" }, h("span", { style: `width: ${percent(value, of)}%` }));
    const note = () => h("p", { class: "pf-note", role: "status", "aria-live": "polite" });
    const initialsOf = (name) => String(name || "?").trim().slice(0, 2).toUpperCase();
    // 0 → «0», 2.5 → «2,5», 37.4 → «37».
    const hoursText = (value) => ((Number(value) || 0) >= 10 ? number(Math.round(value)) : Number(value) > 0 ? decimal(Number(value)) : "0");

    function picture(src, fallback, size = "") {
      const avatar = h("div", { class: "pf-avatar" }, h("span", { class: `pf-initials${size}` }, fallback));
      if (src) {
        const img = h("img", { src, alt: "", referrerpolicy: "no-referrer" });
        img.addEventListener("error", () => img.remove());
        avatar.append(img);
      }
      return avatar;
    }

    // --- the card on top: what friends see, with the look tried on ---------------
    function header(profile) {
      const player = profile.player || {};
      const level = profile.level || { level: 1, into: 0, need: 300 };
      const worn = { ...(profile.equipped || {}), ...(tried ? { [tried.kind]: tried.id } : {}) };
      const title = worn.title && worn.title !== "title_none" ? (profile.shop || []).find((item) => item.id === worn.title)?.name : null;
      // No Steam name yet (linked by hand, OpenDota has not answered): a plain
      // «Player» and the person icon, never the app's name.
      const fallback = player.name ? initialsOf(player.name) : h("i", { "data-icon": "user", "data-size": "28", "aria-hidden": "true" });
      const src = /^https:\/\//.test(player.avatar_url || "") ? player.avatar_url : null;
      return h("section", { class: "card pf-header" },
        h("div", { class: `pf-banner cos-${worn.banner || "banner_plain"}`, "aria-hidden": "true" }),
        h("div", { class: "pf-identity" },
          h("div", { class: `pf-avatar-wrap cos-${worn.frame || "frame_plain"}` }, picture(src, fallback)),
          h("div", { class: "pf-who" },
            h("p", { class: `pf-name cos-${worn.name || "name_plain"}`, text: player.name || t("pfNoName") }),
            h("p", { class: "pf-meta" },
              title ? h("span", { class: `pf-title cos-${worn.title}`, text: title }) : null,
              player.rank_label ? h("span", { text: player.rank_label }) : null)),
          h("div", { class: "pf-level" },
            h("p", {}, h("b", { text: t("pfLevel", level.level) }), h("span", { class: "num", text: t("pfXp", level.into, level.need) })),
            bar(level.into, level.need)),
          h("p", { class: "pf-sparks" }, h("b", { class: "num", text: number(profile.sparks?.balance ?? 0) }), h("span", { text: t("pfSparksCount", profile.sparks?.balance ?? 0) }))));
    }

    // --- rating ------------------------------------------------------------------
    function mmrForm(rating) {
      const error = note();
      const input = h("input", { id: "pf-mmr", class: "input", type: "number", min: "0", max: "15000", step: "1", inputmode: "numeric", placeholder: t("pfMmrPlaceholder") });
      const own = rating?.source === "manual";
      const form = h("form", { class: "pf-mmr-form no-print" },
        h("label", { for: "pf-mmr", text: t(own ? "pfMmrFix" : "pfMmrLabel") }),
        input,
        h("button", { class: own ? "btn" : "btn btn-primary", type: "submit", text: t("pfMmrSave") }),
        own ? h("button", { class: "btn btn-ghost", type: "button", text: t("pfMmrClear"), onclick: () => clearMmr() }) : null,
        error);
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const value = Number.parseInt(input.value, 10);
        if (!Number.isFinite(value) || value < 0 || value > 15000) {
          error.textContent = t("pfMmrBad");
          return;
        }
        saveMmr(value, () => { error.textContent = t("pfMmrBad"); });
      });
      return form;
    }

    const day = (at) => (at ? new Date(at * 1000).toLocaleDateString(getLocale() === "uk" ? "uk-UA" : "en-GB", { day: "numeric", month: "long" }) : "");
    const signed = (value) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${number(Math.abs(value))}`;

    function ratingCard(rating) {
      if (!rating) {
        return card(t("pfRating"), "chart-line", h("div", { class: "pf-rating" }, h("p", { class: "pf-lead", text: t("pfRatingNone") }), mmrForm(null)));
      }
      const change = rating.change_20 || 0;
      const games = (rating.wins_20 || 0) + (rating.losses_20 || 0);
      const tone = change > 0 ? "good" : change < 0 ? "bad" : "idle";
      const { medal, next, typed } = rating;
      const lead = medal
        ? t(medal.high ? "pfMedalRange" : "pfMedalFrom", number(medal.low), medal.high && number(medal.high))
        : next ? t("pfNextRank", next.label, number(next.mmr), next.wins) : null;
      const how = medal ? t("pfRatingMedal") : `${typed ? t("pfRatingTyped", number(typed.mmr), day(typed.at), typed.games, rating.step) : ""} ${t("pfPeak", number(rating.peak))}`;
      return card(t("pfRating"), "chart-line", h("div", { class: "pf-rating" },
        h("div", { class: "pf-rating-head" },
          h("p", { class: "pf-rating-value num", text: medal ? medal.label : `≈ ${number(rating.current)}` }),
          games ? h("p", { class: "pf-rating-change" },
            h("b", { class: `num delta-${tone}`, text: signed(change) }),
            h("span", { text: t("pfChange", games, rating.wins_20, rating.losses_20) })) : null),
        lead ? h("p", { class: "pf-lead", text: lead }) : null,
        games ? h("div", { class: "chart-host pf-rating-chart", dataset: { chart: "rating" } }) : null,
        h("p", { class: "muted small", text: how.trim() }),
        mmrForm(rating)));
    }

    function withApp(profile) {
      const stats = profile.stats || {};
      const games = stats.app_games || 0;
      const wins = games >= RATE_GAMES && stats.app_winrate != null ? `${stats.app_winrate}%` : games ? t("countOf", stats.app_wins || 0, games) : "—";
      const fact = (label, value) => h("div", {}, h("dt", { text: label }), h("dd", { class: "num", text: value }));
      const next = awardOrder(profile.achievements || []).filter((badge) => !badge.done).slice(0, 2);
      return card(t("pfWithApp"), "trophy", h("div", { class: "pf-with" },
        h("dl", {}, fact(t("pfGames"), number(games)), fact(t(games >= RATE_GAMES ? "pfWinrate" : "pfWins"), wins), fact(t("pfHours"), hoursText(stats.app_hours))),
        next.length ? h("div", { class: "pf-next" }, h("h3", { text: t("pfNextBadge", next.length) }), h("ul", { class: "pf-awards" }, next.map(award))) : null));
    }

    function drawRating(part) {
      const rating = shown?.profile.rating;
      const host = part.querySelector("[data-chart='rating']");
      if (!host || !host.clientWidth || !rating || !globalThis.LauncherCharts?.rating) {
        return;
      }
      const points = ratingLine(rating).map((point) => ({
        ...point,
        title: day(point.t),
        detail: point.before ? t("pfBefore") : [t(point.anchor ? "pfAnchor" : point.win ? "pfWin" : "pfLoss"), point.hero_id ? globalThis.DotaIcons?.hero(point.hero_id)?.name : null].filter(Boolean).join(", ")
      }));
      // The next medal is a line on the graph while it is near enough not to flatten it.
      const values = points.map((point) => point.mmr);
      const near = rating.next && rating.next.mmr - Math.max(...values) <= Math.max(100, Math.max(...values) - Math.min(...values));
      globalThis.LauncherCharts.rating(host, {
        points,
        height: 240,
        ariaLabel: t("pfRating"),
        format: rating.source === "medal" ? signed : number,
        mark: near ? { value: rating.next.mmr, label: rating.next.label } : null
      });
    }

    // --- awards --------------------------------------------------------------------
    function award(badge) {
      return h("li", { class: `pf-award tier-${badge.tier}${badge.done ? " is-done" : ""}` },
        // No tier yet: an empty medal slot with a dim cup, not a stray dot.
        h("div", { class: "pf-medal num", "aria-hidden": "true" }, badge.tier ? String(badge.tier) : icon("trophy")),
        h("div", { class: "pf-award-text" },
          h("div", { class: "pf-award-head" },
            h("b", { text: badge.title }),
            badge.tier ? h("span", { text: t("pfTier", badge.tier_name, badge.tier, badge.tiers) }) : null),
          h("p", { text: badge.done ? t("pfDone") : badge.text }),
          badge.done ? null : bar(badge.value, badge.target),
          h("p", { class: "pf-award-foot num" },
            badge.done ? null : h("span", { text: t(badge.id === "win_streak" && badge.value ? "pfBestStreak" : "countOf", number(badge.value), number(badge.target)) }),
            !badge.done && badge.reward ? h("span", { class: "pf-reward", text: t("pfReward", badge.reward) }) : null)));
    }

    function awardsCard(list) {
      return h("section", { class: "card" }, h("div", { class: "card-body" },
        h("p", { class: "muted small", text: t("pfAchievementsHint") }),
        h("ul", { class: "pf-awards is-grid" }, awardOrder(list).map(award))));
    }

    // --- friends: the own code, the add form and the table --------------------------
    function friendRow(row) {
      const data = row.card || {};
      const worn = data.equipped || {};
      // A friend's Steam avatar from its image hash (the card keeps nothing else of it).
      const src = /^[0-9a-f]{40}$/.test(String(data.avatar || "")) ? `https://avatars.steamstatic.com/${data.avatar}_full.jpg` : null;
      const cell = (text) => h("td", { class: "num-col num", text });
      return h("tr", { class: row.me ? "is-me" : null },
        h("td", { class: "num", text: String(row.place) }),
        h("td", {}, h("div", { class: "pf-friend" },
          h("div", { class: `pf-avatar-wrap mini cos-${worn.frame || "frame_plain"}` }, picture(src, initialsOf(data.name), " small")),
          h("div", {},
            h("p", {}, h("span", { class: `pf-name mini cos-${worn.name || "name_plain"}`, text: data.name || "—" }), row.me ? h("span", { class: "pf-you", text: t("pfFriendsYou") }) : null),
            data.title ? h("p", { class: `pf-title cos-${worn.title || ""}`, text: data.title }) : null))),
        h("td", { class: "num-col num pf-board-key", text: String(data.level || 1) }),
        cell(data.rank_label || "—"),
        cell(Number.isFinite(data.mmr) ? `≈ ${number(data.mmr)}` : "—"),
        cell(String(data.stats?.week_games || 0)),
        h("td", { class: "pf-friend-end no-print" }, row.me ? null : h("button", {
          class: "btn btn-ghost btn-sm", type: "button", "aria-label": `${t("pfFriendsRemove")} ${data.name || ""}`, title: t("pfFriendsRemove"),
          onclick: () => friends({ op: "remove", code: row.id })
        }, icon("x"))));
    }

    function friendsCard() {
      const data = shown?.friends;
      const message = note();
      const problem = data?.addError || data?.error;
      if (problem) {
        message.textContent = tOptional(`pfFriendsErrors.${problem}`) || problem;
      }
      const parts = [];
      if (!data) {
        parts.push(skeletonRows(2));
      } else if (!data.enabled) {
        parts.push(h("div", { class: "pf-friends-off" },
          h("p", { text: t("pfFriendsOff") }),
          h("button", { class: "btn btn-primary", type: "button", onclick: () => friends({ op: "enable" }) }, icon("users"), h("span", { text: t("pfFriendsShow") }))));
      }
      const rows = data?.rows || [];
      if (rows.length) {
        const head = (key, numeric = true) => h("th", { class: numeric ? "num-col" : null, text: t(key) });
        parts.push(h("div", { class: "table-wrap" }, h("table", { class: "table pf-board" },
          h("thead", {}, h("tr", {}, h("th", { "aria-label": t("pfBoardPlace") }), head("pfBoardWho", false), head("pfBoardLevel"), head("pfBoardRank"), head("pfBoardMmr"), head("pfBoardWeek"), h("th", { class: "no-print" }))),
          h("tbody", {}, rows.map(friendRow)))));
      }
      if (rows.length > 1) {
        parts.push(h("p", { class: "muted small", text: t("pfBoardOrder") }));
      }
      if (data && !rows.some((row) => !row.me)) {
        parts.push(h("p", { class: "muted", text: t("pfFriendsEmpty") }));
      }
      if (data?.missing?.length) {
        parts.push(h("p", { class: "muted small", text: t("pfFriendsMissing", data.missing.join(", ")) }));
      }
      const input = h("input", { id: "pf-friend-code", class: "input", type: "text", maxlength: "20", spellcheck: "false", autocomplete: "off", placeholder: t("pfFriendsAddPlaceholder") });
      const form = h("form", { class: "pf-add no-print" }, h("label", { for: "pf-friend-code", text: t("pfFriendsAddLabel") }), h("div", {}, input, h("button", { class: "btn", type: "submit", text: t("pfFriendsAdd") })));
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        if (input.value.trim()) {
          friends({ op: "add", code: input.value.trim() });
        }
      });
      const share = (what) => async () => {
        await friends({ op: "copy", what }, true);
        message.textContent = t("pfFriendsCopied");
      };
      parts.push(h("div", { class: "pf-friend-tools" }, form, data?.enabled ? h("div", { class: "pf-code no-print" },
        h("p", { text: t("pfFriendsCode") }),
        h("div", {},
          h("b", { class: "num", text: data.code || "—" }),
          h("button", { class: "btn btn-sm", type: "button", onclick: share("code") }, icon("copy"), h("span", { text: t("pfFriendsCopy") })),
          data.url ? h("button", { class: "btn btn-ghost btn-sm", type: "button", text: t("pfFriendsCopyLink"), onclick: share("link") }) : null)) : null));
      parts.push(message);
      if (data?.enabled) {
        parts.push(h("div", { class: "pf-privacy no-print" },
          h("label", {},
            h("input", { type: "checkbox", class: "switch", role: "switch", checked: data.showMmr ? true : null, onchange: (event) => friends({ op: "showMmr", value: event.target.checked }) }),
            h("span", { text: t("pfFriendsShowMmr") }),
            // Only the player's own number is ever sent, not the guess from the medal.
            data.showMmr && shown?.profile.rating?.source !== "manual" ? h("span", { class: "muted small", text: t("pfFriendsMmrLater") }) : null),
          data.url ? h("button", { class: "btn btn-ghost btn-sm", type: "button", text: t("pfFriendsOpen"), onclick: () => friends({ op: "open" }, true) }) : null,
          h("button", { class: "btn btn-ghost btn-sm", type: "button", text: t("pfFriendsHide"), onclick: () => friends({ op: "disable" }) })));
      }
      return h("section", { class: "card", id: "pf-friends" }, h("div", { class: "card-body pf-friends" }, parts));
    }

    // --- looks: tried on the card above, then bought or put on ----------------------
    const awardName = (profile, id) => (profile.achievements || []).find((badge) => badge.id === id)?.title || "";

    function swatch(item, profile) {
      const look = `cos-${item.id}`;
      const body = {
        frame: () => h("span", { class: `pf-avatar-wrap mini ${look}` }, h("span", { class: "pf-avatar" })),
        banner: () => h("span", { class: `pf-banner mini ${look}` }),
        name: () => h("span", { class: `pf-name mini ${look}`, text: profile.player?.name || t("pfNoName") }),
        title: () => h("span", { class: `pf-title ${look}`, text: item.name })
      }[item.kind]();
      const state = lookState(item, profile.sparks?.balance ?? 0);
      const on = tried ? tried.kind === item.kind && tried.id === item.id : false;
      const under = {
        worn: () => t("pfWorn"),
        owned: () => t("pfOwned"),
        level: () => t("pfNeedLevel", state.level),
        award: () => t("pfForAward", state.tier_name),
        short: () => t("pfPrice", item.price),
        open: () => (state.price ? t("pfPrice", state.price) : t("pfFree"))
      }[state.is]();
      const more = {
        award: () => t("pfAwardNamed", awardName(profile, state.id)),
        short: () => t("pfShort", state.missing),
        level: () => (item.price ? t("pfPrice", item.price) : null)
      }[state.is]?.() || null;
      const closed = state.is === "level" || state.is === "award";
      return h("button", {
        class: `pf-look is-${state.is}`, type: "button", "aria-pressed": String(on), dataset: { look: item.id },
        onclick: () => tryOn(on || state.is === "worn" ? null : { kind: item.kind, id: item.id }, item.id)
      },
        h("span", { class: `pf-look-pic is-${item.kind}` }, body),
        // A title is its own preview.
        item.kind === "title" ? null : h("span", { class: "pf-look-name", text: item.name }),
        h("span", { class: "pf-look-state" }, closed ? icon("lock") : state.is === "worn" ? icon("circle-check") : null, h("span", { text: under })),
        more ? h("span", { class: "pf-look-more", text: more }) : null);
    }

    // What the player can do with the look on the card; the hint when none is on.
    function lookBar(profile) {
      const item = tried ? (profile.shop || []).find((row) => row.id === tried.id) : null;
      if (!item) {
        return h("div", { class: "pf-try" }, h("p", { text: t("pfShopHint") }));
      }
      const state = lookState(item, profile.sparks?.balance ?? 0);
      const say = {
        worn: () => t("pfWorn"),
        owned: () => t("pfOwned"),
        level: () => t("pfTryLevel", state.level, item.price),
        award: () => t("pfNeedAchievement", awardName(profile, state.id), state.tier_name, (profile.achievements || []).find((badge) => badge.id === state.id)?.tier_name),
        short: () => t("pfTryShort", item.price, state.missing),
        open: () => (state.price ? t("pfTryOpen", state.price, (profile.sparks?.balance ?? 0) - state.price) : t("pfFree"))
      }[state.is]();
      const message = note();
      const go = (op) => act(op, item.id, (code) => { message.textContent = tOptional(`pfShopErrors.${code}`) || ""; });
      return h("div", { class: "pf-try is-on" },
        h("p", {}, h("b", { text: t("pfTrying", item.name) }), h("span", { text: say })),
        state.is === "owned" ? h("button", { class: "btn btn-primary", type: "button", text: t("pfWear"), onclick: () => go("shopEquip") }) : null,
        state.is === "open" ? h("button", { class: "btn btn-primary", type: "button", text: state.price ? t("pfBuy", state.price) : t("pfTake"), onclick: () => go("shopBuy") }) : null,
        h("button", { class: "btn btn-ghost", type: "button", text: t("pfTryOff"), onclick: () => tryOn(null, item.id) }),
        message);
    }

    function looksCard(profile) {
      return h("section", { class: "card", id: "pf-looks" }, h("div", { class: "card-body pf-looks" },
        lookBar(profile),
        KINDS.map((kind) => h("section", {},
          h("h3", { text: t(`pfKinds.${kind}`) }),
          h("div", { class: `pf-swatches is-${kind}` }, (profile.shop || []).filter((item) => item.kind === kind).map((item) => swatch(item, profile)))))));
    }

    function tryOn(look, focusId) {
      tried = look;
      const { root, profile } = shown;
      root.querySelector(".pf-header").replaceWith(header(profile));
      root.querySelector("#pf-looks").replaceWith(looksCard(profile));
      hydrate(root);
      root.querySelector(`[data-look="${focusId}"]`)?.focus({ preventScroll: true });
    }

    // --- the page --------------------------------------------------------------------
    function draw({ root, profile, friends: friendsData }) {
      if (!profile) {
        shown = null;
        root.replaceChildren(pageHead(t("pfTitle"), t("pfSub")), h("section", { class: "card" }, h("div", { class: "card-body" }, emptyState("user", t("pfTitle"), t("pfEmpty")))));
        hydrate(root);
        return;
      }
      shown = { root, profile, friends: friendsData };
      const item = tried ? (profile.shop || []).find((row) => row.id === tried.id) : null;
      if (!item || item.equipped) {
        tried = null; // bought or put on: it is the card now
      }
      const top = header(profile);
      root.replaceChildren(...[
        pageHead(t("pfTitle"), t("pfSub")),
        top,
        zone(t("pfRating"), "", [h("div", { class: "review-pair pf-pair" }, ratingCard(profile.rating), withApp(profile))], { id: "profile-rating", label: t("pfRating") }),
        zone(t("pfAchievements"), "", [profile.achievements?.length ? awardsCard(profile.achievements) : null], { id: "profile-awards", label: t("pfAchievements") }),
        zone(t("pfFriends"), "", [friendsCard()], { id: "profile-friends", label: t("pfFriends") }),
        zone(t("pfShop"), "", [profile.shop?.length ? looksCard(profile) : null], { id: "profile-looks", label: t("pfShop") })
      ].filter(Boolean));
      hydrate(root);
      const parts = globalThis.WardlyPartTabs.attach({ h, page: root, lead: null, label: t("sectionNav"), setTab, onShow: drawRating });
      if (parts) {
        top.after(parts.bar);
        stickToolbar(parts.bar, top);
        parts.show(getTab());
      }
    }

    // Friends arrive on their own: only their card changes.
    function drawFriends(data) {
      if (!shown) {
        return;
      }
      shown.friends = data;
      const host = shown.root.querySelector("#pf-friends");
      if (host) {
        host.replaceWith(friendsCard());
        hydrate(shown.root);
      }
    }

    return { draw, drawFriends, redraw: () => shown && drawRating(shown.root), reset: () => { tried = null; shown = null; } };
  }

  return { create, awardOrder, lookState, ratingLine };
});

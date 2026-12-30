import { afterEach, describe, expect, it, vi } from "vitest";
import type { TemplateResult } from "lit";
import { expandRepeat } from "./lit-repeat";
import type { Favorite, FavoritesPayload } from "../src/favorites";

vi.hoisted(() => Object.assign(globalThis, { window: { customCards: [] } }));
import { MelittaBaristaCard } from "../src/melitta-barista-card";
import { FavoritesController } from "../src/favorites-controller";

type Card = any; // private card API under test

function markup(value: unknown): string {
  value = expandRepeat(value);
  if (Array.isArray(value)) return value.map(markup).join("");
  const t = value as TemplateResult | undefined;
  if (t?.strings) return t.strings.map((s, i) => s + markup(t.values[i])).join("");
  return typeof value === "string" ? value : "";
}

function handlers(value: unknown, event: string): ((...a: unknown[]) => void)[] {
  value = expandRepeat(value);
  if (Array.isArray(value)) return value.flatMap((v) => handlers(v, event));
  const t = value as TemplateResult | undefined;
  if (!t?.strings) return [];
  return t.strings.flatMap((s, i) => [
    ...(s.trimEnd().endsWith(`@${event}=`) ? [t.values[i] as (...a: unknown[]) => void] : []),
    ...handlers(t.values[i], event),
  ]);
}

/** Star templates (the second child of every `.fav-tile-wrap`), in order. */
function stars(value: unknown): TemplateResult[] {
  value = expandRepeat(value);
  if (Array.isArray(value)) return value.flatMap(stars);
  const t = value as TemplateResult | undefined;
  if (!t?.strings) return [];
  const own = t.strings[0].includes("fav-tile-wrap") ? [t.values[1] as TemplateResult] : [];
  return [...own, ...t.values.flatMap(stars)];
}
// Star template values: [active, disabled, pressed, label, title, click, down, up].
const starLabel = (s: TemplateResult) => s.values[3] as string;
const starDisabled = (s: TemplateResult) => s.values[1] as boolean;
const starClick = (s: TemplateResult) => s.values[5] as (e: unknown) => void;
const starDown = (s: TemplateResult) => s.values[6] as (e: unknown) => void;
/** Websocket calls of the favorites feature (the card makes unrelated ones too). */
const favCalls = (callWS: ReturnType<typeof vi.fn>) =>
  callWS.mock.calls.map((c) => c[0]).filter((m) => String(m.type).startsWith("melitta_barista/favorites/"));
const evt = () => ({ stopPropagation: vi.fn() });

const flush = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };

const REC = {
  category: 0,
  c1_process: "coffee", c1_intensity: "strong", c1_aroma: "standard",
  c1_temperature: "normal", c1_shots: 1, c1_portion_ml: 80,
  c2_process: "none", c2_intensity: "medium", c2_aroma: "standard",
  c2_temperature: "normal", c2_shots: 0, c2_portion_ml: 0,
};
const SNAP = {
  name: "Espresso", recipe_type: 0,
  c1: { process: "coffee", intensity: "strong", aroma: "standard", temperature: "normal", shots: "one", portion_ml: 80 },
  c2: { process: "none", intensity: "medium", aroma: "standard", temperature: "normal", shots: "none", portion_ml: 0 },
};
const dkFav = (id: string, profile: number, snapshot: Favorite["snapshot"] = SNAP): Favorite =>
  ({ id, source: { kind: "directkey", profile, category: "espresso" }, snapshot });
const payload = (favorites: Favorite[], max = 8): FavoritesPayload => ({ favorites, revision: "r1", max });

interface Opts {
  favorites?: boolean;
  config?: Record<string, unknown>;
  profiles?: string[];
  active?: number;
  hass?: Record<string, unknown>;
}

function setup(opts: Opts = {}) {
  const profiles = opts.profiles ?? ["My Coffee", "Anna", "Ben"];
  const active = opts.active ?? 1;
  const callService = vi.fn().mockResolvedValue({});
  const callWS = vi.fn().mockResolvedValue({});
  const unsub = vi.fn();
  const subscribeMessage = vi.fn().mockResolvedValue(unsub);
  const card = new MelittaBaristaCard() as Card;
  card.setConfig({ type: "custom:melitta-barista-card", entity_prefix: "machine", ...opts.config });
  const dkRecipes = Object.fromEntries(profiles.map((_, i) => [i, { Espresso: REC }]));
  card.hass = {
    locale: { language: "en" },
    callService, callWS, connection: { subscribeMessage },
    states: {
      "sensor.machine_connection": { state: "Connected", attributes: {
        entry_id: "e1", contract_version: 1, contract_fingerprint: "fp", connected: true } },
      "sensor.machine_state": { state: "Ready", attributes: {} },
      "select.machine_recipe": { state: "Espresso", attributes: { options: ["Espresso", "Cappuccino"] } },
      "select.machine_profile": { state: profiles[active], attributes: {
        options: profiles, active_profile: active, directkey_recipes: dkRecipes } },
    },
    ...opts.hass,
  };
  card._contract = {
    entry_id: "e1", contract_fingerprint: "fp",
    capabilities: { supports_favorites: opts.favorites !== false },
    recipes: [{ recipe_id: 200, name: "Espresso" }, { recipe_id: 202, name: "Cappuccino" }],
  };
  card.willUpdate(new Map([["hass", undefined]]));
  const deliver = async (p: FavoritesPayload) => {
    await flush();
    subscribeMessage.mock.calls[0][0](p);
  };
  const profileTabs = () => markup(card._renderProfileTabs());
  const full = () => markup(card.render());
  return { card, callService, callWS, subscribeMessage, unsub, deliver, profileTabs, full };
}

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe("favorites tab", () => {
  it("has no tab without favorites, then leads the bar and is active after the first list", async () => {
    const t = setup();
    expect(t.profileTabs()).not.toContain("Favorites");
    await t.deliver(payload([dkFav("f1", 1)]));
    const html = t.profileTabs();
    expect(html.indexOf("Favorites")).toBeLessThan(html.indexOf("My Coffee"));
    expect(t.card._favoritesTabProps().active).toBe(true);
  });

  it("an empty first list means later favorites add the tab but do not switch to it", async () => {
    const t = setup();
    await t.deliver(payload([]));
    expect(t.profileTabs()).not.toContain("Favorites");
    t.subscribeMessage.mock.calls[0][0](payload([dkFav("f1", 1)]));
    expect(t.profileTabs()).toContain("Favorites");
    expect(t.card._favoritesTabProps().active).toBe(false);
    expect(t.full()).not.toContain("fav-grid");
    expect(t.full()).toContain('class="dk-grid"');
  });

  it("shows the bar for one profile plus favorites, but not for one profile alone", async () => {
    const t = setup({ profiles: ["Only"], active: 0 });
    expect(t.profileTabs()).toBe("");
    await t.deliver(payload([dkFav("f1", 0)]));
    expect(t.profileTabs()).toContain("Favorites");
    expect(t.profileTabs()).toContain("Only");
  });

  it("tapping the current profile returns without select_option, another profile switches", async () => {
    const t = setup();
    await t.deliver(payload([dkFav("f1", 1)]));
    const click = () => handlers(t.card._renderProfileTabs(), "click");
    click()[2](); // Anna, the selected profile
    expect(t.card._fav.tabActive).toBe(false);
    expect(t.callService).not.toHaveBeenCalled();
    t.card._fav.selectTab();
    click()[3](); // Ben
    expect(t.callService).toHaveBeenCalledWith("select", "select_option",
      expect.objectContaining({ entity_id: "select.machine_profile", option: "Ben" }));
  });

  it("a second list does not pull the user back once they chose a profile tab", async () => {
    const t = setup();
    await t.deliver(payload([dkFav("f1", 1)]));
    handlers(t.card._renderProfileTabs(), "click")[2]();
    t.subscribeMessage.mock.calls[0][0](payload([dkFav("f1", 1), dkFav("f2", 2)]));
    expect(t.card._fav.tabActive).toBe(false);
  });

  it("removing the last favorite while the tab is active brings back the profile keys", async () => {
    const t = setup();
    await t.deliver(payload([dkFav("f1", 1)]));
    expect(t.full()).toContain("fav-grid");
    expect(t.full()).not.toContain('class="dk-grid"');
    t.subscribeMessage.mock.calls[0][0](payload([]));
    expect(t.card._favoritesTabProps()).toBeUndefined();
    expect(t.full()).not.toContain("fav-grid");
    expect(t.full()).toContain('class="dk-grid"');
  });

  it("keeps 'All recipes' while the favorites tab is active", async () => {
    const t = setup();
    await t.deliver(payload([dkFav("f1", 1)]));
    expect(t.full()).toContain("All Recipes");
  });
});

describe("stars", () => {
  it("click toggles through the websocket without selecting or brewing", async () => {
    const t = setup();
    await t.deliver(payload([]));
    const [first] = stars(t.card._renderRecipes());
    starClick(first)(evt());
    await flush();
    expect(t.callWS).toHaveBeenCalledWith({
      type: "melitta_barista/favorites/add", entry_id: "e1", source: { kind: "recipe", recipe_type: 0 } });
    expect(t.callService).not.toHaveBeenCalled();
    expect(t.card._selectedDk).toBeNull();
  });

  it("a favorited tile removes on click; its label says so", async () => {
    const t = setup();
    await t.deliver(payload([{ id: "f9", source: { kind: "recipe", recipe_type: 0 }, snapshot: SNAP }]));
    const [first] = stars(t.card._renderRecipes());
    expect(starLabel(first)).toBe("Remove Espresso from favorites");
    starClick(first)(evt());
    await flush();
    expect(t.callWS).toHaveBeenCalledWith({
      type: "melitta_barista/favorites/remove", entry_id: "e1", favorite_id: "f9" });
  });

  it("pressing the star for 600 ms opens no edit dialog", async () => {
    vi.useFakeTimers();
    const t = setup();
    await vi.advanceTimersByTimeAsync(0);
    t.subscribeMessage.mock.calls[0][0](payload([]));
    const grid = t.card._renderDirectKey();
    // Structure: the star is a sibling after the tile's closing tag, so a
    // press on it can never reach the tile's long-press listeners (a star
    // nested in the tile would fail the depth check).
    const html = markup(grid);
    const at = html.indexOf('class="fav-star"');
    expect(at).toBeGreaterThan(-1);
    const before = html.slice(0, at);
    // Only the star's own opening tag is unmatched at this point.
    expect((before.match(/<button\b/g) ?? []).length - (before.match(/<\/button>/g) ?? []).length).toBe(1);
    // Behaviour: the press stops at the star; only the tile's own handler starts the timer.
    const e = evt();
    starDown(stars(grid)[0])(e);
    expect(e.stopPropagation).toHaveBeenCalled();
    vi.advanceTimersByTime(600);
    expect(t.card._editDk).toBeNull();
    expect(t.card._dkLongPressTimer).toBeNull();
    handlers(grid, "pointerdown")[0]();
    expect(t.card._dkLongPressTimer).not.toBeNull();
  });

  it("never nests a button inside a button", async () => {
    const t = setup();
    await t.deliver(payload([dkFav("f1", 1)]));
    t.card._fav.leaveTab();
    for (const html of [t.full(), markup(t.card._renderRecipes())]) {
      let depth = 0;
      for (const m of html.matchAll(/<button\b|<\/button>/g)) {
        depth += m[0] === "</button>" ? -1 : 1;
        expect(depth).toBeLessThanOrEqual(1);
      }
      expect(depth).toBe(0);
    }
  });

  it("disables the stars of tiles that are not favorites once 8 are stored", async () => {
    const t = setup();
    const eight = Array.from({ length: 8 }, (_, i) => dkFav(`f${i}`, 2));
    eight[0] = { id: "f0", source: { kind: "recipe", recipe_type: 0 }, snapshot: SNAP };
    await t.deliver(payload(eight));
    const [espresso, cappuccino] = stars(t.card._renderRecipes());
    expect(starDisabled(espresso)).toBe(false);
    expect(starDisabled(cappuccino)).toBe(true);
    starClick(cappuccino)(evt());
    expect(favCalls(t.callWS)).toEqual([]);
  });

  it("reports a failed add as a notice, not as an unhandled rejection", async () => {
    const t = setup();
    await t.deliver(payload([]));
    t.callWS.mockRejectedValueOnce({ code: "favorites_full", message: "full" });
    starClick(stars(t.card._renderRecipes())[0])(evt());
    await flush();
    expect(t.card._fav.notice).toBe("The favorites list is full.");
    expect(t.full()).toContain("fav-notice");
  });
});

describe("favorite tiles", () => {
  it("first tap selects, second brews the favorite; the profile select is never touched", async () => {
    const t = setup();
    await t.deliver(payload([dkFav("f1", 2)]));
    handlers(t.card._renderFavorites(), "click")[0]();
    expect(favCalls(t.callWS)).toEqual([]);
    handlers(t.card._renderFavorites(), "click")[0]();
    await flush();
    expect(t.callWS).toHaveBeenCalledWith({
      type: "melitta_barista/favorites/brew", entry_id: "e1", favorite_id: "f1", two_cups: false });
    expect(t.callService).not.toHaveBeenCalled();
  });

  it("passes the 2x toggle to the brew", async () => {
    const t = setup();
    await t.deliver(payload([dkFav("f1", 2)]));
    const clicks = () => handlers(t.card._renderFavorites(), "click");
    clicks()[1](); // 2x tile
    clicks()[0]();
    clicks()[0]();
    await flush();
    expect(t.callWS).toHaveBeenCalledWith(expect.objectContaining({ two_cups: true }));
  });

  it("names a favorite after the current name of its profile", async () => {
    const t = setup({ profiles: ["My Coffee", "Anna", "Renamed"] });
    await t.deliver(payload([dkFav("f1", 2, null)]));
    const view = t.card._favoritesView();
    expect([view.captions.f1, view.labels.f1]).toEqual(["Renamed", "Espresso"]);
  });

  it("without a snapshot shows the source name and a tap takes the state over instead of brewing", async () => {
    const t = setup();
    await t.deliver(payload([{ id: "f1", source: { kind: "recipe", recipe_type: 2 }, snapshot: null }]));
    const html = markup(t.card._renderFavorites());
    expect(html).toContain("Cappuccino");
    expect(html).toContain("Save current state");
    handlers(t.card._renderFavorites(), "click")[0]();
    handlers(t.card._renderFavorites(), "click")[0]();
    await flush();
    const calls = favCalls(t.callWS);
    expect(calls).toHaveLength(2);
    for (const call of calls) {
      expect(call).toEqual({ type: "melitta_barista/favorites/refresh_snapshot", entry_id: "e1", favorite_id: "f1" });
    }
  });

  it("flags a favorite changed at the machine; the tile still brews, the hint applies the change", async () => {
    const t = setup();
    const changed = { ...SNAP, c1: { ...SNAP.c1, portion_ml: 120 } };
    await t.deliver(payload([dkFav("f1", 1, changed)]));
    expect(markup(t.card._renderFavorites())).toContain("Changed at the machine");
    // Clicks: tile, badge, 2x, sort; the opened hint follows its badge.
    handlers(t.card._renderFavorites(), "click")[1]();
    await flush();
    expect(favCalls(t.callWS)).toEqual([]);
    handlers(t.card._renderFavorites(), "click")[2]();
    await flush();
    expect(markup(t.card._renderFavorites())).not.toContain("fav-hint-btn");
    expect(favCalls(t.callWS)).toEqual([
      { type: "melitta_barista/favorites/refresh_snapshot", entry_id: "e1", favorite_id: "f1" }]);
    handlers(t.card._renderFavorites(), "click")[0]();
    handlers(t.card._renderFavorites(), "click")[0]();
    await flush();
    expect(t.callWS).toHaveBeenCalledWith(expect.objectContaining({ type: "melitta_barista/favorites/brew", favorite_id: "f1" }));
  });

  it("drops the open hint and selection when the source becomes current again", async () => {
    const t = setup();
    const changed = { ...SNAP, c1: { ...SNAP.c1, portion_ml: 120 } };
    await t.deliver(payload([dkFav("f1", 1, changed)]));
    const clicks = handlers(t.card._renderFavorites(), "click");
    clicks[0]();
    clicks[1]();
    clicks[0]();
    await flush();
    expect(favCalls(t.callWS)).toEqual([]);
    await t.deliver(payload([dkFav("f1", 1)]));
    expect(markup(t.card._renderFavorites())).not.toContain("fav-hint-btn");
    handlers(t.card._renderFavorites(), "click")[0]();
    expect(t.card._fav.selectedId).toBe("f1");
  });

  it("closes a snapshot prompt if an update would turn it into removal", async () => {
    const t = setup();
    const changed = dkFav("f1", 1, { ...SNAP, c1: { ...SNAP.c1, portion_ml: 120 } });
    await t.deliver(payload([changed]));
    handlers(t.card._renderFavorites(), "click")[1]();
    expect(markup(t.card._renderFavorites())).toContain("fav-hint-btn");
    await t.deliver(payload([{ ...changed, available: false }]));
    expect(markup(t.card._renderFavorites())).not.toContain("fav-hint-btn");
    expect(favCalls(t.callWS)).toEqual([]);
  });

  it("shows a failed brew as a notice", async () => {
    const t = setup();
    await t.deliver(payload([dkFav("f1", 1)]));
    t.callWS.mockRejectedValueOnce({ code: "brew_failed", message: "boom" });
    handlers(t.card._renderFavorites(), "click")[0]();
    handlers(t.card._renderFavorites(), "click")[0]();
    await flush();
    expect(t.card._fav.notice).toBe("Brew start was not confirmed. Check the machine before trying again.");
  });
});

describe("gating", () => {
  it("without supports_favorites there is no feed, no star, no tab and no error", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const t = setup({ favorites: false });
    await flush();
    expect(t.subscribeMessage).not.toHaveBeenCalled();
    expect(stars(t.card._renderRecipes())).toEqual([]);
    expect(t.profileTabs()).not.toContain("Favorites");
    expect(consoleError).not.toHaveBeenCalled();
  });

  it("show_favorites: false means no subscription and no stars", async () => {
    const t = setup({ config: { show_favorites: false } });
    await flush();
    expect(t.subscribeMessage).not.toHaveBeenCalled();
    expect(stars(t.card._renderRecipes())).toEqual([]);
  });

  it("show_profiles: false lists the favorites with a heading above the keys", async () => {
    const t = setup({ config: { show_profiles: false } });
    await t.deliver(payload([dkFav("f1", 1)]));
    const html = t.full();
    expect(html).toContain("fav-grid");
    expect(html).toContain("Favorites</div>");
    expect(html).toContain('class="dk-grid"');
    expect(html.indexOf("fav-grid")).toBeLessThan(html.indexOf('class="dk-grid"'));
  });
});

describe("favorites compared against the base recipe", () => {
  const baseFav = (snapshot: Favorite["snapshot"]): Favorite =>
    ({ id: "r1", source: { kind: "recipe", recipe_type: 0 }, snapshot });
  const live = { c1_process: "coffee", c1_intensity: "strong", c1_aroma: "standard", c1_temperature: "normal",
    c1_shots: "one", c1_portion_ml: 80, c2_process: "none", c2_intensity: "medium", c2_aroma: "standard",
    c2_temperature: "normal", c2_shots: "none", c2_portion_ml: 0, icon: null };
  const withRecipes = (entry: unknown) => ({ hass: { states: {
    "sensor.machine_connection": { state: "Connected", attributes: {
      entry_id: "e1", contract_version: 1, contract_fingerprint: "fp", connected: true } },
    "sensor.machine_state": { state: "Ready", attributes: {} },
    "select.machine_recipe": { state: "Espresso", attributes: { options: ["Espresso"], recipes: { Espresso: entry } } },
    "select.machine_profile": { state: "Anna", attributes: { options: ["My Coffee", "Anna"], active_profile: 1 } },
  } } });

  it("shows no hint while the recipe matches", async () => {
    const t = setup(withRecipes(live));
    await t.deliver(payload([baseFav(SNAP)]));
    expect(markup(t.card._renderFavorites())).not.toContain("Changed at the machine");
  });

  it("shows the hint when a value differs", async () => {
    const t = setup(withRecipes({ ...live, c1_portion_ml: 120 }));
    await t.deliver(payload([baseFav(SNAP)]));
    expect(markup(t.card._renderFavorites())).toContain("Changed at the machine");
  });

  it("shows no hint when the recipe has no entry", async () => {
    const t = setup(withRecipes(undefined));
    await t.deliver(payload([baseFav(SNAP)]));
    expect(markup(t.card._renderFavorites())).not.toContain("Changed at the machine");
  });
});

describe("FavoritesController subscription", () => {
  const deferred = () => {
    let resolve!: (u: () => void) => void;
    const promise = new Promise<() => void>((r) => { resolve = r; });
    return { promise, resolve };
  };

  it("drops a pending subscription when entry or enabled changes, keeping exactly one active", async () => {
    const pending = [deferred(), deferred(), deferred()];
    const unsubs = [vi.fn(), vi.fn(), vi.fn()];
    const subscribeMessage = vi.fn()
      .mockReturnValueOnce(pending[0].promise).mockReturnValueOnce(pending[1].promise)
      .mockReturnValueOnce(pending[2].promise);
    const hass = { connection: { subscribeMessage } } as never;
    const c = new FavoritesController(() => {});
    c.connect(hass, "e1", true);
    c.connect(hass, "e2", true);   // entry changes while e1 is pending
    c.connect(hass, "e2", false);  // disabled while e2 is pending
    c.connect(hass, "e2", true);   // enabled again: a third request
    pending.forEach((p, i) => p.resolve(unsubs[i]));
    await flush();
    expect(subscribeMessage).toHaveBeenCalledTimes(3);
    expect(unsubs[0]).toHaveBeenCalledOnce();
    expect(unsubs[1]).toHaveBeenCalledOnce();
    expect(unsubs[2]).not.toHaveBeenCalled();
    c.disconnect();
    expect(unsubs[2]).toHaveBeenCalledOnce();
  });

  it("ignores payloads of a replaced subscription", async () => {
    const subscribeMessage = vi.fn().mockResolvedValue(() => {});
    const hass = { connection: { subscribeMessage } } as never;
    const c = new FavoritesController(() => {});
    c.connect(hass, "e1", true);
    c.connect(hass, "e2", true);
    await flush();
    subscribeMessage.mock.calls[0][0](payload([dkFav("old", 1)]));
    expect(c.payload).toBeNull();
    subscribeMessage.mock.calls[1][0](payload([dkFav("new", 1)]));
    expect(c.favorites.map((f) => f.id)).toEqual(["new"]);
  });
});

describe("subscription lifecycle", () => {
  it("unsubscribes at once when the card leaves before the subscription resolves", async () => {
    const t = setup();
    t.card.disconnectedCallback();
    await flush();
    expect(t.unsub).toHaveBeenCalledOnce();
  });

  it("unsubscribes on leaving and subscribes anew when re-attached", async () => {
    // Lit's own connectedCallback needs a DOM; only the card's part is under test.
    const lit = Object.getPrototypeOf(MelittaBaristaCard.prototype);
    const stub = vi.spyOn(lit, "connectedCallback").mockImplementation(() => {});
    const t = setup();
    await flush();
    expect(t.subscribeMessage).toHaveBeenCalledOnce();
    t.card.disconnectedCallback();
    expect(t.unsub).toHaveBeenCalledOnce();
    t.card.connectedCallback();
    expect(t.subscribeMessage).toHaveBeenCalledTimes(2);
    stub.mockRestore();
  });

  it("does not resubscribe on every update", async () => {
    const t = setup();
    t.card.willUpdate(new Map([["hass", undefined]]));
    t.card.willUpdate(new Map([["hass", undefined]]));
    expect(t.subscribeMessage).toHaveBeenCalledOnce();
  });

  it("copes with a hass without connection", () => {
    expect(() => setup({ hass: { connection: undefined } })).not.toThrow();
  });
});

describe("favorite caption and edit dialog in the card", () => {
  it("shows the profile name as caption above the drink name, an own name replaces the machine name", async () => {
    const t = setup();
    await t.deliver(payload([dkFav("f1", 2), { ...dkFav("f2", 1), name: "Mein Kaffee", caption: "Julia" }]));
    const html = t.full();
    expect(html).toContain("Ben");
    expect(html.indexOf("Ben")).toBeLessThan(html.indexOf("Espresso"));
    expect(html).toContain("Mein Kaffee");
    expect(html).toContain("Julia");
  });

  it("the dialog opens from the pencil, shows automatic values as placeholders and saves via websocket", async () => {
    const t = setup();
    await t.deliver(payload([dkFav("f1", 2)]));
    t.card._fav.toggleSorting();
    expect(t.full()).toContain("fav-edit-btn");
    t.card._fav.openEdit("f1");
    const html = t.full();
    expect(html).toContain("edit-overlay");
    expect(html).toContain('maxlength="40"');
    t.card._fav.setDraft({ name: "Mein", hidden: true });
    t.card._fav.saveEdit();
    await flush();
    expect(favCalls(t.callWS)).toContainEqual({
      type: "melitta_barista/favorites/label", entry_id: "e1", favorite_id: "f1", name: "Mein", caption: "",
      revision: "r1",
    });
    expect(t.full()).not.toContain("edit-overlay");
  });

  const savedRevision = (t: ReturnType<typeof setup>) =>
    favCalls(t.callWS).find((c) => (c as { type: string }).type.endsWith("/label"));

  it("an open dialog follows changes elsewhere in the list", async () => {
    const t = setup();
    await t.deliver(payload([dkFav("f1", 2)]));
    t.card._fav.openEdit("f1");
    await t.deliver({ ...payload([dkFav("f2", 1), dkFav("f1", 2)]), revision: "r2" });
    t.card._fav.setDraft({ name: "Mein" });
    t.card._fav.saveEdit();
    await flush();
    expect(savedRevision(t)).toMatchObject({ name: "Mein", revision: "r2" });
  });

  it("a rename of the same favorite elsewhere keeps the old revision, even after later changes", async () => {
    const t = setup();
    await t.deliver(payload([dkFav("f1", 2)]));
    t.card._fav.openEdit("f1");
    const renamed = { ...dkFav("f1", 2), name: "Other" };
    await t.deliver({ ...payload([renamed]), revision: "r2" });
    await t.deliver({ ...payload([renamed, dkFav("f2", 1)]), revision: "r3" });
    t.card._fav.saveEdit();
    await flush();
    expect(savedRevision(t)).toMatchObject({ revision: "r1" });
  });
});

describe("renamed favorites (fix round 1)", () => {
  const recFav = (extra: Partial<Favorite> = {}): Favorite =>
    ({ id: "r1", source: { kind: "recipe", recipe_type: 0 }, snapshot: null, ...extra });

  it("a renamed recipe favorite still looks its icon up by the recipe name", async () => {
    const t = setup();
    const icon = vi.spyOn(t.card, "_renderRecipeIcon").mockReturnValue("ICON" as never);
    await t.deliver(payload([recFav({ name: "Julias Latte" })]));
    const html = t.full();
    expect(html).toContain("Julias Latte");
    expect(icon).toHaveBeenCalled();
    const names = icon.mock.calls.map((c: unknown[]) => c[0]);
    expect(names).toContain("Espresso");
    expect(names).not.toContain("Julias Latte");
  });

  it("the edit dialog sits outside every machine-controls fieldset, so it stays usable offline", async () => {
    const t = setup();
    await t.deliver(payload([dkFav("f1", 2)]));
    t.card._fav.toggleSorting();
    t.card._fav.openEdit("f1");
    const html = t.full();
    expect(html).toContain("edit-overlay");
    expect(html.indexOf("edit-overlay")).toBeGreaterThan(html.lastIndexOf("</fieldset>"));
  });
});

describe("favorites whose source is gone", () => {
  it("are never brewed, lose their selection and can be removed", async () => {
    const t = setup();
    await t.deliver(payload([dkFav("f1", 2)]));
    t.card._fav.tap("f1", false);
    expect(t.card._fav.selectedId).toBe("f1");
    await t.deliver(payload([{ ...dkFav("f1", 2), available: false }]));
    expect(t.card._fav.selectedId).toBeNull();
    t.card._fav.tap("f1", false);
    t.card._fav.tap("f1", false);
    await flush();
    expect(favCalls(t.callWS)).toEqual([]);
    expect(t.full()).toContain("No longer available");
    t.card._fav.remove("f1");
    await flush();
    expect(favCalls(t.callWS)).toEqual([
      { type: "melitta_barista/favorites/remove", entry_id: "e1", favorite_id: "f1" },
    ]);
  });
});

/** Values bound with `name=${...}` in every template containing `marker`. */
function bound(value: unknown, marker: string, name: string): unknown[] {
  value = expandRepeat(value);
  if (Array.isArray(value)) return value.flatMap((v) => bound(v, marker, name));
  const t = value as TemplateResult | undefined;
  if (!t?.strings) return [];
  const own = t.strings.join("").includes(marker)
    ? t.values.filter((_, i) => t.strings[i].endsWith(`${name}=`)) : [];
  return [...own, ...t.values.flatMap((v) => bound(v, marker, name))];
}

describe("edit mode and key repeats on the rendered card", () => {
  it("locks every other brew control only while favorites are edited", async () => {
    const t = setup({ config: { show_profiles: false, show_freestyle: true, show_sommelier: true, show_recipes: true } });
    await t.deliver(payload([dkFav("f1", 1)]));
    const locks = () => {
      const view = t.card.render();
      return {
        directkey: bound(t.card._renderDirectKey(), 'class="dk-card"', "?disabled").includes(true),
        recipe: bound(t.card._renderRecipes(), 'class="recipe-card"', "?disabled").includes(true),
        freestyle: bound(t.card._renderFreestyle(), 'class="brew-btn"', "?disabled").includes(true),
        sommelier: bound(view, "<mbc-sommelier", "?inert").includes(true),
      };
    };
    expect(locks()).toEqual({ directkey: false, recipe: false, freestyle: false, sommelier: false });
    t.card._fav.toggleSorting();
    expect(locks()).toEqual({ directkey: true, recipe: true, freestyle: true, sommelier: true });
  });

  it("listens for key repeats on the card itself, in the capture phase", () => {
    const { card } = setup();
    expect(bound(card.render(), "<ha-card", "@keydown")).toContain(card._captureKeyRepeat);
    expect(card._captureKeyRepeat.capture).toBe(true);
  });
});

describe("one selection across favorites and DirectKey tiles", () => {
  it("selecting a favorite clears the DirectKey tile, so its next tap only selects", async () => {
    const t = setup({ config: { show_profiles: false } });
    await t.deliver(payload([dkFav("f1", 2)]));
    t.card._handleDkClick("espresso");
    t.card._fav.tap("f1", false);
    expect(t.card._selectedDk).toBeNull();
    t.card._handleDkClick("espresso");
    expect(t.callService).not.toHaveBeenCalled();
    t.card._handleDkClick("espresso");
    expect(t.callService).toHaveBeenCalledOnce();
  });
});

describe("a new connection with otherwise unchanged data", () => {
  it("renders, so the favorites subscribe again", () => {
    const { card } = setup();
    const old = card.hass;
    card.hass = { ...old };
    expect(card.shouldUpdate(new Map([["hass", old]]))).toBe(false);
    card.hass = { ...old, connection: { subscribeMessage: vi.fn() } };
    expect(card.shouldUpdate(new Map([["hass", old]]))).toBe(true);
  });
});

describe("dashboard lifecycle", () => {
  it("returning via the active profile tab requires a new DirectKey selection", async () => {
    const t = setup();
    await t.deliver(payload([dkFav("f1", 1)]));
    const tab = (i: number) => handlers(t.card._renderProfileTabs(), "click")[i]();
    tab(2);
    t.card._handleDkClick("espresso");
    tab(0);
    tab(2);
    t.card._handleDkClick("espresso");
    expect(t.callService).not.toHaveBeenCalled();
    t.card._handleDkClick("espresso");
    expect(t.callService).toHaveBeenCalledOnce();
  });

  it("does not reopen the feed when a contract arrives after removal", async () => {
    const t = setup({favorites: false});
    await flush();
    t.card.disconnectedCallback();
    t.card._contract = { ...t.card._contract, capabilities: { supports_favorites: true } };
    t.card.willUpdate(new Map([["_contract", null]]));
    await flush();
    expect(t.subscribeMessage).not.toHaveBeenCalled();
  });

  it("keeps feedback visible while the machine hides the menu", () => {
    const t = setup();
    t.card.hass.states["sensor.machine_state"].state = "Cleaning";
    t.card._fav.notice = "Check your machine";
    expect(t.full()).toContain("Check your machine");
  });

  it("the live HA option alone is not consent to brew", async () => {
    const t = setup();
    const tap = () => handlers(t.card._renderRecipes(), "click")[0]();
    tap();
    expect(t.callService).not.toHaveBeenCalled();
    tap();
    expect(t.callService).toHaveBeenCalledWith("button", "press", { entity_id: "button.machine_brew" });
    await flush();
    tap();
    expect(t.callService).toHaveBeenCalledOnce();
  });

  it("blocks a different brew path while waiting for a service response", async () => {
    const t = setup();
    let finish!: () => void;
    t.callService.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve; }));
    t.card._brewFreestyle();
    t.card._brewFreestyle();
    t.card._handleDkClick("espresso");
    t.card._handleDkClick("espresso");
    expect(t.callService).toHaveBeenCalledOnce();
    finish();
    await flush();
    t.card._brewFreestyle();
    expect(t.callService).toHaveBeenCalledTimes(2);
  });
});

it("requires selection again when another dashboard switches recipes and returns", () => {
  const t = setup();
  const tap = () => handlers(t.card._renderRecipes(), "click")[0]();
  tap();
  for (const state of ["Cappuccino", "Espresso"]) {
    const old = t.card.hass;
    const key = "select.machine_recipe";
    t.card.hass = { ...old, states: { ...old.states, [key]: { ...old.states[key], state } } };
    t.card.willUpdate(new Map([["hass", old]]));
  }
  tap();
  expect(t.callService).not.toHaveBeenCalled();
});

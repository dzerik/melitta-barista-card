import { describe, expect, it, vi } from "vitest";
import { nothing, type TemplateResult } from "lit";
import { renderFavoriteStar } from "../src/sections/favorite-star";
import { renderFavorites, type FavoritesSectionProps } from "../src/sections/favorites";
import { renderProfileTabs } from "../src/sections/recipes";
import { expandRepeat } from "./lit-repeat";
import type { Favorite } from "../src/favorites";

/** Flatten a Lit result (strings + nested values) to markup; listeners drop out. */
function markup(value: unknown): string {
  value = expandRepeat(value);
  if (Array.isArray(value)) return value.map(markup).join("");
  const t = value as TemplateResult | undefined;
  if (t?.strings) return t.strings.map((s, i) => s + markup(t.values[i])).join("");
  return typeof value === "string" ? value : "";
}

/** Listeners bound with `@event=${fn}`, in document order. */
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

function star(over: Partial<Parameters<typeof renderFavoriteStar>[0]> = {}) {
  const onToggle = vi.fn();
  const tpl = renderFavoriteStar({ active: false, disabled: false, label: "Add", onToggle, ...over });
  return { tpl, onToggle };
}

const event = () => ({ stopPropagation: vi.fn() }) as unknown as Event & { stopPropagation: ReturnType<typeof vi.fn> };

describe("renderFavoriteStar", () => {
  it("is a standalone button with pressed state and label", () => {
    const { tpl } = star({ active: true, label: "Remove Espresso" });
    expect(tpl.values).toContain("true");
    expect(tpl.values).toContain("Remove Espresso");
    expect(markup(tpl)).toContain('type="button"');
    expect(markup(tpl)).toContain("fav-star");
  });

  it("click toggles and stops propagation; pointer events stop too", () => {
    const { tpl, onToggle } = star();
    const e = event();
    handlers(tpl, "click")[0](e);
    expect(onToggle).toHaveBeenCalledOnce();
    expect(e.stopPropagation).toHaveBeenCalled();
    for (const name of ["pointerdown", "pointerup"]) {
      const pe = event();
      handlers(tpl, name)[0](pe);
      expect(pe.stopPropagation).toHaveBeenCalled();
    }
  });

  it("a disabled star never toggles", () => {
    const { tpl, onToggle } = star({ disabled: true });
    handlers(tpl, "click")[0](event());
    expect(onToggle).not.toHaveBeenCalled();
  });
});

describe("renderProfileTabs with a favorites tab", () => {
  const base = { options: ["A", "B"], selected: "A", onSelect: vi.fn() };
  const tabs = [{ slot: 0, label: "A", active: true }, { slot: 1, label: "B", active: false }];

  it("renders the favorites tab first, active, and every profile tab inactive", () => {
    for (const extra of [{}, { tabs }]) {
      const onSelect = vi.fn();
      const tab = { active: true, label: "Favs", onSelect: vi.fn() };
      const tpl = renderProfileTabs({ ...base, ...extra, onSelect, favoritesTab: tab });
      const html = markup(tpl);
      expect(html.indexOf("Favs")).toBeLessThan(html.search(/\bA\b/));
      // Only the favorites tab carries the indicator.
      expect(html.match(/profile-tab-indicator/g)).toHaveLength(1);
      const clicks = handlers(tpl, "click");
      clicks[1]();
      expect(onSelect).toHaveBeenCalledWith(0);
      clicks[2]();
      expect(onSelect).toHaveBeenCalledWith(1);
      clicks[0]();
      expect(tab.onSelect).toHaveBeenCalledOnce();
    }
  });

  it("is unchanged without a favorites tab", () => {
    const onSelect = vi.fn();
    const tpl = renderProfileTabs({ ...base, onSelect });
    handlers(tpl, "click")[0]();
    expect(onSelect).not.toHaveBeenCalled();
    handlers(tpl, "click")[1]();
    expect(onSelect).toHaveBeenCalledWith(1);
  });
});

describe("renderFavorites", () => {
  const fav = (id: string, snapshot: Favorite["snapshot"] = { name: id, recipe_type: 0, c1: {}, c2: {} }): Favorite =>
    ({ id, source: { kind: "recipe", recipe_type: 0 }, snapshot });
  const props = (over: Partial<FavoritesSectionProps> = {}): FavoritesSectionProps => ({
    favorites: [fav("a"), fav("b")], labels: { a: "Alpha", b: "Beta" }, changed: {}, missingSnapshot: {},
    selectedId: null, twoCups: false, sorting: false, withHeading: false,
    onTileClick: vi.fn(), onToggleTwoCups: vi.fn(), onAcceptChange: vi.fn(), onRemove: vi.fn(),
    onToggleSorting: vi.fn(), onReorder: vi.fn(), openHintId: null, onToggleHint: vi.fn(),
    renderIcon: () => nothing as unknown as TemplateResult, ...over,
  });

  it("renders nothing without favorites", () => {
    expect(renderFavorites(props({ favorites: [] }))).toBe(nothing);
  });

  it("tiles are keyed by favorite, so a tap during a reorder cannot hit another one", () => {
    const tpl = renderFavorites(props()) as TemplateResult;
    const list = tpl.values.find((v) => expandRepeat(v) !== v) as { values: [unknown[], (f: unknown) => string] };
    expect(list.values[0].map(list.values[1])).toEqual(props().favorites.map((f) => f.id));
  });

  it("renders only occupied slots plus the 2x tile, with a heading on request", () => {
    const html = markup(renderFavorites(props({ withHeading: true })));
    expect(html.match(/fav-card/g)).toHaveLength(2);
    expect(html).toContain("dk-2x");
    expect(html).toContain("section-title");
    expect(markup(renderFavorites(props()))).not.toContain("section-title");
  });

  it("a missing snapshot turns the tap into taking the state over", () => {
    const p = props({ missingSnapshot: { a: true } });
    handlers(renderFavorites(p), "click")[0]();
    expect(p.onAcceptChange).toHaveBeenCalledWith("a");
    expect(p.onTileClick).not.toHaveBeenCalled();
    const q = props();
    handlers(renderFavorites(q), "click")[0]();
    expect(q.onTileClick).toHaveBeenCalledWith("a");
  });

  it("a closed hint is only a badge that names the drink and opens the text", () => {
    const p = props({ changed: { b: true } });
    const tpl = renderFavorites(p);
    const html = markup(tpl);
    expect(html).toContain("fav-badge");
    expect(html).not.toContain("fav-hint-btn");
    expect(html).toContain("Beta: Changed at the machine");
    // Clicks in order: tile a, tile b, badge b, 2x, sort.
    const clicks = handlers(tpl, "click");
    expect(clicks).toHaveLength(5);
    clicks[2]();
    expect(p.onToggleHint).toHaveBeenCalledWith("b");
    expect(p.onAcceptChange).not.toHaveBeenCalled();
    expect(p.onTileClick).not.toHaveBeenCalled();
  });

  it("only the tapped tile shows its text", () => {
    const html = markup(renderFavorites(props({ changed: { a: true, b: true }, openHintId: "b" })));
    expect(html.match(/fav-badge/g)).toHaveLength(2);
    expect(html.match(/fav-hint-btn/g)).toHaveLength(1);
  });

  it("a stale open hint on an unchanged favorite shows nothing", () => {
    const html = markup(renderFavorites(props({ openHintId: "b" })));
    expect(html).not.toContain("fav-badge");
    expect(html).not.toContain("fav-hint-btn");
  });

  it("a covered tile ignores click, hold and context menu while its hint works", () => {
    const p = props({ changed: { b: true }, openHintId: "b", onLongPressStart: vi.fn(), onDetails: vi.fn() });
    // Clicks in order: tile a, tile b, badge b, hint b, 2x, sort.
    const clicks = handlers(renderFavorites(p), "click");
    expect(clicks).toHaveLength(6);
    clicks[1]();
    handlers(renderFavorites(p), "pointerdown")[1]();
    handlers(renderFavorites(p), "contextmenu")[1]({ preventDefault: vi.fn() });
    expect(p.onTileClick).not.toHaveBeenCalled();
    expect(p.onLongPressStart).not.toHaveBeenCalled();
    expect(p.onDetails).not.toHaveBeenCalled();
    expect(p.onAcceptChange).not.toHaveBeenCalled();
    clicks[3]();
    expect(p.onAcceptChange).toHaveBeenCalledWith("b");
    expect(p.onTileClick).not.toHaveBeenCalled();
  });

  it("returns keyboard focus to the badge on Escape", () => {
    const p = props({ changed: { b: true }, openHintId: "b" });
    const badge = { focus: vi.fn() };
    const close = handlers(renderFavorites(p), "keydown")[0];
    const event = { preventDefault: vi.fn(), stopPropagation: vi.fn(),
      currentTarget: { querySelector: vi.fn(() => badge) } };
    close({ ...event, key: "Enter" });
    expect(p.onToggleHint).not.toHaveBeenCalled();
    close({ ...event, key: "Escape" });
    expect(badge.focus).toHaveBeenCalledOnce();
    expect(p.onToggleHint).toHaveBeenCalledWith("b");
    expect(p.onTileClick).not.toHaveBeenCalled();
  });

  it("a selected changed favorite offers to brew", () => {
    const html = markup(renderFavorites(props({ changed: { b: true }, selectedId: "b" })));
    expect(html).toContain("Brew Beta");
  });

  it("the hint is its own button beside the tile, never inside it", () => {
    const html = markup(renderFavorites(props({ changed: { b: true }, openHintId: "b" })));
    expect(html).toContain("fav-hint-btn");
    let depth = 0;
    for (const m of html.matchAll(/<button\b|<\/button>/g)) {
      depth += m[0] === "</button>" ? -1 : 1;
      expect(depth).toBeLessThanOrEqual(1);
    }
    expect(depth).toBe(0);
  });

  it("shows the hint texts", () => {
    const html = markup(renderFavorites(props({ missingSnapshot: { a: true }, changed: { b: true } })));
    expect(html).toContain("Save current state");
    expect(html).toContain("Changed at the machine");
  });

  it("an unavailable favorite does not brew; its hint removes it, before any other hint", () => {
    const gone = { ...fav("a"), available: false };
    const p = props({ favorites: [gone], changed: { a: true }, missingSnapshot: { a: true }, openHintId: "a" });
    const tpl = renderFavorites(p);
    const html = markup(tpl);
    expect(html).toContain("No longer available");
    expect(html).not.toContain("Changed at the machine");
    expect(html).not.toContain("Save current state");
    // Clicks in order: tile, badge, hint, 2x, sort.
    const clicks = handlers(tpl, "click");
    clicks[0]();
    expect(p.onTileClick).not.toHaveBeenCalled();
    expect(p.onAcceptChange).not.toHaveBeenCalled();
    clicks[2]();
    expect(p.onRemove).toHaveBeenCalledWith("a");
  });

  it("edit mode shows the badge but never the text", () => {
    const p = props({
      favorites: [{ ...fav("a"), available: false }], sorting: true, editLabel: (d) => d, openHintId: "a",
    });
    const html = markup(renderFavorites(p));
    expect(html).toContain("fav-badge");
    expect(html).not.toContain("fav-hint-btn");
  });

  it("favorites without the flag stay available", () => {
    expect(markup(renderFavorites(props()))).not.toContain("No longer available");
  });
});

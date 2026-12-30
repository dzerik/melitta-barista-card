import { describe, expect, it, vi } from "vitest";
import { nothing, type TemplateResult } from "lit";
import { dropIndexAt, moveFavorite, renderFavorites, renderFavoriteEditButton, type FavoritesSectionProps } from "../src/sections/favorites";
import { FavoritesController } from "../src/favorites-controller";
import { expandRepeat } from "./lit-repeat";
import type { Favorite, FavoritesPayload } from "../src/favorites";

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
    ...(s.trimEnd().endsWith(`@${event}=`) && typeof t.values[i] === "function"
      ? [t.values[i] as (...a: unknown[]) => void] : []),
    ...handlers(t.values[i], event),
  ]);
}
/** Values bound with `?name=${...}`, in document order. */
function boolAttrs(value: unknown, name: string): unknown[] {
  value = expandRepeat(value);
  if (Array.isArray(value)) return value.flatMap((v) => boolAttrs(v, name));
  const t = value as TemplateResult | undefined;
  if (!t?.strings) return [];
  return t.strings.flatMap((s, i) => [
    ...(s.trimEnd().endsWith(`?${name}=`) ? [t.values[i]] : []),
    ...boolAttrs(t.values[i], name),
  ]);
}
const flush = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };
const rect = (l: number, t: number, w = 100, h = 100) =>
  ({ left: l, top: t, right: l + w, bottom: t + h, width: w, height: h, x: l, y: t }) as DOMRect;

describe("moveFavorite", () => {
  it("moves an id to the target index", () => {
    expect(moveFavorite(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
    expect(moveFavorite(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
  });
  it("returns the list unchanged for equal or out-of-range indices", () => {
    const ids = ["a", "b", "c"];
    for (const [f, t] of [[1, 1], [-1, 1], [0, 3], [3, 0], [0, -1]]) {
      expect(moveFavorite(ids, f, t)).toEqual(ids);
    }
  });
  it("does not mutate its input", () => {
    const ids = ["a", "b"];
    moveFavorite(ids, 0, 1);
    expect(ids).toEqual(["a", "b"]);
  });
});

describe("dropIndexAt", () => {
  const rects = [rect(0, 0), rect(110, 0), rect(0, 110)];
  it("returns the tile under the point", () => {
    expect(dropIndexAt(rects, 50, 50)).toBe(0);
    expect(dropIndexAt(rects, 150, 20)).toBe(1);
    expect(dropIndexAt(rects, 10, 200)).toBe(2);
  });
  it("returns null outside all tiles (e.g. over the 2x tile, which is not in rects)", () => {
    expect(dropIndexAt(rects, 150, 150)).toBeNull();
    expect(dropIndexAt(rects, 500, 500)).toBeNull();
    expect(dropIndexAt([], 1, 1)).toBeNull();
  });
});

const fav = (id: string): Favorite =>
  ({ id, source: { kind: "recipe", recipe_type: 0 }, snapshot: { name: id, recipe_type: 0, c1: {}, c2: {} } });

function props(over: Partial<FavoritesSectionProps> = {}): FavoritesSectionProps {
  return {
    favorites: [fav("a"), fav("b"), fav("c")], labels: {}, captions: {}, changed: {}, missingSnapshot: {},
    selectedId: null, twoCups: false, sorting: true, withHeading: false,
    dragId: null, dropIndex: null,
    onTileClick: vi.fn(), onToggleTwoCups: vi.fn(), onAcceptChange: vi.fn(), onRemove: vi.fn(),
    onToggleSorting: vi.fn(), onEdit: vi.fn(), editLabel: (d: string) => `Edit ${d}`, onReorder: vi.fn(), onDragStart: vi.fn(), onDragOver: vi.fn(), onDragEnd: vi.fn(),
    renderIcon: () => nothing as unknown as TemplateResult, ...over,
  };
}

/** A fake tile element inside a grid with three favorite tiles at known rects. */
function fakeTile() {
  const tiles = [rect(0, 0), rect(110, 0), rect(220, 0)].map((r) => ({ getBoundingClientRect: () => r }));
  const grid = { querySelectorAll: vi.fn(() => tiles) };
  const el = { setPointerCapture: vi.fn(), releasePointerCapture: vi.fn(), closest: vi.fn(() => grid) };
  const ev = (x: number, y: number) => ({ pointerId: 7, clientX: x, clientY: y, currentTarget: el, preventDefault: vi.fn() });
  return { el, grid, ev };
}

describe("sort mode rendering", () => {
  it("a tap in sort mode neither brews, selects nor accepts a change", () => {
    const p = props({ changed: { a: true }, missingSnapshot: { b: true }, openHintId: "a", onToggleHint: vi.fn() });
    const clicks = handlers(renderFavorites(p), "click");
    const e = { stopPropagation: vi.fn() };
    clicks[0](e); clicks[2](e); clicks[4](e);
    expect(p.onTileClick).not.toHaveBeenCalled();
    expect(p.onAcceptChange).not.toHaveBeenCalled();
  });

  it("the 2x tile is inert in sort mode and carries no drag handlers", () => {
    const p = props();
    const clicks = handlers(renderFavorites(p), "click");
    clicks[clicks.length - 2]();
    expect(p.onToggleTwoCups).not.toHaveBeenCalled();
    // Three tiles and three pencils (which only stop propagation); the 2x tile has none.
    expect(handlers(renderFavorites(p), "pointerdown")).toHaveLength(6);
  });

  it("outside sort mode there are no drag handlers and taps work", () => {
    const p = props({ sorting: false });
    const tpl = renderFavorites(p);
    handlers(tpl, "pointerdown").forEach((down) => down({ pointerId: 1 }));
    expect(p.onDragStart).not.toHaveBeenCalled();
    expect(boolAttrs(tpl, "data-sorting")).toEqual([false]);
    handlers(tpl, "click")[0]();
    expect(p.onTileClick).toHaveBeenCalledWith("a");
  });

  it("the sort icon toggles the mode and the bar shows the hint while sorting", () => {
    const p = props({ sorting: false });
    const tpl = renderFavorites(p);
    const clicks = handlers(tpl, "click");
    clicks[clicks.length - 1]();
    expect(p.onToggleSorting).toHaveBeenCalledOnce();
    expect(markup(tpl)).toContain("Edit favorites");
    expect(markup(renderFavorites(props()))).toContain("Drag to reorder, pencil to rename");
    expect(boolAttrs(renderFavorites(props()), "data-sorting")).toEqual([true]);
  });

  it("marks the drop target and the dragged tile", () => {
    const tpl = renderFavorites(props({ dragId: "a", dropIndex: 2 }));
    expect(boolAttrs(tpl, "data-dragging")).toEqual([true, false, false]);
    expect(boolAttrs(tpl, "data-drop-target")).toEqual([false, false, true]);
  });
});

describe("drag with pointer events", () => {
  const down = (p: FavoritesSectionProps, i: number) => handlers(renderFavorites(p), "pointerdown")[i];
  const move = (p: FavoritesSectionProps, i: number) => handlers(renderFavorites(p), "pointermove")[i];
  const up = (p: FavoritesSectionProps, i: number) => handlers(renderFavorites(p), "pointerup")[i];
  const cancel = (p: FavoritesSectionProps, i: number) => handlers(renderFavorites(p), "pointercancel")[i];

  it("captures the pointer at the start and reports the dragged id", () => {
    const p = props(); const t = fakeTile();
    down(p, 0)(t.ev(50, 50));
    expect(t.el.setPointerCapture).toHaveBeenCalledWith(7);
    expect(p.onDragStart).toHaveBeenCalledWith("a");
  });

  it("starts a drag only for the primary pointer and the main button", () => {
    for (const extra of [{ isPrimary: false }, { pointerType: "mouse", button: 2 }, { pointerType: "mouse", button: 1 }]) {
      const p = props(); const t = fakeTile();
      const e = { ...t.ev(50, 50), ...extra };
      down(p, 0)(e);
      expect(p.onDragStart, JSON.stringify(extra)).not.toHaveBeenCalled();
      expect(t.el.setPointerCapture).not.toHaveBeenCalled();
      expect(e.preventDefault).not.toHaveBeenCalled();
    }
    for (const extra of [{ isPrimary: true, pointerType: "touch", button: 0 }, { isPrimary: true, pointerType: "mouse", button: 0 }]) {
      const p = props(); const t = fakeTile();
      down(p, 0)({ ...t.ev(50, 50), ...extra });
      expect(p.onDragStart, JSON.stringify(extra)).toHaveBeenCalledWith("a");
    }
  });

  it("a second finger neither moves nor drops the running drag", () => {
    const p = props({ dragId: "a" }); const t = fakeTile();
    move(p, 0)({ ...t.ev(250, 50), isPrimary: false });
    up(p, 0)({ ...t.ev(250, 50), isPrimary: false });
    cancel(p, 0)({ ...t.ev(250, 50), isPrimary: false });
    expect(p.onDragOver).not.toHaveBeenCalled();
    expect(p.onReorder).not.toHaveBeenCalled();
    expect(p.onDragEnd).not.toHaveBeenCalled();
  });

  it("moving resolves the target from the tile rects only", () => {
    const p = props({ dragId: "a" }); const t = fakeTile();
    move(p, 0)(t.ev(250, 50));
    expect(t.grid.querySelectorAll).toHaveBeenCalledWith(".fav-card");
    expect(p.onDragOver).toHaveBeenCalledWith(2);
    move(p, 0)(t.ev(250, 500));
    expect(p.onDragOver).toHaveBeenLastCalledWith(null);
  });

  it("moves are ignored when no drag is running", () => {
    const p = props(); const t = fakeTile();
    move(p, 0)(t.ev(250, 50));
    expect(p.onDragOver).not.toHaveBeenCalled();
  });

  it("dropping reorders the ids and ends the drag", () => {
    const p = props({ dragId: "a" }); const t = fakeTile();
    up(p, 0)(t.ev(250, 50));
    expect(p.onReorder).toHaveBeenCalledWith(["b", "c", "a"]);
    expect(p.onDragEnd).toHaveBeenCalledOnce();
  });

  it("dropping on itself or outside does not reorder but still ends the drag", () => {
    for (const x of [50, 500]) {
      const p = props({ dragId: "a" }); const t = fakeTile();
      up(p, 0)(t.ev(x, x === 50 ? 50 : 500));
      expect(p.onReorder).not.toHaveBeenCalled();
      expect(p.onDragEnd).toHaveBeenCalledOnce();
    }
  });

  it("pointercancel resets the drag without reordering", () => {
    const p = props({ dragId: "a" }); const t = fakeTile();
    cancel(p, 0)(t.ev(250, 50));
    expect(p.onReorder).not.toHaveBeenCalled();
    expect(p.onDragEnd).toHaveBeenCalledOnce();
  });
});

describe("FavoritesController in sort mode", () => {
  const payload = (ids: string[]): FavoritesPayload =>
    ({ favorites: ids.map(fav), revision: "rev-9", max: 8 });

  async function setup() {
    const callWS = vi.fn().mockResolvedValue({});
    const subscribeMessage = vi.fn().mockResolvedValue(vi.fn());
    const update = vi.fn();
    const c = new FavoritesController(update);
    c.connect({ callWS, connection: { subscribeMessage }, locale: { language: "en" } } as never, "e1", true);
    await flush();
    subscribeMessage.mock.calls[0][0](payload(["a", "b", "c"]));
    return { c, callWS, update, subscribeMessage, deliver: (ids: string[]) => subscribeMessage.mock.calls[0][0](payload(ids)) };
  }
  const reorderCalls = (callWS: ReturnType<typeof vi.fn>) =>
    callWS.mock.calls.map((x) => x[0]).filter((m) => String(m.type).endsWith("/reorder"));

  it("a tap in sort mode does not brew or select", async () => {
    const { c, callWS } = await setup();
    c.toggleSorting();
    c.tap("a", false); c.tap("a", false);
    expect(c.selectedId).toBeNull();
    expect(callWS).not.toHaveBeenCalled();
  });

  it("drop sends the new order with the current revision", async () => {
    const { c, callWS } = await setup();
    c.toggleSorting();
    c.dragStart("a"); c.reorder(["b", "c", "a"]); c.dragEnd();
    await flush();
    expect(reorderCalls(callWS)).toEqual([
      expect.objectContaining({ entry_id: "e1", favorite_ids: ["b", "c", "a"], revision: "rev-9" }),
    ]);
  });

  it("invalid_order shows a notice, stays in sort mode and leaves the list to the subscription", async () => {
    const { c, callWS, deliver } = await setup();
    c.toggleSorting();
    callWS.mockRejectedValueOnce({ code: "invalid_order" });
    c.dragStart("a"); c.reorder(["b", "c", "a"]); c.dragEnd();
    await flush();
    expect(c.notice).toBe("The favorites changed elsewhere. Please try again.");
    expect(c.sorting).toBe(true);
    expect(c.favorites.map((f) => f.id)).toEqual(["a", "b", "c"]);
    deliver(["c", "a", "b"]);
    expect(c.favorites.map((f) => f.id)).toEqual(["c", "a", "b"]);
    expect(c.sorting).toBe(true);
  });

  it("another user's change cancels the running drag instead of being overwritten", async () => {
    const { c, callWS, subscribeMessage } = await setup();
    const push = (ids: string[], revision: string) =>
      subscribeMessage.mock.calls[0][0]({ ...payload(ids), revision });
    push(["a", "b", "c"], "1");
    c.toggleSorting();
    c.dragStart("a"); c.dragOver(2);
    push(["a", "c", "b"], "2");
    expect(c.dragId).toBeNull();
    expect(c.sorting).toBe(true);
    expect(c.notice).toBe("The favorites changed elsewhere. Please try again.");
    c.reorder(["c", "a", "b"]); // the drop of the lost drag
    await flush();
    expect(reorderCalls(callWS)).toEqual([]);
    // The next drag works on the new list.
    c.dragStart("a"); c.reorder(["c", "b", "a"]);
    await flush();
    expect(reorderCalls(callWS)).toEqual([expect.objectContaining({ revision: "2" })]);
  });

  it("a refresh with the same revision (machine reconnected) keeps the drag", async () => {
    const { c, deliver } = await setup();
    c.toggleSorting(); c.dragStart("a");
    deliver(["a", "b", "c"]);
    expect(c.dragId).toBe("a");
    expect(c.notice).toBeNull();
  });

  it("switching to a profile tab ends edit mode, so its tiles can brew", async () => {
    const { c } = await setup();
    c.toggleSorting(); c.dragStart("a");
    c.leaveTab();
    expect([c.sorting, c.dragId]).toEqual([false, null]);
  });

  it("drag state follows start/over/end and is reset by dragEnd (also for pointercancel)", async () => {
    const { c } = await setup();
    c.toggleSorting();
    c.dragStart("a"); c.dragOver(2);
    expect([c.dragId, c.dropIndex]).toEqual(["a", 2]);
    c.dragEnd();
    expect([c.dragId, c.dropIndex]).toEqual([null, null]);
  });

  it("leaving sort mode or an empty list clears a running drag", async () => {
    const { c, deliver } = await setup();
    c.toggleSorting(); c.dragStart("a");
    c.toggleSorting();
    expect(c.dragId).toBeNull();
    c.toggleSorting(); c.dragStart("b");
    deliver([]);
    expect(c.sorting).toBe(false);
    expect(c.dragId).toBeNull();
  });

  it("passes drag state and handlers to the section", async () => {
    const { c } = await setup();
    c.toggleSorting(); c.dragStart("a"); c.dragOver(1);
    const p = c.sectionProps({ labels: {}, captions: {}, autoLabels: {}, autoCaptions: {}, changed: {}, missingSnapshot: {} },
      { twoCups: false, withHeading: false, onToggleTwoCups: vi.fn(), renderIcon: vi.fn() });
    expect([p.dragId, p.dropIndex, p.sorting]).toEqual(["a", 1, true]);
    p.onDragEnd();
    expect(c.dragId).toBeNull();
  });
});

describe("edit mode pencils", () => {
  it("every favorite tile except 2x gets a pencil; a tap opens the dialog and nothing else", () => {
    const p = props();
    const tpl = renderFavorites(p);
    expect(markup(tpl).match(/fav-edit-btn/g)).toHaveLength(3);
    const clicks = handlers(tpl, "click");
    const e = { stopPropagation: vi.fn() };
    clicks[1](e); clicks[3](e);
    expect(p.onEdit).toHaveBeenNthCalledWith(1, "a");
    expect(p.onEdit).toHaveBeenNthCalledWith(2, "b");
    expect(p.onTileClick).not.toHaveBeenCalled();
    expect(p.onToggleTwoCups).not.toHaveBeenCalled();
  });
  it("the pencil stops pointer events so it never starts a drag", () => {
    const tpl = renderFavoriteEditButton({ label: "Edit", onEdit: vi.fn() });
    for (const name of ["pointerdown", "pointerup"]) {
      const e = { stopPropagation: vi.fn() };
      handlers(tpl, name)[0](e);
      expect(e.stopPropagation, name).toHaveBeenCalled();
    }
  });
  it("without edit mode there is no pencil", () => {
    expect(markup(renderFavorites(props({ sorting: false })))).not.toContain("fav-edit-btn");
  });
  it("shows the caption line before the name, none when null", () => {
    const html = markup(renderFavorites(props({
      sorting: false, labels: { a: "Espresso", b: "Latte" }, captions: { a: "Julia", b: null },
    })));
    expect(html.indexOf("Julia")).toBeGreaterThan(-1);
    expect(html.indexOf("Julia")).toBeLessThan(html.indexOf("Espresso"));
    expect(html.match(/fav-caption/g)).toHaveLength(1);
  });
});

describe("FavoritesController edit dialog", () => {
  const withNames = (): FavoritesPayload => ({
    favorites: [{ ...fav("a"), name: "Eigen", caption: "" }, fav("b")], revision: "r", max: 8,
  });
  async function setup() {
    const callWS = vi.fn().mockResolvedValue({});
    const subscribeMessage = vi.fn().mockResolvedValue(vi.fn());
    const c = new FavoritesController(vi.fn());
    c.connect({ callWS, connection: { subscribeMessage }, locale: { language: "en" } } as never, "e1", true);
    await flush();
    subscribeMessage.mock.calls[0][0](withNames());
    const labelCalls = () => callWS.mock.calls.map((x) => x[0]).filter((m) => String(m.type).endsWith("/label"));
    return { c, callWS, labelCalls };
  }

  it("opens with the stored values; a hidden caption shows as hidden", async () => {
    const { c } = await setup();
    c.openEdit("a");
    expect(c.editDraft).toEqual({ id: "a", name: "Eigen", caption: "", hidden: true, revision: "r" });
    c.openEdit("b");
    expect(c.editDraft).toEqual({ id: "b", name: "", caption: "", hidden: false, revision: "r" });
  });
  it("save maps empty to null and hidden to the empty string", async () => {
    const { c, labelCalls } = await setup();
    c.openEdit("b");
    c.setDraft({ name: "  ", caption: "Ben" });
    c.saveEdit(); await flush();
    expect(labelCalls()).toEqual([{ type: "melitta_barista/favorites/label", entry_id: "e1", favorite_id: "b", name: null, caption: "Ben", revision: "r" }]);
    expect(c.editDraft).toBeNull();
    c.openEdit("a");
    c.saveEdit(); await flush();
    expect(labelCalls()[1]).toMatchObject({ favorite_id: "a", name: "Eigen", caption: "", revision: "r" });
    c.openEdit("b");
    c.saveEdit(); await flush();
    expect(labelCalls()[2]).toMatchObject({ name: null, caption: null });
  });
  it("cancel calls nothing", async () => {
    const { c, callWS } = await setup();
    callWS.mockClear();
    c.openEdit("b"); c.closeEdit();
    expect(c.editDraft).toBeNull();
    expect(callWS).not.toHaveBeenCalled();
  });
  it("an error shows the notice", async () => {
    const { c, callWS } = await setup();
    callWS.mockRejectedValueOnce({ code: "invalid_label" });
    c.openEdit("b"); c.setDraft({ name: "x" });
    c.saveEdit(); await flush();
    expect(c.notice).toContain("40");
  });
  it("leaving edit mode or losing the favorite closes the dialog", async () => {
    const { c } = await setup();
    c.toggleSorting(); c.openEdit("b");
    c.toggleSorting();
    expect(c.editDraft).toBeNull();
  });
});

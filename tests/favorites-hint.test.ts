import { describe, expect, it, vi } from "vitest";
import { FavoritesController } from "../src/favorites-controller";

function controller() {
  const update = vi.fn();
  const c = new FavoritesController(update);
  c.payload = { revision: "1", favorites: ["a", "b"].map((id) => ({
    id, source: { kind: "recipe", recipe_type: 0 }, snapshot: { name: id, recipe_type: 0, c1: {}, c2: {} },
  })) } as unknown as FavoritesController["payload"];
  return { c, update };
}

describe("open hint of a favorite tile", () => {
  it("opens, switches to another tile and closes on a second tap", () => {
    const { c, update } = controller();
    expect(c.openHintId).toBeNull();
    c.toggleHint("a");
    expect(c.openHintId).toBe("a");
    expect(update).toHaveBeenCalled();
    c.toggleHint("b");
    expect(c.openHintId).toBe("b");
    c.toggleHint("b");
    expect(c.openHintId).toBeNull();
  });

  it("opening the badge disarms a selected drink, including stale tap handlers", () => {
    const { c } = controller();
    c.select("a");
    c.toggleHint("a");
    expect(c.selectedId).toBeNull();
    c.tap("a", false);
    expect(c.selectedId).toBeNull();
    expect(c.openHintId).toBe("a");
    c.toggleHint("a");
    c.tap("a", false);
    expect(c.selectedId).toBe("a");
  });

  it("never opens a hint during sorting", () => {
    const { c } = controller();
    c.toggleSorting();
    c.toggleHint("b");
    expect(c.openHintId).toBeNull();
  });

  it.each([
    ["applying the change", (c: FavoritesController) => c.accept("a")],
    ["removing the favorite", (c: FavoritesController) => c.remove("a")],
    ["selecting a favorite", (c: FavoritesController) => c.select("b")],
    ["selecting another drink", (c: FavoritesController) => c.clearSelection()],
    ["leaving the tab", (c: FavoritesController) => c.leaveTab()],
    ["edit mode", (c: FavoritesController) => c.toggleSorting()],
    ["disconnecting", (c: FavoritesController) => c.disconnect()],
  ])("closes when %s", (_name, act) => {
    const { c } = controller();
    c.toggleHint("a");
    act(c);
    expect(c.openHintId).toBeNull();
  });
});

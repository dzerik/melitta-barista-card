import { afterEach, describe, expect, it, vi } from "vitest";
import type { TemplateResult } from "lit";
import type { Favorite } from "../src/favorites";

vi.hoisted(() => Object.assign(globalThis, { window: { customCards: [] } }));
import { MelittaBaristaCard } from "../src/melitta-barista-card";
import { FavoritesController } from "../src/favorites-controller";
import { MbcSommelier } from "../src/sommelier";
import { renderRecipes } from "../src/sections/recipes";

type Any = any; // private API under test

const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
const fav = (id: string): Favorite =>
  ({ id, source: { kind: "directkey", profile: 1, category: "espresso" }, snapshot: null });

async function controller(callWS = vi.fn().mockResolvedValue({})) {
  const subscribeMessage = vi.fn().mockResolvedValue(vi.fn());
  const c = new FavoritesController(() => {});
  c.connect({ callWS, connection: { subscribeMessage }, locale: { language: "en" } } as never, "e1", true);
  await flush();
  subscribeMessage.mock.calls[0][0]({ favorites: [fav("a"), fav("b")], revision: "1", max: 8 });
  return { c, callWS };
}

afterEach(() => { vi.restoreAllMocks(); });

describe("one brew per intent", () => {
  it("ignores further taps while the brew request is running", async () => {
    let done!: () => void;
    const { c, callWS } = await controller(vi.fn(() => new Promise<void>((r) => { done = r; })) as Any);
    c.tap("a", false); c.tap("a", false); c.tap("a", false);
    c.tap("b", false); c.tap("b", false);
    expect(callWS).toHaveBeenCalledOnce();
    done();
    await flush();
    c.tap("b", false); // still selected: the next deliberate press brews
    expect(callWS).toHaveBeenCalledTimes(2);
  });

  it("two deliberate presses brew, and a failed brew can be repeated", async () => {
    const { c, callWS } = await controller(vi.fn().mockRejectedValue({ code: "brew_failed" }));
    c.tap("a", false);
    expect(callWS).not.toHaveBeenCalled();
    c.tap("a", false);
    await flush();
    expect(c.notice).not.toBeNull();
    c.tap("a", false);
    expect(callWS).toHaveBeenCalledTimes(2);
  });

  it("swallows the repeats of a held Enter key on any button of the card", () => {
    const card = new MelittaBaristaCard() as Any;
    const press = (repeat: boolean, key: string, inButton: boolean) => {
      const e = {
        repeat, key, preventDefault: vi.fn(),
        composedPath: () => [{ closest: () => (inButton ? {} : null) }],
      };
      card._captureKeyRepeat(e);
      return e.preventDefault.mock.calls.length;
    };
    expect(press(true, "Enter", true)).toBe(1);
    expect(press(false, "Enter", true)).toBe(0);
    expect(press(true, "Enter", false)).toBe(0); // text field
    expect(press(true, "ArrowDown", true)).toBe(0);
  });
});

describe("edit mode never brews", () => {
  function card(sorting: boolean) {
    const k = new MelittaBaristaCard() as Any;
    k.setConfig({ type: "custom:melitta-barista-card", entity_prefix: "machine" });
    const callService = vi.fn().mockResolvedValue({});
    k.hass = { callService, callWS: vi.fn(), locale: { language: "en" }, states: {
      "sensor.machine_state": { state: "Ready", attributes: {} },
    } };
    k._fav.sorting = sorting;
    return { k, callService };
  }

  it.each([
    ["recipe", (k: Any) => k._brew()],
    ["DirectKey", (k: Any) => { k._selectedDk = "espresso"; k._handleDkClick("espresso"); }],
    ["freestyle", (k: Any) => k._brewFreestyle()],
  ])("%s", (_name, brew) => {
    const open = card(false);
    brew(open.k);
    expect(open.callService).toHaveBeenCalled(); // the path does brew otherwise
    const locked = card(true);
    brew(locked.k);
    expect(locked.callService).not.toHaveBeenCalled();
  });

  it.each([false, true])("sommelier, inert=%s", async (inert) => {
    const som = new MbcSommelier() as Any;
    const callWS = vi.fn().mockResolvedValue({});
    som.hass = { callWS };
    Object.defineProperty(som, "inert", { value: inert });
    som._wizard = { name: "x", target: {}, plan: [{ kind: "brew", phaseIndex: 0 }], index: 0, brewing: false };
    await som._brewRecipe({ id: "r", name: "x", steps: null });
    await som._brewFavorite({ id: "f", name: "x", steps: null });
    await som._wizardBrew();
    expect(callWS).toHaveBeenCalledTimes(inert ? 0 : 3);
  });

  it("locked recipe tiles are disabled", () => {
    const tile = (locked?: boolean) => {
      const t = renderRecipes({
        options: ["Espresso"], selected: "Espresso", hasDk: false, dkActive: false,
        onSelect: vi.fn(), onBrew: vi.fn(), locked,
      });
      const button = (t.values.flat() as TemplateResult[]).find((v) => v?.strings?.[0].includes("recipe-card"))!;
      return button.values[button.strings.findIndex((s) => s.includes("?disabled="))];
    };
    expect(tile()).toBe(false);
    expect(tile(true)).toBe(true);
  });
});

it("shares the sommelier request guard between quick drinks and saved drinks", async () => {
  const som = new MbcSommelier() as Any;
  let finish!: () => void;
  const callWS = vi.fn().mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve; }));
  som.hass = { callWS };
  const brewing = som._brewRecipe({ id: "r", name: "x", steps: null });
  await som._brewFavorite({ id: "f", name: "y", steps: null });
  expect(callWS).toHaveBeenCalledOnce();
  finish();
  await brewing;
  await som._brewFavorite({ id: "f", name: "y", steps: null });
  expect(callWS).toHaveBeenCalledTimes(2);
});

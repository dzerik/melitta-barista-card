import { favoritesView, liveFor } from "../src/favorites-controller";
import { afterEach, describe, it, expect, vi } from "vitest";
import {
  supportsFavorites, sourceKey, findFavorite, recipeSourceForName,
  isChangedAtMachine, favoriteLabel, favoriteCaption, recipeCatalogName, MAX_FAVORITES, type Favorite,
} from "../src/favorites";
import { subscribeFavorites } from "../src/api";
import type { UiContract } from "../src/contract";
import { parseDirectKeyData } from "../src/directkey";
import { resetServerStrings, setServerStrings } from "../src/server-i18n";

const mk = (ids: Array<[number, string]>) =>
  ({ recipes: ids.map(([recipe_id, name]) => ({ recipe_id, name })), capabilities: {} }) as unknown as UiContract;

const FULL: Array<[number, string]> = [
  [200, "Espresso"], [201, "Ristretto"], [202, "Lungo"], [203, "Espresso Doppio"],
  [204, "Ristretto Doppio"], [205, "Café Crème"], [206, "Café Crème Doppio"],
  [207, "Americano"], [208, "Americano Extra"], [209, "Long Black"],
  [210, "Red Eye"], [211, "Black Eye"], [212, "Dead Eye"], [213, "Cappuccino"],
  [214, "Espresso Macchiato"], [215, "Latte Macchiato"], [216, "Café au Lait"],
];
const contractTs = mk(FULL);
// Barista T: no 210-212, so "Café au Lait" sits at list position 13.
const T: Array<[number, string]> = FULL.filter(([id]) => id < 210 || id > 212);
while (T.length < 21) T.push([300 + T.length, `Extra ${T.length}`]);
const contractT = mk(T);

describe("recipeSourceForName", () => {
  it("maps via recipe_id, not list position", () => {
    expect(recipeSourceForName("Café au Lait", contractTs)).toEqual({ kind: "recipe", recipe_type: 16 });
    expect(contractT.recipes.findIndex((r) => r.name === "Café au Lait")).toBe(13);
    expect(contractT.recipes).toHaveLength(21);
    expect(recipeSourceForName("Café au Lait", contractT)).toEqual({ kind: "recipe", recipe_type: 16 });
    expect(recipeSourceForName("Cappuccino", contractT)).toEqual({ kind: "recipe", recipe_type: 13 });
  });
  it("returns null for unknown name or no contract", () => {
    expect(recipeSourceForName("Nope", contractTs)).toBeNull();
    expect(recipeSourceForName("Espresso", null)).toBeNull();
  });
});

const fav = (over: Partial<Favorite> = {}): Favorite => ({
  id: "f1",
  source: { kind: "recipe", recipe_type: 1 },
  snapshot: {
    name: "Snap", recipe_type: 1,
    c1: { process: "coffee", intensity: "medium", aroma: "standard", temperature: "normal", shots: "one", portion_ml: 165 },
    c2: {},
  },
  ...over,
});
const cur = (portion = 165, type = 1): Record<string, unknown> => ({
  recipe_type: type, c1_process: "coffee", c1_intensity: "medium", c1_aroma: "standard",
  c1_temperature: "normal", c1_shots: "one", c1_portion_ml: portion,
});

describe("isChangedAtMachine", () => {
  it("detects portion change", () => expect(isChangedAtMachine(fav(), cur(155))).toBe(true));
  it("detects recipe_type change", () => expect(isChangedAtMachine(fav(), cur(165, 2))).toBe(true));
  const two = (c2Portion: number) => fav({ snapshot: { ...fav().snapshot!, c2: { process: "milk", portion_ml: 100 } } });
  const curTwo = (portion: number) => ({ ...cur(), c2_process: "milk", c2_portion_ml: portion });
  it("detects change only in c2", () => expect(isChangedAtMachine(two(100), curTwo(80))).toBe(true));
  it("false when c1 and c2 equal", () => expect(isChangedAtMachine(two(100), curTwo(100))).toBe(false));
  it("empty snapshot c2 never counts as changed", () => {
    expect(isChangedAtMachine(fav(), curTwo(100))).toBe(false);
    expect(isChangedAtMachine(fav({ snapshot: { ...fav().snapshot!, c2: null as never } }), curTwo(100))).toBe(false);
  });
  it("false when equal", () => expect(isChangedAtMachine(fav(), cur())).toBe(false));
  it("false without snapshot or current", () => {
    expect(isChangedAtMachine(fav({ snapshot: null }), cur(155))).toBe(false);
    expect(isChangedAtMachine(fav(), undefined)).toBe(false);
  });
});

describe("favoriteLabel", () => {
  const names = { 2: "Anna" };
  const loc = (c: string) => `L:${c}`;
  it("prefers current name", () => expect(favoriteLabel(fav(), { name: "Live" }, names, loc)).toBe("Live"));
  it("falls back to snapshot", () => expect(favoriteLabel(fav(), undefined, names, loc)).toBe("Snap"));
  it("directkey without snapshot", () =>
    expect(favoriteLabel({ id: "x", source: { kind: "directkey", profile: 2, category: "espresso" }, snapshot: null },
      undefined, names, loc)).toBe("Anna · L:espresso"));
  it("directkey with live slot uses the DirectKey tile label, not the raw name", () => {
    const dk: Favorite = {
      id: "m", source: { kind: "directkey", profile: 0, category: "milk_froth" },
      snapshot: { name: "Milk Froth", recipe_type: 22, c1: {}, c2: {} },
    };
    const live = { configured_recipe: { type: 22, name: "Milk Froth", name_key: "milk_froth" } };
    const tile = (c: string, l?: Record<string, unknown>) => (l ? `Tile:${c}` : `L:${c}`);
    expect(favoriteLabel(dk, live, names, tile)).toBe("Tile:milk_froth");
  });
  it("directkey without live slot keeps the snapshot name", () => {
    const dk: Favorite = {
      id: "c", source: { kind: "directkey", profile: 1, category: "cappuccino" },
      snapshot: { name: "Café au Lait", recipe_type: 16, c1: {}, c2: {} },
    };
    expect(favoriteLabel(dk, undefined, names, loc)).toBe("Café au Lait");
  });
  it("recipe without snapshot uses contract name", () =>
    expect(favoriteLabel({ id: "x", source: { kind: "recipe", recipe_type: 13 }, snapshot: null },
      undefined, names, loc, contractTs)).toBe("Cappuccino"));
});

describe("misc", () => {
  it("supportsFavorites", () => {
    expect(supportsFavorites(contractTs)).toBe(false);
    expect(supportsFavorites(null)).toBe(false);
    expect(supportsFavorites({ capabilities: { supports_favorites: true } } as unknown as UiContract)).toBe(true);
  });
  it("sourceKey / findFavorite / MAX", () => {
    expect(sourceKey({ kind: "directkey", profile: 1, category: "milk" })).toBe("dk:1:milk");
    expect(sourceKey({ kind: "recipe", recipe_type: 5 })).toBe("r:5");
    expect(findFavorite([fav()], { kind: "recipe", recipe_type: 1 })?.id).toBe("f1");
    expect(MAX_FAVORITES).toBe(8);
  });
});

describe("subscribeFavorites", () => {
  it("subscribes with entry_id", async () => {
    const unsub = vi.fn();
    const subscribeMessage = vi.fn().mockResolvedValue(unsub);
    const cb = vi.fn();
    const off = await subscribeFavorites({ connection: { subscribeMessage } } as never, "e1", cb);
    expect(subscribeMessage.mock.calls[0][1]).toEqual({ type: "melitta_barista/favorites/subscribe", entry_id: "e1" });
    subscribeMessage.mock.calls[0][0]({ favorites: [], revision: "r", max: 8 });
    expect(cb).toHaveBeenCalledWith({ favorites: [], revision: "r", max: 8 });
    off();
    expect(unsub).toHaveBeenCalled();
  });
  it("does not throw without connection", async () => {
    const off = await subscribeFavorites({} as never, "e1", vi.fn());
    expect(() => off()).not.toThrow();
  });
});

describe("isChangedAtMachine with real data shapes", () => {
  const espresso: Favorite = {
    id: "e", source: { kind: "recipe", recipe_type: 0 },
    snapshot: {
      name: "Espresso", recipe_type: 0,
      c1: { process: "coffee", intensity: "medium", aroma: "standard", temperature: "normal", shots: "one", portion_ml: 40 },
      c2: { process: "none", intensity: "medium", aroma: "standard", temperature: "normal", shots: "none", portion_ml: 0 },
    },
  };
  const live = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
    c1_process: "coffee", c1_intensity: "medium", c1_aroma: "standard", c1_temperature: "normal",
    c1_shots: 1, c1_portion_ml: 40,
    c2_process: "none", c2_intensity: "medium", c2_aroma: "standard", c2_temperature: "normal",
    c2_shots: 0, c2_portion_ml: 0,
    configured_recipe: { type: 0, name: "Espresso", name_key: "k" },
    ...over,
  });
  it("equal -> false", () => expect(isChangedAtMachine(espresso, live())).toBe(false));
  it("portion 40 -> 35 -> true", () => expect(isChangedAtMachine(espresso, live({ c1_portion_ml: 35 }))).toBe(true));
  it("other configured type -> true", () =>
    expect(isChangedAtMachine(espresso, live({ configured_recipe: { type: 3, name: "X", name_key: "k" } }))).toBe(true));
  it("no configured_recipe, otherwise equal -> false", () =>
    expect(isChangedAtMachine(espresso, live({ configured_recipe: undefined }))).toBe(false));
  it("c2 shots 0 -> 1 with milk -> true", () =>
    expect(isChangedAtMachine(espresso, live({ c2_process: "milk", c2_shots: 1 }))).toBe(true));
  it("favoriteLabel uses configured_recipe name", () =>
    expect(favoriteLabel(fav(), live({ configured_recipe: { type: 0, name: "Live Name", name_key: "k" } }), {}, (c) => c)).toBe("Live Name"));
});

describe("custom name and caption", () => {
  const names = { 2: "Anna" };
  const loc = (c: string) => `L:${c}`;
  const dk = (extra: Partial<Favorite> = {}): Favorite =>
    ({ id: "x", source: { kind: "directkey", profile: 2, category: "espresso" }, snapshot: { name: "Snap", recipe_type: 0, c1: {}, c2: {} }, ...extra });
  const rec = (extra: Partial<Favorite> = {}): Favorite =>
    ({ id: "r", source: { kind: "recipe", recipe_type: 13 }, snapshot: null, ...extra });

  it("an own name beats everything, even the tile label", () => {
    const live = { configured_recipe: { type: 0, name: "Espresso" } };
    expect(favoriteLabel(dk({ name: "Mein Kaffee" }), live, names, loc)).toBe("Mein Kaffee");
    expect(favoriteLabel(dk({ name: "Mein Kaffee" }), { name: "Live" }, names, loc)).toBe("Mein Kaffee");
    expect(favoriteLabel(rec({ name: "Eigen" }), undefined, names, loc, contractTs)).toBe("Eigen");
  });
  it("an empty own name is ignored", () =>
    expect(favoriteLabel(dk({ name: "" }), undefined, names, loc)).toBe("Snap"));

  it("favoriteCaption: empty caption hides the line", () =>
    expect(favoriteCaption(dk({ caption: "" }), names)).toBeNull());
  it("favoriteCaption: an own caption wins", () =>
    expect(favoriteCaption(dk({ caption: "Julia" }), names)).toBe("Julia"));
  it("favoriteCaption: a DirectKey favorite falls back to the current profile name", () => {
    expect(favoriteCaption(dk(), names)).toBe("Anna");
    expect(favoriteCaption(dk(), {})).toBeNull();
  });
  it("favoriteCaption: a recipe favorite has no automatic line", () => {
    expect(favoriteCaption(rec(), names)).toBeNull();
    expect(favoriteCaption(rec({ caption: "Gast" }), names)).toBe("Gast");
  });
});

describe("favoritesView captions", () => {
  it("returns captions and the automatic values next to the final ones", () => {
    const a: Favorite = { id: "a", source: { kind: "directkey", profile: 1, category: "espresso" },
      snapshot: { name: "Snap", recipe_type: 0, c1: {}, c2: {} } };
    const b: Favorite = { ...a, id: "b", name: "Mein", caption: "" };
    const c: Favorite = { ...a, id: "c", caption: "Julia" };
    const v = favoritesView([a, b, c], {
      contract: null, dk: null, profileNames: { 1: "Anna" }, directKeyLabel: (x) => x,
    });
    expect(v.captions).toEqual({ a: "Anna", b: null, c: "Julia" });
    expect(v.labels).toEqual({ a: "Snap", b: "Mein", c: "Snap" });
    expect(v.autoLabels.b).toBe("Snap");
    expect(v.autoCaptions.b).toBe("Anna");
  });
});

describe("names and hints after a review on a Barista TS", () => {
  const contract = { recipes: [
    { recipe_id: 200, name: "Espresso", name_key: "espresso" },
    { recipe_id: 202, name: "Lungo", name_key: "lungo" },
    { recipe_id: 222, name: "Milk Froth", name_key: "milk_froth" },
  ] } as unknown as UiContract;
  const tile = (c: string, live?: Record<string, unknown>) =>
    (live?.configured_recipe as { name: string } | undefined)?.name ?? `Tile:${c}`;
  const comp = (over = {}) => ({
    process: "coffee", intensity: "medium", aroma: "standard", temperature: "normal", shots: "one", portion_ml: 40, ...over,
  });
  const liveOf = (over: Record<string, unknown> = {}) => ({
    c1_process: "coffee", c1_intensity: "medium", c1_aroma: "standard", c1_temperature: "normal", c1_shots: 1, c1_portion_ml: 40, ...over,
  });
  const dk = (c1 = comp(), extra: Partial<Favorite> = {}): Favorite => ({
    id: "d", source: { kind: "directkey", profile: 1, category: "espresso" },
    snapshot: { name: "Lungo", recipe_type: 2, c1, c2: {} }, ...extra,
  });
  const recipe = (type: number, c1 = comp()): Favorite => ({
    id: "r", source: { kind: "recipe", recipe_type: type },
    snapshot: { name: "Snap", recipe_type: type, c1, c2: {} },
  });
  afterEach(() => resetServerStrings());

  it("a slot without a known drink shows its category, not the previous drink", () => {
    expect(favoriteLabel(dk(), liveOf(), {}, tile, contract)).toBe("Tile:espresso");
    expect(favoriteLabel(dk(comp(), { name: "Mine" }), liveOf(), {}, tile, contract)).toBe("Mine");
  });

  it("factory names are translated, and the icon keeps the catalog name", () => {
    setServerStrings({ "recipes.name.milk_froth": "Milchschaum", "recipes.name.lungo": "Verlängerter" });
    expect(favoriteLabel(recipe(22), { name: "Milk Froth" }, {}, tile, contract)).toBe("Milchschaum");
    expect(favoriteLabel(dk(), undefined, {}, tile, contract)).toBe("Verlängerter");
    expect(recipeCatalogName(recipe(22), contract)).toBe("Milk Froth");
    expect(recipeCatalogName(dk(), contract)).toBeUndefined();
  });

  it("a hopper-only change counts for DirectKey and base recipes", () => {
    const one = comp({ blend: "hopper_1" });
    expect(isChangedAtMachine(dk(one), liveOf({ c1_blend: "hopper_1" }))).toBe(false);
    expect(isChangedAtMachine(dk(one), liveOf({ c1_blend: "hopper_2" }))).toBe(true);
    expect(isChangedAtMachine(dk(one), liveOf({ c1_blend: null }))).toBe(true);
    expect(isChangedAtMachine(dk(comp()), liveOf({ c1_blend: null }))).toBe(false);
    expect(isChangedAtMachine(recipe(0, one), liveOf({ c1_blend: "hopper_2" }))).toBe(true);
    expect(isChangedAtMachine(recipe(0, one), liveOf())).toBe(true); // omitted = default hopper
  });

  it("without the attribute, or for milk, the hopper is not compared", () => {
    expect(isChangedAtMachine(dk(comp({ blend: "hopper_1" })), liveOf())).toBe(false);
    const milk = comp({ process: "milk", blend: "hopper_1" });
    expect(isChangedAtMachine(dk(milk), liveOf({ c1_process: "milk", c1_blend: "hopper_2" }))).toBe(false);
  });

  it("reads directkey_blends beside the frozen recipes", () => {
    const parse = (blends: unknown) => parseDirectKeyData({
      active_profile: 1, directkey_recipes: { 1: { Espresso: liveOf() } }, directkey_blends: blends,
    })!.profiles[1].espresso;
    expect(parse({ 1: { espresso: { c1: "hopper_2", c2: null } } })).toMatchObject({ c1_blend: "hopper_2", c2_blend: null });
    for (const bad of [undefined, null, { 1: { espresso: { c1: 5 } } }]) {
      expect("c1_blend" in parse(bad)).toBe(false);
    }
  });
});

it("uses the factory slot for stars and live comparisons even if the option label changed", () => {
  const renamed = { recipe_id: 200, c1_portion_ml: 120 };
  const recipes = { Espresso: { recipe_id: 213 }, Corto: renamed };
  const source = { kind: "recipe" as const, recipe_type: 0 };
  expect(recipeSourceForName("Corto", contractTs, recipes)).toEqual(source);
  expect(liveFor(fav({ source }), null, recipes, contractTs)).toBe(renamed);
  expect(liveFor(fav({ source }), null, { Espresso: recipes.Espresso }, contractTs)).toBeUndefined();
});

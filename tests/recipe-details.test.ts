import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TemplateResult } from "lit";
import { expandRepeat } from "./lit-repeat";

vi.hoisted(() => Object.assign(globalThis, { window: { customCards: [] } }));
import { MelittaBaristaCard } from "../src/melitta-barista-card";
import { fromRecipeFields } from "../src/recipe";
import { renderComponentForm } from "../src/sections/controls";
import { renderRecipeDetails } from "../src/sections/recipe-details";
import { resolveParameters } from "../src/contract-wiring";
import { cardStyles } from "../src/styles";

type Card = any; // private card API under test

function templates(value: unknown): TemplateResult[] {
  value = expandRepeat(value);
  if (Array.isArray(value)) return value.flatMap(templates);
  const t = value as TemplateResult | undefined;
  return t?.strings ? [t, ...t.values.flatMap(templates)] : [];
}
function text(value: unknown): string {
  value = expandRepeat(value);
  if (Array.isArray(value)) return value.map(text).join("");
  const t = value as TemplateResult | undefined;
  if (t?.strings) return t.strings.map((s, i) => s + text(t.values[i])).join("");
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}
/** Handler bound to `event` on the first element with this class in the tree. */
function handler(tree: unknown, cls: string, event: string, contains = ""): (e?: unknown) => void {
  for (const t of templates(tree)) {
    if (contains && !text(t).includes(contains)) continue;
    let inside = false;
    for (let i = 0; i < t.strings.length; i++) {
      const s = t.strings[i];
      if (new RegExp(`class="[^"]*\\b${cls}(?![\\w-])`).test(s)) inside = true;
      if (inside && s.endsWith(`@${event}=`)) return t.values[i] as never;
      if (inside && s.lastIndexOf(">") > s.lastIndexOf(`${cls}`) && s.includes("</")) inside = false;
    }
  }
  throw new Error(`no @${event} on .${cls} ${contains}`);
}

const DEAD_EYE = {
  recipe_id: 212,
  c1_process: "coffee", c1_intensity: "strong", c1_aroma: "standard", c1_temperature: "normal",
  c1_shots: "one", c1_portion_ml: 110, c1_blend: "hopper_2",
  c2_process: "coffee", c2_intensity: "strong", c2_aroma: "intense", c2_temperature: "high",
  c2_shots: "three", c2_portion_ml: 90, c2_blend: "hopper_1",
};
const SLOT = {
  category: 1, c1_process: "coffee", c1_intensity: "mild", c1_aroma: "standard",
  c1_temperature: "normal", c1_shots: 2, c1_portion_ml: 80,
  c2_process: "milk", c2_intensity: "medium", c2_aroma: "standard",
  c2_temperature: "normal", c2_shots: 0, c2_portion_ml: 60,
};

const DUAL = {
  capabilities: { supports_freestyle: true, hopper_count: 2 },
  vocabularies: { freestyle: { blend: ["hopper_1", "hopper_2"] } },
  recipes: [],
};

function setup(state = "Ready") {
  const callService = vi.fn().mockResolvedValue({});
  const card = new MelittaBaristaCard() as Card;
  card.setConfig({ type: "custom:melitta-barista-card", entity_prefix: "machine" });
  const report = (entryId = "A") => {
    const old = card.hass;
    card.hass = {
      locale: { language: "en" }, callService, callWS: vi.fn().mockResolvedValue({}),
      states: {
        "sensor.machine_connection": { state: "Connected", attributes: { entry_id: entryId } },
        "sensor.machine_state": { state, attributes: {} },
        "select.machine_recipe": { state: "Dead Eye", attributes: {
          options: ["Dead Eye", "Lungo"], recipes: { "Dead Eye": DEAD_EYE } } },
        "select.machine_profile": { state: "Anna", attributes: {
          options: ["My Coffee", "Anna"], active_profile: 1,
          directkey_recipes: { 1: { "Café Crème": SLOT } } } },
      },
    };
    card.willUpdate(new Map([["hass", old]]));
  };
  report();
  const services = () => callService.mock.calls.map((c) => c[1]);
  return { card, report, callService, services };
}
const hold = (tree: unknown, cls: string, contains = "") => {
  handler(tree, cls, "pointerdown", contains)({});
  vi.advanceTimersByTime(600);
  handler(tree, cls, "pointerup", contains)({});
};

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe("reading a composition", () => {
  it("accepts shots as words (recipes) and as numbers (DirectKey) and keeps the hopper", () => {
    expect(fromRecipeFields(DEAD_EYE)).toMatchObject({
      c1: { shots: "one", portion_ml: 110, blend: "hopper_2" }, c2: { shots: "three", blend: "hopper_1" },
    });
    expect(fromRecipeFields(SLOT as never).c1).toMatchObject({ shots: "two" });
    expect(fromRecipeFields(SLOT as never).c1).not.toHaveProperty("blend");
  });
});

describe("recipe details view", () => {
  const view = (raw: Record<string, unknown>, over = {}) => text(renderRecipeDetails({
    label: "Dead Eye", recipe: fromRecipeFields(raw), vocab: resolveParameters(null),
    icon: "", onClose: vi.fn(), onEdit: vi.fn(), ...over,
  }));
  it("distinguishes stored amounts and expected drink volume when they differ", () => {
    const vocab = { ...resolveParameters(null), minimumDispenseMl: 25 };
    const html = view({ ...SLOT, c1_portion_ml: 10, c2_portion_ml: 15 }, { vocab });
    for (const label of ["10 ml", "15 ml", "Drink volume · 50 ml"]) expect(html).toContain(label);
  });

  it("lists both coffees in order with amount, strength, aroma, temperature, shots and hopper", () => {
    const base = resolveParameters(null);
    const vocab = { ...base, blends: ["hopper_1", "hopper_2"], rendered: { ...base.rendered, blend: true } };
    const html = view(DEAD_EYE, { vocab });
    expect(view(DEAD_EYE)).not.toContain("Hopper"); // a machine with one hopper has no choice to show
    expect(html.indexOf("110 ml")).toBeGreaterThan(-1);
    expect(html.indexOf("90 ml")).toBeGreaterThan(html.indexOf("110 ml"));
    for (const s of ["Strong", "High", "Hopper 2", "Hopper 1", "Shots", "200 ml"]) expect(html).toContain(s);
  });
  it("shows only what applies to milk and leaves out an empty second component", () => {
    const html = view({ ...SLOT, c1_process: "milk", c1_shots: 0, c2_process: "none" });
    expect(html).toContain("Milk Froth");
    expect(html).not.toContain("Intensity");
    expect(html).not.toContain("Shots");
    expect(html.match(/<li/g)).toHaveLength(1);
  });
  it("without a composition it says so and offers no pencil", () => {
    const html = view(DEAD_EYE, { recipe: null, onEdit: null });
    expect(html).toContain("have not been read yet");
    expect(html).not.toContain("mdi:pencil");
  });
});

describe("long press", () => {
  it("on a recipe opens the details and never selects or brews, even when it was armed", () => {
    const { card, services } = setup();
    card._selectRecipe("Dead Eye");
    const tree = card.render();
    hold(tree, "recipe-card", "Dead Eye");
    handler(tree, "recipe-card", "click", "Dead Eye")();
    expect(services()).toEqual([]);
    expect(text(card.render())).toContain('role="dialog"');
    expect(text(card.render())).toContain("110 ml");
  });
  it("on a profile recipe opens the details instead of the editor, and does not brew", () => {
    const { card, services } = setup();
    card._handleDkClick("cafe_creme");
    const tree = card.render();
    hold(tree, "dk-card", "Café Crème");
    handler(tree, "dk-card", "click", "Café Crème")();
    expect(card._editDk).toBeNull();
    expect(card._details).toMatchObject({ kind: "directkey", category: "cafe_creme", profileId: 1 });
    expect(services()).toEqual([]);
  });
  it("a short tap still selects", () => {
    const { card } = setup();
    const tree = card.render();
    handler(tree, "recipe-card", "pointerdown", "Dead Eye")({});
    vi.advanceTimersByTime(200);
    handler(tree, "recipe-card", "pointerup", "Dead Eye")({});
    vi.advanceTimersByTime(600);
    handler(tree, "recipe-card", "click", "Dead Eye")();
    expect(card._details).toBeNull();
    expect(card._armedRecipe).toBe("Dead Eye");
  });
  it("the context menu key opens them too; after closing the next click counts again", () => {
    const { card } = setup();
    const preventDefault = vi.fn();
    handler(card.render(), "recipe-card", "contextmenu", "Dead Eye")({ preventDefault });
    expect(preventDefault).toHaveBeenCalled();
    expect(card._details).toMatchObject({ kind: "recipe", name: "Dead Eye" });
    card._dismissDialogs();
    handler(card.render(), "recipe-card", "click", "Dead Eye")();
    expect(card._armedRecipe).toBe("Dead Eye");
  });
  it("swallows the click of the releasing finger, which lands on the new dialog, and only that one", () => {
    const { card } = setup();
    const click = () => {
      const e = { stopPropagation: vi.fn(), preventDefault: vi.fn(), composedPath: () => [] };
      card._captureCareClick(e);
      return e.stopPropagation.mock.calls.length > 0;
    };
    hold(card.render(), "recipe-card", "Dead Eye");
    expect(click()).toBe(true);
    expect(click()).toBe(false);
    // No click followed the release: the next press is a new one.
    card._dismissDialogs();
    hold(card.render(), "recipe-card", "Dead Eye");
    card._capturePress();
    expect(click()).toBe(false);
    // Opened from the keyboard, no finger is down.
    card._dismissDialogs();
    handler(card.render(), "recipe-card", "contextmenu", "Dead Eye")({ preventDefault: vi.fn() });
    expect(click()).toBe(false);
  });
  it("closes when another machine takes over the card", () => {
    const { card, report } = setup();
    hold(card.render(), "recipe-card", "Dead Eye");
    report("B");
    expect(card._details).toBeNull();
  });
});

describe("favorites", () => {
  const FAV = { id: "f1", name: "Morning", source: { kind: "recipe", recipe_type: 12 }, available: true,
    snapshot: { name: "Dead Eye", recipe_type: 12,
      c1: { process: "coffee", intensity: "mild", aroma: "standard", temperature: "normal", shots: "one", portion_ml: 55 },
      c2: { process: "none", portion_ml: 0 } } };
  const DK = { id: "f2", name: "Slot", source: { kind: "directkey", profile: 1, category: "cafe_creme" },
    available: true, snapshot: null };
  function withFavorites() {
    const s = setup();
    s.card._fav.payload = { favorites: [FAV, DK], revision: "r", max: 8 };
    return s;
  }
  it("shows what will actually brew under the favorite's own name", () => {
    const { card } = withFavorites();
    card._openDetails({ kind: "favorite", id: "f1" });
    const html = text(card._renderDetails());
    expect(html).toContain("Morning");
    expect(html).not.toContain("55 ml");
    expect(html).toContain("110 ml");
  });
  it("the pencil edits the profile slot behind a DirectKey favorite", () => {
    const { card } = withFavorites();
    card._openDetails({ kind: "favorite", id: "f2" });
    handler(card._renderDetails(), "details-edit", "click")();
    expect(card._editDk).toMatchObject({ category: "cafe_creme", profileId: 1 });
  });
  it("a removed favorite closes the view instead of failing", () => {
    const { card } = withFavorites();
    card._openDetails({ kind: "favorite", id: "gone" });
    expect(text(card._renderDetails())).toBe("");
  });
});

describe("pencil", () => {
  it("adapts a machine recipe for one cup: brews the draft and saves nothing", () => {
    const { card, callService, services } = setup();
    card._contract = DUAL;
    card._openDetails({ kind: "recipe", name: "Dead Eye" });
    handler(card._renderDetails(), "details-edit", "click")();
    expect(card._details).toBeNull();
    const html = text(card._renderEditDialog(true));
    expect(html).toContain("Brew Dead Eye");
    expect(html).toContain("stays unchanged");
    card._updateEdit("c1", { portion_ml: 60 });
    handler(card._renderEditDialog(true), "edit-btn-save", "click")();
    expect(services()).toEqual(["brew_freestyle"]);
    expect(callService.mock.calls[0][2]).toMatchObject({
      name: "Dead Eye", process1: "coffee", portion1_ml: 60, portion2_ml: 90, shots2: "three", intensity1: "strong",
      entity_id: "sensor.machine_connection", blend1: "hopper_2", blend2: "hopper_1",
    });
    expect(card._editDk).toBeNull();
  });
  it("saves a profile recipe as before", () => {
    const { card, services } = setup();
    card._openDetails({ kind: "directkey", category: "cafe_creme", profileId: 1 });
    handler(card._renderDetails(), "details-edit", "click")();
    handler(card._renderEditDialog(true), "edit-btn-save", "click")();
    expect(services()).toEqual(["save_directkey"]);
  });
  it("cannot brew the draft while the machine is busy", () => {
    const { card, services } = setup("Cleaning");
    card._contract = DUAL;
    card._openDetails({ kind: "recipe", name: "Dead Eye" });
    handler(card._renderDetails(), "details-edit", "click")();
    card._brewDraft();
    expect(services()).toEqual([]);
  });
  it("is missing for a machine recipe when the machine has no Freestyle", () => {
    const { card } = setup();
    card._contract = { capabilities: { supports_freestyle: false }, recipes: [] };
    card._openDetails({ kind: "recipe", name: "Dead Eye" });
    expect(text(card._renderDetails())).not.toContain("details-edit");
  });
});

describe("edit form look", () => {
  const form = (process: string, hideInactive: boolean) => text(renderComponentForm({
    title: "c", containerClass: "x", allowNoneProcess: true, hideInactive, onChange: vi.fn(),
    spec: { ...fromRecipeFields(SLOT as never).c2, process: process as never },
  }));
  it("the dialog leaves out settings that do not apply; Freestyle keeps them dimmed", () => {
    expect(form("milk", true)).not.toContain("Intensity");
    expect(form("milk", true)).toContain("Temp");
    expect(form("none", true)).not.toContain("Portion");
    expect(form("milk", false)).toContain("Intensity");
  });
  it("dialogs and slider tracks follow the theme instead of fixed white tints", () => {
    const rule = (sel: string) => cardStyles.cssText.match(new RegExp(`\\n\\s*${sel}\\s*\\{([^}]*)\\}`))?.[1] ?? "";
    expect(rule("\\.edit-dialog")).toContain("--mbc-border: var(--mbc-tile-border)");
    expect(rule("\\.portion-slider")).not.toContain("255");
    expect(rule("\\.portion-slider")).toContain("--mbc-text");
  });
});


describe("recipe action safeguards", () => {
  const dk = { kind: "directkey", category: "cafe_creme", profileId: 1 };

  it("does not default hopper 2 to hopper 1 when the capability is missing", () => {
    const { card, services } = setup();
    card._openDetails({ kind: "recipe", name: "Dead Eye" });
    expect(text(card._renderDetails())).not.toContain("details-edit");
    card._openAdaptDialog("Dead Eye", fromRecipeFields(DEAD_EYE));
    card._brewDraft();
    expect(services()).toEqual([]);
  });

  it("does not rewrite an unknown milk mode as froth", () => {
    const { card, services } = setup();
    const raw = { ...SLOT, c2_milk_mode: null };
    expect(fromRecipeFields(raw).c2.milk_mode).toBeNull();
    card._openEditDialog("cafe_creme", raw, 1);
    card._saveDirectkey();
    expect(services()).toEqual([]);
    card._updateEdit("c2", { milk_mode: "warm_milk" });
    card._saveDirectkey();
    expect(services()).toEqual(["save_directkey"]);
  });

  it("rejects incomplete or unrecognized components", () => {
    const { card } = setup();
    card._contract = DUAL;
    for (const change of [{ c1_portion_ml: null }, { c1_shots: "many" }, { c2_process: "steam" }]) {
      card.hass.states["select.machine_recipe"].attributes.recipes["Dead Eye"] = { ...DEAD_EYE, ...change };
      expect(card._detailsModel({ kind: "recipe", name: "Dead Eye" }).onEdit).toBeNull();
    }
  });

  it("previews the measured pour while preserving both stored amounts on a temperature edit", () => {
    const { card, callService } = setup();
    card._contract = { ...DUAL, capabilities: { ...DUAL.capabilities, minimum_dispense_ml: 25 } };
    card._openEditDialog("cafe_creme", { ...SLOT, c1_portion_ml: 10, c2_portion_ml: 15 }, 1);
    expect(text(card._renderEditDialog(true))).toContain("50 ml");
    card._updateEdit("c1", { temperature: "high" });
    card._saveDirectkey();
    expect(callService.mock.calls[0][2]).toMatchObject({ portion1_ml: 10, portion2_ml: 15, temperature1: "high" });
  });

  it("routes Save through the bound connection even if the brew button belongs elsewhere", () => {
    const { card, callService } = setup();
    card.hass.states["button.machine_brew"] = { state: "unknown", attributes: { entry_id: "B" } };
    card._detailsModel(dk).onEdit();
    card._saveDirectkey();
    expect(callService.mock.calls[0][2].entity_id).toBe("sensor.machine_connection");
  });

  it("rechecks ready, availability and the live machine before an action", () => {
    const { card, services } = setup();
    card._detailsModel(dk).onEdit();
    card.hass.states["sensor.machine_state"].state = "Cleaning";
    card._saveDirectkey();
    card.hass.states["sensor.machine_state"].state = "Ready";
    card._contract = { ...DUAL, actions: [{ action: "save_directkey", available: false }] };
    card._saveDirectkey();
    card._brewDraft();
    expect(services()).toEqual([]);
  });

  it("an old completion cannot dismiss a new draft and a double click saves once", async () => {
    const { card, services } = setup();
    card._detailsModel(dk).onEdit();
    card._saveDirectkey();
    card._saveDirectkey();
    card._closeEditDialog();
    card._openAdaptDialog("New", fromRecipeFields(DEAD_EYE));
    await Promise.resolve();
    expect(card._editDk?.label).toBe("New");
    expect(services()).toEqual(["save_directkey"]);
  });

  it("keeps changes made in the same editor while saving", async () => {
    const { card } = setup();
    card._detailsModel(dk).onEdit();
    card._saveDirectkey();
    card._updateEdit("c1", { portion_ml: 120 });
    await Promise.resolve();
    expect(card._editState?.c1.portion_ml).toBe(120);
    expect(card._editSaving).toBe(false);
  });

  it.each(["select.machine_profile", "sensor.machine_state"])("rejects a conflicting device on %s", id => {
    const { card, services } = setup();
    card._detailsModel(dk).onEdit();
    card.hass.entities = { "sensor.machine_connection": { device_id: "A" }, [id]: { device_id: "B" } };
    expect(card._detailsModel(dk)).toBeNull();
    card._saveDirectkey();
    expect(services()).toEqual([]);
  });

  it("holding a selected MyCoffee favorite never brews", () => {
    const { card, services } = setup();
    const fav = { id: "m", name: "Anna", source: { kind: "mycoffee", slot: 1 }, available: true, snapshot: null };
    card._fav.payload = { favorites: [fav], revision: "r", max: 8 };
    card._fav.tabActive = true;
    card._fav.selectedId = "m";
    const tree = card._renderFavorites();
    const calls = card.hass.callWS.mock.calls.length;
    hold(tree, "fav-card");
    handler(tree, "fav-card", "click")({});
    expect(card._details).toMatchObject({ kind: "favorite", id: "m" });
    expect(text(card._renderDetails())).not.toContain("details-edit");
    expect(services()).toEqual([]);
    expect(card.hass.callWS.mock.calls.length).toBe(calls);
  });

  it("cancels the timer on pointercancel and ignores stale releases", () => {
    const { card, services } = setup();
    const tree = card.render();
    handler(tree, "recipe-card", "pointerdown", "Dead Eye")({});
    handler(tree, "recipe-card", "pointercancel", "Dead Eye")({});
    vi.advanceTimersByTime(600);
    expect(card._details).toBeNull();
    expect(services()).toEqual([]);
  });

  it("a stale pencil cannot open a draft on a different machine", () => {
    const { card, report } = setup();
    card._openDetails(dk);
    const edit = handler(card._renderDetails(), "details-edit", "click");
    report("B");
    edit();
    expect(card._editDk).toBeNull();
  });

  it("holding an armed MyCoffee button never starts it", () => {
    const { card, services } = setup();
    const button = "button.machine_mycoffee_slot_1";
    card.hass.states[button] = { state: "unknown", attributes: { mycoffee_entry_id: "A" } };
    card._armedSlot = button;
    const tree = card._renderMyCoffee(new Map([[1, { slot: 1, name: "Anna", button }]]));
    hold(tree, "recipe-card", "Anna");
    handler(tree, "recipe-card", "click", "Anna")({});
    expect(services()).toEqual([]);
    expect(card._details?.kind).toBe("mycoffee");
    expect(text(card._renderDetails())).not.toContain("details-edit");
  });
});

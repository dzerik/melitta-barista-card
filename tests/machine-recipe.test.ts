import { afterEach, describe, expect, it, vi } from "vitest";
import type { TemplateResult } from "lit";

vi.hoisted(() => Object.assign(globalThis, { window: { customCards: [] } }));
import { MelittaBaristaCard } from "../src/melitta-barista-card";
import { resolveParameters } from "../src/contract-wiring";
import { recipeChanges } from "../src/machine-recipe";
import { fromRecipeFields } from "../src/recipe";

type Card = any; // private card API under test

const CREME = {
  recipe_id: 205,
  c1_process: "coffee", c1_intensity: "strong", c1_aroma: "standard", c1_temperature: "normal",
  c1_shots: "one", c1_portion_ml: 125, c1_blend: "hopper_2",
  c2_process: "none", c2_intensity: "very_mild", c2_aroma: "standard", c2_temperature: "normal",
  c2_shots: "none", c2_portion_ml: 0,
};
const DUAL = {
  capabilities: { supports_freestyle: true, hopper_count: 2 },
  vocabularies: { freestyle: { blend: ["hopper_1", "hopper_2"] } },
} as never;

function nodes(value: unknown): TemplateResult[] {
  if (Array.isArray(value)) return value.flatMap(nodes);
  const t = value as TemplateResult | undefined;
  return t?.strings ? [t, ...t.values.flatMap(nodes)] : [];
}
function text(value: unknown): string {
  if (Array.isArray(value)) return value.map(text).join("");
  const t = value as TemplateResult | undefined;
  if (t?.strings) return t.strings.map((s, i) => s + text(t.values[i])).join("");
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}
/** Click the button carrying this data-action, unless it is disabled. */
function press(tree: unknown, action: string): void {
  for (const t of nodes(tree)) {
    const at = t.strings.findIndex(s => s.includes(`data-action="${action}"`));
    if (at < 0) continue;
    const disabled = t.strings.findIndex((s, i) => i >= at && s.endsWith("?disabled="));
    if (disabled >= 0 && t.values[disabled]) throw new Error(`${action} is disabled`);
    (t.values[t.strings.findIndex((s, i) => i >= at && s.endsWith("@click="))] as () => void)();
    return;
  }
  throw new Error(`no ${action}`);
}

function setup({ state = "Ready", services = ["save_recipe", "reset_recipe"], fail = false } = {}) {
  const callService = vi.fn(() => fail ? Promise.reject(new Error("busy")) : Promise.resolve({}));
  const callWS = vi.fn().mockResolvedValue({});
  const card = new MelittaBaristaCard() as Card;
  card.setConfig({ type: "custom:melitta-barista-card", entity_prefix: "machine" });
  card.hass = {
    locale: { language: "en" }, callService, callWS,
    services: { melitta_barista: Object.fromEntries(services.map(s => [s, {}])) },
    states: {
      "sensor.machine_connection": { state: "Connected", attributes: { entry_id: "A" } },
      "sensor.machine_state": { state, attributes: {} },
      "select.machine_recipe": { state: "Café Crème", attributes: {
        options: ["Café Crème"], recipes: { "Café Crème": CREME } } },
    },
  };
  card.willUpdate(new Map([["hass", undefined]]));
  card._contract = DUAL;
  card._openAdaptDialog("Café Crème", fromRecipeFields(CREME), "Café Crème");
  const dialog = () => card._renderEditDialog(card._machineStatus().isReady);
  return { card, callService, callWS, dialog };
}

afterEach(() => vi.restoreAllMocks());

describe("recipeChanges", () => {
  const vocab = resolveParameters(DUAL);
  const base = fromRecipeFields(CREME);

  it("lists only what differs", () => {
    const draft = { ...base, c1: { ...base.c1, portion_ml: 130, blend: "hopper_1" } };
    expect(recipeChanges(base, draft, vocab).map(c => [c.field, c.from, c.to])).toEqual([
      ["portion1_ml", 125, 130], ["blend1", "hopper_2", "hopper_1"],
    ]);
    expect(recipeChanges(base, base, vocab)).toEqual([]);
  });

  it("writes milk preparation as shots and skips settings milk does not have", () => {
    const draft = { ...base, c2: { ...base.c2, process: "milk" as const, portion_ml: 60, milk_mode: "warm_milk" as const } };
    const fields = Object.fromEntries(recipeChanges(base, draft, vocab).map(c => [c.field, c.to]));
    expect(fields).toMatchObject({ process2: "milk", portion2_ml: 60, shots2: "one" });
    expect(fields).not.toHaveProperty("intensity2");
    expect(fields).not.toHaveProperty("blend2");
  });

  it("switching the second ingredient off clears its amount and nothing else", () => {
    const two = { ...base, c2: { ...base.c1, portion_ml: 40 } };
    const draft = { ...two, c2: { ...two.c2, process: "none" as const } };
    expect(recipeChanges(two, draft, vocab).map(c => [c.field, c.to])).toEqual([
      ["process2", "none"], ["portion2_ml", 0],
    ]);
  });
});

describe("save on the machine", () => {
  it("asks first, naming the changes, and then sends only those", async () => {
    const { card, callService, dialog } = setup();
    card._updateEdit("c1", { portion_ml: 130, temperature: "high" });
    press(dialog(), "save-machine");
    expect(callService).not.toHaveBeenCalled();
    const question = text(dialog());
    expect(question).toContain("125 ml");
    expect(question).toContain("130 ml");
    press(dialog(), "confirm-machine");
    expect(callService).toHaveBeenCalledWith("melitta_barista", "save_recipe", {
      entity_id: "button.machine_brew", recipe_id: 205, portion1_ml: 130, temperature1: "high",
    });
    await vi.waitFor(() => expect(card._editDk).toBeNull());
  });

  it("going back keeps the draft", () => {
    const { card, callService, dialog } = setup();
    card._updateEdit("c1", { portion_ml: 130 });
    press(dialog(), "save-machine");
    press(dialog(), "back");
    expect(card._editState.c1.portion_ml).toBe(130);
    expect(text(dialog())).toContain("Brew Café Crème");
    expect(callService).not.toHaveBeenCalled();
  });

  it("is disabled without a change and while the machine is busy", () => {
    expect(() => press(setup().dialog(), "save-machine")).toThrow("disabled");
    const busy = setup({ state: "Brewing" });
    busy.card._updateEdit("c1", { portion_ml: 130 });
    expect(() => press(busy.dialog(), "save-machine")).toThrow("disabled");
    expect(() => press(busy.dialog(), "reset-machine")).toThrow("disabled");
  });

  it("reports a refusal and keeps the draft", async () => {
    const { card, dialog } = setup({ fail: true });
    card._updateEdit("c1", { portion_ml: 130 });
    press(dialog(), "save-machine");
    press(dialog(), "confirm-machine");
    await vi.waitFor(() => expect(text(dialog())).toContain("did not accept"));
    expect(card._editState.c1.portion_ml).toBe(130);
  });

  it("keeps a stored amount below the machine minimum when only another setting changes", () => {
    const { card, callService, dialog } = setup();
    card.hass.states["select.machine_recipe"].attributes.recipes["Café Crème"] = { ...CREME, c1_portion_ml: 15 };
    card._contract = { ...(DUAL as object),
      capabilities: { supports_freestyle: true, hopper_count: 2, minimum_dispense_ml: 25 } };
    card._openAdaptDialog("Café Crème", fromRecipeFields({ ...CREME, c1_portion_ml: 15 }), "Café Crème");
    expect(() => press(dialog(), "save-machine")).toThrow("disabled");
    card._updateEdit("c1", { temperature: "high" });
    press(dialog(), "save-machine");
    press(dialog(), "confirm-machine");
    expect(callService).toHaveBeenCalledWith("melitta_barista", "save_recipe", {
      entity_id: "button.machine_brew", recipe_id: 205, temperature1: "high",
    });
  });

  it.each(["save", "reset"])("does not %s when the recipe list belongs to another machine", (action) => {
    const { card, callService, dialog } = setup();
    card._updateEdit("c1", { portion_ml: 130 });
    press(dialog(), `${action}-machine`);
    card.hass.entities = {
      "sensor.machine_connection": { device_id: "one" }, "select.machine_recipe": { device_id: "two" },
    };
    expect(() => press(dialog(), "confirm-machine")).toThrow("disabled");
    card._writeMachineRecipe();
    expect(callService).not.toHaveBeenCalled();
  });

  it("is missing with an older integration", () => {
    const html = text(setup({ services: [] }).dialog());
    expect(html).not.toContain("save-machine");
    expect(html).not.toContain("reset-machine");
    expect(html).toContain("stays unchanged");
  });

  it("is missing when the integration reports that this machine cannot do it", () => {
    const { card, dialog } = setup();
    card._contract = { ...(DUAL as object), actions: [{ action: "save_recipe", available: false }] };
    expect(text(dialog())).not.toContain("save-machine");
  });

  it("a profile recipe keeps its plain save button", () => {
    const { card, dialog } = setup();
    card._openEditDialog("cafe_creme", { category: 1, ...CREME, c1_shots: 1, c2_shots: 0 }, 1);
    expect(text(dialog())).not.toContain("save-machine");
  });
});

describe("factory settings", () => {
  it("asks first and resets only this recipe", () => {
    const { callService, dialog } = setup();
    press(dialog(), "reset-machine");
    expect(callService).not.toHaveBeenCalled();
    expect(text(dialog())).toContain("factory settings");
    press(dialog(), "confirm-machine");
    expect(callService).toHaveBeenCalledWith("melitta_barista", "reset_recipe", {
      entity_id: "button.machine_brew", recipe_id: 205,
    });
  });
});

describe("favorites", () => {
  it("a favorite takes over the recipe that was saved from it", async () => {
    const { card, callService, dialog } = setup();
    // The favorite still remembers 100 ml; the editor starts from the 125 ml on the machine.
    card._fav.payload = { revision: "r", max: 8, favorites: [{
      id: "f1", name: "Mine", available: true, source: { kind: "recipe", recipe_type: 5 },
      snapshot: { name: "Café Crème", recipe_type: 5,
        c1: { process: "coffee", intensity: "strong", aroma: "standard", temperature: "normal",
          shots: "one", portion_ml: 100, blend: "hopper_2" },
        c2: { process: "none", portion_ml: 0 } },
    }] };
    card._contract = { ...(DUAL as object), recipes: [{ recipe_id: 205, name: "Café Crème", type: 5 }] };
    const accept = vi.spyOn(card._fav, "accept").mockImplementation(() => undefined);
    card._detailsModel({ kind: "favorite", id: "f1" }).onEdit();
    expect(card._editState.c1.portion_ml).toBe(125);
    card._updateEdit("c1", { portion_ml: 130 });
    press(dialog(), "save-machine");
    press(dialog(), "confirm-machine");
    expect(callService.mock.calls[0]).toEqual(["melitta_barista", "save_recipe", {
      entity_id: "button.machine_brew", recipe_id: 205, portion1_ml: 130,
    }]);
    expect(accept).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(accept).toHaveBeenCalledWith("f1"));
  });
});

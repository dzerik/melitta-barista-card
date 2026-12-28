import type { HomeAssistant } from "custom-card-helpers";
import type { IconSpec } from "./icons";
import type { Entity } from "./sections/retained";

export interface MyCoffeeSlot {
  slot: number;
  name: string;
  button?: string;
  icon?: IconSpec;
}

const volumeFields = ["coffee_amount", "water_amount", "milk_amount", "milk_foam_amount"] as const;

/** Only confirmed physical quantities belong in the drawing. Raw machine
 * values use different scales on different models. */
function slotIcon(fields: Map<string, Entity>): IconSpec | undefined {
  const values = volumeFields.map(key => {
    const field = fields.get(key);
    if (!field) return 0;
    if (field.attributes.unit_of_measurement?.toLowerCase() !== "ml") return NaN;
    const value = Number(field.state);
    return value >= 0 ? value : NaN;
  });
  const [coffee, water, milk, foam] = values;
  const total = coffee + water + milk + foam;
  if (!Number.isFinite(total) || total <= 0) return undefined;
  const size = total <= 60 ? 60 : total <= 220 ? 220 : 320;
  const layers = [
    {role: "coffee", ml: coffee, intensity: .6},
    {role: "water", ml: water, intensity: 0},
    {role: "milk", ml: milk, intensity: 0},
  ].filter(l => l.ml > 0).map(l => ({...l, fraction: l.ml / total}));
  return {
    spec_version: 1, total_ml: total, fill_level: Math.min(total / size, 1),
    glass: size === 60 ? "espresso_cup" : size === 220 ? "cup" : "tall_glass",
    layers, foam: foam ? {role: "milk_foam", ml: foam, fraction: foam / total} : null,
    steam: coffee > 0,
  };
}

function slotField(entity: Entity, prefix: string): [number, string] | undefined {
  const a = entity.attributes;
  if (Number.isSafeInteger(a.mycoffee_slot) && typeof a.reading_key === "string") {
    return [a.mycoffee_slot, a.reading_key];
  }
  const start = "sensor." + prefix + "_mycoffee_slot_";
  if (!entity.entity_id.startsWith(start)) return;
  const match = /^(\d+)_(\w+)$/.exec(entity.entity_id.slice(start.length));
  if (match) return [Number(match[1]) - 1, match[2]];
}

/** A slot's name is mutable and need not be unique. Group by physical index. */
export function myCoffeeSlots(hass: HomeAssistant, readings: Entity[], prefix: string, entryId?: string) {
  const groups = new Map<number, Map<string, Entity>>();
  const active = new Map<number, MyCoffeeSlot>();
  if (!entryId || !readings.length) return {active, count: 0};
  for (const entity of readings) {
    if (entity.attributes.reading_entry_id !== entryId) continue;
    const pair = slotField(entity, prefix);
    if (!pair || pair[0] < 0) continue;
    const [index, key] = pair;
    const fields = groups.get(index) ?? new Map<string, Entity>();
    fields.set(key, entity);
    groups.set(index, fields);
  }
  const buttons = new Map<number, Entity>();
  for (const entity of Object.values(hass.states)) {
    const a = entity.attributes;
    if (a.mycoffee_entry_id === entryId && entity.entity_id.startsWith("button.")) {
      buttons.set(a.mycoffee_slot, entity);
    }
  }
  for (const slot of [...groups.keys()].sort((a,b) => a - b)) {
    const fields = groups.get(slot)!;
    const flag = fields.get("enabled");
    const legacy = hass.states[`button.${prefix}_brew_mycoffee_slot_${slot + 1}`];
    const button = buttons.get(slot) ?? (legacy?.attributes.mycoffee_entry_id == null ? legacy : undefined);
    const available = !!button && button.state !== "unavailable";
    const enabled = flag?.attributes.mycoffee_enabled ?? (available || flag?.state === "1");
    if (!enabled) continue;
    const name = button?.attributes.recipe_name || [...fields.values()].find(e => e.attributes.recipe_name)?.attributes.recipe_name;
    active.set(slot, {
      slot, name: name || `MyCoffee ${slot + 1}`,
      button: available ? button.entity_id : undefined, icon: slotIcon(fields),
    });
  }
  return {active, count: groups.size};
}

// Cup statistics section.

import { html, nothing, TemplateResult } from "lit";
import type { UiContract } from "../contract";
import type { HomeAssistant } from "custom-card-helpers";
import { readingKey, renderReadings, type Entity } from "./retained";
import { STATS_EXCLUDED_ATTRS } from "../const";
import { coffeeIconSvg } from "../icons";
import { localize, currentLanguage } from "../localize/localize";

interface EntityLike {
  state: string;
  attributes: Record<string, unknown>;
}

// Labels for retained readings when the catalog is unavailable at startup.
const drinks = new Map(Object.entries({
  espresso: "Espresso", coffee: "Coffee", lungo: "Lungo", cream: "Cream", americano: "Americano",
  espresso_macchiato: "Espresso Macchiato", flat_white: "Flat White", cappuccino: "Cappuccino",
  caffe_latte: "Caffè Latte", latte_macchiato: "Latte Macchiato", macchiato: "Macchiato",
  milk: "Milk", warm_milk: "Warm Milk", hot_milk: "Milk", milk_foam: "Milk Froth",
  frothy_milk: "Milk Froth", hot_water: "Hot Water", chilled_lungo: "Chilled Lungo",
  chilled_espresso: "Chilled Espresso", chilled_americano: "Chilled Americano",
}));
const aliases = new Map([["chilled_coffee", "chilled_lungo"], ["milk_foam", "frothy_milk"],
  ["macchiato", "latte_macchiato"]]);

function counter(value: unknown): number | null {
  const n = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 0 ? n : null;
}

/** Fold both HA representations into one view. Counters can overlap, so only
 * a reported total is authoritative, even with a partial offline cache. */
export function collectStats(cups?: EntityLike, readings: Entity[] = [], prefix = "", contract?: UiContract | null) {
  let total = counter(cups?.state);
  let coffeeOnly = false;
  const rows: { name: string; count: number; key: string }[] = [];
  const other: Entity[] = [];
  for (const [name, value] of Object.entries(cups?.attributes ?? {})) {
    if (typeof value === "number" && counter(value) !== null && !STATS_EXCLUDED_ATTRS.includes(name)) {
      rows.push({ name, count: value, key: name });
    }
  }
  for (const entity of readings) {
    const key = readingKey(entity, prefix);
    const count = counter(entity.state);
    if (count === null) { other.push(entity); continue; }
    if (key === "total_beverages" || key === "total_coffee_brews") {
      if (total === null) {
        total = count;
        coffeeOnly = key === "total_coffee_brews";
      } else other.push(entity);
      continue;
    }
    const token = aliases.get(key) ?? key;
    const name = contract?.recipes?.find(r => r.name_key === token)?.name ?? drinks.get(token);
    if (name) rows.push({ name, count, key });
    else other.push(entity);
  }
  // Equal counts keep menu order even when HA publishes sensors in a different order.
  const order = new Map(contract?.recipes?.map((recipe, i) => [recipe.name, i]));
  rows.sort((a, b) => b.count - a.count ||
    (order.get(a.name) ?? order.size) - (order.get(b.name) ?? order.size));
  return {total, coffeeOnly, drinks: rows, other};
}

interface ReadingsContext {
  hass: HomeAssistant;
  readings: Entity[];
  prefix: string;
  contract?: UiContract | null;
}

/** Render the same cup style and recipe composition as the menu. */
export function renderStats(entity: EntityLike | undefined, renderIcon = coffeeIconSvg, ctx?: ReadingsContext): TemplateResult {
  const { total, coffeeOnly, drinks, other } = collectStats(entity, ctx?.readings, ctx?.prefix, ctx?.contract);
  const number = new Intl.NumberFormat(currentLanguage());
  const context = ctx && {prefix: ctx.prefix, machine: ctx.contract?.machine?.model_name};
  return html`
    <div class="section-title">${localize("stats.title")}</div>
    <div class="stats-section">
      ${total !== null ? html`
        <div class="stats-total">
          <span class="stats-total-number">${number.format(total)}</span>
          <span class="stats-total-label">${localize(coffeeOnly ? "stats.total_coffee" : "stats.total_cups")}</span>
        </div>` : nothing}
      ${drinks.length ? html`
        <div class="stats-grid">
          ${drinks.map(({ name, key, count }) => html`
            <div class="stats-card" ?data-top=${count > 0 && count === drinks[0].count} ?data-zero=${count === 0}>
              ${renderIcon(name, 40, `stat-${key.replace(/[^a-zA-Z0-9]/g, "")}`)}
              <span class="stats-recipe-name">${name}</span>
              <span class="stats-recipe-count">${number.format(count)}</span>
            </div>
          `)}
        </div>
      ` : total === 0 ? html`<div class="stats-empty">${localize("stats.empty")}</div>`
          : total === null && !other.length ? html`<div class="stats-unavailable">${localize("stats.unavailable")}</div>` : nothing}
      ${ctx?.readings.length ? html`<details class="reading-details">
        <summary>${localize("stats.details")}</summary>
        <div>${renderReadings(ctx.hass, other, context)}
          ${renderReadings(ctx.hass, ctx.readings.filter(r => !other.includes(r)), context)}</div>
      </details>` : nothing}
    </div>
  `;
}

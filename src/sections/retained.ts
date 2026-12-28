// Confirmed readings are published by the integration even before BLE reconnects.
import { html, nothing } from "lit";
import type { HomeAssistant } from "custom-card-helpers";
import type { MelittaCardConfig } from "../types";
import { currentLanguage, localize } from "../localize/localize";

export type Entity = HomeAssistant["states"][string];

const sections: Record<string, keyof MelittaCardConfig> = {
  identity: "show_status", cups: "show_stats", stats: "show_stats",
  care: "show_maintenance", mycoffee: "show_recipes", settings: "show_settings",
};

export function visibleReadings(hass: HomeAssistant, entryId: string | undefined, config: MelittaCardConfig) {
  if (!entryId) return [];
  return Object.values(hass.states).filter(({ state, attributes: a }) =>
    a.reading_entry_id === entryId && config[sections[a.reading_section]] &&
    (a.last_read || a.last_write) && state !== "unknown" && state !== "unavailable");
}

/** New servers publish the descriptor key even when HA has renamed the entity. */
export function readingKey(entity: Entity, prefix: string): string {
  const key = entity.attributes.reading_key;
  if (typeof key === "string" && key) return key;
  const start = "sensor." + prefix + "_";
  return prefix && entity.entity_id.startsWith(start) ? entity.entity_id.slice(start.length) : "";
}

function metricIcon(entity: Entity, key: string): string {
  if (key.startsWith("descale")) return "mdi:water-minus";
  if (key.startsWith("filter")) return "mdi:water-filter";
  if (key.startsWith("brew_unit")) return "mdi:coffee-maker";
  if (key.startsWith("frother")) return "mdi:bottle-tonic-outline";
  if (key.includes("water")) return "mdi:water";
  if (key.includes("milk")) return "mdi:cup-water";
  if (key.includes("steam")) return "mdi:cloud-outline";
  if (key.includes("milling") || key.includes("grinding")) return "mdi:cog-outline";
  if (key.startsWith("remote") || key.endsWith("_via_app")) return "mdi:cellphone";
  if (key.includes("cup") || key.includes("coffee") || key.includes("brew")) return "mdi:coffee-outline";
  return entity.attributes.icon || "mdi:counter";
}

function metricName(entity: Entity, machine?: string | null): string {
  const name = entity.attributes.friendly_name ?? entity.entity_id;
  return machine && name.startsWith(machine + " ") ? name.slice(machine.length + 1) : name;
}

export function renderCareReadings(hass: HomeAssistant, readings: Entity[], prefix: string, machine?: string | null) {
  if (!readings.length) return nothing;
  return html`<div class="stats-section care-readings">
    <div class="stats-grid">
      ${readings.map(entity => {
        const a = entity.attributes;
        const key = readingKey(entity, prefix);
        const value = Number(entity.state);
        const percent = a.unit_of_measurement === "%";
        const label = metricName(entity, machine);
        return html`<div class="stats-card" ?data-due=${!!a.care_action_due}>
          <ha-icon aria-hidden="true" .icon=${metricIcon(entity, key)}></ha-icon>
          <span class="stats-recipe-name">${label}</span>
          <span class="stats-recipe-count">${entity.state}${a.unit_of_measurement ?? ""}</span>
          ${percent && value >= 0 && value <= 100
            ? html`<progress max="100" .value=${value} aria-label=${label}></progress>` : nothing}
        </div>`;
      })}
    </div>
    <details class="reading-details">
      <summary>${localize("stats.details")}</summary>
      ${renderReadings(hass, readings, {prefix, machine})}
    </details>
  </div>`;
}

export function renderReadings(hass: HomeAssistant, readings: Entity[], context?: {prefix: string; machine?: string | null}) {
  if (!readings.length) return nothing;
  const lang = currentLanguage();
  const formatter = new Intl.DateTimeFormat(lang, { dateStyle: "short", timeStyle: "short",
    timeZone: hass.config?.time_zone });
  const frontend = hass as HomeAssistant & { formatEntityState?: (entity: Entity) => string };
  return html`<dl class="retained">${readings.slice().sort((a, b) => (a.attributes.friendly_name ?? a.entity_id)
      .localeCompare(b.attributes.friendly_name ?? b.entity_id, lang, { numeric: true })).map(entity => {
      const a = entity.attributes;
      const stamp = Math.max(Date.parse(a.last_read) || 0, Date.parse(a.last_write) || 0);
      const value = frontend.formatEntityState?.(entity) ??
        [entity.state, a.unit_of_measurement].filter(Boolean).join(" ");
      return html`<div><dt>${context ? html`<ha-icon aria-hidden="true"
          .icon=${metricIcon(entity, readingKey(entity, context.prefix))}></ha-icon>` : nothing}${metricName(entity, context?.machine)}${a.recipe_name ? ` · ${a.recipe_name}` : ""}</dt>
        <dd>${value} ${stamp ? html`<time datetime=${new Date(stamp).toISOString()}>${formatter.format(stamp)}</time>` : nothing}</dd>
      </div>`;
    })}</dl>`;
}

// Confirmed readings are published by the integration even before BLE reconnects.
import { html, nothing } from "lit";
import type { HomeAssistant } from "custom-card-helpers";
import type { MelittaCardConfig } from "../types";
import { currentLanguage } from "../localize/localize";

type Entity = HomeAssistant["states"][string];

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

export function renderReadings(hass: HomeAssistant, readings: Entity[]) {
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
      return html`<div><dt>${a.friendly_name || entity.entity_id}${a.recipe_name ? ` · ${a.recipe_name}` : ""}</dt>
        <dd>${value} ${stamp ? html`<time datetime=${new Date(stamp).toISOString()}>${formatter.format(stamp)}</time>` : nothing}</dd>
      </div>`;
    })}</dl>`;
}

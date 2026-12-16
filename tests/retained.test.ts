import { expect, it } from "vitest";
import type { HomeAssistant } from "custom-card-helpers";
import { visibleReadings } from "../src/sections/retained";

it("scopes offline readings to the selected machine, reported values and enabled sections", () => {
  const reading = (id: string, entry: string, section: string, state: string, stamp: Record<string, string>) =>
    ({ entity_id: id, state, attributes: { reading_entry_id: entry, reading_section: section, ...stamp } });
  const read = { last_read: "2026-12-01T10:00:00Z" };
  const rows = [
    reading("sensor.renamed", "a", "care", "0", read),
    reading("select.setting", "a", "settings", "Off", { last_write: read.last_read }),
    reading("sensor.cups", "a", "cups", "100", read),
    reading("sensor.unknown", "a", "care", "unknown", read),
    reading("sensor.unread", "a", "care", "0", {}),
    reading("sensor.other", "b", "care", "99", read),
  ];
  const hass = { states: Object.fromEntries(rows.map(row => [row.entity_id, row])) } as unknown as HomeAssistant;
  const config = { type: "custom:melitta-barista-card", show_maintenance: true, show_settings: true };
  expect(visibleReadings(hass, "a", config)).toEqual(rows.slice(0, 2));
  expect(visibleReadings(hass, undefined, config)).toEqual([]);
});

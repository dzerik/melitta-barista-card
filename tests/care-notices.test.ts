import { expect, it } from "vitest";
import type { HomeAssistant } from "custom-card-helpers";
import { careNotices } from "../src/care-notices";

it("marks only reported care actions and ignores another machine or an unavailable reading", () => {
  const warning = (entry: string, state: string) => ({
    state, entity_id: "sensor.care", attributes: {
      reading_entry_id: entry, care_action_due: "descaling", friendly_name: "Descaling due", last_read: "2026-12-01",
    },
  });
  const hass = { states: { a: warning("a", "1"), b: warning("b", "unavailable") } } as unknown as HomeAssistant;
  expect([...careNotices(hass, "a", ["EASY_CLEAN", "FILL_BEANS_1"]).actions]).toEqual(["easy_clean", "descaling"]);
  expect(careNotices(hass, "b", []).labels).toEqual([]);
  expect(careNotices(hass, undefined, ["FILL_BEANS_1"]).actions.size).toBe(0);
});

const sensor = (label: string, action: string) => ({
  state: "1", entity_id: "sensor.care", attributes: {
    reading_entry_id: "a", care_action_due: action, friendly_name: label, last_read: "2026-12-01",
  },
});
const hassWith = (...s: ReturnType<typeof sensor>[]) =>
  ({ states: Object.fromEntries(s.map((x, i) => [`s${i}`, x])) }) as unknown as HomeAssistant;

it("items pair labels with actions", () => {
  const { items } = careNotices({ states: {} } as unknown as HomeAssistant, "a", ["EASY_CLEAN", "FILL_BEANS_1"]);
  expect(items).toHaveLength(2);
  expect(items.filter(i => i.action === "easy_clean")).toHaveLength(1);
  expect(items.filter(i => i.action === undefined)).toHaveLength(1);
});

it("merges a duplicate label and keeps its action", () => {
  const r = careNotices(hassWith(sensor("fill beans 1", "descaling")), "a", ["FILL_BEANS_1"]);
  expect(r.items).toEqual([{ label: "fill beans 1", action: "descaling" }]);
  expect(r.labels).toHaveLength(1);
});

it("keeps the same label with different actions apart", () => {
  const r = careNotices(hassWith(sensor("easy clean", "descaling")), "a", ["EASY_CLEAN"]);
  expect(r.items).toEqual([
    { label: "easy clean", action: "easy_clean" },
    { label: "easy clean", action: "descaling" },
  ]);
});

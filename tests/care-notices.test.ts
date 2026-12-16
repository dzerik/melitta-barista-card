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

import type { HomeAssistant } from "custom-card-helpers";
import { serverString } from "./server-i18n";

/** Only reported warnings identify a due action. A ready machine can still need care. */
export function careNotices(hass: HomeAssistant, entryId: string | undefined, info: readonly string[]) {
  const actions = new Set<string>();
  const labels = new Set<string>();
  for (const token of info) {
    labels.add(serverString(`status.info_message.${token}`) ?? token.toLowerCase().replace(/_/g, " "));
    if (token === "EASY_CLEAN") actions.add("easy_clean");
  }
  if (entryId) {
    for (const entity of Object.values(hass.states)) {
      const a = entity.attributes;
      if (a.reading_entry_id !== entryId || !a.care_action_due || !a.last_read ||
          entity.state === "unavailable" || entity.state === "unknown") continue;
      actions.add(a.care_action_due);
      labels.add(a.friendly_name ?? entity.entity_id);
    }
  }
  return { actions, labels: [...labels] };
}

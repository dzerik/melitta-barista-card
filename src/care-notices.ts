import type { HomeAssistant } from "custom-card-helpers";
import { localize } from "./localize/localize";
import { serverString } from "./server-i18n";

export interface CareNoticeItem { label: string; action?: string }

/** Only reported warnings identify a due action. A ready machine can still need care. */
export function careNotices(hass: HomeAssistant, entryId: string | undefined, info: readonly string[]) {
  const actions = new Set<string>();
  const labels = new Set<string>();
  const items: CareNoticeItem[] = [];
  const addItem = (label: string, action?: string) => {
    if (items.some(i => i.label === label && i.action === action)) return;
    if (action === undefined) {
      if (items.some(i => i.label === label)) return;
    } else {
      const bare = items.find(i => i.label === label && i.action === undefined);
      if (bare) { bare.action = action; return; }
    }
    items.push(action === undefined ? { label } : { label, action });
  };
  for (const token of info) {
    const label = serverString(`status.info_message.${token}`) ??
      (token === "EASY_CLEAN" ? localize("maintenance.actions.easy_clean.label") : token.toLowerCase().replace(/_/g, " "));
    labels.add(label);
    if (token === "EASY_CLEAN") actions.add("easy_clean");
    addItem(label, token === "EASY_CLEAN" ? "easy_clean" : undefined);
  }
  if (entryId) {
    for (const entity of Object.values(hass.states)) {
      const a = entity.attributes;
      if (a.reading_entry_id !== entryId || !a.care_action_due || !a.last_read ||
          entity.state === "unavailable" || entity.state === "unknown") continue;
      actions.add(a.care_action_due);
      const label = a.friendly_name ?? entity.entity_id;
      labels.add(label);
      addItem(label, a.care_action_due);
    }
  }
  return { actions, labels: [...labels], items };
}

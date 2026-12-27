import { html, type TemplateResult } from "lit";
import type { CareNoticeItem } from "../care-notices";
import { localize } from "../localize/localize";

export interface CareAlertsOptions {
  armed: string | null;
  canStart: (action: string) => boolean;
  onPress: (action: string) => void;
}

/** Care notices; startable ones are buttons that need a second tap to start. */
export function renderCareAlerts(items: CareNoticeItem[], opts: CareAlertsOptions): TemplateResult[] {
  return items.map(({ label, action }) => {
    if (action === undefined || !opts.canStart(action)) {
      return html`<div class="action-alert" role="status"><ha-icon icon="mdi:alert-circle-outline"></ha-icon>${label}</div>`;
    }
    const isArmed = opts.armed === action;
    return html`<button type="button" class="action-alert" ?data-armed=${isArmed}
      aria-pressed=${isArmed ? "true" : "false"}
      @keydown=${(e: KeyboardEvent) => {
        if (e.repeat && (e.key === "Enter" || e.key === " ")) e.preventDefault();
      }}
      @click=${(e: Event) => { e.stopPropagation(); opts.onPress(action); }}>
      <ha-icon icon="mdi:alert-circle-outline"></ha-icon>${label}
      <span class="action-alert-hint" aria-live="polite">${localize(isArmed ? "care.tap_again" : "care.tap_to_start")}</span>
    </button>`;
  });
}

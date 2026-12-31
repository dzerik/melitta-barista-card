// Question before a machine recipe is written; it replaces the form in the edit dialog.

import { html, nothing, type TemplateResult } from "lit";
import { displayNameFor } from "../format";
import { localize } from "../localize/localize";
import type { RecipeChange } from "../machine-recipe";

export interface MachineQuestionProps {
  ask: "save" | "reset";
  drink: string;
  changes: RecipeChange[];
  ready: boolean;
  busy: boolean;
  failed: boolean;
  onBack: () => void;
  onConfirm: () => void;
}

const LABELS: Record<string, string> = { portion_ml: "portion", blend: "bean_hopper" };

function renderChange({ family, milk, from, to }: RecipeChange): TemplateResult {
  const value = (v: string | number) => {
    if (family === "portion_ml") return localize("freestyle.portion_value", { value: v });
    if (milk) return displayNameFor("milk_mode", v === "none" ? "milk_froth" : "warm_milk");
    return displayNameFor(family, String(v));
  };
  return html`
    <div class="change-row">
      <dt>${localize(`freestyle.${milk ? "milk_mode" : LABELS[family] ?? family}`)}</dt>
      <dd>
        ${from === undefined ? nothing : html`<del>${value(from)}</del>
          <ha-icon icon="mdi:arrow-right" aria-hidden="true"></ha-icon>`}
        <ins>${value(to)}</ins>
      </dd>
    </div>`;
}

export function renderMachineQuestion(p: MachineQuestionProps): TemplateResult {
  const save = p.ask === "save";
  const groups = save
    ? ([1, 2] as const).map(n => ({ n, rows: p.changes.filter(c => c.component === n) })).filter(g => g.rows.length)
    : [];
  return html`
    <div class="edit-body">
      <p class="change-question">
        ${localize(save ? "edit_dialog.confirm_save" : "edit_dialog.confirm_reset", { drink: p.drink })}
      </p>
      ${groups.map(({ n, rows }) => html`
        <section class="change-group">
          <h4>${localize("freestyle.component", { n })}</h4>
          <dl>${rows.map(renderChange)}</dl>
        </section>`)}
      ${p.failed ? html`<p class="change-error" role="alert">${localize("edit_dialog.machine_failed")}</p>` : nothing}
    </div>
    <div class="edit-footer">
      <button type="button" class="edit-btn-cancel" data-action="back" ?disabled=${p.busy} @click=${() => p.onBack()}>
        ${localize("common.cancel")}
      </button>
      <button type="button" class="edit-btn-save" data-action="confirm-machine"
        ?disabled=${!p.ready || p.busy || (save && !p.changes.length)} @click=${() => p.onConfirm()}>
        ${p.busy ? "..." : localize(save ? "edit_dialog.save_machine" : "edit_dialog.reset")}
      </button>
    </div>`;
}

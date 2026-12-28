// Name/caption dialog of a favorite, in the look of the DirectKey edit dialog.

import { html, TemplateResult } from "lit";
import type { EditDraft } from "../favorites-controller";
import { localize } from "../localize/localize";

/** The integration rejects longer texts (`invalid_label`); keep `maxlength` below in step. */
export interface FavoriteEditDialogProps {
  draft: EditDraft;
  /** The automatic values, shown while a field is empty. */
  namePlaceholder: string;
  captionPlaceholder: string;
  onName: (value: string) => void;
  onCaption: (value: string) => void;
  onToggleHidden: () => void;
  onSave: () => void;
  onCancel: () => void;
}

export function renderFavoriteEditDialog(p: FavoriteEditDialogProps): TemplateResult {
  const value = (e: Event) => (e.target as HTMLInputElement).value;
  return html`
    <div class="edit-overlay" @click=${() => p.onCancel()}>
      <div class="edit-dialog fav-edit-dialog" @click=${(e: Event) => e.stopPropagation()}>
        <div class="edit-header">
          <span class="edit-title">${localize("favorites.edit_title")}</span>
          <button type="button" class="edit-close" aria-label=${localize("common.cancel")}
            @click=${() => p.onCancel()}>
            <ha-icon icon="mdi:close"></ha-icon>
          </button>
        </div>
        <div class="edit-body fav-edit-body">
          <label class="fav-field">
            <span class="fav-field-label">${localize("favorites.field_name")}</span>
            <input type="text" class="fav-input" maxlength="40"
              .value=${p.draft.name} placeholder=${p.namePlaceholder}
              @input=${(e: Event) => p.onName(value(e))}>
          </label>
          <label class="fav-field">
            <span class="fav-field-label">${localize("favorites.field_caption")}</span>
            <input type="text" class="fav-input" maxlength="40"
              .value=${p.draft.caption} placeholder=${p.captionPlaceholder}
              ?disabled=${p.draft.hidden}
              @input=${(e: Event) => p.onCaption(value(e))}>
          </label>
          <button type="button" class="fav-hide-btn" ?data-active=${p.draft.hidden}
            @click=${() => p.onToggleHidden()}>
            ${p.draft.hidden ? localize("favorites.show_caption") : localize("favorites.hide_caption")}
          </button>
        </div>
        <div class="edit-footer">
          <button type="button" class="edit-btn-cancel" @click=${() => p.onCancel()}>
            ${localize("common.cancel")}
          </button>
          <button type="button" class="edit-btn-save" @click=${() => p.onSave()}>
            ${localize("common.save")}
          </button>
        </div>
      </div>
    </div>
  `;
}

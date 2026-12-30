// Read-only recipe view, opened by a long press on a drink tile.

import { html, nothing, type TemplateResult } from "lit";
import {
  freestyleHoppers,
  parameterEnabledFor,
  parameterRendered,
  type ResolvedParameters,
} from "../contract-wiring";
import { displayNameFor, INTENSITY_DOTS } from "../format";
import { dispensedRecipe } from "../freestyle-cup";
import { localize } from "../localize/localize";
import { displayedMilkMode, type ComponentSpec, type RecipeComponents } from "../recipe";

export interface RecipeDetailsProps {
  label: string;
  /** null = the machine has not reported this composition yet. */
  recipe: RecipeComponents | null;
  vocab: ResolvedParameters;
  icon: unknown;
  onClose: () => void;
  /** null = this drink cannot be edited or adapted. */
  onEdit: (() => void) | null;
}

const volume = (value: number) => localize("freestyle.portion_value", { value });

function renderIngredient(spec: ComponentSpec, vocab: ResolvedParameters): TemplateResult {
  const applies = (family: string) =>
    parameterRendered(vocab, family) && parameterEnabledFor(vocab, family, spec.process);
  const fact = (label: string, value: unknown) => html`
    <div class="details-fact"><dt>${label}</dt><dd>${value}</dd></div>`;
  const dots = INTENSITY_DOTS[spec.intensity];
  return html`
    <li class="details-ingredient">
      <div class="details-ingredient-head">
        <span>${displayNameFor("process", spec.process)}</span>
        <span class="details-ml">${volume(spec.portion_ml)}</span>
      </div>
      <dl class="details-facts">
        ${spec.process === "milk" && applies("milk_mode")
          ? fact(localize("freestyle.milk_mode"), spec.milk_mode === null ? localize("state.unknown") : displayNameFor("milk_mode", displayedMilkMode(spec))) : nothing}
        ${applies("intensity") ? fact(localize("freestyle.intensity"), html`
          ${displayNameFor("intensity", spec.intensity)}
          ${dots ? html`<span class="intensity-dots" aria-hidden="true">
            ${[1, 2, 3, 4, 5].map(n => html`<span class="intensity-dot" ?data-on=${n <= dots}></span>`)}
          </span>` : nothing}`) : nothing}
        ${applies("aroma") ? fact(localize("freestyle.aroma"), displayNameFor("aroma", spec.aroma)) : nothing}
        ${applies("temperature")
          ? fact(localize("freestyle.temperature"), displayNameFor("temperature", spec.temperature)) : nothing}
        ${applies("shots") ? fact(localize("freestyle.shots"), displayNameFor("shots", spec.shots)) : nothing}
        ${spec.blend && freestyleHoppers(vocab, spec.process).length
          ? fact(localize("freestyle.bean_hopper"), displayNameFor("blend", spec.blend)) : nothing}
      </dl>
    </li>
  `;
}

export function renderRecipeDetails(p: RecipeDetailsProps): TemplateResult {
  const parts = p.recipe ? [p.recipe.c1, p.recipe.c2].filter(c => c.process !== "none") : [];
  const stored = parts.reduce((sum, c) => sum + c.portion_ml, 0);
  const pour = p.recipe && dispensedRecipe(p.recipe, p.vocab);
  const total = pour ? [pour.c1, pour.c2].reduce(
    (sum, c) => sum + (c.process === "none" ? 0 : c.portion_ml), 0,
  ) : 0;
  const editLabel = localize("favorites.edit_tile", { drink: p.label });
  return html`
    <div class="edit-overlay" @click=${() => p.onClose()}>
      <div class="edit-dialog" role="dialog" aria-modal="true" aria-label=${p.label} tabindex="-1"
        @click=${(e: Event) => e.stopPropagation()}>
        <div class="edit-header">
          <span class="edit-title">${p.label}</span>
          ${p.onEdit ? html`
            <button type="button" class="edit-close details-edit" aria-label=${editLabel} title=${editLabel}
              @click=${() => p.onEdit?.()}>
              <ha-icon icon="mdi:pencil"></ha-icon>
            </button>` : nothing}
          <button type="button" class="edit-close" aria-label=${localize("common.cancel")}
            @click=${() => p.onClose()}>
            <ha-icon icon="mdi:close"></ha-icon>
          </button>
        </div>
        <div class="edit-body">
          <figure class="edit-cup">
            <div aria-hidden="true">${p.icon}</div>
            ${parts.length ? html`<figcaption>
              ${total === stored ? volume(stored) : localize("freestyle.actual_volume", { value: volume(total) })}
            </figcaption>` : nothing}
          </figure>
          ${parts.length
            ? html`<ol class="details-ingredients">${parts.map(c => renderIngredient(c, p.vocab))}</ol>`
            : html`<p class="edit-hint">${localize("favorites.error.not_cached")}</p>`}
        </div>
      </div>
    </div>
  `;
}

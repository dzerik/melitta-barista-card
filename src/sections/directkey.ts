// DirectKey quick-brew grid.
//
// Rendered from the resolved DirectKey model (spec §9.3.6, Zone C-L wiring):
// category set and render order come from the model (contract-served order on
// tier 1, the frozen 2.7.0 const order on tier 2), `machine_button: false`
// de-emphasizes the tile (never disables the BLE brew path, rule 3), and
// unknown category tokens are tolerated — served mdi icon, humanized label.
// Without a `model` prop the section builds the legacy model itself, so any
// pre-wiring caller keeps the exact 2.7.0 rendering.

import { html, nothing, TemplateResult } from "lit";
import { renderDrinkIcon } from "../drink-icon";
import type { CupStyle } from "../glass-model";
import { DK_LABELS, type DirectKeyCategory } from "../const";
import { resolveDirectKeyModel, type DirectKeyModel } from "../directkey";
import { directKeyRecipeLabel } from "../directkey-display";
import { INTENSITY_DOTS } from "../format";
import { localize } from "../localize/localize";
import {
  computeIconGeometry,
  type IconSpec,
} from "../icons";
import type { DirectKeyData, DirectKeyRecipe } from "../types";
import { renderFavoriteStar, type StarProps } from "./favorite-star";

export interface DirectKeySectionProps {
  cupStyle?: CupStyle;
  data: DirectKeyData;
  selected: string | null;
  twoCups: boolean;
  /** Resolved model (Zone C-L). Absent → the legacy tier-2 model. */
  model?: DirectKeyModel;
  /**
   * Composition-derived icon specs for the active profile, keyed by category
   * token (UI Contract §2.1 via `recipes/list`). Absent or missing a category
   * → the tile falls back to the generic glyph for that category.
   */
  icons?: Record<string, unknown> | null;
  onCardClick: (cat: string) => void;
  onLongPressStart: (cat: string, recipe: DirectKeyRecipe) => void;
  onLongPressCancel: () => void;
  /** Context menu of a tile (right click or menu key): same view as the long press. */
  onDetails?: (cat: string) => void;
  onToggleTwoCups: () => void;
  /** Favorites are being edited: the tiles neither select, brew nor open the editor. */
  locked?: boolean;
  /** Star state per category token; null (or absent) renders the tile without a star. */
  favoriteFor?: (cat: string) => StarProps | null;
}

/** Render profile slots with configured drink titles and category-based actions. */
export function renderDirectKey(props: DirectKeySectionProps): TemplateResult | typeof nothing {
  const activeRecipes = props.data.profiles[props.data.activeProfile] ?? {};
  if (Object.keys(activeRecipes).length === 0) return nothing;
  const model = props.model ?? resolveDirectKeyModel(null);
  const contractMode = model.source === "contract";

  return html`
    <div class="dk-grid">
      ${model.categories.map(catModel => {
        const cat = catModel.category;
        const recipe = activeRecipes[cat];
        if (!recipe) return nothing;
        const isSelected = props.selected === cat;
        const hasDetails = recipe.c1_process !== undefined && recipe.c1_process !== "none";
        const label = directKeyRecipeLabel(cat, recipe, contractMode);
        const tile = html`
          <button class="dk-card${catModel.machineButton ? "" : " dk-card-nobutton"}"
            ?data-selected=${isSelected}
            ?disabled=${props.locked === true}
            style=${catModel.machineButton ? nothing : "opacity:0.6"}
            @click=${() => props.onCardClick(cat)}
            @pointerdown=${() => props.onLongPressStart(cat, recipe)}
            @pointerup=${() => props.onLongPressCancel()}
            @pointerleave=${() => props.onLongPressCancel()}
            @pointercancel=${() => props.onLongPressCancel()}
            @contextmenu=${(e: Event) => { e.preventDefault(); props.onDetails?.(cat); }}>
            ${renderDkIcon(cat, catModel.icon, props.icons?.[cat], props.cupStyle)}
            ${hasDetails ? renderDkRecipeInfo(recipe) : nothing}
            <span class="dk-card-label">
              ${isSelected
                ? localize("directkey.brew_drink", { drink: label })
                : label}
            </span>
          </button>
        `;
        const star = props.favoriteFor?.(cat) ?? null;
        return star
          ? html`<div class="fav-tile-wrap">${tile}${renderFavoriteStar(star)}</div>`
          : tile;
      })}

      <!-- 2x toggle -->
      <button class="dk-card" ?data-selected=${props.twoCups}
        @click=${() => props.onToggleTwoCups()}>
        <div class="dk-2x">2x</div>
        <span class="dk-card-label">
          ${props.twoCups ? localize("directkey.two_cups_on") : localize("directkey.two_cups")}
        </span>
      </button>

    </div>
  `;
}

/**
 * Tile icon, in preference order:
 *   1. the composition-derived IconSpec for THIS profile's recipe, so a slot
 *      draws what it actually brews rather than a stock picture of its
 *      category — two profiles whose cappuccino differs now look different;
 *   2. the procedural glyph for a known category (the exact 2.7.0 visuals);
 *   3. the served mdi icon for an unknown token (§9.3.2 calls it a fallback);
 *   4. the generic drink glyph.
 */
function renderDkIcon(
  cat: string, mdiIcon: string | null, spec?: unknown, style?: CupStyle,
): TemplateResult {
  // computeIconGeometry is the usability test: coffeeIconSvgFromSpec silently
  // falls back to the DEFAULT glyph on a spec it cannot read, which would be a
  // worse picture than the category glyph this tile already had.
  if (spec && typeof spec === "object"
      && computeIconGeometry(spec as IconSpec, 48) !== null) {
    return renderDrinkIcon(spec as IconSpec, 64, `dk-${cat}`, style);
  }
  const known = DK_LABELS[cat as DirectKeyCategory];
  if (known !== undefined) return renderDrinkIcon(undefined, 64, `dk-${cat}`, style, known);
  if (mdiIcon !== null) {
    return html`<ha-icon class="dk-card-mdi" icon="${mdiIcon}" style="--mdc-icon-size: calc(var(--mbc-scale, 1) * 48px)"></ha-icon>`;
  }
  return renderDrinkIcon(undefined, 64, `dk-${cat}`, style, cat);
}

/**
 * Composition line under the tile icon: one row per real component, with
 * millilitres and — for coffee — intensity dots.
 *
 * Shown unconditionally since 2.12.0. It used to appear only on the selected
 * tile, as an overlay that dimmed the icon to 15%, so reading what a profile
 * slot actually brews meant selecting it and losing sight of the drink.
 */
function renderDkRecipeInfo(recipe: DirectKeyRecipe): TemplateResult | typeof nothing {
  const components: { process: string; intensity: string; ml: number }[] = [];
  if (recipe.c1_process && recipe.c1_process !== "none") {
    components.push({ process: recipe.c1_process, intensity: recipe.c1_intensity, ml: recipe.c1_portion_ml });
  }
  if (recipe.c2_process && recipe.c2_process !== "none") {
    components.push({ process: recipe.c2_process, intensity: recipe.c2_intensity, ml: recipe.c2_portion_ml });
  }
  if (components.length === 0) return nothing;

  return html`
    <div class="dk-recipe-info">
      ${components.map(c => html`
        <div class="dk-recipe-row">
          <span class="dk-recipe-ml">${c.ml}<span class="dk-recipe-ml-unit">ml</span></span>
          ${c.process === "coffee" ? html`
            <span class="intensity-dots">
              ${[1, 2, 3, 4, 5].map(n => html`
                <span class="intensity-dot" ?data-on=${n <= (INTENSITY_DOTS[c.intensity] || 3)}></span>
              `)}
            </span>
          ` : nothing}
        </div>
      `)}
    </div>
  `;
}

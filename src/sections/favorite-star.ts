// Favorite star: an own <button> that sits next to a recipe tile (never inside
// it — nested buttons are invalid HTML), overlaid at the tile's top-left corner
// through the shared `.fav-tile-wrap`.

import { html, TemplateResult } from "lit";

export interface StarProps {
  active: boolean;
  /** Greyed out and inert, e.g. the favorites list is full. */
  disabled: boolean;
  label: string;
  onToggle: () => void;
}

export function renderFavoriteStar(props: StarProps): TemplateResult {
  // The tile next to the star has long-press and click behaviour of its own;
  // none of the star's pointer events may reach it or any wrapper listener.
  const stop = (e: Event) => e.stopPropagation();
  return html`
    <button type="button" class="fav-star"
      ?data-active=${props.active}
      ?disabled=${props.disabled}
      aria-pressed=${props.active ? "true" : "false"}
      aria-label=${props.label}
      title=${props.label}
      @click=${(e: Event) => {
        stop(e);
        if (!props.disabled) props.onToggle();
      }}
      @pointerdown=${stop}
      @pointerup=${stop}>
      <span class="fav-star-glyph" aria-hidden="true">${props.active ? "★" : "☆"}</span>
    </button>
  `;
}

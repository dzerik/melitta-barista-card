// Shared form controls for recipe editing (freestyle section + edit dialog).

import { html, nothing, TemplateResult } from "lit";
import {
  type Process,
  type Intensity,
  type Aroma,
  type Temperature,
  type Shots,
} from "../const";
import {
  resolveParameters,
  activePortionMin,
  parameterEnabledFor,
  parameterRendered,
  type FreestyleVocab,
  type ResolvedParameters,
} from "../contract-wiring";
import { displayNameFor } from "../format";
import { localize } from "../localize/localize";
import { displayedMilkMode, type ComponentSpec, type MilkMode } from "../recipe";

export function renderSegment(
  label: string,
  options: readonly string[],
  value: string,
  onChange: (v: string) => void,
  disabled = false,
  /** Parameter family for family-scoped value labels (spec §6.3.5.7). */
  family = "",
): TemplateResult {
  return html`
    <div class="segment-picker ${disabled ? "freestyle-disabled" : ""}">
      <span class="segment-label">${label}</span>
      <div class="segment-options">
        ${options.map(o => html`
          <button class="segment-opt" ?data-active=${o === value}
            @click=${() => onChange(o)}>${displayNameFor(family, o)}</button>
        `)}
      </div>
    </div>
  `;
}

export function renderPortion(
  label: string, value: number, min: number, max: number, step: number,
  onChange: (v: number) => void, disabled = false,
  /** Range-descriptor unit (spec §6.1.1); null/"ml" keep the localized label. */
  unit: string | null = null,
): TemplateResult {
  const valueLabel = unit === null || unit === "ml"
    ? localize("freestyle.portion_value", { value })
    : `${value} ${unit}`;
  const fill = max > min ? Math.min(100, Math.max(0, (value - min) / (max - min) * 100)) : 0;
  return html`
    <div class="portion-row ${disabled ? "freestyle-disabled" : ""}">
      <div class="portion-header">
        <span class="portion-label">${label}</span>
        <span class="portion-value">${valueLabel}</span>
      </div>
      <input type="range" class="portion-slider" style="--mbc-fill: ${fill}%"
        aria-label=${label} aria-valuetext=${valueLabel} ?disabled=${disabled}
        min=${min} max=${max} step=${step} .value=${String(value)}
        @input=${(e: Event) => onChange(parseInt((e.target as HTMLInputElement).value) || 0)} />
    </div>
  `;
}

export interface ComponentFormOptions {
  title: string;
  containerClass: string;
  spec: ComponentSpec;
  onChange: (patch: Partial<ComponentSpec>) => void;
  /** Second component: allows process "none", portion may go down to 0. */
  allowNoneProcess: boolean;
  /** Dialog uses the long "Temperature" label, freestyle the short "Temp". */
  longTemperatureLabel?: boolean;
  /** Leave out settings that do not apply to the process instead of dimming them. */
  hideInactive?: boolean;
  /** Only Freestyle brewing accepts hopper overrides. */
  hopperOptions?: readonly string[];
  /**
   * Resolved contract parameters (UI Contract §6.1.5 three-tier fallback,
   * Zone C-F) — a ResolvedParameters carries per-family `applies_to` and
   * scope-rendering metadata; a plain FreestyleVocab (pre-catalog caller)
   * keeps the legacy hardcoded rules. Omitted → legacy const.ts option lists
   * and PORTION_LIMITS, byte-identical to the pre-contract behaviour.
   */
  vocab?: FreestyleVocab | ResolvedParameters;
}

/** Render shared Freestyle/DirectKey controls without mutating inactive values. */
export function renderComponentForm(opts: ComponentFormOptions): TemplateResult {
  const { spec, onChange, allowNoneProcess } = opts;
  const vocab = opts.vocab ?? resolveParameters(null);
  const isNone = spec.process === "none";
  const limits = allowNoneProcess ? vocab.limits.c2 : vocab.limits.c1;
  const min = isNone ? limits.min : activePortionMin(vocab, allowNoneProcess ? "c2" : "c1");
  const processes = allowNoneProcess ? vocab.processesWithNone : vocab.processes;
  // applies_to filtering per component process (§6.1.1); legacy vocabs fall
  // back to the historical coffee-only rule inside parameterEnabledFor.
  const enabled = (family: string): boolean => parameterEnabledFor(vocab, family, spec.process);
  const noneInactive = allowNoneProcess && isNone;
  const inactive = (family: string): boolean => family === "portion_ml" ? noneInactive
    : (family === "temperature" && noneInactive) || !enabled(family);
  const shown = (family: string): boolean => parameterRendered(vocab, family)
    && !(opts.hideInactive && family !== "process" && inactive(family));
  const unit = (vocab as Partial<ResolvedParameters>).portionUnit ?? null;

  return html`
    <div class="${opts.containerClass}">
      <div class="component-title">${opts.title}</div>
      ${shown("process")
        ? renderSegment(localize("freestyle.process"), processes, spec.process,
            (v) => onChange({ process: v as Process }), false, "process")
        : nothing}
      ${spec.process === "milk" && shown("milk_mode") && enabled("milk_mode")
        ? renderSegment(localize("freestyle.milk_mode"),
            (vocab as Partial<ResolvedParameters>).milkModes ?? ["warm_milk", "milk_froth"],
            spec.milk_mode === null ? "" : displayedMilkMode(spec), (v) => onChange({ milk_mode: v as MilkMode }), false, "milk_mode")
        : nothing}
      ${shown("portion_ml")
        ? renderPortion(localize("freestyle.portion"), spec.portion_ml, min, limits.max, limits.step,
            (v) => onChange({ portion_ml: v }), inactive("portion_ml"), unit)
        : nothing}
      ${opts.hopperOptions?.length
        ? renderSegment(localize("freestyle.bean_hopper"), opts.hopperOptions, spec.blend ?? "hopper_1",
            (blend) => onChange({ blend }), false, "blend")
        : nothing}
      ${shown("intensity")
        ? renderSegment(localize("freestyle.intensity"), vocab.intensities, spec.intensity,
            (v) => onChange({ intensity: v as Intensity }), inactive("intensity"), "intensity")
        : nothing}
      ${shown("aroma")
        ? renderSegment(localize("freestyle.aroma"), vocab.aromas, spec.aroma,
            (v) => onChange({ aroma: v as Aroma }), inactive("aroma"), "aroma")
        : nothing}
      ${shown("temperature")
        ? renderSegment(localize(opts.longTemperatureLabel ? "freestyle.temperature" : "freestyle.temp"),
            vocab.temperatures, spec.temperature,
            (v) => onChange({ temperature: v as Temperature }),
            inactive("temperature"), "temperature")
        : nothing}
      ${shown("shots")
        ? renderSegment(localize("freestyle.shots"), vocab.shots, spec.shots,
            (v) => onChange({ shots: v as Shots }), inactive("shots"), "shots")
        : nothing}
    </div>
  `;
}

// Machine settings section (spec §9.1, Zone C-J).
//
// Two render paths, chosen by the resolved model (settings-catalog.ts):
// - Contract mode (§9.1.6): grouped entries from `contract.settings` with
//   writable level controls for numbers, select rows, and the
//   §9.1.4 label/level chains (server strings → bundle → humanized token).
// - Legacy mode (tier 2, and the pre-wiring default when no resolved model
//   is passed): switches, read-only numbers, and Melitta timer presets
//   supplied by the live select entities.

import { html, nothing, TemplateResult } from "lit";
import { MELITTA_TIMERS, SWITCH_KEYS, NUMBER_KEYS, SWITCH_META, NUMBER_META } from "../const";
import type { SettingEntry } from "../contract";
import { localize, localizeOptional } from "../localize/localize";
import { serverString } from "../server-i18n";
import { isRealState } from "../machine-state";
import {
  numberBounds,
  numberValueLabel,
  settingDescription,
  settingGroupLabel,
  settingIcon,
  settingLabel,
  settingLevelLabel,
  settingOptionLabel,
  timerOptionLabel,
  type ResolvedSettings,
} from "../settings-catalog";

interface EntityLike {
  state: string;
  attributes: Record<string, unknown>;
}

export interface SettingsSectionProps {
  getEntity: (domain: string, key: string) => EntityLike | undefined;
  onToggle: (key: string, turnOn: boolean) => void;
  /**
   * Resolved settings model (Zone C-L wiring). Absent/null → the legacy
   * 2.7.0 render path, so the card behaves identically until wired.
   */
  resolved?: ResolvedSettings | null;
  isMelitta?: boolean;
  /** Contract mode: write a number entity (`number.set_value`). */
  onSetNumber?: (entitySuffix: string, value: number) => void;
  /** Contract mode: write a select entity with the SERVED label (§9.1.6.4). */
  onSelectOption?: (entitySuffix: string, option: string) => void;
}

// ---------------------------------------------------------------------------
// Settings without a descriptor (§5.3.6 tier 2/3)
// ---------------------------------------------------------------------------

function renderLegacy(
  props: SettingsSectionProps,
  switchKeys: readonly (typeof SWITCH_KEYS)[number][],
  numberKeys: readonly (typeof NUMBER_KEYS)[number][],
): TemplateResult | typeof nothing {
  const timers = props.isMelitta ? MELITTA_TIMERS.flatMap(key => {
    const select = props.getEntity("select", key);
    const icon = key === "auto_off_after" ? "mdi:timer-off-outline" : "mdi:leaf";
    if (select) {
      return [renderSelectEntry({
        setting: key, control: "select", group: "power", icon, writable: true,
        entity: {domain: "select", entity_suffix: key},
      }, select, props)];
    }
    const oldDomain = key === "auto_off_after" ? "number" : "switch";
    return props.getEntity(oldDomain, key) ? [renderLegacyTimer(key, icon)] : [];
  }) : [];
  const switchCards = switchKeys.map((key) => {
    if (props.isMelitta && key === "energy_saving") return nothing;
    const entity = props.getEntity("switch", key);
    if (!entity) return nothing;
    const isOn = entity.state === "on";
    const meta = SWITCH_META[key];
    return html`
      <div class="setting-card">
        <ha-icon class="setting-icon" icon="${meta.icon}"></ha-icon>
        <div class="setting-info">
          <div class="setting-label">${localize(`settings.switches.${key}.label`)}</div>
          <div class="setting-desc">${localize(`settings.switches.${key}.desc`)}</div>
        </div>
        ${isRealState(entity.state) ? html`<button class="toggle-track" ?data-on=${isOn}
          @click=${() => props.onToggle(key, !isOn)}>
          <span class="toggle-thumb"></span>
        </button>` : html`<span class="setting-value">—</span>`}
      </div>
    `;
  });

  const numberCards = numberKeys.map((key) => {
    if (props.isMelitta && key === "auto_off_after") return nothing;
    const entity = props.getEntity("number", key);
    if (!entity) return nothing;
    const meta = NUMBER_META[key];
    const val = isRealState(entity.state) ? parseFloat(entity.state) : NaN;
    let display: string;
    if (Number.isNaN(val)) {
      display = "—";
    } else if (meta.format === "level") {
      display = localizeOptional(`settings.levels.${key}.${val}`) ?? String(val);
    } else {
      display = localize("settings.minutes", { value: val });
    }
    return html`
      <div class="setting-card">
        <ha-icon class="setting-icon" icon="${meta.icon}"></ha-icon>
        <div class="setting-info">
          <div class="setting-label">${localize(`settings.numbers.${key}.label`)}</div>
          <div class="setting-desc">${localize(`settings.numbers.${key}.desc`)}</div>
        </div>
        <span class="setting-value">${display}</span>
      </div>
    `;
  });

  if (!timers.length && switchCards.every(c => c === nothing) && numberCards.every(c => c === nothing)) {
    return nothing;
  }

  return html`
    <div class="section-title">${localize("settings.title")}</div>
    <div class="settings-grid">
      ${timers}
      ${switchCards}
      ${numberCards}
    </div>
  `;
}

// ---------------------------------------------------------------------------
// Contract path (§9.1.6)
// ---------------------------------------------------------------------------

function renderLegacyTimer(key: string, icon: string): TemplateResult {
  return html`<div class="setting-card">
    <ha-icon class="setting-icon" icon=${icon}></ha-icon>
    <div class="setting-info">
      <div class="setting-label">${settingLabel(key)}</div>
      <div class="setting-desc">${localize("settings.timer_upgrade", {version: "0.97.0"})}</div>
    </div>
  </div>`;
}

function entryHeader(entry: SettingEntry, desc = settingDescription(entry.setting)): TemplateResult {
  return html`
    <ha-icon class="setting-icon" icon="${settingIcon(entry)}"></ha-icon>
    <div class="setting-info">
      <div class="setting-label">${settingLabel(entry.setting)}</div>
      ${desc !== null ? html`<div class="setting-desc">${desc}</div>` : nothing}
    </div>
  `;
}

function renderSwitchEntry(
  entry: SettingEntry, entity: EntityLike, props: SettingsSectionProps,
): TemplateResult {
  const isOn = entity.state === "on";
  if (!isRealState(entity.state)) return html`<div class="setting-card">${entryHeader(entry)}<span class="setting-value">—</span></div>`;
  const control = entry.writable
    ? html`
        <button class="toggle-track" ?data-on=${isOn}
          @click=${() => props.onToggle(entry.entity.entity_suffix, !isOn)}>
          <span class="toggle-thumb"></span>
        </button>
      `
    : html`<span class="setting-value">
        ${settingLevelLabel(entry.setting, isOn ? "on" : "off", isOn ? 1 : 0)}
      </span>`;
  return html`<div class="setting-card">${entryHeader(entry)}${control}</div>`;
}

function renderNumberEntry(
  entry: SettingEntry, entity: EntityLike, props: SettingsSectionProps,
): TemplateResult {
  const val = isRealState(entity.state) ? parseFloat(entity.state) : NaN;
  const writable = entry.writable && props.onSetNumber !== undefined;
  const onSet = props.onSetNumber;
  const suffix = entry.entity.entity_suffix;

  if (writable && entry.levels && entry.levels.length > 0) {
    // Discrete ladder → writable level control (segmented picker).
    return html`
      <div class="setting-card">
        ${entryHeader(entry)}
        <div class="segment-options setting-levels">
          ${entry.levels.map((level) => html`
            <button class="segment-opt" ?data-active=${level.value === val}
              @click=${() => onSet!(suffix, level.value)}>
              ${settingLevelLabel(entry.setting, level.token, level.value)}
            </button>
          `)}
        </div>
      </div>
    `;
  }

  if (writable) {
    // Plain numeric control; display hint is advisory (§9.1.1). Entity
    // attributes win the min/max/step cross-check (§9.1.6.5).
    const bounds = numberBounds(entry, entity.attributes);
    const commit = (e: Event) => {
      const v = (e.target as HTMLInputElement).valueAsNumber;
      if (!Number.isNaN(v)) onSet!(suffix, v);
    };
    const input = entry.display === "slider"
      ? html`
          <input type="range" class="portion-slider setting-num-input"
            min=${bounds.min ?? nothing} max=${bounds.max ?? nothing}
            step=${bounds.step ?? nothing}
            .value=${Number.isNaN(val) ? "" : String(val)} @change=${commit} />
        `
      : html`
          <input type="number" class="setting-num-input"
            min=${bounds.min ?? nothing} max=${bounds.max ?? nothing}
            step=${bounds.step ?? nothing}
            .value=${Number.isNaN(val) ? "" : String(val)} @change=${commit} />
        `;
    return html`
      <div class="setting-card">
        ${entryHeader(entry)}
        <span class="setting-value">${Number.isNaN(val) ? "—" : numberValueLabel(entry, val)}</span>
        ${input}
      </div>
    `;
  }

  // Read-only (writable: false, or the write path is not wired).
  return html`
    <div class="setting-card">
      ${entryHeader(entry)}
      <span class="setting-value">${Number.isNaN(val) ? "—" : numberValueLabel(entry, val)}</span>
    </div>
  `;
}

function renderSelectEntry(
  entry: SettingEntry, entity: EntityLike, props: SettingsSectionProps,
): TemplateResult {
  const options = entry.options ?? [];
  const isTimer = props.isMelitta && MELITTA_TIMERS.some(key => key === entry.setting);
  const liveOptions = entity.attributes.options;
  const labels = isTimer && Array.isArray(liveOptions)
    ? liveOptions.filter((label): label is string => typeof label === "string")
    : options.map(o => o.label);
  const displayLabel = (label: string) => {
    if (isTimer) return timerOptionLabel(label);
    const option = options.find(o => o.label === label);
    return option ? settingOptionLabel(entry.setting, option) : label;
  };
  const available = isRealState(entity.state);
  const writable = entry.writable && props.onSelectOption !== undefined
    && (!isTimer || (available && labels.length > 0));
  const onSelect = props.onSelectOption;
  const suffix = entry.entity.entity_suffix;

  const control = writable
    ? html`
        <select class="setting-select"
          @change=${(e: Event) => onSelect!(suffix, (e.target as HTMLSelectElement).value)}>
          ${isTimer && !labels.includes(entity.state)
            ? html`<option disabled selected>${displayLabel(entity.state)}</option>` : nothing}
          ${labels.map(label => html`
            <option value=${label} .selected=${label === entity.state}>
              ${displayLabel(label)}
            </option>
          `)}
        </select>
      `
    : html`<span class="setting-value">
        ${available ? displayLabel(entity.state) : "—"}
      </span>`;
  // Legacy bundle descriptions can claim that every duration is in minutes.
  const description = isTimer ? serverString(`settings.${entry.setting}.description`) ?? null
    : settingDescription(entry.setting);
  return html`<div class="setting-card">${entryHeader(entry, description)}${control}</div>`;
}

function renderContractEntry(
  entry: SettingEntry, props: SettingsSectionProps,
): TemplateResult | typeof nothing {
  // §9.1.6 rule 2 re-checked at render time: contract presence never
  // overrides entity absence (the resolver filtered on a snapshot).
  const entity = props.getEntity(entry.entity.domain, entry.entity.entity_suffix);
  if (!entity) return nothing;
  if (props.isMelitta && ((entry.setting === "energy_saving" && entry.control === "switch") ||
      (entry.setting === "auto_off_after" && entry.control === "number"))) {
    return renderLegacyTimer(entry.setting, settingIcon(entry));
  }
  switch (entry.control) {
    case "switch": return renderSwitchEntry(entry, entity, props);
    case "number": return renderNumberEntry(entry, entity, props);
    case "select": return renderSelectEntry(entry, entity, props);
    default: return nothing; // unknown control kind (open set, §9.1.1)
  }
}

function renderContract(
  props: SettingsSectionProps, resolved: Extract<ResolvedSettings, { mode: "contract" }>,
): TemplateResult | typeof nothing {
  if (resolved.groups.length === 0) return nothing;
  return html`
    <div class="section-title">${localize("settings.title")}</div>
    ${resolved.groups.map((group) => html`
      <div class="maint-group-title settings-group-title">${settingGroupLabel(group.group)}</div>
      <div class="settings-grid">
        ${group.entries.map((entry) => renderContractEntry(entry, props))}
      </div>
    `)}
  `;
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

export function renderSettings(props: SettingsSectionProps): TemplateResult | typeof nothing {
  const resolved = props.resolved;
  if (resolved?.mode === "contract") return renderContract(props, resolved);
  if (resolved?.mode === "hidden") return nothing;
  if (resolved?.mode === "legacy") {
    return renderLegacy(props, resolved.switches, resolved.numbers);
  }
  // Direct section callers can also resolve available entities during render.
  return renderLegacy(props, SWITCH_KEYS, NUMBER_KEYS);
}

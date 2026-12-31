import { LitElement, html, nothing, PropertyValues, CSSResultGroup } from "lit";
import { customElement, eventOptions, property, state } from "lit/decorators.js";
import type { HomeAssistant } from "custom-card-helpers";
import {
  CARD_VERSION,
  SWITCH_KEYS,
  MELITTA_TIMERS,
  NUMBER_KEYS,
  CLEANING_ACTIONS,
  FILTER_ACTIONS,
  OTHER_ACTIONS,
  LONG_PRESS_MS,
  MAINT_BUSY_RESET_MS,
} from "./const";
import type {
  MelittaCardConfig,
  DirectKeyRecipe,
  DirectKeyData,
  MaintenanceAction,
} from "./types";
import {
  defaultRecipe,
  fromDkRecipe,
  fromRecipeFields,
  hasRecipeFields,
  type RecipeComponents,
  type ComponentSpec,
} from "./recipe";
import { renderComponentForm, renderPortion } from "./sections/controls";
import {
  renderNoDevice,
  renderHeader,
  renderOfflineBody,
  renderStatus,
  renderBrewingView,
} from "./sections/status";
import { renderDirectKey } from "./sections/directkey";
import { renderRecipeDetails } from "./sections/recipe-details";
import { renderMachineQuestion } from "./sections/machine-question";
import { isMachineRecipe, recipeChanges } from "./machine-recipe";
import { renderRecipes, renderProfileTabs } from "./sections/recipes";
import { renderFavorites, renderFavoriteIcon } from "./sections/favorites";
import { renderFavoriteEditDialog } from "./sections/favorite-edit-dialog";
import { BrewGuard } from "./brew-guard";
import { FavoritesController, favoritesView, liveFor, profileModel } from "./favorites-controller";
import { recipeCatalogName, recipeSourceForName, supportsFavorites, type DirectKeyCategory } from "./favorites";
import { renderCareReadings, renderReadings, visibleReadings } from "./sections/retained";
import { careNotices } from "./care-notices";
import { CareArm, careTarget, pressCareAction, type CareTargetContext } from "./care-start";
import { renderCareAlerts } from "./sections/care-alerts";
import { renderStats } from "./sections/stats";
import { myCoffeeSlots, type MyCoffeeSlot } from "./mycoffee";
import { renderMaintenance } from "./sections/maintenance";
import { renderSettings } from "./sections/settings";
import { computeMachineStatus, type MachineStatus } from "./machine-state";
import {
  readBridgeAttrs,
  readStatusTokens,
  noteBridgeUpdate,
  fetchUiContract,
  readContractSettings,
  type ActionEntry,
  type BridgeAttrs,
  type StatusTokens,
  type UiContract,
} from "./contract";
import {
  resolveParameters,
  freestyleHoppers,
  contractAllowsFreestyle,
  iconSpecForRecipe,
} from "./contract-wiring";
import {
  resolveActionCatalog,
  needsConfirm,
  planActionInvocation,
} from "./action-catalog";
import {
  fetchServerStrings,
  setServerStrings,
  resetServerStrings,
  stringsVersionStale,
} from "./server-i18n";
import { buildBrandBadge } from "./brand-badge";
import { renderDrinkIcon } from "./drink-icon";
import { normalizeCupStyle } from "./glass-model";
import { brewEventIcon, freestylePreviewSpec } from "./freestyle-preview";
import { dispensedRecipe, editIngredient, freestyleCup, missingPortion } from "./freestyle-cup";
import * as api from "./api";
import {
  parseDirectKeyData,
  resolveDirectKeyModel,
  type DirectKeyModel,
} from "./directkey";
import { buildProfileTabs, directKeyCategoryLabel, directKeyRecipeLabel } from "./directkey-display";
import { resolveProfileSlots } from "./profile";
import { resolveSettings } from "./settings-catalog";
import { localize, setLanguage, getLanguage } from "./localize/localize";
import { detectMelittaDevices, normalizeScale } from "./utils";
import { OfflineMenu } from "./offline-menu";
import { cardStyles } from "./styles";
import "./editor";
import "./sommelier";
import { profileOptionForSlot } from "./profile";

/** The drink whose composition is shown; its values are read live on every render. */
type DetailsTarget =
  | { kind: "directkey"; category: string; profileId: number }
  | { kind: "recipe"; name: string }
  | { kind: "mycoffee"; slot: number; label: string }
  | { kind: "favorite"; id: string };

interface SettingsRegistry {
  entities?: Record<string, {device_id?: string; platform?: string; translation_key?: string; unique_id?: string}>;
  devices?: Record<string, {manufacturer?: string}>;
}

@customElement("melitta-barista-card")
export class MelittaBaristaCard extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;
  @state() private _config!: MelittaCardConfig;
  @state() private _resolvedPrefix: string | null = null;

  // Freestyle form
  @state() private _fsName = "Custom";
  @state() private _fsRecipe: RecipeComponents = defaultRecipe();
  @state() private _fsCupMl: number | null = null;
  /** Native modes initialize each component once; subsequent editing is local. */
  private _fsMilkModeSeeded = new Set<string>();

  // DirectKey state (category tokens are an open set in contract mode, §9.3.6)
  @state() private _selectedDk: string | null = null;
  @state() private _armedSlot: string | null = null;
  @state() private _armedRecipe: string | null = null;
  private _selectionEntry?: string;
  private _selectionProfile?: number;
  private _selectionPrefix?: string | null;
  private _detached = false;
  @state() private _twoCups = false;
  // Recipe details (long press)
  @state() private _details: (DetailsTarget & { prefix: string; entryId: unknown }) | null = null;
  // Recipe edit dialog; without a category the draft is brewed once or saved on the machine
  @state() private _editDk: {
    category: string | null;
    label: string;
    profileId: number;
    prefix: string;
    entryId: unknown;
    /** Machine recipe behind the draft, and the favorite it was opened from. */
    recipeName?: string;
    favoriteId?: string;
  } | null = null;
  @state() private _editState: RecipeComponents | null = null;
  @state() private _editSaving = false;
  /** Question shown in place of the form before a machine recipe is written. */
  @state() private _editAsk: "save" | "reset" | null = null;
  @state() private _editFailed = false;

  // Maintenance
  @state() private _confirmKey: string | null = null;
  @state() private _busyKey: string | null = null;
  private _careArm = new CareArm(() => this.requestUpdate());

  // Long press
  private _dkLongPressTimer: ReturnType<typeof setTimeout> | null = null;
  private _dkLongPressTriggered = false;
  /** The pointer that opened the details is still down; its click belongs to the long press. */
  private _releasePending = false;

  // Derived (non-reactive) device info
  private _detectedName: string | null = null;
  private _brewEventId: string | null = null;
  private _activeBrew: { started: string; name: string; icon: ReturnType<typeof brewEventIcon> } | null = null;
  private _trackedIds: string[] = [];
  private _trackedPrefix: string | null = null;

  // UI Contract v1 (spec §2.3): bridge/tokens re-read every willUpdate (not
  // sticky), contract document session-cached inside fetchUiContract.
  @state() private _contract: UiContract | null = null;
  private _offline = false;
  private _menu = new OfflineMenu();
  private _bridge: BridgeAttrs | null = null;
  private _tokens: StatusTokens | null = null;
  private _contractFetchInFlight = false;

  // Server-served display strings (spec §6.3, v2 amendment): fetched only in
  // token mode, re-fetched on the §6.3.2 triggers — first activation, HA
  // locale change, contract_fingerprint change (which rides the same
  // noteBridgeUpdate path as the contract refetch). `strings_version` is the
  // cache key inside fetchServerStrings; the fingerprint trigger completes
  // only once the refetched contract's strings_version lands (see
  // _updateServerStrings and stringsVersionStale).
  private _i18nLocale: string | null = null;
  private _i18nFingerprint: string | null = null;
  private _i18nFetchInFlight = false;
  private _serverStringsActive = false;
  /** Contract fingerprint the current _trackedIds were built against. */
  private _trackedContractFp: string | null = null;

  // Resolved DirectKey model (§9.3.6), memoized per contract document —
  // consulted several times per render (profile select anchor, active-profile
  // attribute, tabs, grid, tracked ids).
  /** Per-profile DirectKey icon specs from `recipes/list`, or null before the
   *  first successful fetch. Keyed by profile id, then by category token. */
  private _dkIcons: Record<number, Record<string, unknown>> | null = null;
  /** Signature of the DirectKey attribute the cached icons were fetched for. */
  private _dkIconsFor: string | null = null;
  private _dkIconsInFlight = false;
  private _dkModelFor: UiContract | null = null;
  private _dkModelCached: DirectKeyModel | null = null;
  private readonly _brewGuard = new BrewGuard();
  private _fav = new FavoritesController(
    () => this.requestUpdate(), () => this._clearDrinkSelection(), this._brewGuard);
  private _favProfilesCache:
    (ReturnType<typeof profileModel> & { tabs: ReturnType<typeof buildProfileTabs> | null }) | null = null;

  private _dkModel(): DirectKeyModel {
    if (this._dkModelCached === null || this._dkModelFor !== this._contract) {
      this._dkModelFor = this._contract;
      this._dkModelCached = resolveDirectKeyModel(this._contract);
    }
    return this._dkModelCached;
  }

  public connectedCallback(): void {
    super.connectedCallback();
    this._detached = false;
    // A re-attached card re-subscribes without waiting for a hass change.
    if (this.hass && this._config) this._syncFavorites();
  }

  public disconnectedCallback(): void {
    this._detached = true;
    this._clearDrinkSelection();
    super.disconnectedCallback();
    this._cancelDkLongPress();
    this._fav.disconnect();
    this._careArm.disarm();
  }

  public static getConfigElement(): HTMLElement {
    return document.createElement("melitta-barista-card-editor");
  }

  public static getStubConfig(hass: HomeAssistant): Record<string, unknown> {
    const devices = detectMelittaDevices(hass);
    return {
      entity_prefix: devices.length > 0 ? devices[0].prefix : "",
      name: devices.length > 0 ? devices[0].name : "Melitta Barista",
      show_recipes: true,
      show_settings: false,
      compact: false,
    };
  }

  /** Apply card configuration and discard edits belonging to the previous target. */
  public setConfig(config: MelittaCardConfig): void {
    this._cancelDkLongPress();
    this._careArm.disarm();
    this._closeEditDialog();
    this._details = null;
    this._config = {
      ...config,
      show_header: config.show_header !== false,
      show_status: config.show_status !== false,
      show_recipes: config.show_recipes !== false,
      show_profiles: config.show_profiles !== false,
      show_favorites: config.show_favorites !== false,
      show_freestyle: config.show_freestyle || false,
      show_settings: config.show_settings || false,
      show_stats: config.show_stats || false,
      show_maintenance: config.show_maintenance || false,
      compact: config.compact || false,
      scale: normalizeScale(config.scale),
      cup_style: normalizeCupStyle(config.cup_style),
    };
    this._activeBrew = null;
    this._brewEventId = null;
    this._resolvedPrefix = null;
    this._detectedName = null;
    this._trackedIds = [];
    this._trackedPrefix = null;
    this._contract = null;
    this._bridge = null;
    this._tokens = null;
    this._i18nLocale = null;
    this._i18nFingerprint = null;
    this._trackedContractFp = null;
    this._dkModelFor = null;
    this._dkModelCached = null;
    this._dkIcons = null;
    this._dkIconsFor = null;
  }

  public getCardSize(): number {
    if (!this._config) return 5;
    if (this._config.compact) return 3;
    let size = 5;
    if (this._config.show_freestyle) size += 4;
    if (this._config.show_sommelier) size += 2;
    if (this._config.show_stats) size += 3;
    if (this._config.show_maintenance) size += 4;
    if (this._config.show_settings) size += 2;
    return size;
  }

  public getGridOptions() {
    return { rows: this.getCardSize(), columns: 6, min_rows: 2, min_columns: 3 };
  }

  /** Pure: never mutates state. Resolution happens in willUpdate(). */
  private _getPrefix(): string | null {
    return this._config?.entity_prefix || this._resolvedPrefix;
  }

  protected shouldUpdate(changedProps: PropertyValues): boolean {
    // Any config or internal @state change always renders — no fragile
    // per-property whitelist.
    if (changedProps.size > 1 || !changedProps.has("hass")) return true;
    const oldHass = changedProps.get("hass") as HomeAssistant | undefined;
    if (!oldHass || oldHass.connected !== this.hass.connected || oldHass.user?.id !== this.hass.user?.id) return true;
    // The favorites feed is bound to its connection.
    if (api.favConnection(oldHass) !== api.favConnection(this.hass)) return true;
    const oldRegistry = oldHass as HomeAssistant & SettingsRegistry;
    const registry = this.hass as HomeAssistant & SettingsRegistry;
    if (oldRegistry.entities !== registry.entities || oldRegistry.devices !== registry.devices) return true;
    if (oldHass.locale?.language !== this.hass.locale?.language) return true;
    if (this._trackedIds.length === 0) return true;
    if (this._brewEventId && oldHass.states[this._brewEventId] !== this.hass.states[this._brewEventId]) {
      return true;
    }
    // Only hass changed: re-render only when one of our entities changed.
    if (this._trackedIds.some(id => oldHass.states[id] !== this.hass.states[id])) return true;
    const connection = this._entity("sensor", "connection");
    // With a device registry, every entity belonging to this machine is already tracked.
    const device = registry.entities?.[connection?.entity_id ?? ""]?.device_id;
    if (device) return false;
    const entryId = connection?.attributes.entry_id;
    // The status banner also consumes care readings when its action section is hidden.
    const sections = this._config.show_status ? { ...this._config, show_maintenance: true } : this._config;
    const before = visibleReadings(oldHass, entryId, sections);
    const after = visibleReadings(this.hass, entryId, sections);
    return before.length !== after.length || after.some(entity => oldHass.states[entity.entity_id] !== entity);
  }

  protected willUpdate(changedProps: PropertyValues): void {
    if (!this.hass || !this._config) return;
    setLanguage(this.hass);
    // Resolve device prefix once (auto-detect when not configured).
    if (!this._config.entity_prefix && !this._resolvedPrefix && changedProps.has("hass")) {
      const devices = detectMelittaDevices(this.hass);
      if (devices.length > 0) {
        this._resolvedPrefix = devices[0].prefix;
        this._detectedName = devices[0].name;
      }
    }
    const prefix = this._getPrefix();
    if (prefix) this._seedFreestyleMilkModes(prefix);
    const contractFp = this._contract?.contract_fingerprint ?? null;
    const oldRegistry = changedProps.get("hass") as SettingsRegistry | undefined;
    const registryChanged = changedProps.has("hass") &&
      oldRegistry?.entities !== (this.hass as HomeAssistant & SettingsRegistry).entities;
    if (prefix && (this._trackedPrefix !== prefix || this._trackedContractFp !== contractFp || registryChanged)) {
      // Rebuilt on contract change too: catalog entries may anchor on button
      // entities outside the legacy arrays (e.g. factory_reset_settings).
      this._trackedPrefix = prefix;
      this._trackedContractFp = contractFp;
      this._trackedIds = this._buildTrackedIds(prefix);
    }
    this._updateContractBridge(prefix);
    const connection = this._entity("sensor", "connection");
    const state = this._state("state");
    this._offline = this.hass.connected === false || this._bridge?.connected === false ||
      connection?.state === "Disconnected" || connection?.state === "unavailable" ||
      !state || state === "unavailable" || state === "unknown";
    const user = this.hass.user?.id;
    const entry = connection?.attributes.entry_id;
    const persist = !!user && !!entry;
    this._menu.updateScope(JSON.stringify(["melitta-card-menu-v1", user, entry, prefix]), persist);
    if (this._offline) {
      this._cancelDkLongPress();
      this._dkLongPressTriggered = false;
      if (this._editDk) this._closeEditDialog();
      this._details = null;
      this._confirmKey = null;
      this._careArm.disarm();
    } else {
      const pending = this._careArm.armed;
      if (pending) {
        const ctx = this._careContext();
        if (!this._careArm.matches(pending, ctx.scope) || !careTarget(pending, ctx)) this._careArm.disarm();
      }
      const model = this._dkModel();
      const slots = (model.profiles ?? []).flatMap(slot => [
        slot.active_entity_suffix ? this._entity("switch", slot.active_entity_suffix) : undefined,
        slot.name_entity_suffix ? this._entity("text", slot.name_entity_suffix) : undefined,
      ]);
      this._menu.observe([this._entity("select", "recipe"),
        this._entity("select", model.profileSelectSuffix), ...slots], persist);
    }
    this._updateActiveBrew();
    this._syncFavorites();
    // A temporary gap must not erase the last known machine and profile.
    const profile = this._getDirectKeyData()?.activeProfile;
    const previous = changedProps.get("hass") as HomeAssistant | undefined;
    if (prefix !== this._selectionPrefix ||
        (entry && entry !== this._selectionEntry) ||
        (profile !== undefined && profile !== this._selectionProfile) ||
        (changedProps.has("hass") && previous?.user?.id !== user)) {
      this._clearDrinkSelection();
    }
    this._selectionPrefix = prefix;
    if (entry) this._selectionEntry = entry;
    if (profile !== undefined) this._selectionProfile = profile;
    if (this._offline || (this._tokens?.process_token && this._tokens.process_token !== "READY")) {
      this._clearDrinkSelection();
    }
    if (this._armedSlot && (!this.hass.states[this._armedSlot] ||
        this.hass.states[this._armedSlot].state === "unavailable")) this._armedSlot = null;
    if (previous && this._armedRecipe && prefix) {
      const current = this._selectedRecipe();
      const last = previous.states[`select.${prefix}_recipe`]?.state;
      if (current !== last && current !== this._armedRecipe) this._armedRecipe = null;
    }
    if (this._editDk && !this._sameMachine(this._editDk)) this._closeEditDialog();
    if (this._details && (!this._sameMachine(this._details) || !this._detailsModel(this._details))) {
      this._dismissDialogs();
    }
  }

  protected updated(changedProps: PropertyValues): void {
    // Keys must reach the dialog, not the tile behind it that opened it.
    if ((changedProps.has("_details") && this._details) ||
        ((changedProps.has("_editDk") || changedProps.has("_editAsk")) && this._editDk)) {
      this.renderRoot.querySelector<HTMLElement>(".edit-dialog")?.focus();
    }
  }

  private _sameMachine(target: { prefix: string; entryId: unknown }): boolean {
    const prefix = this._getPrefix();
    return target.prefix === prefix &&
      target.entryId === this.hass.states[`sensor.${prefix}_connection`]?.attributes.entry_id;
  }

  /**
   * UI Contract v1 wiring (spec §2.3): re-evaluate token-mode detection on
   * every willUpdate (never sticky — an integration upgraded mid-session is
   * picked up), feed the transient-retry hook, and keep the contract document
   * fresh. All failure handling lives inside fetchUiContract (never throws);
   * a missing/failed contract only degrades contract-derived features.
   */
  private _updateContractBridge(prefix: string | null): void {
    this._bridge = prefix
      ? readBridgeAttrs(this.hass.states[`sensor.${prefix}_connection`]?.attributes)
      : null;
    this._tokens = this._bridge && prefix
      ? readStatusTokens(this.hass.states[`sensor.${prefix}_state`]?.attributes, this._bridge)
      : null;
    if (!this._bridge) {
      // Legacy mode: no contract_version on the connection sensor (or an
      // unsupported one, §5.3.3) — never call the WS command, and clear any
      // installed server strings (§6.3: display falls back to the bundles).
      if (this._contract !== null) this._contract = null;
      if (this._serverStringsActive) {
        this._serverStringsActive = false;
        this._i18nLocale = null;
        this._i18nFingerprint = null;
        resetServerStrings();
      }
      return;
    }
    noteBridgeUpdate(this._bridge);
    this._updateServerStrings(this._bridge);
    this._updateDirectKeyIcons(prefix, this._bridge.entry_id);
    const bridge = this._bridge;
    if (this._contract && this._contract.entry_id !== bridge.entry_id) this._contract = null;
    if (this._contractFetchInFlight) return;
    if (this._contract && this._contract.entry_id === bridge.entry_id && this._contract.contract_fingerprint === bridge.contract_fingerprint) {
      return; // current document already matches the advertised fingerprint
    }
    this._contractFetchInFlight = true;
    fetchUiContract(this.hass, bridge.entry_id, bridge.contract_fingerprint)
      .then((contract) => {
        this._contractFetchInFlight = false;
        // @state assignment: identical reference (session cache) schedules no update.
        if (this._bridge?.entry_id !== bridge.entry_id) { this.requestUpdate(); return; }
        if (contract || bridge.connected) this._contract = contract;
      });
  }

  /**
   * Server-string lifecycle (spec §6.3.2, wired per §8.2 C-I): in token mode,
   * (re)fetch the machine-domain i18n map on first activation, HA locale
   * change, and contract_fingerprint change. fetchServerStrings owns the
   * session cache (`locale + strings_version`) and the durable-unknown_command
   * classification, so re-triggering here is cheap; a null result simply
   * clears the registry and every label falls back to the card bundles —
   * display strings only, never token semantics (§6.3.2).
   *
   * The fingerprint trigger arrives in two halves on different update passes:
   * the bridge advertises the new fingerprint while the contract refetch is
   * still in flight, so at that moment `expected` is still the OLD document's
   * strings_version and the locale cache correctly short-circuits. The
   * stringsVersionStale probe re-arms the fetch when the NEW contract document
   * lands with a different strings_version — an integration upgrade therefore
   * fetches exactly once, and never leaves stale strings for the session. A
   * transient failure of that re-fetch keeps the probe armed, so the next
   * update pass retries (still display-strings-only degradation).
   */
  private _updateServerStrings(bridge: BridgeAttrs): void {
    if (this._i18nFetchInFlight) return;
    const locale = getLanguage(this.hass);
    const fingerprint = bridge.contract_fingerprint;
    // The contract document's strings_version (when already fetched) lets a
    // matching cache entry short-circuit without a WS round-trip — and, via
    // the staleness probe, re-arms the fetch when a new document arrives.
    const expected = this._contract?.strings_version ?? null;
    if (this._serverStringsActive
        && this._i18nLocale === locale
        && this._i18nFingerprint === fingerprint
        && !stringsVersionStale(locale, expected)) {
      return; // no §6.3.2 trigger fired since the last fetch
    }
    this._i18nFetchInFlight = true;
    fetchServerStrings(this.hass, locale, expected).then((strings) => {
      this._i18nFetchInFlight = false;
      this._i18nLocale = locale;
      this._i18nFingerprint = fingerprint;
      this._serverStringsActive = true;
      setServerStrings(strings);
      // Server strings are module state, not a @state property — re-render so
      // labels pick up the freshly installed (or cleared) map.
      this.requestUpdate();
    });
  }

  private _buildTrackedIds(prefix: string): string[] {
    // Catalog-driven maintenance (spec §6.2) anchors every entry on a button
    // entity; track those too so presence changes re-render (the legacy
    // arrays below stay tracked unconditionally — permanent fixture, §6.2.5.1).
    const catalogButtonIds = (resolveActionCatalog(this._contract) ?? [])
      .flatMap((g) => g.entries.map((e) => `button.${prefix}_${e.invocation.entity_suffix}`));
    // Contract settings entries can bind entities outside the legacy tables
    // (e.g. Nivona's water_hardness select) — track them all so presence and
    // state changes re-render (§9.1.6 rules 1–2).
    const settingsIds = (this._contract ? readContractSettings(this._contract) ?? [] : [])
      .map((e) => `${e.entity.domain}.${prefix}_${e.entity.entity_suffix}`);
    // DirectKey profile bindings (§9.3.6 rule 4): the profile select anchor
    // comes from the model; slot name/activity entities gate tab visibility.
    const dkModel = this._dkModel();
    const profileIds = (dkModel.profiles ?? []).flatMap((p) => [
      ...(p.name_entity_suffix ? [`text.${prefix}_${p.name_entity_suffix}`] : []),
      ...(p.active_entity_suffix ? [`switch.${prefix}_${p.active_entity_suffix}`] : []),
    ]);
    const registry = (this.hass as HomeAssistant & SettingsRegistry).entities ?? {};
    const device = registry[`sensor.${prefix}_connection`]?.device_id;
    const entryId = this._entity("sensor", "connection")?.attributes.entry_id;
    const deviceIds = device ? Object.keys(registry).filter(id => registry[id].device_id === device) : [];
    return [
      ...deviceIds,
      // Some care readings carry only the entry ID and have no device registry record.
      ...Object.values(this.hass.states).filter(({attributes: a}) =>
        entryId && (a.reading_entry_id === entryId || a.mycoffee_entry_id === entryId)
      ).map(e => e.entity_id),
      ...["state", "activity", "progress", "action_required", "connection", "total_cups"]
        .map((s) => `sensor.${prefix}_${s}`),
      `event.${prefix}_machine_event`,
      ...Array.from({length: this._contract?.capabilities?.my_coffee_slots ?? 0}, (_, i) =>
        `button.${prefix}_brew_mycoffee_slot_${i + 1}`),
      `select.${prefix}_recipe`,
      `select.${prefix}_freestyle_milk_mode_1`,
      `select.${prefix}_freestyle_milk_mode_2`,
      `select.${prefix}_${dkModel.profileSelectSuffix}`,
      ...MELITTA_TIMERS.map(key => this._timerSelectId(prefix, key)).filter((id): id is string => !!id),
      ...SWITCH_KEYS.map((k) => `switch.${prefix}_${k}`),
      ...NUMBER_KEYS.map((k) => `number.${prefix}_${k}`),
      ...[...CLEANING_ACTIONS, ...FILTER_ACTIONS, ...OTHER_ACTIONS]
        .map((a) => `button.${prefix}_${a.suffix}`),
      `button.${prefix}_brew`,
      `button.${prefix}_cancel`,
      ...catalogButtonIds,
      ...settingsIds,
      ...profileIds,
    ];
  }

  private _entity(domain: string, suffix: string) {
    const prefix = this._getPrefix();
    if (!prefix) return undefined;
    return this.hass.states[`${domain}.${prefix}_${suffix}`];
  }

  private _state(suffix: string): string | null {
    const prefix = this._getPrefix();
    if (!prefix) return null;
    for (const d of ["sensor", "button", "select", "number", "switch"]) {
      const e = this.hass.states[`${d}.${prefix}_${suffix}`];
      if (e) return e.state;
    }
    return null;
  }

  // -- Recipe helpers --

  private _recipeEntity() {
    return this._menu.display(this._entity("select", "recipe"), this._offline);
  }

  private _recipeOptions(): string[] {
    const options = this._recipeEntity()?.attributes.options;
    if (Array.isArray(options) && options.length) return options;
    return this._offline && this._recipeEntity() ? this._contract?.recipes.map(recipe => recipe.name) ?? [] : [];
  }

  private _selectedRecipe(): string | null {
    const s = this._recipeEntity()?.state;
    return s && s !== "unknown" && s !== "unavailable" ? s : null;
  }

  private _findBrewEvent(prefix: string): string | null {
    const conventional = `event.${prefix}_machine_event`;
    const registry = (this.hass as HomeAssistant & {
      entities?: Record<string, { device_id?: string }>;
    }).entities;
    const device = registry?.[`sensor.${prefix}_state`]?.device_id;
    if (!registry || !device) return conventional;
    const belongsToMachine = (id: string) => registry[id]?.device_id === device
      && this.hass.states[id]?.attributes.event_types?.includes("brew_started");
    if (this._brewEventId && belongsToMachine(this._brewEventId)) return this._brewEventId;
    if (belongsToMachine(conventional)) return conventional;
    // HA can localize or rename event entity IDs independently of the sensors.
    return Object.keys(registry).find(id => id.startsWith("event.") && belongsToMachine(id))
      ?? (registry[conventional]?.device_id ? null : conventional);
  }

  private _updateActiveBrew(): void {
    const state = this._entity("sensor", "state");
    if (!state || !(this._tokens?.is_brewing ?? (state.state === "Brewing"))) {
      this._activeBrew = null;
      return;
    }
    // last_changed stays constant across progress and prompt updates, and
    // changes when the machine leaves PRODUCT and starts another drink.
    const started = state.last_changed;
    if (started !== this._activeBrew?.started) this._activeBrew = null;
    this._brewEventId = this._findBrewEvent(this._getPrefix()!);
    const event = this._brewEventId ? this.hass.states[this._brewEventId] : undefined;
    if (event?.attributes.event_type !== "brew_started") return;
    const { recipe_name, source, restored } = event.attributes;
    // HA publishes the event and state separately for the same BLE frame.
    // The event timestamp is serialized to milliseconds.
    const age = Date.parse(event.state) - Date.parse(started);
    this._activeBrew = source === "ha" && !restored && Number.isFinite(age)
      && age >= -1000 && typeof recipe_name === "string" && recipe_name.trim()
      ? { started, name: recipe_name, icon: brewEventIcon(event.attributes.components) } : null;
  }

  private _clearDrinkSelection(): void {
    this._armedSlot = null;
    this._selectedDk = null;
    this._armedRecipe = null;
  }

  private _selectRecipe(option: string): void {
    const prefix = this._getPrefix();
    if (!prefix) return;
    this._clearDrinkSelection();
    this._fav.clearSelection();
    this._armedRecipe = option;
    if (this._selectedRecipe() !== option) {
      void api.selectOption(this.hass, prefix, "recipe", option).catch(() => {
        if (this._armedRecipe === option) this._armedRecipe = null;
      });
    }
  }

  // -- Profile helpers --

  private _profileEntity() {
    return this._menu.display(this._entity("select", this._dkModel().profileSelectSuffix), this._offline);
  }

  private _profileOptions(): string[] {
    return this._profileEntity()?.attributes?.options || [];
  }

  private _selectedProfile(): string | null {
    const s = this._profileEntity()?.state;
    return s && s !== "unknown" && s !== "unavailable" ? s : null;
  }

  private _selectProfile(slot: number): void {
    const prefix = this._getPrefix();
    if (!prefix) return;
    this._clearDrinkSelection();

    // Keep the numeric slot as identity. Profile labels can change after the
    // tab was rendered, so resolve the current HA select option only when the
    // user actually clicks.
    const option = profileOptionForSlot(this._profileOptions(), slot);
    if (option === undefined) {
      // Unreachable in normal operation (slots come from the same options
      // array) — logged to aid field debugging if entity state ever diverges.
      console.warn(`melitta-barista-card: no profile option for slot ${slot}`);
      return;
    }

    api.selectOption(this.hass, prefix, this._dkModel().profileSelectSuffix, option);
  }

  // -- DirectKey helpers --

  private _getDirectKeyData(): DirectKeyData | null {
    // Active-profile attribute name from the served model (§9.3.6 rule 4);
    // legacy tier keeps the frozen "active_profile" default.
    return parseDirectKeyData(
      this._profileEntity()?.attributes,
      this._dkModel().activeProfileAttribute,
    );
  }

  // -- Actions --

  private _startDrink(send: () => Promise<unknown>): void {
    if (this._details || this._editDk || this._brewGuard.busy || this._fav.sorting || this._detached) return;
    this._fav.write(() => this._brewGuard.run(send));
  }

  private _brew(): void {
    if (this._fav.sorting) return;
    const prefix = this._getPrefix();
    if (!prefix) return;
    this._clearDrinkSelection();
    this._startDrink(() => api.pressButton(this.hass, prefix, "brew"));
  }

  private _cancelBrew(): void {
    const prefix = this._getPrefix();
    if (!prefix) return;
    api.pressButton(this.hass, prefix, "cancel");
  }

  private _brewDirectkey(category: string): void {
    if (this._fav.sorting) return;
    const prefix = this._getPrefix();
    if (!prefix) return;
    this._clearDrinkSelection();
    this._startDrink(() => api.brewDirectkey(this.hass, prefix, category, this._twoCups));
  }

  private _brewFreestyle(): void {
    if (this._fav.sorting) return;
    const prefix = this._getPrefix();
    if (!prefix) return;
    const params = resolveParameters(this._contract);
    const recipe = this._freestyleCup(params)?.recipe ?? this._fsRecipe;
    if (missingPortion(recipe, params)) return;
    this._clearDrinkSelection();
    this._startDrink(() => api.brewFreestyle(this.hass, prefix, this._fsName, recipe, params));
  }

  private _freestyleCup(params = resolveParameters(this._contract)) {
    return freestyleCup(this._fsRecipe, params, this._fsCupMl);
  }

  private _toggleSwitch(key: string, turnOn: boolean): void {
    const prefix = this._getPrefix();
    if (!prefix) return;
    api.toggleSwitch(this.hass, prefix, key, turnOn);
  }

  /** A missing second hopper must never silently become hopper one. */
  private _canAdapt(recipe: RecipeComponents): boolean {
    if (!contractAllowsFreestyle(this._contract)) return false;
    const vocab = resolveParameters(this._contract);
    return [recipe.c1, recipe.c2].every(c => c.process !== "coffee" || !c.blend ||
      c.blend === "hopper_1" || freestyleHoppers(vocab, c.process).includes(c.blend));
  }

  /** A renamed selector may now belong to another coffee machine. */
  private _ownsRecipeEntities(profile: boolean): boolean {
    const prefix = this._getPrefix();
    if (!prefix) return false;
    const registry = (this.hass as SettingsRegistry).entities;
    const suffix = profile ? this._dkModel().profileSelectSuffix : "recipe";
    const devices = [
      `sensor.${prefix}_connection`, `sensor.${prefix}_state`, `select.${prefix}_${suffix}`,
    ].map(id => registry?.[id]?.device_id).filter(Boolean);
    return new Set(devices).size <= 1;
  }

  private _canSubmitRecipe(): boolean {
    const edit = this._editDk;
    const recipe = this._editState;
    if (!edit || !recipe || this._editSaving || this._offline || this._detached ||
        !this._sameMachine(edit) || this._fav.sorting || this._brewGuard.busy) return false;
    const { st } = this._careContext();
    if (!st.isConnected || !st.isReady) return false;
    const once = edit.category === null;
    if (!this._ownsRecipeEntities(!once)) return false;
    const action = once ? "brew_freestyle" : "save_directkey";
    if (this._contract?.actions?.find(a => a.action === action)?.available === false) return false;
    if (once && !this._canAdapt(recipe)) return false;
    if (edit.category !== null && !this._getDirectKeyData()?.profiles[edit.profileId]?.[edit.category]) return false;
    return [recipe.c1, recipe.c2].every(c =>
      c.process === "none" || (c.portion_ml > 0 && c.portion_ml <= 250 && c.portion_ml % 5 === 0 &&
        !(c.process === "milk" && c.milk_mode === null)));
  }

  private _saveDirectkey(): void {
    const edit = this._editDk;
    const recipe = this._editState;
    if (!edit || !recipe || edit.category === null || this._editSaving) return;
    if (!this._sameMachine(edit)) {
      this._closeEditDialog();
      return;
    }
    if (!this._canSubmitRecipe()) return;
    this._editSaving = true;
    api.saveDirectkey(this.hass, edit.prefix, edit.category, edit.profileId, recipe)
      .then(() => {
        if (this._editDk !== edit) return;
        if (this._editState === recipe) this._closeEditDialog();
        else this._editSaving = false;
      }).catch(() => {
        if (this._editDk === edit) this._editSaving = false;
      });
  }

  /** The machine recipe behind the draft; null when this integration cannot write it. */
  private _storedRecipe(): { id: number; recipe: RecipeComponents } | null {
    const name = this._editDk?.recipeName;
    const raw = name ? this._recipeEntity()?.attributes.recipes?.[name] : undefined;
    if (!raw?.c1_process || !isMachineRecipe(raw.recipe_id) || !api.canSaveRecipe(this.hass) ||
        this._contract?.actions?.find(a => a.action === "save_recipe")?.available === false) return null;
    return { id: raw.recipe_id, recipe: fromRecipeFields(raw) };
  }

  private _askMachine(ask: "save" | "reset" | null): void {
    this._editAsk = ask;
    this._editFailed = false;
  }

  /** Write the confirmed change, or restore the factory recipe. */
  private _writeMachineRecipe(): void {
    const edit = this._editDk;
    const stored = this._storedRecipe();
    if (!edit || !this._editState || !this._editAsk || !stored || !this._canSubmitRecipe()) return;
    const changes = recipeChanges(stored.recipe, this._editState, resolveParameters(this._contract));
    this._editSaving = true;
    this._editFailed = false;
    const call = this._editAsk === "reset"
      ? api.resetRecipe(this.hass, edit.prefix, stored.id)
      : api.saveRecipe(this.hass, edit.prefix, stored.id, changes);
    call.then(() => {
      // The change came from this favorite, so it needs no "changed" hint.
      if (edit.favoriteId && this._sameMachine(edit)) this._fav.accept(edit.favoriteId);
      if (this._editDk === edit) this._closeEditDialog();
    }, () => {
      if (this._editDk !== edit) return;
      this._editSaving = false;
      this._editFailed = true;
    });
  }

  /** Brew the adapted machine recipe once without writing it. */
  private _brewDraft(): void {
    const edit = this._editDk;
    const recipe = this._editState;
    const prefix = this._getPrefix();
    if (!edit || edit.category !== null || !recipe || !prefix || !this._canSubmitRecipe()) return;
    const params = resolveParameters(this._contract);
    this._closeEditDialog();
    this._clearDrinkSelection();
    this._fav.clearSelection();
    this._startDrink(() => api.brewFreestyle(
      this.hass, prefix, edit.label, dispensedRecipe(recipe, params), params));
  }

  /**
   * Dispatch a pressed action-catalog entry (spec §6.2.1, wired per §8.2 C-I):
   * the confirm step first (`destructive` forces it, §6.2.5.4), then the
   * planned invocation — button entries through the existing pressButton path,
   * service entries through hass.callService with the plan's data (which
   * always carries the `button.<prefix>_<entity_suffix>` entity_id anchor).
   */
  private _pressCatalogAction(entry: ActionEntry): void {
    this._careArm.disarm();
    if (needsConfirm(entry) && this._confirmKey !== entry.action) {
      this._confirmKey = entry.action;
      return;
    }
    this._runCatalogAction(entry);
  }

  private _runCatalogAction(entry: ActionEntry): void {
    const prefix = this._getPrefix();
    if (!prefix || this._busyKey !== null || !this._hasMaintenanceButton(entry.invocation.entity_suffix, entry.action)) return;
    this._confirmKey = null;
    this._busyKey = entry.action;
    const plan = planActionInvocation(entry, prefix);
    const call = "button" in plan
      ? api.pressButton(this.hass, prefix, plan.button)
      : this.hass.callService(plan.domain, plan.service, plan.data);
    Promise.resolve(call).catch(() => undefined).finally(() => {
      setTimeout(() => { this._busyKey = null; }, MAINT_BUSY_RESET_MS);
    });
  }

  private _pressMaintenanceButton(action: MaintenanceAction): void {
    this._careArm.disarm();
    if (action.confirm && this._confirmKey !== action.key) {
      this._confirmKey = action.key;
      return;
    }
    this._runMaintenanceAction(action);
  }

  private _runMaintenanceAction(action: MaintenanceAction): void {
    const prefix = this._getPrefix();
    if (!prefix || this._busyKey !== null || !this._hasMaintenanceButton(action.suffix, action.key)) return;
    this._confirmKey = null;
    this._busyKey = action.key;
    api.pressButton(this.hass, prefix, action.suffix).finally(() => {
      setTimeout(() => { this._busyKey = null; }, MAINT_BUSY_RESET_MS);
    });
  }

  private _careContext(due?: ReadonlySet<string>): CareTargetContext {
    // Read HA directly. Another state update can arrive before Lit renders it.
    const connection = this._entity("sensor", "connection");
    const state = this._entity("sensor", "state");
    const entry = connection?.attributes.entry_id;
    const bridge = readBridgeAttrs(connection?.attributes);
    const tokens = bridge ? readStatusTokens(state?.attributes, bridge) : null;
    const device = (this.hass as SettingsRegistry).entities?.[connection?.entity_id ?? ""]?.device_id;
    const online = this.hass.connected !== false && !!state && !!connection &&
      !["Disconnected", "unavailable", "unknown"].includes(connection.state) &&
      !["unknown", "unavailable"].includes(state.state) &&
      (!state.attributes.maintenance_entry_id || state.attributes.maintenance_entry_id === entry);
    const status = computeMachineStatus((s) => this._state(s), bridge ? { tokens, connected: bridge.connected } : undefined);
    return {
      scope: JSON.stringify([this.hass.user?.id, this._getPrefix(), entry, device, bridge?.contract_fingerprint]),
      due: due ?? careNotices(this.hass, entry, tokens?.info_messages ?? []).actions,
      catalog: resolveActionCatalog(this._contract),
      requiresCtx: bridge ? { statusTokens: tokens, connected: bridge.connected } : null,
      st: { isConnected: online && status.isConnected, isReady: status.isReady },
      hasEntity: suffix => this._hasMaintenanceButton(suffix, suffix),
      busyKey: this._busyKey,
    };
  }

  private _hasMaintenanceButton(suffix: string, action: string): boolean {
    const button = this._entity("button", suffix);
    const connection = this._entity("sensor", "connection");
    if (!connection || !button || button.state === "unavailable") return false;
    const registry = (this.hass as SettingsRegistry).entities;
    const device = registry?.[connection.entity_id]?.device_id;
    const target = registry?.[button.entity_id]?.device_id;
    const { maintenance_entry_id: owner, maintenance_action: key } = button.attributes;
    return (!device || !target || device === target) &&
      (owner === undefined || owner === connection.attributes.entry_id) &&
      (key === undefined || key === action);
  }

  @eventOptions({ capture: true })
  private _captureCareClick(event: Event): void {
    // On touch the releasing click goes to whatever is now under the finger: the new dialog.
    if (this._releasePending) {
      this._releasePending = false;
      event.stopPropagation();
      event.preventDefault();
      return;
    }
    if (!event.composedPath().some(node => node instanceof Element && node.matches("button.action-alert"))) {
      this._careArm.disarm();
    }
  }

  /** A new press: the one that opened the details ended without a click. */
  @eventOptions({ capture: true })
  private _capturePress(): void {
    this._releasePending = false;
  }

  /** A held Enter key clicks a button over and over, so the second click would brew. */
  @eventOptions({ capture: true })
  private _captureKeyRepeat(event: KeyboardEvent): void {
    if (event.key === "Escape" && (this._details || this._editDk)) this._dismissDialogs();
    if (!event.repeat || event.key !== "Enter") return;
    const target = event.composedPath()[0] as Partial<Element> | undefined;
    if (target?.closest?.("button")) event.preventDefault();
  }

  private _pressCareAction(action: string): void {
    pressCareAction(this._careArm, action, this._careContext(), t =>
      t.kind === "catalog" ? this._runCatalogAction(t.entry) : this._runMaintenanceAction(t.action));
  }

  // -- DK long press / click --

  private _startDkLongPress(category: string): void {
    this._startLongPress({ kind: "directkey", category, profileId: this._getDirectKeyData()?.activeProfile ?? 0 });
  }

  private _startLongPress(target: DetailsTarget): void {
    const prefix = this._getPrefix();
    if (!prefix || this._offline || this._fav.sorting || this._editDk || this._details) return;
    const machine = { prefix, entryId: this._entity("sensor", "connection")?.attributes.entry_id };
    this._cancelDkLongPress();
    this._dkLongPressTriggered = false;
    this._dkLongPressTimer = setTimeout(() => {
      if (this._sameMachine(machine) && !this._offline && !this._fav.sorting) {
        this._openDetails(target);
      } else {
        this._cancelDkLongPress();
        this._releasePending = true;
      }
    }, LONG_PRESS_MS);
  }

  /** From here until the view is dismissed, releasing the tile must not select or brew it. */
  private _openDetails(target: DetailsTarget): void {
    const prefix = this._getPrefix();
    if (!prefix) return;
    // A running timer means the press is still held (from the keyboard there is none).
    if (this._offline || this._fav.sorting || this._editDk) return;
    this._releasePending ||= this._dkLongPressTimer !== null;
    this._cancelDkLongPress();
    this._dkLongPressTriggered = true;
    if (!this._detailsModel(target)) {
      this._dkLongPressTriggered = false;
      return;
    }
    this._details = { ...target, prefix, entryId: this._entity("sensor", "connection")?.attributes.entry_id };
  }

  private _dismissDialogs(): void {
    this._dkLongPressTriggered = false;
    this._details = null;
    this._closeEditDialog();
  }

  private _cancelDkLongPress(): void {
    if (this._dkLongPressTimer) {
      clearTimeout(this._dkLongPressTimer);
      this._dkLongPressTimer = null;
    }
  }

  private _handleDkClick(cat: string): void {
    if (this._dkLongPressTriggered) return;
    this._armedSlot = null;
    this._armedRecipe = null;
    this._fav.clearSelection();
    if (this._selectedDk === cat) {
      this._brewDirectkey(cat);
    } else {
      this._selectedDk = cat;
    }
  }

  private _openEditDialog(
    cat: string, recipe: DirectKeyRecipe,
    profileId = this._getDirectKeyData()?.activeProfile ?? 0,
  ): void {
    const prefix = this._getPrefix();
    if (!prefix) return;
    const drink = directKeyRecipeLabel(cat, recipe, this._dkModel().source === "contract");
    const profile = this._favProfiles().names[profileId] ?? String(profileId);
    this._editDk = { category: cat, profileId,
      label: `${profile} · ${drink}`,
      prefix, entryId: this.hass.states[`sensor.${prefix}_connection`]?.attributes.entry_id };
    this._editState = fromDkRecipe(recipe);
    this._editSaving = false;
  }

  /** Same dialog for a machine recipe: brew the draft once, or save it on the machine. */
  private _openAdaptDialog(
    label: string, recipe: RecipeComponents, recipeName?: string, favoriteId?: string,
  ): void {
    const prefix = this._getPrefix();
    if (!prefix) return;
    this._editDk = { category: null, label, profileId: 0, recipeName, favoriteId,
      prefix, entryId: this._entity("sensor", "connection")?.attributes.entry_id };
    this._editState = recipe;
    this._editSaving = false;
    this._askMachine(null);
  }

  private _closeEditDialog(): void {
    this._editDk = null;
    this._editState = null;
    this._editSaving = false;
    this._askMachine(null);
  }

  private _updateFs(comp: "c1" | "c2", patch: Partial<ComponentSpec>): void {
    if ("milk_mode" in patch) this._fsMilkModeSeeded.add(`${this._getPrefix()}:${comp}`);
    let base = this._fsRecipe;
    if (this._fsCupMl !== null && ("process" in patch || "portion_ml" in patch)) {
      base = this._freestyleCup()?.recipe ?? base;
      this._fsCupMl = null;
    }
    this._fsRecipe = editIngredient(base, comp, patch, resolveParameters(this._contract));
  }

  /** Seed optional native overrides even while their process-gated selects are unavailable. */
  private _seedFreestyleMilkModes(prefix: string): void {
    for (const [comp, number] of [["c1", 1], ["c2", 2]] as const) {
      const key = `${prefix}:${comp}`;
      if (this._fsMilkModeSeeded.has(key)) continue;
      const entity = this.hass.states[`select.${prefix}_freestyle_milk_mode_${number}`];
      if (!entity) continue;
      const mode = "milk_mode" in entity.attributes ? entity.attributes.milk_mode : entity.state;
      if (mode === null) {
        this._fsMilkModeSeeded.add(key);
      } else if (mode === "warm_milk" || mode === "milk_froth") {
        this._updateFs(comp, { milk_mode: mode });
      }
    }
  }

  private _updateEdit(comp: "c1" | "c2", patch: Partial<ComponentSpec>): void {
    if (!this._editState) return;
    this._editState = editIngredient(this._editState, comp, patch, resolveParameters(this._contract));
  }

  // -- Render --

  private _machineStatus(): MachineStatus {
    return computeMachineStatus(
      (s) => this._state(s),
      this._bridge ? { tokens: this._tokens, connected: this._bridge.connected } : undefined,
    );
  }

  /**
   * Inline `--mbc-scale` for the card body, or nothing at the default size.
   *
   * The variable lives on ha-card (not :host) so the same element can both
   * carry it and use it for its own font-size; children — including the
   * sommelier's shadow root — inherit it.
   */
  private _scaleStyle(): string | typeof nothing {
    const scale = this._config?.scale ?? 1;
    return scale === 1 ? nothing : `--mbc-scale: ${scale};`;
  }


  protected render() {
    if (!this.hass || !this._config) return nothing;
    this._favProfilesCache = null;
    const prefix = this._getPrefix();
    if (!prefix) {
      return html`<ha-card style=${this._scaleStyle()}>${renderNoDevice()}</ha-card>`;
    }

    // Token mode when the bridge gate passed (§5.3.3); with tokens null (state
    // sensor unavailable = offline, §3.4) computeMachineStatus falls through
    // to the legacy branch, which renders the offline body exactly as before.
    const st = this._machineStatus();
    const cardName = this._config.name || this._detectedName || localize("common.default_name");
    const showHeader = this._config.show_header;
    // Brand badge (UI Contract §3.10): null without a contract or brand_theme
    // (older integration) → renderHeader falls back to the legacy header.
    const brandBadge = buildBrandBadge(this._contract?.brand_theme);

    const entryId = this._entity("sensor", "connection")?.attributes.entry_id;
    const readings = visibleReadings(this.hass, entryId, this._config);
    const section = (key: string) => readings.filter(entity => entity.attributes.reading_section === key);
    const cups = section("cups")[0];
    const stats = section("stats");
    const slotReadings = section("mycoffee");
    const slots = myCoffeeSlots(this.hass, slotReadings, prefix, entryId);
    const offline = this._offline;
    const hideControls = offline && this._config.hide_offline_controls === true;
    const brewing = !offline && st.isBrewing;
    const showMenu = offline || st.isReady;
    const info = (this._tokens?.info_messages ?? []).filter(
      token => token !== "EASY_CLEAN" || this._tokens?.process_token !== "EASY_CLEAN",
    );
    if (this._tokens?.bean_notice) info.push(this._tokens.bean_notice);
    const notices = careNotices(this.hass, this._entity("sensor", "connection")?.attributes.entry_id, info);
    if (this._tokens?.process_token === "EASY_CLEAN") {
      notices.items = notices.items.filter(item => item.action !== "easy_clean");
    }

    return html`<ha-card style=${this._scaleStyle()} ?data-offline=${offline}
      @click=${this._captureCareClick} @pointerdown=${this._capturePress} @keydown=${this._captureKeyRepeat}>
      <div style="display: contents" ?inert=${!!(this._details || this._editDk)}>
      ${showHeader ? renderHeader(cardName, !offline && st.isConnected, brandBadge) : nothing}
      ${this._fav.notice ? html`<div class="fav-notice" role="alert">${this._fav.notice}</div>` : nothing}

      ${offline ? renderOfflineBody() : this._config.show_status && !brewing ? renderStatus(st) : nothing}
      ${(this._config.show_status || this._config.show_maintenance) && !offline && st.isConnected
        ? renderCareAlerts(notices.items, {
            armed: this._careArm.armed,
            canStart: a => careTarget(a, this._careContext(notices.actions)) !== null,
            onPress: a => this._pressCareAction(a),
          })
        : nothing}

      ${offline ? renderReadings(this.hass, section("identity")) : nothing}
      ${hideControls ? nothing : html`<fieldset class="machine-controls" ?inert=${offline} ?disabled=${offline}>
      ${brewing
        ? renderBrewingView(this._activeBrew?.name ?? null, st, () => this._cancelBrew(),
            (name, size, uid) => this._activeBrew?.icon
              ? renderDrinkIcon(this._activeBrew.icon, size, uid, this._config.cup_style, name)
              : this._renderRecipeIcon(name, size, uid))
        : nothing}

      ${!brewing && this._config.show_profiles && showMenu
        ? this._renderProfileTabs()
        : nothing}

      ${!brewing && showMenu ? this._renderFavorites(slots.active) : nothing}
      ${!brewing && showMenu && slots.active.size ? this._renderMyCoffee(slots.active) : nothing}

      ${!brewing && showMenu && !this._favoritesTabActive()
        ? this._renderDirectKey()
        : nothing}

      ${!brewing && this._config.show_recipes && this._recipeOptions().length > 0
        ? this._renderRecipes()
        : nothing}

      </fieldset>`}
      ${slotReadings.length ? html`<details class="reading-details">
        <summary>MyCoffee · ${slots.active.size} / ${slots.count} · ${localize("stats.details")}</summary>
        ${renderReadings(this.hass, slotReadings, {prefix, machine: this._contract?.machine?.model_name})}
      </details>` : nothing}
      ${hideControls ? nothing : html`<fieldset class="machine-controls" ?inert=${offline} ?disabled=${offline}>
      ${!brewing && this._config.show_freestyle && showMenu
          && contractAllowsFreestyle(this._contract)
        ? this._renderFreestyle()
        : nothing}

      ${this._config.show_sommelier
        ? html`<mbc-sommelier .hass=${this.hass} .brewGuard=${this._brewGuard} ?inert=${this._fav.sorting}></mbc-sommelier>`
        : nothing}

      </fieldset>`}
      ${this._config.show_stats ? this._renderStats(cups, stats) : nothing}

      ${hideControls ? nothing : html`<fieldset class="machine-controls" ?inert=${offline} ?disabled=${offline}>
      ${this._config.show_maintenance ? this._renderMaintenance(st, notices.actions) : nothing}
      </fieldset>`}
      ${hideControls && section("care").length ? html`<div class="section-title">${localize("maintenance.title")}</div>` : nothing}
      ${renderCareReadings(this.hass, section("care"), prefix, this._contract?.machine?.model_name)}
      ${this._config.show_settings ? this._renderSettings(offline ? section("settings") : [], hideControls) : nothing}
      </div>
      ${!offline ? this._renderDetails() : nothing}
      ${!offline && this._editDk ? this._renderEditDialog(st.isReady) : nothing}
      ${this._renderFavoriteEditDialog()}
    </ha-card>`;
  }

  // -- Section wrappers (props glue) --

  private _renderProfileTabs() {
    const options = this._profileOptions();
    const { tabs, count } = this._favProfiles();
    const favoritesTab = this._favoritesTabProps();
    if (count + (favoritesTab ? 1 : 0) <= 1) return nothing; // a single tab is no choice
    return renderProfileTabs({
      options,
      selected: this._selectedProfile(),
      tabs: tabs ?? undefined,
      favoritesTab,
      onSelect: (slot) => this._onProfileTab(slot),
    });
  }

  // -- Favorites (docking to FavoritesController) --

  private _syncFavorites(): void {
    this._favProfilesCache = null;
    if (this._detached) return;
    this._fav.connect(this.hass, this._bridge?.entry_id,
      this._config?.show_favorites !== false && supportsFavorites(this._contract));
  }

  /**
   * Profile tabs with their count and names, shared by the tab bar and the
   * favorites. Contract mode (§9.3.6 rule 4) resolves slots and visibility from
   * the served bindings against live entity state; `tabs` is null in legacy mode.
   * Resolved once per render pass (cache dropped by render and willUpdate).
   */
  private _favProfiles() {
    if (this._favProfilesCache) return this._favProfilesCache;
    const model = this._dkModel();
    const options = this._profileOptions();
    const tabs = model.profiles !== null && this._getPrefix()
      ? buildProfileTabs(resolveProfileSlots(model.profiles, (domain, suffix) =>
        this._menu.display(this._entity(domain, suffix), this._offline)?.state),
      options, this._selectedProfile())
      : null;
    return (this._favProfilesCache = { tabs, ...profileModel(tabs, options) });
  }

  private _favoritesTabProps() {
    return this._fav.tabProps(this._config.show_profiles === true, this._favProfiles().count);
  }

  private _favoritesTabActive(): boolean {
    return this._favoritesTabProps()?.active === true;
  }

  /** Tab tap: leaves the favorites tab; HA's profile only changes for another profile. */
  private _onProfileTab(slot: number): void {
    this._clearDrinkSelection();
    this._fav.leaveTab();
    if (profileOptionForSlot(this._profileOptions(), slot) === this._selectedProfile()) return;
    this._selectProfile(slot);
  }

  private _favoritesView() {
    const contractMode = this._dkModel().source === "contract";
    return favoritesView(this._fav.favorites, {
      contract: this._contract,
      dk: this._getDirectKeyData(),
      recipes: this._recipeEntity()?.attributes?.recipes,
      profileNames: this._favProfiles().names,
      directKeyLabel: (category, live) => live
        ? directKeyRecipeLabel(category, live as unknown as DirectKeyRecipe, contractMode)
        : directKeyCategoryLabel(category, contractMode),
    });
  }

  /** At ha-card level, outside the offline-disabled fieldsets (fixed overlay, closable offline). */
  private _renderFavoriteEditDialog() {
    const fav = this._fav;
    const draft = fav.editDraft;
    if (!draft) return nothing;
    const view = this._favoritesView();
    return renderFavoriteEditDialog({
      draft,
      namePlaceholder: view.autoLabels[draft.id] ?? "",
      captionPlaceholder: view.autoCaptions[draft.id] ?? "",
      onName: (name) => fav.setDraft({ name }),
      onCaption: (caption) => fav.setDraft({ caption }),
      onToggleHidden: () => fav.setDraft({ hidden: !fav.editDraft?.hidden }),
      onSave: () => fav.saveEdit(),
      onCancel: () => fav.closeEdit(),
    });
  }

  private _renderFavorites(slots = new Map<number, MyCoffeeSlot>()) {
    const fav = this._fav;
    const tab = this._favoritesTabProps();
    if (fav.favorites.length === 0 || tab?.active === false) return nothing;
    const view = this._favoritesView();
    const props = fav.sectionProps(view, {
      twoCups: this._contract?.capabilities?.favorite_sources ? false : this._twoCups,
      withHeading: !tab,
      onToggleTwoCups: () => { this._twoCups = !this._twoCups; },
      renderIcon: (f, size, uid) => f.source.kind === "mycoffee"
        ? renderDrinkIcon(slots.get(f.source.slot)?.icon, size, uid, this._config.cup_style)
        : renderFavoriteIcon(f, recipeCatalogName(f, this._contract) ?? view.autoLabels[f.id], size, uid, {
          dkIcons: this._dkIcons, cupStyle: this._config.cup_style,
          recipeIcon: (name, sz, id) => this._renderRecipeIcon(name, sz, id),
        }),
    });
    return html`${renderFavorites({
      ...props,
      onTileClick: (id) => { if (!this._dkLongPressTriggered) props.onTileClick(id); },
      onAcceptChange: (id) => { if (!this._dkLongPressTriggered) props.onAcceptChange(id); },
      onLongPressStart: (id) => {
        this._dkLongPressTriggered = false;
        this._startLongPress({ kind: "favorite", id });
      },
      onLongPressCancel: () => this._cancelDkLongPress(),
      onDetails: (id) => this._openDetails({ kind: "favorite", id }),
    })}`;
  }

  /**
   * Keep the DirectKey icon specs fresh (UI Contract §2.1 icon surface).
   *
   * The tile grid is driven by the frozen `directkey_recipes` attribute, which
   * carries the composition but no icon, so the specs come from `recipes/list`
   * — a non-admin, entry-scoped command. Refetched only when that attribute
   * actually changes, which is what editing a slot's recipe does; a failure
   * leaves the previous specs in place and the tile falls back to the
   * category glyph.
   */
  private _updateDirectKeyIcons(prefix: string | null, entryId: string): void {
    if (!prefix || this._dkIconsInFlight) return;
    const raw = this.hass.states[`select.${prefix}_${this._dkModel().profileSelectSuffix}`]
      ?.attributes?.directkey_recipes;
    if (!raw) return;
    const signature = `${entryId}:${JSON.stringify(raw)}`;
    if (signature === this._dkIconsFor) return;
    this._dkIconsInFlight = true;
    api.fetchDirectKeyIcons(this.hass, entryId).then((icons) => {
      this._dkIconsInFlight = false;
      if (Object.keys(icons).length === 0) return; // keep whatever we had
      this._dkIconsFor = signature;
      this._dkIcons = icons;
      this.requestUpdate();
    });
  }

  private _renderDirectKey() {
    const dk = this._getDirectKeyData();
    if (!dk) return nothing;
    return renderDirectKey({
      data: dk,
      model: this._dkModel(),
      icons: this._dkIcons?.[dk.activeProfile] ?? null,
      cupStyle: this._config.cup_style,
      selected: this._selectedDk,
      twoCups: this._twoCups,
      locked: this._fav.sorting,
      onCardClick: (cat) => this._handleDkClick(cat),
      onLongPressStart: (cat) => this._startDkLongPress(cat),
      onDetails: (cat) => this._openDetails({ kind: "directkey", category: cat, profileId: dk.activeProfile }),
      onLongPressCancel: () => this._cancelDkLongPress(),
      onToggleTwoCups: () => { this._twoCups = !this._twoCups; },
      favoriteFor: (cat) => {
        const recipe = dk.profiles[dk.activeProfile]?.[cat];
        if (!recipe) return null;
        return this._fav.starProps(
          { kind: "directkey", profile: dk.activeProfile, category: cat as DirectKeyCategory },
          directKeyRecipeLabel(cat, recipe, this._dkModel().source === "contract"),
        );
      },
    });
  }

  private _renderMyCoffee(slots: Map<number, MyCoffeeSlot>) {
    const forId = (id: string) => slots.get(Number(id))!;
    const armed = [...slots.values()].find(s => s.button && s.button === this._armedSlot);
    return renderRecipes({
      title: "MyCoffee", options: [...slots.keys()].map(String),
      labelFor: id => forId(id).name,
      disabledFor: id => !forId(id).button,
      selected: armed ? String(armed.slot) : null,
      hasDk: false, dkActive: false, locked: this._fav.sorting,
      onLongPressStart: id => this._startLongPress({ kind: "mycoffee", slot: Number(id), label: forId(id).name }),
      onLongPressCancel: () => this._cancelDkLongPress(),
      onDetails: id => this._openDetails({ kind: "mycoffee", slot: Number(id), label: forId(id).name }),
      onSelect: id => {
        if (this._dkLongPressTriggered) return;
        this._clearDrinkSelection();
        this._fav.clearSelection();
        this._armedSlot = forId(id).button ?? null;
      },
      onBrew: () => {
        if (this._dkLongPressTriggered) return;
        const id = armed?.button;
        if (!id || id !== this._armedSlot || this._offline || !this.hass.states[id] || this.hass.states[id].state === "unavailable") return;
        this._clearDrinkSelection();
        this._startDrink(() => api.pressEntityButton(this.hass, id));
      },
      favoriteFor: id => this._contract?.capabilities.favorite_sources?.includes("mycoffee") && forId(id).button
        ? this._fav.starProps({kind: "mycoffee", slot: Number(id)}, forId(id).name) : null,
      renderIcon: (id, size) => renderDrinkIcon(forId(id).icon, size, "mycoffee-" + id, this._config.cup_style),
    });
  }

  private _renderRecipes() {
    const dk = this._getDirectKeyData();
    const hasDk = !!dk && Object.keys(dk.profiles[dk.activeProfile] ?? {}).length > 0;
    return renderRecipes({
      options: this._recipeOptions(),
      selected: this._armedRecipe === this._selectedRecipe() ? this._armedRecipe : null,
      hasDk: hasDk || this._favoritesTabActive(),
      dkActive: this._selectedDk !== null || this._fav.selectedId !== null,
      onLongPressStart: (name) => this._startLongPress({ kind: "recipe", name }),
      onLongPressCancel: () => this._cancelDkLongPress(),
      onDetails: (name) => this._openDetails({ kind: "recipe", name }),
      onSelect: (name) => { if (!this._dkLongPressTriggered) this._selectRecipe(name); },
      onBrew: () => {
        if (this._dkLongPressTriggered) return;
        if (this._armedRecipe && this._armedRecipe === this._selectedRecipe()) this._brew();
      },
      locked: this._fav.sorting,
      favoriteFor: (name) => this._fav.starProps(
        recipeSourceForName(name, this._contract, this._recipeEntity()?.attributes.recipes), name),
      renderIcon: (name, size, uid) => this._renderRecipeIcon(name, size, uid),
    });
  }

  /**
   * Per-recipe icon (UI Contract §7.2 C-D): prefer the IconSpec from the
   * `recipes` attribute of `select.<prefix>_recipe`, then the contract
   * catalog; only when neither surface knows the recipe fall back to the
   * legacy English-name DRINKS lookup. A known recipe with `icon: null`
   * renders the generic default drink (spec §3.3).
   */
  private _renderRecipeIcon(name: string, size: number, uid: string) {
    const lookup = iconSpecForRecipe(
      name, this._recipeEntity()?.attributes?.recipes, this._contract,
    );
    return renderDrinkIcon(lookup.found ? lookup.icon ?? null : undefined,
      size, uid, this._config?.cup_style, name);
  }

  // -- Freestyle --

  /** Render the draft's live glass alongside its existing ingredient controls. */
  private _renderFreestyle() {
    // Contract parameters → v1 vocabularies/limits → legacy constants.
    const vocab = resolveParameters(this._contract);
    const cup = this._freestyleCup(vocab);
    const recipe = cup?.recipe ?? this._fsRecipe;
    const preview = cup && freestylePreviewSpec(recipe);
    const volumeLabel = localize("freestyle.portion_value", { value: preview?.total_ml ?? 0 });
    return html`
      <div class="section-title">${localize("freestyle.title")}</div>
      <div class="freestyle-section">
        <div class="freestyle-name-row">
          <input class="freestyle-name-input" type="text"
            placeholder=${localize("freestyle.drink_name_placeholder")}
            .value=${this._fsName}
            @input=${(e: Event) => { this._fsName = (e.target as HTMLInputElement).value; }} />
        </div>

        ${cup && cup.total > 0 ? renderPortion(localize("freestyle.cup_size"), this._fsCupMl ?? cup.total,
          cup.min, cup.max, 1, (ml) => { this._fsCupMl = ml; }) : nothing}
        <div class="freestyle-layout">
          ${cup ? html`<figure class="freestyle-preview" aria-label=${this._fsName}>
            <div class="freestyle-glass" aria-hidden="true">
              ${renderDrinkIcon(preview, 220, "freestyle-preview", this._config?.cup_style, "", !preview)}
            </div>
            <figcaption class="freestyle-caption">
              <span class="freestyle-drink-name">${this._fsName}</span>
              <output class="freestyle-volume" aria-live="polite">${this._fsCupMl === null ? volumeLabel
                : localize("freestyle.actual_volume", { value: volumeLabel })}</output>
            </figcaption>
          </figure>` : nothing}

          <div class="freestyle-components">
            ${renderComponentForm({
              title: localize("freestyle.component", { n: 1 }),
              containerClass: "freestyle-component",
              spec: recipe.c1,
              hopperOptions: freestyleHoppers(vocab, recipe.c1.process),
              allowNoneProcess: false,
              vocab,
              onChange: (patch) => this._updateFs("c1", patch),
            })}
            ${renderComponentForm({
              title: localize("freestyle.component", { n: 2 }),
              containerClass: "freestyle-component",
              spec: recipe.c2,
              hopperOptions: freestyleHoppers(vocab, recipe.c2.process),
              allowNoneProcess: true,
              vocab,
              onChange: (patch) => this._updateFs("c2", patch),
            })}
          </div>
        </div>

        <div class="freestyle-brew-row">
          <button class="brew-btn" ?disabled=${this._fav.sorting || missingPortion(recipe, vocab)}
            @click=${() => this._brewFreestyle()}>
            <ha-icon icon="mdi:coffee-maker-outline"></ha-icon>
            ${localize("freestyle.brew_named", { name: this._fsName })}
          </button>
        </div>
      </div>
    `;
  }

  private _renderStats(cups: HomeAssistant["states"][string] | undefined, readings: HomeAssistant["states"][string][]) {
    const legacy = !readings.length ? this._entity("sensor", "total_cups") : undefined;
    const fallback = legacy?.attributes.reading_entry_id ? undefined : legacy;
    return renderStats(cups ?? fallback, (name, size, uid) => this._renderRecipeIcon(name, size, uid), {
      hass: this.hass, readings, prefix: this._getPrefix() ?? "", contract: this._contract,
    });
  }

  private _renderMaintenance(st: MachineStatus, due: ReadonlySet<string>) {
    const prefix = this._getPrefix();
    if (!prefix) return nothing;
    // Catalog mode when the contract serves `actions` (spec §6.2.5); null —
    // no contract or a 0.91 server — keeps the legacy hardcoded arrays.
    const catalog = resolveActionCatalog(this._contract);
    return renderMaintenance({
      st, due,
      hasEntity: (suffix, action) => this._hasMaintenanceButton(suffix, action),
      confirmKey: this._confirmKey,
      busyKey: this._busyKey,
      onPress: (action) => this._pressMaintenanceButton(action),
      onDismissConfirm: () => { if (this._confirmKey) this._confirmKey = null; },
      catalog,
      requiresCtx: this._bridge
        ? { statusTokens: this._tokens, connected: this._bridge.connected }
        : null,
      onCatalogPress: (entry) => this._pressCatalogAction(entry),
    });
  }

  /** Match migrated select IDs using the active machine's entity registry entry. */
  private _timerSelectId(prefix: string, key: string): string | undefined {
    const conventional = `select.${prefix}_${key}`;
    const registry = (this.hass as HomeAssistant & SettingsRegistry).entities;
    const device = registry?.[`sensor.${prefix}_state`]?.device_id;
    if (!registry) return conventional;
    const matchesSetting = (entry: NonNullable<SettingsRegistry["entities"]>[string]) =>
      entry.translation_key === key || entry.unique_id?.endsWith(`_setting_${key}`);
    const usual = registry[conventional];
    if (device) {
      const match = Object.entries(registry).find(([id, entry]) =>
        id.startsWith("select.") && entry.device_id === device &&
        entry.platform === "melitta_barista" && matchesSetting(entry));
      if (match) return match[0];
    }
    if (usual && ((usual.device_id && usual.device_id !== device) ||
        (usual.platform && usual.platform !== "melitta_barista") ||
        ((usual.translation_key || usual.unique_id) && !matchesSetting(usual)))) return undefined;
    return conventional;
  }

  private _renderSettings(readings: HomeAssistant["states"][string][] = [], hideControls = false) {
    if (hideControls) {
      return readings.length ? html`<div class="section-title">${localize("settings.title")}</div>
        ${renderReadings(this.hass, readings)}` : nothing;
    }
    const prefix = this._getPrefix();
    if (!prefix) return nothing;
    // §5.3.6 three-tier resolution: contract `settings` (with the §9.1.6
    // rule-2 entity-absence gate) → legacy tables + entity existence → hidden.
    const registry = this.hass as HomeAssistant & SettingsRegistry;
    const device = registry.entities?.[`sensor.${prefix}_state`]?.device_id;
    const brand = this._contract?.machine.brand
      ?? (device ? registry.devices?.[device]?.manufacturer?.toLowerCase() : undefined);
    const isMelitta = brand === "melitta";
    const entityId = (domain: string, key: string) =>
      isMelitta && domain === "select" && MELITTA_TIMERS.some(timer => timer === key)
        ? this._timerSelectId(prefix, key) : `${domain}.${prefix}_${key}`;
    const getEntity = (domain: string, key: string) => {
      const id = entityId(domain, key);
      return id ? this.hass.states[id] : undefined;
    };
    const resolved = resolveSettings(
      this._contract,
      (domain, suffix) => !!getEntity(domain, suffix), isMelitta,
    );
    const displayed = new Set<string>();
    const controls = renderSettings({
      getEntity: (domain, suffix) => {
        const entity = getEntity(domain, suffix);
        // Old Melitta timer controls show an upgrade hint instead of a reading.
        const oldTimer = isMelitta && ((domain === "number" && suffix === "auto_off_after")
          || (domain === "switch" && suffix === "energy_saving"));
        if (entity && !oldTimer) displayed.add(entity.entity_id);
        return entity;
      }, isMelitta,
      onToggle: (key, turnOn) => this._toggleSwitch(key, turnOn),
      resolved,
      onSetNumber: (suffix, value) => api.setNumber(this.hass, prefix, suffix, value),
      onSelectOption: (suffix, option) => {
        const id = entityId("select", suffix);
        if (id) api.selectEntityOption(this.hass, id, option);
      },
    });
    const extra = readings.filter(entity => !displayed.has(entity.entity_id));
    if (controls === nothing && !extra.length) return nothing;
    return html`
      <fieldset class="machine-controls" ?inert=${this._offline} ?disabled=${this._offline}>
        ${controls}
      </fieldset>
      ${controls === nothing && extra.length ? html`<div class="section-title">${localize("settings.title")}</div>` : nothing}
      ${renderReadings(this.hass, extra)}`;
  }

  // -- Recipe details (long press) --

  /** Name, composition and pencil action of the shown drink; null once it no longer exists. */
  private _detailsModel(target: DetailsTarget): {
    label: string; name?: string; recipe: RecipeComponents | null; onEdit: (() => void) | null;
  } | null {
    if (target.kind === "mycoffee") return { label: target.label, recipe: null, onEdit: null };
    if (target.kind === "directkey") {
      const { category, profileId } = target;
      if (!this._ownsRecipeEntities(true)) return null;
      const slot = this._getDirectKeyData()?.profiles[profileId]?.[category];
      if (!slot) return null;
      const recipe = hasRecipeFields(slot as unknown as Record<string, unknown>) ? fromDkRecipe(slot) : null;
      return {
        label: directKeyRecipeLabel(category, slot, this._dkModel().source === "contract"),
        recipe,
        onEdit: recipe ? () => this._openEditDialog(category, slot, profileId) : null,
      };
    }

    const recipes = this._recipeEntity()?.attributes.recipes;
    const catalog = (name: string, label: string, raw?: Record<string, unknown>, favoriteId?: string) => {
      const recipe = this._ownsRecipeEntities(false) && raw && hasRecipeFields(raw) ? fromRecipeFields(raw) : null;
      return {
        label, name, recipe,
        onEdit: recipe && this._canAdapt(recipe) ? () => this._openAdaptDialog(label, recipe, name, favoriteId) : null,
      };
    };
    if (target.kind === "recipe") {
      const { name } = target;
      if (!recipes?.[name] && !this._recipeEntity()?.attributes.options?.includes(name)) return null;
      return catalog(name, name, recipes?.[name]);
    }

    const fav = this._fav.favorites.find(f => f.id === target.id);
    if (!fav) return null;
    const label = this._favoritesView().labels[fav.id] ?? "";
    // The integration brews the current source. Snapshots only detect changes.
    if (fav.source.kind === "directkey") {
      const slot = this._detailsModel({
        kind: "directkey", category: fav.source.category, profileId: fav.source.profile,
      });
      return { label, recipe: slot?.recipe ?? null, onEdit: fav.available ? slot?.onEdit ?? null : null };
    }
    const raw = liveFor(fav, this._getDirectKeyData(), recipes, this._contract);
    return catalog(recipeCatalogName(fav, this._contract) ?? label, label, fav.available ? raw : undefined, fav.id);
  }

  private _renderDetails() {
    const target = this._details;
    if (!target || !this._sameMachine(target)) return nothing;
    const model = this._detailsModel(target);
    if (!model) return nothing;
    const { onEdit } = model;
    const vocab = resolveParameters(this._contract);
    return renderRecipeDetails({
      label: model.label,
      recipe: model.recipe,
      vocab,
      icon: model.recipe
        ? renderDrinkIcon(freestylePreviewSpec(dispensedRecipe(model.recipe, vocab)), 132, "details", this._config.cup_style)
        : this._renderRecipeIcon(model.name ?? model.label, 132, "details"),
      onClose: () => this._dismissDialogs(),
      onEdit: onEdit && (() => {
        if (this._details !== target || !this._sameMachine(target) || this._offline) return;
        const edit = this._detailsModel(target)?.onEdit;
        this._dismissDialogs();
        edit?.();
      }),
    });
  }

  // -- Recipe Edit Dialog --

  private _renderEditDialog(ready: boolean) {
    if (!this._editDk || !this._editState) return nothing;
    const { category, label } = this._editDk;
    const once = category === null;
    const canSubmit = ready && this._canSubmitRecipe();
    const vocab = resolveParameters(this._contract);
    const s = dispensedRecipe(this._editState, vocab);
    const hoppers = (spec: ComponentSpec) => once ? freestyleHoppers(vocab, spec.process) : undefined;
    const preview = freestylePreviewSpec(s);
    const title = localize("edit_dialog.title", { drink: label });
    const stored = once ? this._storedRecipe() : null;
    // Compare what is stored, not what is dispensed: a smaller stored amount stays.
    const changes = stored ? recipeChanges(stored.recipe, this._editState, vocab) : [];
    const ask = stored && this._editAsk;

    return html`
      <div class="edit-overlay" @click=${() => this._closeEditDialog()}>
        <div class="edit-dialog" role="dialog" aria-modal="true" aria-label=${title} tabindex="-1"
          @click=${(e: Event) => e.stopPropagation()}>
          <div class="edit-header">
            <span class="edit-title">${title}</span>
            <button type="button" class="edit-close" aria-label=${localize("common.cancel")}
              @click=${() => this._closeEditDialog()}>
              <ha-icon icon="mdi:close"></ha-icon>
            </button>
          </div>
          ${ask ? renderMachineQuestion({
            ask, drink: label, changes,
            ready: canSubmit, busy: this._editSaving, failed: this._editFailed,
            onBack: () => this._askMachine(null),
            onConfirm: () => this._writeMachineRecipe(),
          }) : html`<div class="edit-body">
            <figure class="edit-cup">
              <div aria-hidden="true">
                ${renderDrinkIcon(preview, 96, "edit-preview", this._config?.cup_style, "", !preview)}
              </div>
              <figcaption>${localize("freestyle.portion_value", { value: preview?.total_ml ?? 0 })}</figcaption>
            </figure>
            ${once ? html`<p class="edit-hint">${localize(stored ? "edit_dialog.save_hint" : "edit_dialog.once_hint")}</p>` : nothing}
            ${renderComponentForm({
              title: localize("freestyle.component", { n: 1 }),
              containerClass: "edit-component",
              spec: s.c1,
              hideInactive: true,
              hopperOptions: hoppers(s.c1),
              allowNoneProcess: false,
              longTemperatureLabel: true,
              vocab,
              onChange: (patch) => this._updateEdit("c1", patch),
            })}
            ${renderComponentForm({
              title: localize("freestyle.component", { n: 2 }),
              containerClass: "edit-component",
              spec: s.c2,
              hideInactive: true,
              hopperOptions: hoppers(s.c2),
              allowNoneProcess: true,
              longTemperatureLabel: true,
              vocab,
              onChange: (patch) => this._updateEdit("c2", patch),
            })}
            ${stored ? html`
              <button type="button" class="edit-btn-reset" data-action="reset-machine" ?disabled=${!canSubmit}
                @click=${() => this._askMachine("reset")}>
                <ha-icon icon="mdi:restore"></ha-icon>${localize("edit_dialog.reset")}
              </button>` : nothing}
          </div>
          <div class="edit-footer ${stored ? "wide" : ""}">
            ${stored ? html`
              <button type="button" class="edit-btn-cancel" data-action="save-machine"
                ?disabled=${!canSubmit || !changes.length} @click=${() => this._askMachine("save")}>
                ${localize("edit_dialog.save_machine")}
              </button>` : html`
              <button class="edit-btn-cancel" @click=${() => this._closeEditDialog()}>
                ${localize("common.cancel")}
              </button>`}
            ${once ? html`
              <button type="button" class="edit-btn-save" ?disabled=${!canSubmit} @click=${() => this._brewDraft()}>
                ${localize("freestyle.brew_named", { name: label })}
              </button>` : html`
              <button type="button" class="edit-btn-save" ?disabled=${!canSubmit}
                @click=${() => this._saveDirectkey()}>
                ${this._editSaving ? "..." : localize("common.save")}
              </button>`}
          </div>`}
        </div>
      </div>
    `;
  }

  static get styles(): CSSResultGroup {
    return cardStyles;
  }
}

// Register in card picker (guard against double-loading of the resource)
window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === "melitta-barista-card")) {
  window.customCards.push({
    type: "melitta-barista-card",
    name: "Melitta Barista Card",
    description: "Premium control card for Melitta Barista coffee machines",
    preview: true,
    documentationURL: "https://github.com/dzerik/melitta-barista-card",
  });
}

console.info(
  `%c MELITTA-BARISTA-CARD %c v${CARD_VERSION} `,
  "color: white; background: #795548; font-weight: bold; padding: 2px 6px; border-radius: 3px 0 0 3px;",
  "color: #795548; background: #efebe9; font-weight: bold; padding: 2px 6px; border-radius: 0 3px 3px 0;",
);

import type { Shots } from "./const";

export interface MelittaCardConfig {
  type: string;
  name?: string;
  entity_prefix?: string;
  show_header?: boolean;
  show_status?: boolean;
  show_recipes?: boolean;
  show_profiles?: boolean;
  show_favorites?: boolean;
  show_freestyle?: boolean;
  show_sommelier?: boolean;
  show_settings?: boolean;
  show_stats?: boolean;
  show_maintenance?: boolean;
  hide_offline_controls?: boolean;
  compact?: boolean;
  /** UI scale factor for text and icons, 0.8-2.0 (default 1 = theme size). */
  scale?: number;
  /** Drink appearance; omitted or unrecognized values retain the classic SVG. */
  cup_style?: "classic" | "glass";
}

/** Configured drink identity; category and profile still identify the brew slot. */
export interface ConfiguredRecipe {
  type: number;
  name: string;
  name_key: string;
}

/** Parsed legacy slot contents with optional additive display metadata. */
export interface DirectKeyRecipe {
  category: number;
  configured_recipe?: ConfiguredRecipe;
  /** Bean selection from `directkey_blends`; null = default hopper, absent = unknown. */
  c1_blend?: string | null;
  c2_blend?: string | null;
  c1_process: string;
  c1_intensity: string;
  c1_aroma: string;
  c1_temperature: string;
  c1_shots: Shots | number;
  c1_portion_ml: number;
  c2_process: string;
  c2_intensity: string;
  c2_aroma: string;
  c2_temperature: string;
  c2_shots: Shots | number;
  c2_portion_ml: number;
}

export interface DirectKeyData {
  activeProfile: number;
  profiles: Record<number, Record<string, DirectKeyRecipe>>;
}

export interface MaintenanceAction {
  key: string;
  suffix: string;
  icon: string;
  confirm?: boolean;
}

export interface SommelierFavorite {
  id: string;
  name: string;
  description: string;
  blend: number;
  component1: Record<string, unknown>;
  component2: Record<string, unknown>;
  brew_count: number;
  /** Why the sommelier suggested this drink (kept since integration 0.94). */
  reasoning?: string;
  /** Optional step-machine fields (present since integration 0.89). */
  machine_phases?: Array<{
    component?: Record<string, unknown>;
    user_action_before?: unknown[];
  }> | null;
  steps?: { pre?: unknown[]; post?: unknown[] } | unknown[] | null;
}

export interface SommelierQuickRecipe {
  id: string;
  name: string;
  description: string;
  /** Optional: why the sommelier chose this recipe. */
  reasoning?: string;
  machine_phases?: Array<{
    component?: Record<string, unknown>;
    user_action_before?: unknown[];
  }> | null;
  steps?: { pre?: unknown[]; post?: unknown[] } | unknown[] | null;
}

export interface SommelierHoppers {
  hopper1: { bean: { brand: string; product: string; roast: string } | null } | null;
  hopper2: { bean: { brand: string; product: string; roast: string } | null } | null;
}

declare global {
  interface Window {
    customCards?: Array<{
      type: string;
      name: string;
      description: string;
      preview?: boolean;
      documentationURL?: string;
    }>;
  }
}

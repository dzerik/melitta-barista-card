// Decision logic for starting a due care action from its notice (DOM-free).

import { evalRequires, maintenanceActionGroups, type ActionGroup, type RequiresContext } from "./action-catalog";
import { CARE_ARM_RESET_MS, CLEANING_ACTIONS } from "./const";
import type { ActionEntry } from "./contract";
import type { MachineStatus } from "./machine-state";
import type { MaintenanceAction } from "./types";

/** Care actions that may be started straight from their notice. */
export const CARE_STARTABLE_ACTIONS: ReadonlySet<string> = new Set(["easy_clean"]);

export type CareTarget =
  | { kind: "catalog"; entry: ActionEntry }
  | { kind: "legacy"; action: MaintenanceAction };

export interface CareTargetContext {
  scope: string;
  due: ReadonlySet<string>;
  catalog: ActionGroup[] | null;
  requiresCtx: RequiresContext | null;
  st: Pick<MachineStatus, "isConnected" | "isReady">;
  hasEntity: (suffix: string) => boolean;
  busyKey: string | null;
}

/** Same release rules as the maintenance section; null when the action cannot start now. */
export function careTarget(action: string, ctx: CareTargetContext): CareTarget | null {
  if (!CARE_STARTABLE_ACTIONS.has(action) || ctx.busyKey !== null || !ctx.due.has(action)) return null;
  const ready = ctx.st.isConnected && ctx.st.isReady;
  if (!ready) return null;
  if (ctx.catalog !== null) {
    const entry = maintenanceActionGroups(ctx.catalog).flatMap(g => g.entries).find(e => e.action === action);
    if (!entry || entry.invocation.kind !== "button" || entry.invocation.entity_suffix !== action ||
        !ctx.hasEntity(action)) return null;
    const ok = ctx.requiresCtx ? evalRequires(entry.requires, ctx.requiresCtx) : ready;
    return ok ? { kind: "catalog", entry } : null;
  }
  const legacy = CLEANING_ACTIONS.find(a => a.key === action);
  if (!legacy || !ctx.hasEntity(legacy.suffix)) return null;
  return { kind: "legacy", action: legacy };
}

/** Two-tap arming: the first tap arms for a while, the second tap on the same action confirms. */
export class CareArm {
  private _scope = "";
  private _deadline = 0;
  private _armed: string | null = null;
  private _timer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly _onChange: () => void, private readonly _resetMs = CARE_ARM_RESET_MS) {}

  get armed(): string | null { return this._armed; }

  matches(action: string, scope: string): boolean {
    return this._armed === action && this._scope === scope && Date.now() < this._deadline;
  }

  /** True only for the second tap on the same action before the timer ran out. */
  press(action: string, scope = ""): boolean {
    this._clearTimer();
    if (this.matches(action, scope)) {
      this._armed = null;
      this._onChange();
      return true;
    }
    this._armed = action;
    this._scope = scope;
    this._deadline = Date.now() + this._resetMs;
    this._timer = setTimeout(() => {
      this._timer = null;
      if (this._armed === action) { this._armed = null; this._onChange(); }
    }, this._resetMs);
    this._onChange();
    return false;
  }

  disarm(): void {
    this._clearTimer();
    if (this._armed === null) return;
    this._armed = null;
    this._onChange();
  }

  private _clearTimer(): void {
    if (this._timer !== null) { clearTimeout(this._timer); this._timer = null; }
  }
}

/** One tap on a care notice: arm, or start with a freshly resolved target on the second tap. */
export function pressCareAction(
  arm: CareArm, action: string, ctx: CareTargetContext, run: (target: CareTarget) => void,
): void {
  const target = careTarget(action, ctx);
  if (target === null) { arm.disarm(); return; }
  if (arm.press(action, ctx.scope)) run(target);
}

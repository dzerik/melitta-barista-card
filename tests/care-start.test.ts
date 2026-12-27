import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CareArm, careTarget, pressCareAction, type CareTargetContext } from "../src/care-start";
import type { ActionGroup } from "../src/action-catalog";

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

const entry = (action: string, requires: string[] = []) => ({
  action, group: "cleaning", requires, destructive: false,
  invocation: { kind: "button", entity_suffix: action },
}) as never;
const group = (name: string, ...actions: string[]) =>
  ({ group: name, entries: actions.map(a => entry(a)) }) as unknown as ActionGroup;

function ctx(over: Partial<CareTargetContext> = {}): CareTargetContext {
  return {
    scope: "a", due: new Set(["easy_clean"]), catalog: null, requiresCtx: null,
    st: { isConnected: true, isReady: true },
    hasEntity: () => true, busyKey: null, ...over,
  };
}

describe("careTarget", () => {
  it("returns the legacy action without a catalog", () => {
    expect(careTarget("easy_clean", ctx())).toMatchObject({ kind: "legacy", action: { key: "easy_clean" } });
  });
  it("is null when not ready, missing entity, busy or not startable", () => {
    expect(careTarget("easy_clean", ctx({ st: { isConnected: true, isReady: false } }))).toBeNull();
    expect(careTarget("easy_clean", ctx({ hasEntity: () => false }))).toBeNull();
    expect(careTarget("easy_clean", ctx({ busyKey: "easy_clean" }))).toBeNull();
    expect(careTarget("descaling", ctx())).toBeNull();
  });
  it("uses the catalog entry when a catalog is present", () => {
    const g = group("cleaning", "easy_clean", "descaling");
    const t = careTarget("easy_clean", ctx({ catalog: [g] }));
    expect(t).toMatchObject({ kind: "catalog", entry: { action: "easy_clean" } });
  });
  it("honours requires through requiresCtx", () => {
    const g = { group: "cleaning", entries: [entry("easy_clean", ["ready"])] } as unknown as ActionGroup;
    const notReady = { statusTokens: { ready: false, info_messages: [] }, connected: true } as never;
    expect(careTarget("easy_clean", ctx({ catalog: [g], requiresCtx: notReady }))).toBeNull();
  });
  it("is null without fallback when the catalog lacks easy_clean", () => {
    expect(careTarget("easy_clean", ctx({ catalog: [group("cleaning", "descaling")] }))).toBeNull();
  });
  it("is null when easy_clean is only in the informational brew group", () => {
    expect(careTarget("easy_clean", ctx({ catalog: [group("brew", "easy_clean")] }))).toBeNull();
  });
});

describe("CareArm", () => {
  it("arms on the first press and starts on the second", () => {
    const onChange = vi.fn();
    const arm = new CareArm(onChange);
    expect(arm.press("easy_clean")).toBe(false);
    expect(arm.armed).toBe("easy_clean");
    vi.advanceTimersByTime(4999);
    expect(arm.press("easy_clean")).toBe(true);
    expect(arm.armed).toBeNull();
  });
  it("expires after 5 s", () => {
    const arm = new CareArm(vi.fn());
    arm.press("easy_clean");
    vi.advanceTimersByTime(5000);
    expect(arm.armed).toBeNull();
    expect(arm.press("easy_clean")).toBe(false);
    expect(arm.armed).toBe("easy_clean");
  });
  it("re-arms for another action and disarm clears the timer", () => {
    const onChange = vi.fn();
    const arm = new CareArm(onChange);
    arm.press("a");
    expect(arm.press("b")).toBe(false);
    expect(arm.armed).toBe("b");
    arm.disarm();
    expect(arm.armed).toBeNull();
    const calls = onChange.mock.calls.length;
    vi.advanceTimersByTime(5000);
    arm.disarm();
    expect(onChange.mock.calls.length).toBe(calls);
  });
});

describe("pressCareAction", () => {
  it("runs only on the second tap with a fresh target", () => {
    const arm = new CareArm(vi.fn());
    const run = vi.fn();
    pressCareAction(arm, "easy_clean", ctx(), run);
    expect(run).not.toHaveBeenCalled();
    expect(arm.armed).toBe("easy_clean");
    pressCareAction(arm, "easy_clean", ctx(), run);
    expect(run).toHaveBeenCalledTimes(1);
    expect(run.mock.calls[0][0]).toMatchObject({ kind: "legacy", action: { key: "easy_clean" } });
  });
  it("runs a catalog target", () => {
    const arm = new CareArm(vi.fn());
    const run = vi.fn();
    const c = ctx({ catalog: [group("cleaning", "easy_clean")] });
    pressCareAction(arm, "easy_clean", c, run);
    pressCareAction(arm, "easy_clean", c, run);
    expect(run.mock.calls[0][0]).toMatchObject({ kind: "catalog" });
  });
  it("disarms and does not run when the release is lost between taps", () => {
    const arm = new CareArm(vi.fn());
    const run = vi.fn();
    pressCareAction(arm, "easy_clean", ctx(), run);
    pressCareAction(arm, "easy_clean", ctx({ st: { isConnected: true, isReady: false } }), run);
    expect(run).not.toHaveBeenCalled();
    expect(arm.armed).toBeNull();
  });
  it("never runs a non-startable action", () => {
    const arm = new CareArm(vi.fn());
    const run = vi.fn();
    pressCareAction(arm, "descaling", ctx(), run);
    pressCareAction(arm, "descaling", ctx(), run);
    expect(run).not.toHaveBeenCalled();
  });
});

it("expires even if the timeout callback has not run yet", () => {
  const arm = new CareArm(vi.fn());
  arm.press("easy_clean");
  vi.setSystemTime(Date.now() + 5000);
  expect(arm.press("easy_clean")).toBe(false);
});

it("blocks concurrent operations, a busy machine and an unexpected command", () => {
  expect(careTarget("easy_clean", ctx({busyKey: "filter_insert"}))).toBeNull();
  const catalog = [group("cleaning", "easy_clean")];
  expect(careTarget("easy_clean", ctx({catalog, requiresCtx: {} as never,
    st: {isConnected: true, isReady: false}}))).toBeNull();
  catalog[0].entries[0].invocation.entity_suffix = "descaling";
  expect(careTarget("easy_clean", ctx({catalog}))).toBeNull();
});

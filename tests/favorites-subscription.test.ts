import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Favorite, FavoritesPayload } from "../src/favorites";
import { FavoritesController } from "../src/favorites-controller";

const flush = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };

const fav = (id: string): Favorite =>
  ({ id, source: { kind: "directkey", profile: 1, category: "espresso" }, snapshot: null });
const payload = (ids: string[]): FavoritesPayload =>
  ({ favorites: ids.map(fav), revision: "r1", max: 8 });

/** A connection double with the event API of home-assistant-js-websocket. */
function connection() {
  const listeners = new Map<string, Array<() => void>>();
  const subscribeMessage = vi.fn();
  const conn = {
    subscribeMessage,
    addEventListener: vi.fn((type: string, cb: () => void) => {
      listeners.set(type, [...(listeners.get(type) ?? []), cb]);
    }),
    removeEventListener: vi.fn((type: string, cb: () => void) => {
      listeners.set(type, (listeners.get(type) ?? []).filter((l) => l !== cb));
    }),
  };
  const fire = (type: string) => (listeners.get(type) ?? []).forEach((l) => l());
  const count = (type: string) => (listeners.get(type) ?? []).length;
  return { hass: { connection: conn } as never, subscribeMessage, fire, count, conn };
}

const fail = (code: string) => Promise.reject({ code, message: code });

describe("favorites subscription recovery", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("subscribes without the library's automatic resubscribe", async () => {
    const t = connection();
    t.subscribeMessage.mockResolvedValue(vi.fn());
    new FavoritesController(() => {}).connect(t.hass, "e1", true);
    await flush();
    expect(t.subscribeMessage.mock.calls[0][1]).toEqual({ type: "melitta_barista/favorites/subscribe", entry_id: "e1" });
    expect(t.subscribeMessage.mock.calls[0][2]).toEqual({ resubscribe: false });
  });

  it("retries a failed subscribe with backoff until it succeeds, then payloads arrive", async () => {
    const t = connection();
    t.subscribeMessage
      .mockImplementationOnce(() => fail("unknown_command"))
      .mockImplementationOnce(() => fail("no_device"))
      .mockResolvedValueOnce(vi.fn());
    const c = new FavoritesController(() => {});
    c.connect(t.hass, "e1", true);
    await flush();
    expect(t.subscribeMessage).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1999);
    expect(t.subscribeMessage).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(t.subscribeMessage).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(4999);
    expect(t.subscribeMessage).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(t.subscribeMessage).toHaveBeenCalledTimes(3);
    t.subscribeMessage.mock.calls[2][0](payload(["a"]));
    expect(c.favorites.map((f) => f.id)).toEqual(["a"]);
    // Success ends the retries.
    await vi.advanceTimersByTimeAsync(600_000);
    expect(t.subscribeMessage).toHaveBeenCalledTimes(3);
  });

  it("caps the backoff at 60 s", async () => {
    const t = connection();
    t.subscribeMessage.mockImplementation(() => fail("no_device"));
    new FavoritesController(() => {}).connect(t.hass, "e1", true);
    await flush();
    const delays = [2000, 5000, 15000, 30000, 60000, 60000, 60000];
    for (const [i, ms] of delays.entries()) {
      await vi.advanceTimersByTimeAsync(ms - 1);
      expect(t.subscribeMessage).toHaveBeenCalledTimes(i + 1);
      await vi.advanceTimersByTimeAsync(1);
      expect(t.subscribeMessage).toHaveBeenCalledTimes(i + 2);
    }
  });

  it.each(["unsupported", "unauthorized"])("does not retry after the final error %s", async (code) => {
    const t = connection();
    t.subscribeMessage.mockImplementation(() => fail(code));
    new FavoritesController(() => {}).connect(t.hass, "e1", true);
    await vi.advanceTimersByTimeAsync(600_000);
    expect(t.subscribeMessage).toHaveBeenCalledOnce();
  });

  it("drops the list and selection when a reconnect is denied", async () => {
    const t = connection();
    t.subscribeMessage.mockResolvedValueOnce(vi.fn());
    const update = vi.fn();
    const c = new FavoritesController(update);
    c.connect(t.hass, "e1", true);
    await flush();
    t.subscribeMessage.mock.calls[0][0](payload(["a"]));
    c.select("a"); c.toggleSorting(); c.openEdit("a");
    update.mockClear();
    t.subscribeMessage.mockImplementation(() => fail("unauthorized"));
    t.fire("ready");
    await flush();
    expect(c.favorites).toEqual([]);
    expect([c.selectedId, c.sorting, c.editDraft, c.tabActive]).toEqual([null, false, null, false]);
    expect(update).toHaveBeenCalled();
  });

  it("a temporary error after a reconnect keeps the list", async () => {
    const t = connection();
    t.subscribeMessage.mockResolvedValueOnce(vi.fn());
    const c = new FavoritesController(() => {});
    c.connect(t.hass, "e1", true);
    await flush();
    t.subscribeMessage.mock.calls[0][0](payload(["a"]));
    t.subscribeMessage.mockImplementation(() => fail("client_not_ready"));
    t.fire("ready");
    await flush();
    expect(c.favorites).toHaveLength(1);
  });

  it.each(["user", "connection"])("starts over when the %s changes for the same entry", async (what) => {
    const t = connection();
    const unsub = vi.fn();
    t.subscribeMessage.mockResolvedValue(unsub);
    const c = new FavoritesController(() => {});
    c.connect({ connection: t.conn, user: { id: "u1" } } as never, "e1", true);
    await flush();
    t.subscribeMessage.mock.calls[0][0](payload(["a"]));
    // A fresh hass object with the same user and connection changes nothing.
    c.connect({ connection: t.conn, user: { id: "u1" } } as never, "e1", true);
    expect(c.favorites).toHaveLength(1);
    const next = connection();
    next.subscribeMessage.mockResolvedValue(vi.fn());
    c.connect((what === "user"
      ? { connection: t.conn, user: { id: "u2" } }
      : { connection: next.conn, user: { id: "u1" } }) as never, "e1", true);
    await flush();
    expect(c.favorites).toEqual([]);
    expect(unsub).toHaveBeenCalledOnce();
    expect(what === "user" ? t.subscribeMessage : next.subscribeMessage)
      .toHaveBeenCalledTimes(what === "user" ? 2 : 1);
  });

  it("subscribes anew on 'ready' and drops the old feed without unsubscribing it on the new socket", async () => {
    const t = connection();
    const oldUnsub = vi.fn();
    const newUnsub = vi.fn();
    t.subscribeMessage.mockResolvedValueOnce(oldUnsub).mockResolvedValueOnce(newUnsub);
    const c = new FavoritesController(() => {});
    c.connect(t.hass, "e1", true);
    await flush();
    t.subscribeMessage.mock.calls[0][0](payload(["old"]));
    t.fire("ready");
    await flush();
    expect(t.subscribeMessage).toHaveBeenCalledTimes(2);
    // The old command id belongs to the closed socket; on the new one it
    // could name someone else's subscription.
    expect(oldUnsub).not.toHaveBeenCalled();
    t.subscribeMessage.mock.calls[0][0](payload(["stale"]));
    expect(c.favorites.map((f) => f.id)).toEqual(["old"]);
    t.subscribeMessage.mock.calls[1][0](payload(["new"]));
    expect(c.favorites.map((f) => f.id)).toEqual(["new"]);
    c.disconnect();
    expect(newUnsub).toHaveBeenCalledOnce();
    expect(oldUnsub).not.toHaveBeenCalled();
    expect(t.count("ready")).toBe(0);
  });

  it("'ready' during a pending retry subscribes at once and cancels the timer", async () => {
    const t = connection();
    t.subscribeMessage.mockImplementationOnce(() => fail("unknown_command")).mockResolvedValue(vi.fn());
    new FavoritesController(() => {}).connect(t.hass, "e1", true);
    await flush();
    t.fire("ready");
    await flush();
    expect(t.subscribeMessage).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(600_000);
    expect(t.subscribeMessage).toHaveBeenCalledTimes(2);
  });

  it("disconnect during a pending retry stops all further attempts", async () => {
    const t = connection();
    t.subscribeMessage.mockImplementation(() => fail("unknown_command"));
    const c = new FavoritesController(() => {});
    c.connect(t.hass, "e1", true);
    await flush();
    c.disconnect();
    await vi.advanceTimersByTimeAsync(600_000);
    t.fire("ready");
    await flush();
    expect(t.subscribeMessage).toHaveBeenCalledOnce();
    expect(t.count("ready")).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("an entry change during a pending retry retries only for the new entry", async () => {
    const t = connection();
    t.subscribeMessage.mockImplementationOnce(() => fail("unknown_command")).mockResolvedValue(vi.fn());
    const c = new FavoritesController(() => {});
    c.connect(t.hass, "e1", true);
    await flush();
    c.connect(t.hass, "e2", true);
    await vi.advanceTimersByTimeAsync(600_000);
    expect(t.subscribeMessage).toHaveBeenCalledTimes(2);
    expect(t.subscribeMessage.mock.calls[1][1]).toEqual(expect.objectContaining({ entry_id: "e2" }));
    expect(t.count("ready")).toBe(1);
  });

  it("an unsubscribe that rejects gets a rejection handler (no unhandled rejection)", async () => {
    const t = connection();
    const rejected = Promise.reject(new Error("socket closed"));
    const then = vi.spyOn(rejected, "then");
    // A plain function: vi.fn() would itself attach to the returned promise.
    let unsubCalls = 0;
    const unsub = () => { unsubCalls++; return rejected; };
    t.subscribeMessage.mockResolvedValue(unsub);
    const c = new FavoritesController(() => {});
    c.connect(t.hass, "e1", true);
    await flush();
    c.disconnect();
    await flush();
    expect(unsubCalls).toBe(1);
    expect(then.mock.calls.some((args) => typeof args[1] === "function")).toBe(true);
    rejected.catch(() => {}); // keep the test itself quiet in the RED case
  });
});

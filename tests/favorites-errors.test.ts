import { afterEach, describe, expect, it, vi } from "vitest";
import type { HomeAssistant } from "custom-card-helpers";
import { FavoritesController } from "../src/favorites-controller";
import { setLanguage } from "../src/localize/localize";

const flush = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };
const CODES = ["not_cached", "duplicate", "not_found", "unsupported", "no_device", "unknown_command",
  "source_unavailable", "unauthorized", "stale_revision", "invalid_order", "client_not_ready", "entry_not_found"];

/** The notice a failed write with this server error code produces. */
async function notice(code: string): Promise<string | null> {
  const c = new FavoritesController(() => {});
  c.write(() => Promise.reject({ code, message: `server text for ${code}` }));
  await flush();
  const text = c.notice;
  c.disconnect();
  return text;
}

afterEach(() => setLanguage(undefined));

describe("favorites error notices", () => {
  it.each(["de", "en"])("speak %s instead of echoing the English server message", async (lang) => {
    setLanguage({ locale: { language: lang } } as unknown as HomeAssistant);
    for (const code of CODES) {
      const text = await notice(code);
      expect(text, code).toBeTruthy();
      expect(text, code).not.toContain("server text");
    }
  });

  it("explains not_cached in German as machine off or recipes not read yet", async () => {
    setLanguage({ locale: { language: "de" } } as unknown as HomeAssistant);
    expect(await notice("not_cached")).toMatch(/Maschine ist aus/);
  });

  it("a rejected rename reads like a rejected reorder: the list changed elsewhere", async () => {
    setLanguage({ locale: { language: "de" } } as unknown as HomeAssistant);
    expect(await notice("stale_revision")).toMatch(/anderswo geändert/);
  });

  it("unknown codes still fall back to the generic text with the server message", async () => {
    setLanguage({ locale: { language: "en" } } as unknown as HomeAssistant);
    expect(await notice("something_else")).toBe("Favorites: server text for something_else");
  });
});

describe("late answers", () => {
  it("an error of an earlier entry, user or removed card shows no notice", async () => {
    const update = vi.fn();
    const c = new FavoritesController(update);
    let fail!: (e: unknown) => void;
    const pending = () => c.write(() => new Promise((_, reject) => { fail = reject; }));
    pending();
    c.disconnect();
    update.mockClear();
    fail({ code: "brew_failed" });
    await flush();
    expect(c.notice).toBeNull();
    expect(update).not.toHaveBeenCalled();
    pending(); // the same controller still reports its own errors
    fail({ code: "brew_failed" });
    await flush();
    expect(c.notice).not.toBeNull();
    c.disconnect();
  });
});

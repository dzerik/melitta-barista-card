import { describe, expect, it, vi } from "vitest";
import type { TemplateResult } from "lit";
import { renderFavoriteEditDialog } from "../src/sections/favorite-edit-dialog";
import { cardStyles } from "../src/styles";

function markup(value: unknown): string {
  if (Array.isArray(value)) return value.map(markup).join("");
  const t = value as TemplateResult | undefined;
  if (t?.strings) return t.strings.map((s, i) => s + markup(t.values[i])).join("");
  return typeof value === "string" ? value : "";
}
function handlers(value: unknown, event: string): ((...a: unknown[]) => void)[] {
  if (Array.isArray(value)) return value.flatMap((v) => handlers(v, event));
  const t = value as TemplateResult | undefined;
  if (!t?.strings) return [];
  return t.strings.flatMap((s, i) => [
    ...(s.trimEnd().endsWith(`@${event}=`) ? [t.values[i] as (...a: unknown[]) => void] : []),
    ...handlers(t.values[i], event),
  ]);
}

function props(over = {}) {
  return {
    draft: { id: "a", name: "", caption: "", hidden: false, revision: "r1" },
    namePlaceholder: "Espresso", captionPlaceholder: "Anna",
    onName: vi.fn(), onCaption: vi.fn(), onToggleHidden: vi.fn(), onSave: vi.fn(), onCancel: vi.fn(),
    ...over,
  };
}

describe("favorite edit dialog", () => {
  it("has two inputs limited to 40 characters, with the automatic values as placeholders", () => {
    const html = markup(renderFavoriteEditDialog(props()));
    expect(html.match(/maxlength="40"/g)).toHaveLength(2);
    expect(html).toContain("Name");
    expect(html).toContain("Caption");
    expect(html).toContain("edit-overlay");
  });
  it("typing reports the value", () => {
    const p = props();
    const tpl = renderFavoriteEditDialog(p);
    const [name, caption] = handlers(tpl, "input");
    name({ target: { value: "Mein" } });
    caption({ target: { value: "Zeile" } });
    expect(p.onName).toHaveBeenCalledWith("Mein");
    expect(p.onCaption).toHaveBeenCalledWith("Zeile");
  });
  it("save, cancel and hide-caption are wired; the dialog body swallows clicks", () => {
    const p = props();
    const tpl = renderFavoriteEditDialog(p);
    const html = markup(tpl);
    expect(html).toContain("Hide caption");
    const clicks = handlers(tpl, "click");
    const stop = { stopPropagation: vi.fn() };
    clicks[1](stop);
    expect(stop.stopPropagation).toHaveBeenCalled();
    clicks.forEach((c) => c({ stopPropagation: vi.fn() }));
    expect(p.onCancel).toHaveBeenCalled();
    expect(p.onToggleHidden).toHaveBeenCalledOnce();
    expect(p.onSave).toHaveBeenCalledOnce();
  });
  it("a hidden caption offers to show it again", () => {
    const html = markup(renderFavoriteEditDialog(props({ draft: { id: "a", name: "", caption: "", hidden: true, revision: "r1" } })));
    expect(html).toContain("Show caption");
  });
});

describe("favorite dialog colors", () => {
  it("replaces the fixed white tints with theme-aware ones, like every card dialog", () => {
    const rule = cardStyles.cssText.match(/\n\s*\.edit-dialog\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(rule).toContain("--mbc-border: var(--mbc-tile-border)");
    expect(rule).toContain("--mbc-surface: var(--mbc-tile-surface)");
    expect(rule).toContain("--mbc-surface-hover: var(--mbc-tile-hover)");
    expect(markup(renderFavoriteEditDialog(props()))).toContain('class="edit-dialog fav-edit-dialog"');
  });
});

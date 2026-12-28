/** Lit's `repeat()` hides its templates in a directive result; other values pass through. */
export function expandRepeat(value: unknown): unknown {
  const v = value as { _$litDirective$?: unknown; values?: unknown[] } | null | undefined;
  if (!v?._$litDirective$ || !Array.isArray(v.values?.[0])) return value;
  const [items, , template] = v.values as [unknown[], unknown, (item: unknown, i: number) => unknown];
  return items.map((item, i) => template(item, i));
}

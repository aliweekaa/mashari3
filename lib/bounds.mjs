/* Plausible-bound helpers shared by every row's output code.
   Rule 1: a figure past the row's declared ceiling is never printed; the row says why.
   Rule 2: a sentence that can only be true when a category is non-empty is generated
           from the category, never written beside it. */
export const ceiling = (bounds, kind, row) => (bounds?.rows?.[row]) || bounds?.defaults_by_type?.[kind] || null;

export function check(bounds, kind, row, value) {
  const b = ceiling(bounds, kind, row);
  if (!b) return { ok: false, refused: true, line: `مفيش سقف معلن لصف ${row} (${kind})، فالرقم مش بيتطبع.` };
  if (!Number.isFinite(value)) return { ok: false, refused: true, line: 'الرقم اللي طلع مش رقم صالح، فمش هيتبعت.' };
  if (Math.abs(value) > Number(b.max)) {
    return { ok: false, refused: true,
      line: `الرقم اللي طلع (${value}) أكبر من السقف المعلن لـ${b.metric} (${b.max})، فاترفض ومش هيتبعت. غالباً وحدات مختلفة أو كمية جملة اتحسبت كوحدة.` };
  }
  return { ok: true, value };
}

/* Render a line only when the category behind it is non-empty. */
export const earned = (items, render) => (Array.isArray(items) && items.length ? [render(items)] : []);

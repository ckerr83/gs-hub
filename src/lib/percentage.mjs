/** @param {number | null} value */
export function cleanPercentage(value) {
  if (value === null || !Number.isFinite(value)) return value;
  const rounded = Number(value.toFixed(6));
  // Remove spreadsheet conversion noise without rounding a genuinely different
  // percentage or turning a small nonzero value into zero.
  return rounded !== 0 && Math.abs(value - rounded) < 1e-10 ? rounded : value;
}

/** @param {number | null} value @param {string} [locale] */
export function formatPercentage(value, locale) {
  if (value === null || !Number.isFinite(value)) return "—";
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 6 }).format(value)}%`;
}

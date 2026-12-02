import type { ShipmentData } from '../types';
const nonnegative = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const positive = (v: unknown): v is number => nonnegative(v) && v > 0;
export type InputIssue = { scope: 'wine' | 'expense'; id: string; name: string; fields: string[] };
export function inputIssues(s: ShipmentData): InputIssue[] {
  const issues: InputIssue[] = [];
  for (const w of s.wines) {
    const fields: string[] = [];
    if (!w.name.trim()) fields.push('Name');
    if (!w.producer.trim()) fields.push('Producer');
    if (!Number.isSafeInteger(w.qty) || w.qty < 1) fields.push('Bottles');
    if (!positive(w.caseSize) || !Number.isSafeInteger(w.caseSize)) fields.push('Bottles per case');
    if (!nonnegative(w.casePrice)) fields.push('Supplier price / bottle');
    if (!nonnegative(w.discount) || w.discount > 100) fields.push('Discount %');
    if (!nonnegative(w.abv) || w.abv > 100) fields.push('ABV %');
    if (!positive(w.ml)) fields.push('Size ml');
    if (!nonnegative(w.duty)) fields.push('Customs duty');
    if (!s.pallets.includes(w.pallet)) fields.push('Pallet');
    if (s.stage === 'proposed' && positive(w.caseSize) && w.qty % w.caseSize !== 0) fields.push('Whole-case quantity');
    if (s.taxMode === 'model' && !nonnegative(w.registeredPrice)) fields.push('Registered Price');
    if (s.taxMode === 'assessed') {
      if (!nonnegative(w.excise)) fields.push('Excise');
      if (!nonnegative(w.local)) fields.push('Local tax');
      if (!nonnegative(w.funds)) fields.push('Funds');
      if (w.assessedQty !== w.qty) fields.push('Assessed quantity');
    }
    if (fields.length) issues.push({ scope: 'wine', id: w.id, name: w.name, fields });
  }
  for (const e of s.expenses) {
    const fields: string[] = [];
    if (!nonnegative(e.amount)) fields.push('Amount');
    if (!nonnegative(e.vat)) fields.push('VAT');
    if (!positive(e.fx)) fields.push('Rate to THB');
    if (!e.currency) fields.push('Currency');
    if (!s.wines.some(w => e.pallet === 'all' || w.pallet === e.pallet)) fields.push('Coverage');
    if (fields.length) issues.push({ scope: 'expense', id: e.id, name: e.name, fields });
  }
  return issues;
}

export const recordErrors = new Set([
  'Complete wine quantities, purchase costs, duty, discounts, size and ABV.',
  'Choose an existing pallet.', 'Order whole cases when planning a pallet.',
  'Registered Price is required for forecast taxes.',
  'Check assessed taxes against the current bottle quantity.',
  'Complete expense amounts, VAT and exchange rates.',
  'Expense coverage needs at least one wine.',
]);

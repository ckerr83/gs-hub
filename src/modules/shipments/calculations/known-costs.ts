import type { Calculation, ShipmentData } from '../types';
import { D, allocate, sum } from './decimal';
const valid = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
// Incomplete taxes or VAT must not hide independently known purchase/expense
// amounts. These are NOT landed-cost lines and cannot be saved as a forecast.
export function knownCosts(s: ShipmentData): Pick<Calculation, 'source' | 'goods' | 'expenses' | 'purchaseLines'> {
  const result: ReturnType<typeof knownCosts> = { source: null, goods: null, expenses: null, purchaseLines: [] };
  try {
    if (s.wines.length && s.wines.every(w => Number.isSafeInteger(w.qty) && w.qty > 0 && valid(w.caseSize) && w.caseSize > 0 && Number.isSafeInteger(w.caseSize) && valid(w.casePrice) && valid(w.discount) && w.discount <= 100)) {
      const net = s.wines.map(w => D(w.qty).div(D(w.caseSize!)).mul(D(w.casePrice!)).mul(D(1).sub(D(w.discount!).div(D(100)))));
      result.source = sum(net).money();
      if (valid(s.fx) && s.fx > 0) {
        const goods = allocate(sum(net).mul(D(s.fx)), net);
        result.goods = sum(goods.map(D)).money();
        result.purchaseLines = s.wines.map((w, i) => ({ id: w.id, goods: goods[i] }));
      }
    }
  } catch { result.source = null; result.goods = null; result.purchaseLines = []; }
  try {
    if (s.expenses.every(e => valid(e.amount) && valid(e.fx) && e.fx > 0 && !!e.currency))
      result.expenses = sum(s.expenses.map(e => D(D(e.amount!).mul(D(e.fx!)).money()))).money();
  } catch { result.expenses = null; }
  return result;
}

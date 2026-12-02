import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import '../../shipments/tests/resolve.mjs';
import { legacyData } from '../../shipments/data/legacy.mjs';
import { plannerAnalysis, plannerContexts, plannerCost } from '../calculations/excise-planner-model.mjs';

const { toPlannerData } = await import('../data/adapter.ts');
const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const { shipments } = read('../../shipments/data/legacy-shipments.json');
const { wines } = read('../../wine-database/data/catalogue.json');
const imported = shipments.map(shipment => ({
  ...legacyData(shipment),
  snapshots: shipment.snapshots.map(version => ({ ...version, data: legacyData(version.data) })),
}));

test('original planner results match 639 scenarios across 87 imported wines', () => {
  const data = toPlannerData(wines, imported);
  const results = [];
  const linked = new Set();
  for (const wine of data.catalog) {
    for (const context of plannerContexts(data, wine.id)) {
      linked.add(wine.id);
      for (const registeredPrice of [0, 690, 1000.123]) {
        const state = { registeredPrice, salesPrice: Math.min(650, registeredPrice) };
        results.push([wine.id, context.id, registeredPrice, plannerAnalysis(wine, context, state)]);
      }
    }
  }
  assert.equal(linked.size, 87);
  assert.equal(results.length, 639);
  // Captured from source commit 42bca1f using the original, pre-import shipment documents.
  assert.equal(createHash('sha256').update(JSON.stringify(results)).digest('hex'),
    '2034aa8361762bb1e3395b527e414da54dcaeb70d69088b0013fe79af89aae1c');
});

test('expense FX uses the same result as an equivalent THB charge and missing FX blocks a forecast', () => {
  const shipment = structuredClone(imported[0]);
  const wine = shipment.wines[0];
  const expense = shipment.expenses[0];
  const original = structuredClone(shipment);
  Object.assign(expense, { currency: 'EUR', fx: 38.75, amount: 12.34, vat: 1.25 });
  Object.assign(original.expenses[0], { amount: 478.18, vat: 48.44 });
  const [adapted] = toPlannerData([], [shipment]).shipments;
  assert.equal(adapted.expenses[0].vat, 48.44);
  const result = plannerCost({ data: adapted }, wine.productId, 690);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result, plannerCost({ data: original }, wine.productId, 690));
  assert.equal(expense.amount, 12.34);
  expense.fx = null;
  const [incomplete] = toPlannerData([], [shipment]).shipments;
  assert.match(plannerCost({ data: incomplete }, wine.productId, 690).errors.join(' '), /complete charge/);
});

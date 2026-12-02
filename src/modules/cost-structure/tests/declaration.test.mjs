import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import "../../shipments/tests/resolve.mjs";
import { legacyShipment } from "../../shipments/data/legacy.mjs";

const { declarationData, filterProducts, updateSelection } = await import("../data/sources.ts");
const { applyFx, declaration, defaultSource, sourceOptions } = await import("../calculations/declaration.ts");
const { declarationXlsx, workbookRows } = await import("../exports/workbook.ts");
const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const { wines } = read("../../wine-database/data/catalogue.json");
const shipments = read("../../shipments/data/legacy-shipments.json").shipments.map(legacyShipment);
const data = declarationData(wines, shipments);
const hatch = data.products.find(product => product.id === "workbook-4");
const draft = data.sources.find(source => source.shipment === "Golding / Hatch");
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} differs from ${expected}`);

test("producer filtering and Select All preserve other producers and stable IDs", () => {
  const allHatch = filterProducts(data.products, "Hatch", "").map(product => product.id);
  assert.deepEqual(allHatch, ["workbook-4", "workbook-5", "workbook-6", "workbook-7"]);
  assert.equal(filterProducts(data.products, "Hatch", "WPP-4")[0].id, hatch.id);
  const batch = updateSelection(["workbook-19"], allHatch, true);
  assert.deepEqual(updateSelection(batch, ["workbook-6"], false), ["workbook-19", "workbook-4", "workbook-5", "workbook-7"]);
});

test("a newer usable incoming estimate beats an older actual, including when its tax inputs are incomplete", () => {
  const older = { ...draft, id: "actual", status: "Actual (complete)", date: "2026-10-01T09:00:00Z" };
  const incoming = { ...draft, date: "2026-11-20T09:00:00+07:00" };
  const incomplete = structuredClone(incoming);
  incomplete.id = "bad";
  incomplete.date = "2026-11-21T09:00:00Z";
  incomplete.costing.fx = null;
  incoming.costing = { ...incoming.costing, rules: { ...incoming.costing.rules, valueRate: null } };
  const choices = sourceOptions([older, incomplete, incoming], hatch);
  assert.deepEqual(choices.map(({ source, usable }) => [source.id, usable]), [
    ["bad", false], [incoming.id, true], ["actual", true],
  ]);
  assert.equal(defaultSource(choices), incoming);
  assert.equal(defaultSource(sourceOptions([incomplete], hatch)), incomplete);
  assert.equal(defaultSource(sourceOptions([incoming], { ...hatch, id: "unlinked" })), undefined);
});

function hatchWorkbook(productId, price) {
  const product = data.products.find(wine => wine.id === productId);
  const source = structuredClone(draft);
  const wine = source.costing.wines.find(wine => wine.productId === productId);
  source.costing.fx = 22.61934;
  source.costing.wines = [{ ...wine, qty: 1, discount: 0 }];
  source.costing.expenses = [
    ["Freight and Insurance", 30.14],
    ["Customs Agent Fee", 10000 / 768],
    ["Domestic Transport", 5000 / 670],
  ].map(([name, amount], index) => ({
    id: String(index), name, amount, category: "Other", pallet: "all", currency: "THB", fx: 1, status: "estimate",
  }));
  const scenario = { price, manual: { advertising: 50, storage: 0, management: 10, otherTax: 0 } };
  return { product, source, scenario, result: declaration(product, source, scenario) };
}

test("the four populated Hatch rows reproduce workbook CIF, per-unit taxes and profit and restore omitted transport to RRP", () => {
  // Cost Structure rows 5–8 of Wine_Purchase_Planning-6.xlsx. RRP is reconstructed
  // with all fields, including the workbook's omitted local transport.
  for (const [id, price, cif, excise, local, funds, profit] of [
    ["workbook-4", 1170, 392.04944, 143.25, 14.325, 10.76, 529.1320401],
    ["workbook-5", 1180, 392.04944, 149, 14.9, 11.18, 532.3870401],
    ["workbook-6", 1740, 618.24284, 195.75, 19.575, 14.7, 811.2486401],
    ["workbook-7", 1740, 618.24284, 195.75, 19.575, 14.7, 811.2486401],
  ]) {
    const { result } = hatchWorkbook(id, price);
    close(result.cif, cif);
    close(result.excise, excise);
    close(result.local, local);
    close(result.funds, funds);
    close(result.profit, profit);
    assert.equal(result.rrp, price);
    assert.equal(result.difference, 0);
    assert.ok(result.ready);
  }
});

test("currency overrides reprice original AUD and EUR amounts without changing THB allocations or shipment data", () => {
  const { source, product, scenario } = hatchWorkbook("workbook-4", 1170);
  source.costing.expenses.push({ ...source.costing.expenses[0], id: "eur", currency: "EUR", fx: 38, amount: 2 });
  const untouched = structuredClone(source);
  const fromSource = declaration(product, source, scenario);
  const rate = { rate: 40, date: "2026-11-30", note: "Prescribed" };
  const batch = applyFx({ [product.id]: scenario, alternate: {} }, [product.id], "EUR", rate);
  batch[product.id] = applyFx(batch, [product.id], "AUD", { ...rate, rate: 24 })[product.id];
  const overridden = declaration(product, source, batch[product.id]);
  close(overridden.basis.goods, 384);
  close(overridden.cif, 494.14);
  assert.equal(overridden.manual.shipping, fromSource.manual.shipping);
  assert.equal(overridden.manual.clearance, fromSource.manual.clearance);
  assert.equal(overridden.excise, fromSource.excise);
  assert.equal(overridden.ready, true);
  assert.deepEqual(batch.alternate, {});
  assert.deepEqual(source, untouched);
  const { fx, ...reset } = batch[product.id];
  assert.ok(fx.EUR);
  assert.deepEqual(declaration(product, source, reset), fromSource);
});

test("customs agent fees are shared across all shipment bottles even when a fee is linked to a single pallet", () => {
  const source = structuredClone(draft);
  const fee = source.costing.expenses.find(charge => charge.name === "Customs Agent Fee");
  fee.pallet = "Other pallet";
  source.costing.expenses.push({ ...fee, id: "customs-storage", name: "Customs storage fee", amount: 5000, pallet: "all" });
  const bottleCount = source.costing.wines.reduce((total, wine) => total + wine.qty, 0);
  const result = declaration(hatch, source, {});
  close(result.manual.clearance, fee.amount / bottleCount);
});

test("missing data remains blank, but reviewed manual values and zero duty can complete a declaration", () => {
  const { source, product, scenario } = hatchWorkbook("workbook-4", 1170);
  source.costing.expenses = [
    source.costing.expenses[0],
    { ...source.costing.expenses[1], name: "Clearance and domestic transport" },
  ];
  const missing = declaration(product, source, scenario);
  assert.equal(missing.manual.clearance, null);
  assert.equal(missing.manual.shipping, null);
  assert.equal(missing.manual.duty, 0);
  assert.equal(missing.profit, null);
  assert.throws(() => declarationXlsx([{ product, source, scenario, result: missing }]), /Complete/);
  const completed = { ...scenario, manual: { ...scenario.manual, clearance: 12, shipping: 3, duty: 0 } };
  const done = declaration(product, source, completed);
  assert.ok(done.ready);
  close(done.rrp, 1170);
  assert.equal(declaration(product, undefined, completed).cif, null);
  const noRecorded = { ...product, registeredPrice: null };
  assert.equal(declaration(noRecorded, source, {}).price, null);
});

test("bilingual internal workbook contains independent numeric package values and reconciles retail-price snapshots", () => {
  const hatch = hatchWorkbook("workbook-4", 1170);
  const product = data.products.find(wine => wine.id === "workbook-19");
  const source = defaultSource(sourceOptions(data.sources, product));
  const scenario = { price: 1355, manual: { advertising: 0, storage: 0, shipping: 0, management: 0, otherTax: 0 } };
  const result = declaration(product, source, scenario);
  assert.equal(result.ml, 3000);
  assert.equal(result.excise, 472.75);
  assert.ok(result.ready);
  const columns = [hatch, { product, source, scenario, result }];
  const rows = workbookRows(columns);
  assert.deepEqual(rows.find(row => row.code === "4.0").values, [1170, 1355]);
  assert.deepEqual(rows.find(row => row.code === "2.8").values, [14.325, 47.275]);
  const bytes = declarationXlsx(columns);
  const stored = Buffer.from(bytes).toString("utf8");
  assert.equal(stored.slice(0, 2), "PK");
  assert.match(stored, /ราคาขายปลีกแนะนำไม่รวม VAT/);
  assert.match(stored, /<v>1355<\/v>/);
  assert.doesNotMatch(Buffer.from(declarationXlsx([hatch])).toString("utf8"), /Red BiB/);
});

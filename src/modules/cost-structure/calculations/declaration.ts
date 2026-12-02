import { allocate, exciseComponents, expenseWeights, modelLevies, purchaseNetAmounts } from "../../excise-price-optimiser/calculations/engine.mjs";
import { D, sum } from "../../shipments/calculations/decimal";
import { compareSources } from "../data/sources";
import { manualKeys, type Charge, type CostSource, type FxEntry, type ManualKey, type Product, type Scenario } from "../types";

const amount = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;
const positive = (value: unknown): value is number => amount(value) && value > 0;
const quantity = (value: unknown): value is number => positive(value) && Number.isSafeInteger(value);
const validCurrency = (value: string) => /^[A-Z]{3}$/.test(value);
const roundWorksheet = (value: number) => D(value.toPrecision(15)).money();

export function chargeField(charge: Charge): "freight" | "clearance" | "shipping" | "review" | "other" {
  const label = charge.name.trim().toLowerCase();
  const category = charge.category.toLowerCase();
  const freight = /freight|insurance/.test(label) || ["international freight", "insurance"].includes(category);
  const clearance = /customs|clearance/.test(label) || category === "customs clearance";
  const local = /domestic|local transport/.test(label) || category === "domestic transport";
  if ((clearance && (freight || local)) || (freight && local)) return "review";
  if (local) return "shipping";
  // Older shipment records use "Customs" or "Customs fees" for the agent fee.
  if (/^customs(?: fees?| agent (?:fees?|service charges?))?$/.test(label)) return "clearance";
  if (clearance) return "other";
  if (freight || /\bshipping\b/.test(label)) return "freight";
  return "other";
}

function sourceWines(source: CostSource, productId: string) {
  return source.costing.wines.filter(wine => wine.productId === productId);
}

function applicableCharges(source: CostSource, productId: string) {
  const wines = sourceWines(source, productId);
  return source.costing.expenses.filter(charge => chargeField(charge) === "clearance" ||
    wines.some(wine => charge.pallet === "all" || charge.pallet === wine.pallet));
}

function exchangeRate(currency: string, rate: number | null, fx: Scenario["fx"]) {
  if (!validCurrency(currency)) return null;
  if (currency === "THB") return 1;
  return fx?.[currency] ? fx[currency].rate : rate;
}

export function currencyRates(source: CostSource | undefined, productId: string) {
  const rates = new Map<string, Set<number | null>>();
  if (!source) return rates;
  function add(currency: string, rate: number | null) {
    if (!validCurrency(currency)) return;
    const listed = rates.get(currency) ?? new Set();
    listed.add(currency === "THB" ? 1 : rate);
    rates.set(currency, listed);
  }
  add(source.costing.currency, source.costing.fx);
  for (const charge of applicableCharges(source, productId)) {
    if (chargeField(charge) !== "other") add(charge.currency, charge.fx);
  }
  return rates;
}

export function purchaseBasis(source: CostSource, product: Product, fx?: Scenario["fx"]) {
  const { costing } = source;
  const wines = sourceWines(source, product.id);
  const units = wines.reduce((total, wine) => total + wine.qty, 0);
  const shipmentUnits = costing.wines.every(wine => quantity(wine.qty))
    ? costing.wines.reduce((total, wine) => total + wine.qty, 0) : null;
  const rate = exchangeRate(costing.currency, costing.fx, fx);
  const net = wines.length && quantity(units) && wines.every(wine =>
    quantity(wine.qty) && quantity(wine.caseSize) && amount(wine.casePrice) &&
    amount(wine.discount) && wine.discount <= 100 && costing.pallets.includes(wine.pallet))
    ? sum(purchaseNetAmounts(wines).map(D)).div(D(units)).number() : null;
  const charges = applicableCharges(source, product.id).map(charge => {
    const field = chargeField(charge);
    const rate = exchangeRate(charge.currency, charge.fx, fx);
    const converted = amount(charge.amount) && positive(rate) ? D(charge.amount).mul(D(rate)) : null;
    if (field === "clearance") {
      const value = converted && quantity(shipmentUnits) ? converted.div(D(shipmentUnits)).number() : null;
      return { charge, field, value, rate };
    }
    const weights = expenseWeights(charge, costing.wines);
    const hasCoverage = costing.wines.every((wine, index) => weights[index] === 0
      ? charge.pallet !== "all" && charge.pallet !== wine.pallet
      : quantity(weights[index]));
    const value = converted && quantity(units) && hasCoverage
      ? allocate(converted.number(), weights, false)
        .reduce((total, allocation, index) =>
          costing.wines[index].productId === product.id ? total + allocation : total, 0) / units
      : null;
    return { charge, field, value, rate };
  });

  function chargeTotal(field: "freight" | "clearance" | "shipping") {
    const entries = charges.filter(charge => charge.field === field);
    return entries.length && entries.every(entry => amount(entry.value))
      ? sum(entries.map(entry => D(entry.value!))).number() : null;
  }

  const abvs = new Set(wines.map(wine => wine.abv ?? product.abv));
  const sizes = new Set(wines.map(wine => wine.ml ?? product.ml));
  return {
    net,
    goods: net !== null && positive(rate) ? D(net).mul(D(rate)).number() : null,
    abv: abvs.size === 1 ? [...abvs][0] : null,
    ml: sizes.size === 1 ? [...sizes][0] : null,
    charges,
    freight: chargeTotal("freight"),
    clearance: chargeTotal("clearance"),
    shipping: chargeTotal("shipping"),
  };
}

export function sourceOptions(sources: CostSource[], product: Product) {
  return sources.filter(source => source.costing.wines.some(wine => wine.productId === product.id))
    .sort(compareSources)
    .map(source => {
      const basis = purchaseBasis(source, product);
      return { source, usable: basis.goods !== null && basis.freight !== null };
    });
}

export function defaultSource(options: ReturnType<typeof sourceOptions>) {
  return (options.find(option => option.usable) ?? options[0])?.source;
}

export function applyFx(scenarios: Record<string, Scenario>, targets: string[], currency: string, entry: FxEntry) {
  const next = { ...scenarios };
  for (const id of targets) {
    next[id] = { ...next[id], fx: { ...next[id]?.fx, [currency]: entry } };
  }
  return next;
}

export function declaration(product: Product, source: CostSource | undefined, scenario: Scenario) {
  const basis = source && purchaseBasis(source, product, scenario.fx);
  const sourcePrice = !/needs review|unconfirmed/i.test(product.registeredPriceSource ?? "") && amount(product.registeredPrice)
    ? product.registeredPrice : null;
  const price = scenario.price === undefined ? sourcePrice : scenario.price;
  const abv = basis ? basis.abv : product.abv;
  const ml = basis ? basis.ml : product.ml;
  const imports: Record<ManualKey, number | null> = {
    freight: basis?.freight ?? null,
    duty: 0,
    clearance: basis?.clearance ?? null,
    advertising: null,
    shipping: basis?.shipping ?? null,
    insurance: 0,
    storage: null,
    management: null,
    otherTax: null,
  };
  const manual = { ...imports };
  for (const key of manualKeys) {
    const value = scenario.manual?.[key];
    if (value !== undefined) manual[key] = amount(value) ? value : null;
  }
  const cif = [basis?.goods, manual.freight].every(amount)
    ? D(basis!.goods!).add(D(manual.freight!)).number() : null;

  const rules = source?.costing.rules;
  const validRules = rules && [rules.valueRate, rules.alcoholRate, rules.localRate].every(amount);
  const validSize = positive(ml) && amount(abv) && abv <= 100;
  const components = validRules && validSize && amount(price)
    ? exciseComponents({ registeredPrice: price, ml, abv }, rules) : null;
  const excise = components ? D(components.value).add(D(components.alcohol)).number() : null;
  const levies = excise !== null && rules?.localRate != null
    ? modelLevies(excise, rules.localRate, roundWorksheet, false) : null;
  const local = levies?.local ?? null;
  const funds = levies ? roundWorksheet(levies.funds) : null;
  const costs = [cif, manual.duty, manual.clearance, manual.advertising, manual.shipping,
    manual.insurance, manual.storage, manual.management, manual.otherTax, excise, local, funds];
  const subtotal = costs.every(amount) ? sum(costs.map(D)) : null;
  const profit = subtotal && amount(price) ? D(price).sub(subtotal) : null;
  const rrp = subtotal && profit ? subtotal.add(profit).number() : null;
  const missingFxDate = [...currencyRates(source, product.id).keys()].some(currency => {
    const override = scenario.fx?.[currency];
    return override && (!positive(override.rate) || !override.date);
  });
  return {
    basis, sourcePrice, price, abv, ml, imports, manual, cif, excise, local, funds,
    valueTax: components?.value ?? null, alcoholTax: components?.alcohol ?? null,
    profit: profit?.number() ?? null, rrp, difference: rrp !== null && price !== null ? D(rrp).sub(D(price)).number() : null,
    margin: profit && positive(price) ? profit.div(D(price)).number() : null,
    markup: profit && subtotal && subtotal.cmp(D(0)) > 0 ? profit.div(subtotal).number() : null,
    missingFxDate, validRules, validSize,
    ready: rrp !== null && !missingFxDate,
  };
}

export type Result = ReturnType<typeof declaration>;

import type { Shipment, ShipmentData } from "../../shipments/types";
import type { Wine } from "../../wine-database/types";
import type { Costing, CostSource, Data } from "../types";

function costing(data: ShipmentData): Costing {
  const { currency, fx, rules, pallets } = data;
  return {
    currency, fx, rules, pallets,
    wines: data.wines.map(({ id, productId, pallet, qty, caseSize, casePrice, discount, abv, ml }) =>
      ({ id, productId, pallet, qty, caseSize, casePrice, discount, abv, ml })),
    expenses: data.expenses.map(({ id, name, category, currency, amount, fx, pallet, status }) =>
      ({ id, name, category, currency, amount, fx, pallet, status })),
  };
}

export function declarationData(wines: Wine[], shipments: Shipment[]): Data {
  const products = wines.map(({ id, name, producer, vintage, sku, abv, ml, registeredPrice, registeredPriceSource }) =>
    ({ id, name, producer, vintage, sku, abv, ml, registeredPrice, registeredPriceSource }));
  const sources = shipments.flatMap(shipment => {
    const info = { shipment: shipment.name, reference: shipment.reference };
    const saved: CostSource[] = shipment.snapshots.map(snapshot => ({
      ...info, reference: snapshot.data.reference || info.reference,
      id: `${shipment.id}/${snapshot.id}`, version: snapshot.name, status: snapshot.kind,
      date: snapshot.created, working: false, costing: costing(snapshot.data),
    }));
    if (shipment.stage === "proposed" || shipment.stage === "actuals") {
      const current = costing(shipment);
      const latest = saved.reduce<CostSource | undefined>(
        (best, source) => !best || compareSources(source, best) < 0 ? source : best, undefined,
      );
      // Entering actuals or adding a note can change the document timestamp.
      // If the costing still matches its latest version, use the saved version.
      if (!latest || JSON.stringify(current) !== JSON.stringify(latest.costing)) {
        saved.push({
          ...info, id: shipment.id, version: "",
          status: shipment.stage === "proposed" ? "Saved estimate" : "Working actuals",
          date: shipment.updatedAt, working: true, costing: current,
        });
      }
    }
    return saved;
  });
  return { products, sources: sources.sort(compareSources) };
}

function timestamp(date: string | null) {
  const time = date ? Date.parse(date) : NaN;
  return Number.isFinite(time) ? time : -Infinity;
}

export function compareSources(a: CostSource, b: CostSource) {
  return timestamp(b.date) - timestamp(a.date) || a.id.localeCompare(b.id);
}

export function filterProducts(products: Data["products"], producer: string, query: string) {
  const search = query.trim().toLocaleLowerCase();
  return products.filter(wine => (!producer || wine.producer === producer) &&
    [wine.name, wine.producer, wine.vintage, wine.sku].join(" ").toLocaleLowerCase().includes(search));
}

export function updateSelection(current: string[], ids: string[], selected: boolean) {
  return selected ? [...new Set([...current, ...ids])] : current.filter(id => !ids.includes(id));
}

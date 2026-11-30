import type { Expense, ShipmentData, Snapshot } from "../shipments/types";
import type { Wine } from "../wine-database/types";

export type Product = Pick<Wine,
  "id" | "name" | "producer" | "vintage" | "sku" | "abv" | "ml" | "registeredPrice" | "registeredPriceSource"
>;
export type CostWine = Pick<ShipmentData["wines"][number],
  "id" | "productId" | "pallet" | "qty" | "caseSize" | "casePrice" | "discount" | "abv" | "ml"
>;
export type Charge = Pick<Expense, "id" | "name" | "category" | "currency" | "amount" | "fx" | "pallet" | "status">;
export type Costing = Pick<ShipmentData, "currency" | "fx" | "rules" | "pallets"> & {
  wines: CostWine[];
  expenses: Charge[];
};
export type CostSource = {
  id: string;
  shipment: string;
  reference: string;
  version: string;
  status: Snapshot["kind"] | "Saved estimate" | "Working actuals";
  date: string | null;
  working: boolean;
  costing: Costing;
};
export type Data = { products: Product[]; sources: CostSource[] };

export const manualKeys = [
  "freight", "duty", "clearance", "advertising", "shipping", "insurance", "storage", "management", "otherTax",
] as const;
export type ManualKey = typeof manualKeys[number];
export type ManualEntries = Partial<Record<ManualKey, number | null>>;
export type FxEntry = { rate: number | null; date: string; note: string };
export type Scenario = {
  sourceId?: string;
  price?: number | null;
  manual?: ManualEntries;
  fx?: Record<string, FxEntry>;
};

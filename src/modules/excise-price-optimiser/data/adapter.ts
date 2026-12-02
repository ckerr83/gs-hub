import { D } from "../../shipments/calculations/decimal";
import type { Expense, Shipment, ShipmentData } from "../../shipments/types";
import type { Wine } from "../../wine-database/types";
import type { PlannerData, PlannerShipmentData } from "../types";

function expenseInBaht(value: number | null, { currency, fx }: Expense) {
  if (value === null || !Number.isFinite(value) || value < 0 ||
      !currency || fx === null || !Number.isFinite(fx) || fx <= 0) return null;
  // The original engine receives THB. Keep its rounding boundary for original
  // THB expenses and use the existing GS Hub conversion for foreign expenses.
  if (currency === "THB" && fx === 1) return value;
  try {
    return D(value).mul(D(fx)).money();
  } catch {
    return null;
  }
}

function costingData(shipment: ShipmentData): PlannerShipmentData {
  const { id, name, currency, fx, stage, taxMode, importVatMode, importVat, rules, pallets } = shipment;
  return {
    id, name, currency, fx, stage: stage === "actuals" ? "arrived" : stage,
    taxMode, importVatMode, importVat, rules: { ...rules }, pallets: [...pallets],
    wines: shipment.wines.map(({
      id, productId, name, producer, pallet, qty, caseSize, casePrice, discount, abv, ml, registeredPrice, duty,
    }) => ({ id, productId, name, producer, pallet, qty, caseSize, casePrice, discount, abv, ml, registeredPrice, duty })),
    expenses: shipment.expenses.map(expense => ({
      name: expense.name,
      pallet: expense.pallet,
      status: expense.status,
      amount: expenseInBaht(expense.amount, expense),
      vat: expenseInBaht(expense.vat, expense),
    })),
  };
}

export function toPlannerData(wines: Wine[], shipments: Shipment[]): PlannerData {
  return {
    catalog: wines.map(({
      id, name, producer, vintage, sku, abv, ml, sourceCost, currency, registeredPrice, sellingPrice, sourceNote, imageUrl,
    }) => ({
      id, name, producer, vintage, sku, abv, ml, sourceCost, currency, registeredPrice, sellingPrice, imageUrl,
      sourceNote: sourceNote === "Manually created in GS Hub." ? "Manually created library record." : sourceNote,
    })),
    shipments: shipments.map(shipment => ({
      ...costingData(shipment),
      snapshots: shipment.snapshots.map(({ id, name, kind, created, data }) => ({
        id, name, kind, created, data: costingData(data),
      })),
    })),
  };
}

import type { Expense, ShipmentData, Snapshot } from "../shipments/types";
import type { Wine } from "../wine-database/types";

export type PlannerWine = Pick<Wine,
  "id" | "name" | "producer" | "vintage" | "sku" | "abv" | "ml" | "sourceCost" |
  "currency" | "registeredPrice" | "sellingPrice" | "sourceNote" | "imageUrl"
>;

export type PlannerShipmentData = Pick<ShipmentData,
  "id" | "name" | "currency" | "fx" | "taxMode" | "importVatMode" | "importVat" |
  "rules" | "pallets"
> & {
  stage: Exclude<ShipmentData["stage"], "actuals"> | "arrived";
  wines: Pick<ShipmentData["wines"][number],
    "id" | "productId" | "name" | "producer" | "pallet" | "qty" | "caseSize" |
    "casePrice" | "discount" | "abv" | "ml" | "registeredPrice" | "duty"
  >[];
  expenses: Pick<Expense, "name" | "pallet" | "status" | "amount" | "vat">[];
};

export type PlannerData = {
  catalog: PlannerWine[];
  shipments: (PlannerShipmentData & {
    snapshots: (Pick<Snapshot, "id" | "name" | "kind" | "created"> & {
      data: PlannerShipmentData;
    })[];
  })[];
};

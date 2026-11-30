import { loadShipments } from "@/modules/shipments/server/repository";
import { getWineDatabase } from "@/modules/wine-database/server/repository";
import { failure, json } from "@/modules/wine-database/server/handlers/records";
import { declarationData } from "../data/sources";

export async function GET() {
  try {
    const [{ wines }, { shipments }] = await Promise.all([getWineDatabase(), loadShipments()]);
    return json(declarationData(wines, shipments));
  } catch (error) {
    return failure(error);
  }
}

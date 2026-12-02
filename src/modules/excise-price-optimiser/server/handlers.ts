import { loadShipments } from "@/modules/shipments/server/repository";
import { failure, json } from "@/modules/wine-database/server/handlers/records";
import { getWineDatabase } from "@/modules/wine-database/server/repository";
import { toPlannerData } from "../data/adapter";

export async function GET() {
  try {
    const [{ wines }, { shipments }] = await Promise.all([getWineDatabase(), loadShipments()]);
    return json(toPlannerData(wines, shipments));
  } catch (error) {
    return failure(error);
  }
}

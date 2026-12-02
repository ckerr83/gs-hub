import "./styles.css";
import { translate } from "@/lib/i18n/dictionaries";
import { getLanguage } from "@/lib/i18n/server";
import { PlannerHost } from "./components/planner-host";

export async function generateMetadata() {
  return { title: translate(await getLanguage(), "Excise Price Optimiser") };
}

export default function ExcisePriceOptimiserPage() {
  return <PlannerHost />;
}

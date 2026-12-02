import "./styles.css";
import { translate } from "@/lib/i18n/dictionaries";
import { getLanguage } from "@/lib/i18n/server";
import { CostStructure } from "./components/cost-structure";

export async function generateMetadata() {
  return { title: translate(await getLanguage(), "Cost Structure") };
}

export default CostStructure;

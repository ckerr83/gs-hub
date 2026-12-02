import type { ManualKey } from "../types";
import type { Result } from "../calculations/declaration";

export type Labels = readonly [english: string, thai: string];
type Field = {
  code: string;
  label: Labels;
  value: (result: Result) => number | null;
  manual?: ManualKey;
  digits?: number;
  percent?: boolean;
};

export const freightLabel: Labels = ["Freight and insurance in CIF", "ค่าขนส่งและประกันภัยในราคา CIF"];
export const excisePriceLabel: Labels = ["Excise registered price", "ราคาจดทะเบียนสรรพสามิต"];

export const fields: Field[] = [
  { code: "", label: ["Alcohol by volume (%)", "ปริมาณแอลกอฮอล์ (%)"], value: r => r.abv },
  { code: "", label: ["Volume (ml)", "ปริมาตร (มล.)"], value: r => r.ml, digits: 0 },
  { code: "", label: ["Value tax", "ภาษีตามมูลค่า"], value: r => r.valueTax },
  { code: "", label: ["Alcohol tax", "ภาษีตามปริมาณแอลกอฮอล์"], value: r => r.alcoholTax },
  { code: "1.1", label: ["CIF price", "ราคา ซี.ไอ.เอฟ"], value: r => r.cif },
  { code: "1.2", label: ["Customs duty", "อากรศุลกากร"], value: r => r.manual.duty, manual: "duty" },
  { code: "1.3", label: ["Other expenses used for customs clearance", "ค่าใช้จ่ายอื่นที่ใช้ในการดำเนินพิธีการศุลกากร"], value: r => r.manual.clearance, manual: "clearance" },
  { code: "2.1", label: ["Advertising costs", "ค่าโฆษณา"], value: r => r.manual.advertising, manual: "advertising" },
  { code: "2.2", label: ["Domestic logistics costs", "ค่าโลจิสติกส์ในประเทศ"], value: r => r.manual.shipping, manual: "shipping" },
  { code: "2.3", label: ["Insurance outside CIF", "ค่าประกันภัยนอกเหนือจากราคา CIF"], value: r => r.manual.insurance, manual: "insurance" },
  { code: "2.4", label: ["Fees for storage under customs custody", "ค่าธรรมเนียมในการรับฝากของในอารักขาศุลกากร"], value: r => r.manual.storage, manual: "storage" },
  { code: "2.5", label: ["Other expenses associated with product sales management", "ค่าใช้จ่ายอื่นที่เกี่ยวข้องกับการบริหารการขายสินค้า"], value: r => r.manual.management, manual: "management" },
  { code: "2.6", label: ["Other sales-related taxes excluding VAT", "ค่าภาษีอื่นที่จัดเก็บจากการขายสินค้า (ยกเว้นภาษีมูลค่าเพิ่ม)"], value: r => r.manual.otherTax, manual: "otherTax" },
  { code: "2.7", label: ["Excise tax", "ค่าภาษีสรรพสามิต"], value: r => r.excise },
  { code: "2.8", label: ["Local government tax", "ค่าภาษีเก็บเพิ่มขึ้นเพื่อราชการส่วนท้องถิ่น"], value: r => r.local },
  { code: "2.9", label: ["Contributions to funds or organizations", "เงินบำรุงกองทุนหรือองค์การตามที่กฎหมายกำหนด (ถ้ามี)"], value: r => r.funds },
  { code: "3.1", label: ["Importer profit", "กำไรของผู้นำเข้า"], value: r => r.profit },
  { code: "4.0", label: ["Recommended retail price excluding VAT", "ราคาขายปลีกแนะนำไม่รวม VAT"], value: r => r.rrp },
  { code: "", label: ["Reconciliation difference", "ผลต่างจากการตรวจสอบยอด"], value: r => r.difference },
  { code: "", label: ["Profit margin on RRP", "อัตรากำไรเทียบราคาขายปลีก"], value: r => r.margin, percent: true },
  { code: "", label: ["Markup on declaration costs", "อัตรากำไรเทียบต้นทุนที่สำแดง"], value: r => r.markup, percent: true },
];

export const manualFields = [
  { manual: "freight" as const, label: freightLabel },
  ...fields.filter((field): field is Field & { manual: ManualKey } => field.manual !== undefined),
];

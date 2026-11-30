import { zipFiles } from "../../shipments/data/zip";
import type { Result } from "../calculations/declaration";
import { excisePriceLabel, fields, freightLabel, type Labels } from "../data/fields";
import type { CostSource, Product, Scenario } from "../types";

export type Column = { product: Product; source?: CostSource; scenario: Scenario; result: Result };
type Cell = string | number | null;
type Row = { code?: string; label: Labels; values: Cell[]; style?: number };

const xml = (value: string) => value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const header = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const relationships = "http://schemas.openxmlformats.org/package/2006/relationships";
const office = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

export function workbookRows(columns: Column[]): Row[] {
  const meta = (label: Labels, value: (column: Column) => Cell, style = 0): Row =>
    ({ label, values: columns.map(value), style });
  return [
    meta(["Cost Structure · Review worksheet", "โครงสร้างต้นทุน · ตารางสำหรับตรวจสอบ"], () => "THB excl. VAT / บาท ไม่รวม VAT"),
    meta(["Wine", "ไวน์"], ({ product }) => product.name),
    meta(["Producer", "ผู้ผลิต"], ({ product }) => product.producer),
    meta(excisePriceLabel, ({ result }) => result.price, 1),
    meta(["Purchase currency", "สกุลเงินซื้อ"], ({ source }) => source?.costing.currency ?? null),
    meta(["Net product cost in purchase currency", "ต้นทุนสินค้าสุทธิในสกุลเงินซื้อ"], ({ result }) => result.basis?.net ?? null),
    meta(["Net product cost (THB)", "ต้นทุนสินค้าสุทธิ (บาท)"], ({ result }) => result.basis?.goods ?? null, 1),
    meta(freightLabel, ({ result }) => result.manual.freight, 1),
    ...fields.map(field => ({
      code: field.code, label: field.label, values: columns.map(({ result }) => field.value(result)),
      style: field.percent ? 2 : field.digits === 0 ? 0 : 1,
    })),
  ];
}

function columnName(index: number): string {
  return index < 26 ? String.fromCharCode(65 + index) :
    columnName(Math.floor(index / 26) - 1) + columnName(index % 26);
}

export function declarationXlsx(columns: Column[]) {
  if (!columns.length || columns.some(({ result }) => !result.ready)) throw new Error("Complete the declaration before exporting.");
  const rows = workbookRows(columns).map((row, index) => {
    const number = index + 1;
    const values = [row.code ?? "", ...row.label, ...row.values];
    const cells = values.map((value, col) => {
      if (value === null) return "";
      const ref = columnName(col) + number;
      if (typeof value === "number") return `<c r="${ref}" s="${row.style ?? 0}"><v>${value}</v></c>`;
      return `<c r="${ref}" s="${index < 2 ? 4 : 3}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
    }).join("");
    return `<row r="${number}" ht="${index < 2 ? 36 : 30}" customHeight="1">${cells}</row>`;
  }).join("");
  const formats = [0, 4, 10, 0, 0].map((format, index) =>
    `<xf numFmtId="${format}" fontId="${index === 4 ? 1 : 0}" fillId="${index === 4 ? 2 : 0}" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>`).join("");
  return zipFiles({
    "[Content_Types].xml": header + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
    "_rels/.rels": header + `<Relationships xmlns="${relationships}"><Relationship Id="r1" Type="${office}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": header + `<workbook xmlns="${ns}" xmlns:r="${office}"><sheets><sheet name="Cost Structure" sheetId="1" r:id="r1"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": header + `<Relationships xmlns="${relationships}"><Relationship Id="r1" Type="${office}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="r2" Type="${office}/styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml": header + `<styleSheet xmlns="${ns}"><fonts count="2"><font><sz val="11"/><name val="Tahoma"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Tahoma"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF703545"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5">${formats}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    "xl/worksheets/sheet1.xml": header + `<worksheet xmlns="${ns}"><sheetViews><sheetView workbookViewId="0"><pane xSplit="3" ySplit="2" topLeftCell="D3" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="8" customWidth="1"/><col min="2" max="3" width="42" customWidth="1"/><col min="4" max="${columns.length + 3}" width="34" customWidth="1"/></cols><sheetData>${rows}</sheetData></worksheet>`,
  });
}

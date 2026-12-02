"use client";

import type { ReactNode } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { currencyRates, defaultSource, type sourceOptions } from "../calculations/declaration";
import { excisePriceLabel, fields, freightLabel, type Labels } from "../data/fields";
import type { Column } from "../exports/workbook";
import type { ManualKey, Scenario } from "../types";
import { AmountInput, FxFields } from "./controls";

const statusThai = {
  "Saved estimate": "ประมาณการที่บันทึกไว้",
  "Working actuals": "ต้นทุนจริงระหว่างบันทึก",
  "Forecast": "ประมาณการที่ยืนยันแล้ว",
  "Actual (partial)": "ต้นทุนจริงบางส่วน",
  "Actual (complete)": "ต้นทุนจริงครบถ้วน",
};

type Options = ReturnType<typeof sourceOptions>;
type Update = (id: string, patch: Partial<Scenario>) => void;

function BasisCell({ column, choices, update }: { column: Column; choices: Options; update: Update }) {
  const { language, date, number } = useI18n();
  const th = language === "th";
  const { product, source, scenario, result } = column;
  if (!source) return <strong className="cs-missing">{th ? "ไม่พบต้นทุนจากการนำเข้า" : "No linked shipment costing"}</strong>;
  const selected = choices.find(choice => choice.source.id === source.id);
  const fallback = scenario.sourceId === undefined && choices[0]?.source.id !== defaultSource(choices)?.id;
  const status = (source: Column["source"]) => source && (th ? statusThai[source.status] : source.status);
  const sourceDate = (dateValue: string | null) => dateValue && Number.isFinite(Date.parse(dateValue))
    ? date(dateValue) : th ? "ไม่ทราบวันที่" : "Date unavailable";
  const fieldNames = th
    ? { freight: "CIF", shipping: "2.2", clearance: "1.3", review: "แยกค่าใช้จ่ายด้วยตนเอง", other: "ไม่รวมในตาราง" }
    : { freight: "CIF", shipping: "2.2", clearance: "1.3", review: "Enter split manually", other: "Excluded" };
  return <>
    <select aria-label={`${product.name} · ${th ? "แหล่งต้นทุน" : "Costing source"}`} value={source.id}
      onChange={event => update(product.id, { sourceId: event.target.value })}>
      {choices.map(({ source, usable }) => <option value={source.id} key={source.id}>
        {[source.shipment, source.reference, source.version || status(source), sourceDate(source.date),
          !usable && (th ? "ข้อมูลไม่ครบ" : "Incomplete")].filter(Boolean).join(" · ")}
      </option>)}
    </select>
    <small>{status(source)} · {sourceDate(source.date)}
      {source.working && (th ? " (วันที่บันทึกล่าสุด)" : " (shipment last saved)")}</small>
    {fallback && <small className="cs-missing">{th ? "ใช้ต้นทุนก่อนหน้าเนื่องจากรายการล่าสุดมีข้อมูลไม่ครบ"
      : "Using an earlier costing because the newest is incomplete."}</small>}
    {!selected?.usable && <small className="cs-missing">{th ? "ข้อมูลซื้อหรือค่าขนส่งไม่ครบ" : "Check purchase and freight inputs."}</small>}
    {!result.validRules && <small className="cs-missing">{th ? "ข้อมูลอัตราภาษีไม่ครบ" : "Shipment tax rates are incomplete."}</small>}
    {!result.validSize && <small className="cs-missing">{th ? "ตรวจสอบปริมาตรและปริมาณแอลกอฮอล์" : "Check package size and alcohol content."}</small>}
    <details className="cs-source-details">
      <summary>{th ? "รายการต้นทุนและอัตราแลกเปลี่ยน" : "Charges and exchange rates"}</summary>
      {result.basis?.charges.map(({ charge, field, value, rate }) => <div className="cs-source-charge" key={charge.id}>
        <strong>{charge.name}</strong>
        <small>{charge.currency} {number(charge.amount)} · {fieldNames[field]} · {th ? charge.status === "actual" ? "จริง" : "ประมาณการ" : charge.status}</small>
        {rate !== null && charge.currency !== "THB" && <small>THB / {charge.currency} {number(rate, 6)}</small>}
        <small>THB {number(value)} / {th ? "หน่วย" : "unit"}</small>
      </div>)}
      {[...currencyRates(source, product.id)].map(([currency, rates]) => {
        const override = scenario.fx?.[currency];
        return <div className="cs-fx" key={currency}>
          <strong>{currency}</strong>
          <small>{th ? "อัตราเดิม" : "Original FX"} {Array.from(rates, rate => number(rate, 6)).join(" / ")}</small>
          <small>{th ? "อัตราที่ใช้สำแดง" : "Declaration FX"} {override
            ? number(override.rate, 6) : Array.from(rates, rate => number(rate, 6)).join(" / ")}</small>
          {currency !== "THB" && (override ? <>
            <FxFields currency={currency} value={override}
              onChange={entry => update(product.id, { fx: { ...scenario.fx, [currency]: entry } })} />
            <button type="button" className="cs-link" onClick={() => {
              const fx = { ...scenario.fx };
              delete fx[currency];
              update(product.id, { fx });
            }}>{th ? "คืนอัตราเดิม" : "Reset exchange rate"}</button>
          </> : <button type="button" className="cs-link" onClick={() =>
            update(product.id, { fx: { ...scenario.fx, [currency]: { rate: [...rates][0] ?? null, date: "", note: "" } } })
          }>{th ? "แก้ไขอัตรา" : "Override rate"}</button>)}
        </div>;
      })}
    </details>
    {result.missingFxDate && <small className="cs-missing">{th ? "ระบุอัตราและวันที่อ้างอิง" : "Enter an exchange rate and reference date."}</small>}
  </>;
}

function Entry({ column, label, value, isOverride, source, onChange, reset }: {
  column: Column; label: string; value: number | null; isOverride: boolean;
  source: boolean; onChange: (amount: number | null) => void; reset: () => void;
}) {
  const { language } = useI18n();
  const th = language === "th";
  const amount = !isOverride && value !== null ? Number(value.toFixed(2)) : value;
  const flag = value === null ? "missing" : isOverride ? "override" : source ? "source" : "manual";
  const text = th
    ? { missing: "ยังไม่ได้ระบุ", override: "แก้ไขแล้ว", source: "จากข้อมูลต้นทาง", manual: "ค่าเริ่มต้น" }
    : { missing: "Missing", override: "Override", source: "From source", manual: "Starting value" };
  return <div className="cs-entry">
    <AmountInput label={`${column.product.name} · ${label}`} value={amount} onChange={onChange} />
    <div className="cs-entry-detail">
      <small className={`cs-${flag}`}>{text[flag]}</small>
      {isOverride && <button type="button" className="cs-link" aria-label={`${label} · ${th ? "คืนค่า" : "Reset"}`}
        onClick={reset}>{th ? "คืนค่า" : "Reset"}</button>}
    </div>
  </div>;
}

export function DeclarationTable({ columns, options, subset, update, onTarget, onRemove }: {
  columns: Column[]; options: Map<string, Options>; subset: string[]; update: Update;
  onTarget: (id: string, checked: boolean) => void; onRemove: (id: string) => void;
}) {
  const { language, number } = useI18n();
  const th = language === "th";
  const localized = (labels: Labels) => labels[th ? 1 : 0];
  const value = (amount: number | null | undefined, digits = 2, percent = false) => {
    if (amount == null) return <span className="cs-missing">—</span>;
    return <span className="cs-number">{number(percent ? amount * 100 : amount, digits)}{percent && "%"}</span>;
  };
  function row(labels: Labels, render: (column: Column) => ReactNode, code = "", style = "") {
    return <tr key={labels[0]} className={style}>
      <th scope="row">{code && <span className="cs-code">{code}</span>}
        <span lang={language}>{localized(labels)}</span><small lang={th ? "en" : "th"}>{labels[th ? 0 : 1]}</small>
      </th>
      {columns.map(column => <td key={column.product.id}>{render(column)}</td>)}
    </tr>;
  }
  function manual(column: Column, key: ManualKey, label: Labels) {
    const { result, product, scenario } = column;
    return <Entry column={column} label={localized(label)} value={result.manual[key]}
      source={["freight", "clearance", "shipping"].includes(key)} isOverride={scenario.manual?.[key] !== undefined}
      onChange={amount => update(product.id, { manual: { ...scenario.manual, [key]: amount } })}
      reset={() => {
        const manual = { ...scenario.manual };
        delete manual[key];
        update(product.id, { manual });
      }} />;
  }
  return <div className="cs-table-wrap" tabIndex={0} role="region" aria-label={th ? "ตารางโครงสร้างต้นทุน" : "Cost structure table"}>
    <table>
      <thead><tr>
        <th scope="col">{th ? "ชื่อไวน์" : "Wine name"}</th>
        {columns.map(({ product }) => {
          return <th scope="col" key={product.id}>
            <div className="cs-column-top">
              <input type="checkbox" aria-label={`${product.name} · ${th ? "เลือกเพื่อแก้ไขหลายรายการ" : "Bulk edit target"}`}
                checked={subset.includes(product.id)} onChange={event => onTarget(product.id, event.target.checked)} />
              <button type="button" className="cs-link" aria-label={`${th ? "นำออก" : "Remove"} ${product.name}`}
                onClick={() => onRemove(product.id)}>{th ? "นำออก" : "Remove"}</button>
            </div>
            <strong>{product.name}</strong>
            <small>{[product.producer, product.vintage, product.sku].filter(Boolean).join(" · ")}</small>
          </th>;
        })}
      </tr></thead>
      <tbody>
        {row(["Import costing", "ต้นทุนจากการนำเข้า"], column =>
          <BasisCell column={column} choices={options.get(column.product.id) ?? []} update={update} />)}
        {row(excisePriceLabel, column =>
          <Entry column={column} label={localized(excisePriceLabel)} value={column.result.price}
            source={column.result.sourcePrice !== null} isOverride={column.scenario.price !== undefined}
            onChange={price => update(column.product.id, { price })}
            reset={() => update(column.product.id, { price: undefined })} />)}
        {row(["Net product cost (THB)", "ต้นทุนสินค้าสุทธิ (บาท)"], ({ result }) => value(result.basis?.goods))}
        {row(freightLabel, column => manual(column, "freight", freightLabel))}
        {fields.map(field => row(field.label, column => field.manual
          ? manual(column, field.manual, field.label) : value(field.value(column.result), field.digits, field.percent),
        field.code, ["1.1", "3.1", "4.0"].includes(field.code) ? "cs-total" : ""))}
      </tbody>
    </table>
  </div>;
}

"use client";

import { useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { filterProducts } from "../data/sources";
import { manualFields } from "../data/fields";
import type { FxEntry, ManualKey, Product } from "../types";

export function AmountInput({ label, value, onChange, fx = false }: {
  label: string; value: number | null; onChange: (value: number | null) => void; fx?: boolean;
}) {
  const maximum = fx ? 1e6 : 1e9;
  return <input type="number" inputMode="decimal" min={fx ? "0.00000001" : "0"} max={maximum}
    step="any" aria-label={label} aria-invalid={value === null || undefined} value={value ?? ""}
    onChange={event => {
      const value = event.currentTarget.valueAsNumber;
      onChange(Number.isFinite(value) && value >= (fx ? 0.00000001 : 0) && value <= maximum ? value : null);
    }} />;
}

export function ProductPicker({ products, selected, onSelection, onClear }: {
  products: Product[]; selected: string[];
  onSelection: (ids: string[], selected: boolean) => void; onClear: () => void;
}) {
  const { language } = useI18n();
  const [producer, setProducer] = useState("");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const th = language === "th";
  const filtered = filterProducts(products, producer, query);
  const producers = [...new Set(products.map(wine => wine.producer))].sort((a, b) => a.localeCompare(b));
  return <section className="cs-controls" aria-label={th ? "เลือกไวน์" : "Select wines"}>
    <label className="cs-field">
      {th ? "ผู้ผลิต" : "Producer"}
      <select value={producer} onChange={event => setProducer(event.target.value)}>
        <option value="">{th ? "ผู้ผลิตทั้งหมด" : "All producers"}</option>
        {producers.map(name => <option key={name}>{name}</option>)}
      </select>
    </label>
    <div className="cs-picker" onKeyDown={event => {
      if (event.key !== "Escape" || !open) return;
      setOpen(false);
      event.currentTarget.querySelector("button")?.focus();
    }}>
      <button className="button" type="button" aria-expanded={open} aria-controls="cs-wine-options"
        onClick={() => setOpen(!open)}>
        {th ? "เลือกไวน์" : "Select wines"} ({selected.length})
      </button>
      <div className="cs-options" id="cs-wine-options" hidden={!open}>
        <input type="search" aria-label={th ? "ค้นหาไวน์" : "Search wines"}
          placeholder={th ? "ชื่อไวน์ ผู้ผลิต ปี หรือ SKU" : "Wine, producer, vintage or SKU"}
          value={query} onChange={event => setQuery(event.target.value)} />
        <div className="cs-actions">
          <button className="button" type="button" disabled={!filtered.length}
            onClick={() => onSelection(filtered.map(wine => wine.id), true)}>
            {th ? "เลือกผลค้นหาทั้งหมด" : "Select all matches"}
          </button>
          <button className="button" type="button" disabled={!selected.length} onClick={onClear}>
            {th ? "ล้างทั้งหมด" : "Clear all"}
          </button>
        </div>
        <div className="cs-option-list">
          {filtered.map(wine => <label key={wine.id}>
            <input type="checkbox" checked={selected.includes(wine.id)}
              onChange={event => onSelection([wine.id], event.target.checked)} />
            <span>{wine.name}<small>{[wine.producer, wine.vintage, wine.sku].filter(Boolean).join(" · ")}</small></span>
          </label>)}
          {!filtered.length && <p>{th ? "ไม่พบไวน์" : "No matching wines."}</p>}
        </div>
      </div>
    </div>
  </section>;
}

export function BulkControls({ targets, currencies, onManual, onFx, onResetFx }: {
  targets: string[]; currencies: string[];
  onManual: (key: ManualKey, value: number) => void;
  onFx: (currency: string, entry: FxEntry) => void;
  onResetFx: (currency: string) => void;
}) {
  const { language } = useI18n();
  const th = language === "th";
  const [key, setKey] = useState<ManualKey>("advertising");
  const [value, setValue] = useState<number | null>(null);
  const [selectedCurrency, setCurrency] = useState("");
  const [fx, setFx] = useState<FxEntry>({ rate: null, date: "", note: "" });
  const currency = currencies.includes(selectedCurrency) ? selectedCurrency : currencies[0] ?? "";
  return <details className="cs-bulk">
    <summary>{th ? "แก้ไขหลายรายการ" : "Bulk edits"}</summary>
    <p>{th ? "เลือกคอลัมน์เพื่อแก้ไขเฉพาะไวน์ที่เลือก หากไม่เลือกจะใช้กับทุกคอลัมน์"
      : "Tick wine columns to target a subset. With every box clear, edits apply to all wines in the table."} ({targets.length})</p>
    <div className="cs-bulk-forms">
      <form onSubmit={event => { event.preventDefault(); if (value !== null) onManual(key, value); }}>
        <label className="cs-field">
          {th ? "รายการค่าใช้จ่าย" : "Expense field"}
          <select value={key} onChange={event => setKey(event.target.value as ManualKey)}>
            {manualFields.map(field => <option value={field.manual} key={field.manual}>{field.label[th ? 1 : 0]}</option>)}
          </select>
        </label>
        <label className="cs-field">{th ? "บาทต่อหน่วย" : "THB per unit"}
          <AmountInput label={th ? "บาทต่อหน่วย" : "THB per unit"} value={value} onChange={setValue} />
        </label>
        <button type="submit" className="button" disabled={value === null}>
          {th ? "ใช้ค่าใช้จ่าย" : "Apply expense"}
        </button>
      </form>
      <form onSubmit={event => { event.preventDefault(); if (fx.rate && fx.date && currency) onFx(currency, fx); }}>
        <label className="cs-field">{th ? "สกุลเงิน" : "Currency"}
          <select value={currency} onChange={event => setCurrency(event.target.value)} disabled={!currencies.length}>
            {!currencies.length && <option value="">—</option>}
            {currencies.map(code => <option key={code}>{code}</option>)}
          </select>
        </label>
        <FxFields value={fx} onChange={setFx} />
        <button type="submit" className="button" disabled={!fx.rate || !fx.date || !currency}>
          {th ? "ใช้อัตราแลกเปลี่ยน" : "Apply exchange rate"}
        </button>
        <button type="button" className="button" disabled={!currency} onClick={() => onResetFx(currency)}>
          {th ? "คืนอัตราเดิม" : "Reset exchange rates"}
        </button>
      </form>
    </div>
  </details>;
}

export function FxFields({ value, onChange, currency = "" }: {
  value: FxEntry; onChange: (value: FxEntry) => void; currency?: string;
}) {
  const { language } = useI18n();
  const th = language === "th";
  const rate = currency ? `THB / ${currency}` : th ? "อัตราเป็นบาท" : "Rate to THB";
  return <>
    <label className="cs-field">{rate}
      <AmountInput label={rate} value={value.rate} fx onChange={next => onChange({ ...value, rate: next })} />
    </label>
    <label className="cs-field">{th ? "วันที่อ้างอิง" : "Reference date"}
      <input type="date" value={value.date} onChange={event => onChange({ ...value, date: event.target.value })} />
    </label>
    <label className="cs-field">{th ? "หมายเหตุ" : "Notes"}
      <input value={value.note} maxLength={500} onChange={event => onChange({ ...value, note: event.target.value })} />
    </label>
  </>;
}

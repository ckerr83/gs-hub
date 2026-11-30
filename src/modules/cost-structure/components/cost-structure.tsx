"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { errorMessage, wineRequest } from "@/modules/wine-database/lib/api";
import { applyFx, currencyRates, declaration, defaultSource, sourceOptions } from "../calculations/declaration";
import { updateSelection } from "../data/sources";
import { declarationXlsx, type Column } from "../exports/workbook";
import type { Data, ManualKey, Scenario } from "../types";
import { BulkControls, ProductPicker } from "./controls";
import { DeclarationTable } from "./declaration-table";

type Load = { data: Data } | { error: string } | null;

export function CostStructure() {
  const { t, language } = useI18n();
  const th = language === "th";
  const [load, setLoad] = useState<Load>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    wineRequest<Data>("/api/cost-structure").then(
      data => { if (active) setLoad({ data }); },
      error => { if (active) setLoad({ error: error instanceof Error ? error.message : "unavailable" }); },
    );
    return () => { active = false; };
  }, [attempt]);

  return <main id="main-content" className="workspace-main cs-page">
    <div className="page-heading">
      <h1>{t("Cost Structure")}</h1>
    </div>
    {load && "data" in load ? <Calculator data={load.data} /> : load === null ?
      <p role="status">{t("Loading…")}</p> : <div className="cs-empty">
        <p role="alert">{load.error === "auth"
          ? th ? "เข้าสู่ระบบเพื่อใช้โครงสร้างต้นทุน" : "Sign in to use Cost Structure."
          : t(errorMessage[load.error === "conflict" ? "incomplete" : load.error] ?? errorMessage.unavailable)}</p>
        {load.error === "auth" ? <Link className="button button-primary" href="/sign-in">{t("Sign in")}</Link> :
          <button className="button" type="button" onClick={() => { setLoad(null); setAttempt(n => n + 1); }}>
            {t("Retry")}
          </button>}
      </div>}
  </main>;
}

function Calculator({ data }: { data: Data }) {
  const { language } = useI18n();
  const th = language === "th";
  const [selected, setSelected] = useState<string[]>([]);
  const [subset, setSubset] = useState<string[]>([]);
  const [scenarios, setScenarios] = useState<Record<string, Scenario>>({});
  const [exportError, setExportError] = useState(false);

  const products = useMemo(() => new Map(data.products.map(product => [product.id, product])), [data]);
  const options = useMemo(() => new Map(data.products.map(product =>
    [product.id, sourceOptions(data.sources, product)])), [data]);
  const columns: Column[] = selected.map(id => {
    const product = products.get(id)!;
    const scenario = scenarios[id] ?? {};
    const choices = options.get(id) ?? [];
    const source = choices.find(option => option.source.id === scenario.sourceId)?.source ?? defaultSource(choices);
    return { product, scenario, source, result: declaration(product, source, scenario) };
  });
  const targets = subset.length ? subset : selected;
  const matchingFx = new Map(columns.filter(column => targets.includes(column.product.id))
    .map(({ product, source }) => [product.id, currencyRates(source, product.id)]));
  const currencies = [...new Set([...matchingFx.values()].flatMap(rates => [...rates.keys()]))]
    .filter(code => code !== "THB").sort();

  function changeSelection(ids: string[], include: boolean) {
    setSelected(current => updateSelection(current, ids, include));
    if (!include) setSubset(current => updateSelection(current, ids, false));
  }
  function update(id: string, patch: Partial<Scenario>) {
    setScenarios(current => ({ ...current, [id]: { ...current[id], ...patch } }));
  }
  function applyManual(key: ManualKey, value: number) {
    setScenarios(current => {
      const next = { ...current };
      for (const id of targets) next[id] = { ...current[id], manual: { ...current[id]?.manual, [key]: value } };
      return next;
    });
  }
  function clearSelection() {
    setSelected([]);
    setSubset([]);
  }
  function download(selection: Column[]) {
    try {
      const bytes = declarationXlsx(selection);
      const url = URL.createObjectURL(new Blob([bytes], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }));
      const anchor = document.createElement("a");
      const name = selection.length === 1 ? selection[0].product.sku || selection[0].product.name : "";
      anchor.href = url;
      anchor.download = `Cost Structure${name ? " - " + name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-").slice(0, 90) : ""}.xlsx`;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setExportError(false);
    } catch {
      setExportError(true);
    }
  }

  const ready = columns.filter(column => column.result.ready).length;
  return <>
    <ProductPicker products={data.products} selected={selected} onSelection={changeSelection} onClear={clearSelection} />
    {columns.length ? <>
      <BulkControls targets={targets} currencies={currencies} onManual={applyManual}
        onFx={(currency, entry) => setScenarios(current =>
          applyFx(current, targets.filter(id => matchingFx.get(id)?.has(currency)), currency, entry))}
        onResetFx={currency => setScenarios(current => {
          const next = { ...current };
          for (const id of targets.filter(id => matchingFx.get(id)?.has(currency))) {
            const fx = { ...current[id]?.fx };
            delete fx[currency];
            next[id] = { ...current[id], fx };
          }
          return next;
        })} />
      <div className="cs-table-toolbar">
        <div>
          <p role="status">{th ? `พร้อมส่งออก ${ready} จาก ${columns.length} รายการ` :
            `${ready} of ${columns.length} ready to export`}</p>
          <small>{th ? "บาทต่อหน่วยขาย ไม่รวม VAT · กรอก 0 หากไม่มีค่าใช้จ่าย" :
            "THB per retail package, excluding VAT. Enter 0 for expenses that don’t apply."}</small>
        </div>
        <button className="button button-primary" type="button" disabled={ready !== columns.length}
          onClick={() => download(columns)}>{th ? "ส่งออก Excel ทั้งหมด" : "Export all to Excel"}</button>
      </div>
      {exportError && <p role="alert">{th ? "ส่งออก Excel ไม่สำเร็จ" : "Could not export the Excel workbook."}</p>}
      <DeclarationTable columns={columns} options={options} subset={subset} update={update}
        onTarget={(id, checked) => setSubset(current => updateSelection(current, [id], checked))}
        onRemove={id => changeSelection([id], false)} />
    </> : <div className="cs-empty">
      <p>{th ? "เลือกไวน์เพื่อเปรียบเทียบโครงสร้างต้นทุน" : "Select wines to compare their cost structures."}</p>
    </div>}
  </>;
}

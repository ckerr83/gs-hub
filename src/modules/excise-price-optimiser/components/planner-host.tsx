"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { errorMessage, wineRequest } from "@/modules/wine-database/lib/api";
import type { PlannerData } from "../types";
import { createExcisePlanner } from "./excise-planner.mjs";
import { baht, bottleGraphic, escapeHtml, heading, money } from "./planner-display";

function PlannerMount({ data }: { data: PlannerData }) {
  const mount = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = mount.current;
    if (!root) return;

    const planner = createExcisePlanner({
      root,
      getData: () => data,
      esc: escapeHtml,
      baht,
      money,
      bottleGraphic,
      heading,
      render() {
        root!.innerHTML = planner.html();
        planner.syncControls();
      },
    });
    root.innerHTML = planner.html();
    planner.syncControls();

    function input(event: Event) {
      if (event.target instanceof HTMLInputElement) planner.handleInput(event.target);
    }
    function change(event: Event) {
      if (event.target instanceof HTMLSelectElement || event.target instanceof HTMLInputElement) {
        planner.handleChange(event.target);
      }
    }
    function finishPriceEntry(event: Event) {
      const control = event.target;
      if (control instanceof HTMLInputElement && control.type === "number" && control.dataset.plannerPrice) {
        planner.handleChange(control);
      }
    }
    function keydown(event: KeyboardEvent) {
      if (event.key === "Enter") finishPriceEntry(event);
    }
    function click(event: MouseEvent) {
      const button = event.target instanceof Element && event.target.closest("button[data-planner-action]");
      if (button) planner.handleClick(button);
    }
    function imageError(event: Event) {
      const image = event.target;
      if (!(image instanceof HTMLImageElement)) return;
      image.parentElement?.classList.remove("has-photo");
      image.remove();
    }
    root.addEventListener("input", input);
    root.addEventListener("change", change);
    root.addEventListener("focusout", finishPriceEntry);
    root.addEventListener("keydown", keydown);
    root.addEventListener("click", click);
    root.addEventListener("error", imageError, true);
    return () => {
      root.removeEventListener("input", input);
      root.removeEventListener("change", change);
      root.removeEventListener("focusout", finishPriceEntry);
      root.removeEventListener("keydown", keydown);
      root.removeEventListener("click", click);
      root.removeEventListener("error", imageError, true);
      root.replaceChildren();
    };
  }, [data]);

  return <div ref={mount} />;
}

type Load = { data: PlannerData } | { error: string } | null;

export function PlannerHost() {
  const { t } = useI18n();
  const [load, setLoad] = useState<Load>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    wineRequest<PlannerData>("/api/excise-price-optimiser").then(
      data => { if (active) setLoad({ data }); },
      error => { if (active) setLoad({ error: error instanceof Error ? error.message : "unavailable" }); },
    );
    return () => { active = false; };
  }, [attempt]);

  return (
    <main id="main-content" className="workspace-main planner-page">
      {load && "data" in load ? <PlannerMount data={load.data} /> : (
        <div className="excise-planner">
          <h1>{t("Excise Price Optimiser")}</h1>
          {load === null ? <p role="status">{t("Loading…")}</p> : (
            <div className="planner-load-error">
              <p role="alert">{t(load.error === "auth" ? "Sign in to use the Excise Price Optimiser." :
                errorMessage[load.error === "conflict" ? "incomplete" : load.error] ?? errorMessage.unavailable)}</p>
              {load.error === "auth" ? <Link className="button button-primary" href="/sign-in">{t("Sign in")}</Link> :
                <button className="button" type="button" onClick={() => { setLoad(null); setAttempt(count => count + 1); }}>{t("Retry")}</button>}
            </div>
          )}
        </div>
      )}
    </main>
  );
}

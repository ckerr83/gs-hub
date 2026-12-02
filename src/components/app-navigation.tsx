"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import type { TranslationKey } from "@/lib/i18n/dictionaries";
import { useI18n } from "@/lib/i18n/provider";

const sections: { label: TranslationKey; items: { label: TranslationKey; href?: string }[] }[] = [
  {
    label: "Operations",
    items: [
      { href: "/excise-price-optimiser", label: "Excise Price Optimiser" },
      { href: "/cost-structure", label: "Cost Structure" },
      { href: "/shipments", label: "Shipments" },
    ],
  },
  {
    label: "Sales",
    items: [{ label: "CRM" }],
  },
  {
    label: "Finance",
    items: [{ label: "Cash Flow Management" }],
  },
];

export function AppNavigation({ pathname }: { pathname: string }) {
  const { t } = useI18n();
  const id = useId();
  const nav = useRef<HTMLElement>(null);
  const [open, setOpen] = useState<TranslationKey | null>(null);

  useEffect(() => {
    if (!open) return;
    function closeOnOutsidePress(event: PointerEvent) {
      if (event.target instanceof Node && !nav.current?.contains(event.target)) setOpen(null);
    }
    document.addEventListener("pointerdown", closeOnOutsidePress);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePress);
  }, [open]);

  function isCurrent(href: string) {
    return pathname === href || pathname.startsWith(href + "/");
  }

  return (
    <nav ref={nav} className="main-nav" aria-label={t("Main navigation")}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(null);
      }}
      onKeyDown={event => {
        if (event.key !== "Escape" || !open) return;
        event.preventDefault();
        event.currentTarget.querySelector<HTMLButtonElement>('button[aria-expanded="true"]')?.focus();
        setOpen(null);
      }}>
      <Link className="nav-trigger" href="/" aria-current={pathname === "/" ? "page" : undefined}
        onNavigate={() => setOpen(null)}>
        {t("Dashboard")}
      </Link>
      <Link className="nav-trigger" href="/wine-database"
        aria-current={isCurrent("/wine-database") ? "page" : undefined}
        onNavigate={() => setOpen(null)}>
        {t("Wine database")}
      </Link>
      {sections.map(({ label, items }) => {
        const expanded = open === label;
        const panelId = `${id}-${label.toLowerCase()}`;
        return (
          <div key={label} className="nav-section">
            <button type="button" className="nav-trigger" aria-expanded={expanded} aria-controls={panelId}
              data-active={items.some(({ href }) => href && isCurrent(href)) ? "" : undefined}
              onClick={() => setOpen(expanded ? null : label)}>
              {t(label)}
              <span className="nav-chevron" aria-hidden="true" />
            </button>
            <ul id={panelId} className="nav-panel" hidden={!expanded}>
              {items.map(({ href, label }) => (
                <li key={label}>
                  {href ? <Link href={href} aria-current={isCurrent(href) ? "page" : undefined}
                    onNavigate={() => setOpen(null)}>
                    {t(label)}
                  </Link> : <div className="nav-upcoming">
                    <span>{t(label)}</span>
                    <small>{t("Coming soon")}</small>
                  </div>}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

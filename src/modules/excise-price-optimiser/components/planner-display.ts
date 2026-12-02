import { localeFor } from "@/lib/i18n/dictionaries";
import type { PlannerWine } from "../types";

export function escapeHtml(value: unknown) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]!);
}

export function money(value: number, digits = 2) {
  const language = document.documentElement.lang === "th" ? "th" : "en";
  return Number.isFinite(value) ? new Intl.NumberFormat(localeFor(language), {
    minimumFractionDigits: digits, maximumFractionDigits: digits,
  }).format(value) : "—";
}

export function baht(value: number) {
  return `฿${money(value)}`;
}

export function bottleGraphic(wine: PlannerWine) {
  const url = wine.imageUrl?.startsWith("/wine-database/images/") ? wine.imageUrl : null;
  return `<span class="bottle-visual${url ? " has-photo" : ""}">${url ?
    `<img src="${escapeHtml(url)}" alt="${escapeHtml(wine.name)} bottle" loading="lazy">` : ""}<span class="bottle" aria-hidden="true"></span></span>`;
}

export function heading(label: string, title: string, subtitle: string, actions: string) {
  return `<header class="heading"><div><p class="eyebrow">${escapeHtml(label)}</p><h1>${escapeHtml(title)}</h1>${subtitle ? `<p>${escapeHtml(subtitle)}</p>` : ""}</div>${actions}</header>`;
}

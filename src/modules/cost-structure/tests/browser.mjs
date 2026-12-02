import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import "../../shipments/tests/resolve.mjs";
import { legacyShipment } from "../../shipments/data/legacy.mjs";

const origin = process.env.COST_STRUCTURE_TEST_ORIGIN || "http://127.0.0.1:4184";
assert.equal(new URL(origin).hostname, "127.0.0.1");
const playwright = await import(pathToFileURL(createRequire(import.meta.url)
  .resolve(process.env.PLAYWRIGHT_MODULE || "playwright")).href);
const { chromium } = playwright.default ?? playwright;
const { declarationData } = await import("../data/sources.ts");
const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const { wines } = read("../../wine-database/data/catalogue.json");
const shipments = read("../../shipments/data/legacy-shipments.json").shipments.map(legacyShipment);
const data = declarationData(wines, shipments);
const hatch = data.products.find(product => product.id === "workbook-4");
const borsao = data.products.find(product => product.id === "workbook-19");
const browser = await chromium.launch({ executablePath: process.env.CHROME_EXECUTABLE, headless: true });
const page = await browser.newPage({ viewport: { width: 1366, height: 1000 } });
page.setDefaultTimeout(8000);

try {
  const errors = [], writes = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("request", request => {
    if (!["GET", "HEAD"].includes(request.method())) writes.push(request.url());
  });
  await page.route("**/api/cost-structure", route => route.fulfill({ json: data }));
  await page.goto(origin);
  await page.getByRole("button", { name: "Operations", exact: true }).click();
  await page.getByRole("link", { name: "Cost Structure", exact: true }).click();
  const producer = page.getByRole("combobox", { name: /^Producer/ });
  await producer.selectOption("Hatch");
  await page.getByRole("button", { name: "Select wines (0)" }).click();
  const search = page.getByRole("searchbox", { name: "Search wines" });
  await search.fill(hatch.sku);
  await page.getByRole("button", { name: "Select all matches" }).click();
  await producer.selectOption("Borsao");
  await search.fill(borsao.sku);
  await page.getByRole("button", { name: "Select all matches" }).click();
  await search.press("Escape");

  const price = page.getByLabel(`${hatch.name} · Excise registered price`, { exact: true });
  const duty = page.getByLabel(`${hatch.name} · Customs duty`, { exact: true });
  assert.equal(await duty.inputValue(), "0");
  await price.fill("1170");
  await page.getByRole("button", { name: `Remove ${hatch.name}`, exact: true }).click();
  await producer.selectOption("Hatch");
  await page.getByRole("button", { name: "Select wines (1)" }).click();
  await search.fill(hatch.sku);
  await page.getByRole("button", { name: "Select all matches" }).click();
  await search.press("Escape");
  assert.equal(await price.inputValue(), "1170");

  await page.getByText("Bulk edits", { exact: true }).click();
  const expense = page.getByLabel("Expense field");
  const bulkAmount = page.getByLabel("THB per unit", { exact: true });
  for (const [key, value] of [["advertising", "50"], ["shipping", "0"], ["storage", "0"], ["management", "10"], ["otherTax", "0"]]) {
    await expense.selectOption(key);
    await bulkAmount.fill(value);
    await page.getByRole("button", { name: "Apply expense" }).click();
  }
  const cell = (wine, field) => page.getByLabel(`${wine.name} · ${field}`, { exact: true });
  await cell(hatch, "Bulk edit target").check();
  await expense.selectOption("advertising");
  await bulkAmount.fill("45");
  await page.getByRole("button", { name: "Apply expense" }).click();
  assert.equal(await cell(hatch, "Advertising costs").inputValue(), "45");
  assert.equal(await cell(borsao, "Advertising costs").inputValue(), "50");

  const cif = page.locator("tbody tr").filter({ has: page.getByRole("rowheader", { name: /CIF price/ }) }).locator("td").last();
  const original = await cif.textContent();
  await page.getByRole("combobox", { name: "Currency", exact: true }).selectOption("AUD");
  await page.getByLabel("Rate to THB", { exact: true }).fill("24");
  await page.getByLabel("Reference date", { exact: true }).fill("2026-11-30");
  await page.getByRole("button", { name: "Apply exchange rate" }).click();
  assert.notEqual(await cif.textContent(), original);
  await page.getByRole("button", { name: "Reset exchange rates", exact: true }).click();
  assert.equal(await cif.textContent(), original);

  const exportAll = page.getByRole("button", { name: "Export all to Excel" });
  await exportAll.waitFor();
  const batchDownload = page.waitForEvent("download");
  await exportAll.click();
  const batch = await batchDownload;
  assert.equal(batch.suggestedFilename(), "Cost Structure.xlsx");
  if (process.env.COST_STRUCTURE_TEST_XLSX) await batch.saveAs(process.env.COST_STRUCTURE_TEST_XLSX);
  assert.equal(await page.getByRole("columnheader", { name: "Wine name", exact: true }).count(), 1);
  assert.equal(await page.getByRole("button", { name: `Export ${hatch.name}`, exact: true }).count(), 0);

  for (const width of [320, 390, 768, 1366]) {
    await page.setViewportSize({ width, height: 850 });
    const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(pageWidth <= width, `Page is ${pageWidth}px wide at a ${width}px viewport`);
  }
  await page.setViewportSize({ width: 390, height: 850 });
  const scroll = page.getByRole("region", { name: "Cost structure table" });
  const label = scroll.getByRole("rowheader").first();
  const left = (await label.boundingBox()).x;
  await scroll.evaluate(node => { node.scrollLeft = node.scrollWidth; });
  assert.ok(await scroll.evaluate(node => node.scrollLeft > 0));
  assert.equal((await label.boundingBox()).x, left);
  assert.deepEqual(errors, []);
  assert.deepEqual(writes, []);
  console.log("Cost Structure browser workflow passed");
} catch (error) {
  const snapshot = await page.locator("main").ariaSnapshot({ timeout: 1000 }).catch(() => page.url());
  console.error(snapshot.slice(0, 2500));
  throw error;
} finally {
  await browser.close();
}

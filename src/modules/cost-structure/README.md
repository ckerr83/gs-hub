# Cost Structure

Open `/cost-structure` to prepare VAT-exclusive declaration figures in THB per retail package. The calculator reads the existing authorized catalogue and shipment repositories through a GET route. Draft inputs live in the page. Export a batch or single wine to retain a snapshot in a bilingual review workbook for manual entry.

The source picker joins on product ID and sorts saved shipment estimates, forecasts and actuals by their dates, newest usable purchase and freight basis first. A snapshot uses its saved version date. A working shipment uses its last-saved time, which can also reflect non-cost changes. Identical working costings and their most recent saved version are shown once. No schema change is required.

The calculation reuses the planner's net purchase, pallet coverage and excise formulas. Following the reference sheet, value tax, alcohol tax, excise, local levy and the components of CIF retain their precision. Fund portions are rounded at two decimals per retail package. The workbook stores underlying numeric values and displays money to two decimals. Planner and Shipments keep their existing rounding. Profit and the reconstructed price use the same declaration components once.

Freight and insurance are mapped to CIF even when billed together. Customs clearance uses the customs agent fee divided by the total bottles in the shipment. Domestic logistics costs use identifiable domestic transport charges. The costing details show how source charges are treated. Enter the field amounts manually for charges that require splitting. Duty starts at zero, additional insurance outside CIF starts at zero, and unknown expenses remain blank until entered. Prescribed rates are entered per currency with a reference date and apply to original foreign purchase and charge amounts. THB charges retain their original amounts.

Run `npm test` for the Hatch workbook comparison, source/FX workflow tests, export checks and the existing planner and shipment regressions.

For the browser workflow, start the built app with `npm run start -- --hostname 127.0.0.1 --port 4184` and run `node src/modules/cost-structure/tests/browser.mjs` with Playwright available. Set `PLAYWRIGHT_MODULE` and `CHROME_EXECUTABLE` to use existing installations. The browser test serves retained data through an isolated fixture and checks that the calculator makes no write requests.

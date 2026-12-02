# Excise Price Optimiser

Open `/excise-price-optimiser` from the GS Hub header. The planner reads the shared wine catalogue and shipment versions through the existing team authorization and Supabase policies. It keeps scenarios in memory until the page closes or reloads.

The controller, calculator and scenario model come from `/Users/chriskerr/Projects/gs-import-vat-total` at `42bca1f`. The planner uses the original engine's formulas, JavaScript number arithmetic, satang rounding and allocation. The Shipments module uses its own exact decimal engine. Keeping the two calculations separate avoids changing either module's results.

The data adapter projects GS Hub records onto the planner's input format using existing wine, shipment and version IDs. It keeps missing prices null and maps the `actuals` stage to the original `arrived` context label. A legacy price marked unconfirmed does not become a Registered Price. THB expenses with FX 1 pass through unchanged. The adapter converts other expenses and their VAT using their recorded rates and the existing GS Hub decimal conversion. An incomplete or invalid conversion blocks the scenario. Saved historical amounts remain historical, and both price columns model the selected context.

The planner needs a linked shipment or version with complete costing inputs. It uses the full context for expense allocations while tolerating unknown Registered Prices on unrelated wine lines. Shipment impact scales the per-bottle difference by quantity. There is no scenario save or optimal-price solver.

## Verification

`npm test` discovers the 33 transferred tests and the adapter checks. The real-data regression compares 639 results across 87 linked wines from the recovered GS Hub catalogue and shipments. Its expected result comes from the source planner before applying the GS Hub adapter. This covers products such as Estampa La Cruz, Borsao Red BiB and Lienert Shiraz, and compares cost, excise, VAT, profitability and recommendations.

The browser regression runs against a loopback preview. For example, build the application and start it with `npm run start -- --hostname 127.0.0.1 --port 4183`, then run `node src/modules/excise-price-optimiser/tests/excise-planner-browser.mjs` with Playwright available. Set `PLAYWRIGHT_MODULE` and `CHROME_EXECUTABLE` for an existing Playwright and Chrome installation. `PLANNER_TEST_SCREENSHOTS` optionally captures desktop and mobile screenshots. The test intercepts planner reads with isolated fixtures and checks navigation, scenario controls and no browser or server writes.

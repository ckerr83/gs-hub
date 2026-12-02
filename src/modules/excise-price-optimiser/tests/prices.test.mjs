import test from 'node:test';
import assert from 'node:assert/strict';
import {seed} from './fixtures/seed.mjs';
import {calculate,validateImport} from '../calculations/engine.mjs';
import {migrate,addProduct,freezeForecast,projectedCost,quickCost} from './fixtures/model.mjs';
import {migratePrices,setRegisteredPrice,recommendedSalesPrice,profitability} from '../calculations/prices.mjs';
const setup=()=>{const d=migrate({format:'gs-import-review-v1',active:seed.id,shipments:[structuredClone(seed)]}),s=d.shipments[0],p=d.catalog.find(p=>p.id==='estampa-1');setRegisteredPrice(d,p,690);s.wines=[];s.taxMode='model';addProduct(s,p,60,s.pallets[0]);return {d,s,p};};
test('Registered Price changes excise, VAT and landed cost; commercial price changes only profitability',()=>{
 const {d,s,p}=setup(),a=calculate(s);setRegisteredPrice(d,p,1090);const b=calculate(s);
 assert.equal(b.lines[0].excise-a.lines[0].excise,1200);assert.ok(b.total>a.total);assert.ok(b.importVat>a.importVat);
 const before=profitability(p.sellingPrice,b.average);p.sellingPrice+=100;s.wines[0].prices.Wholesale+=100;
 assert.deepEqual(calculate(s),b);assert.equal(profitability(p.sellingPrice,b.average).profit,before.profit+100);
});
test('explicit null never falls back to the legacy duplicated commercial value',()=>{
 const {d,s,p}=setup();setRegisteredPrice(d,p,null);assert.equal(s.wines[0].rrp,690);
 assert.ok(calculate(s).errors.some(e=>e.includes('Registered Price needs review')));assert.ok(Number.isNaN(calculate(s).total));assert.throws(()=>freezeForecast(s),/Registered Price/);
});
test('migration preserves all Sales Prices and leaves ambiguous imported Registered Prices unset',()=>{
 const d={catalog:[{id:'imported',sourceNote:'Wine Purchase Planning row 1',rrp:900,sellingPrice:950},{id:'manual',sourceNote:'Manually created library record.',rrp:700,sellingPrice:850},{id:'zero',sourceNote:'Manually created library record.',rrp:0,sellingPrice:500}],shipments:[]};
 migratePrices(d);assert.deepEqual(d.catalog.map(p=>p.sellingPrice),[950,850,500]);assert.deepEqual(d.catalog.map(p=>p.registeredPrice),[null,700,null]);const saved=structuredClone(d);assert.deepEqual(migratePrices(d),saved);
});
test('migration and price changes preserve historical orders, snapshots, assessments and cash-flow transactions',()=>{
 const {d,s,p}=setup();freezeForecast(s);const historical=structuredClone(s);d.cashFlow={transactions:[{paid:123}]};const before=JSON.stringify(d.cashFlow);
 migratePrices(d);setRegisteredPrice(d,p,1200);p.sellingPrice=2000;
 assert.deepEqual(s,historical);assert.equal(JSON.stringify(d.cashFlow),before);
 assert.equal(calculate(s).total,calculate(historical).total);assert.equal(s.snapshots[0].data.wines[0].registeredPrice,690);assert.deepEqual(s.snapshots[0].data.rules,s.rules);
});
test('projections reuse the engine without rewriting a frozen cost reference',()=>{
 const {d,s,p}=setup();freezeForecast(s);const frozen=JSON.stringify(s);const a=projectedCost(d,p);setRegisteredPrice(d,p,1000);const b=projectedCost(d,p);assert.ok(b.cost>a.cost);assert.ok(b.excise>a.excise);assert.equal(JSON.stringify(s),frozen);
});
test('shipment-specific Registered Price overrides remain independent of library updates',()=>{
 const {d,s,p}=setup();s.wines[0].registeredPrice=800;s.wines[0].registeredPriceSource='shipment';setRegisteredPrice(d,p,1000);assert.equal(s.wines[0].registeredPrice,800);
});
test('50% markup is 33.33% gross margin, not 50% margin; zero/unknown bases handled',()=>{
 assert.equal(recommendedSalesPrice(400),600);assert.equal(recommendedSalesPrice(null),null);assert.equal(recommendedSalesPrice(NaN),null);
 const r=profitability(600,400);assert.equal(r.profit,200);assert.equal(r.markup,50);assert.ok(Math.abs(r.margin-100/3)<1e-10);assert.equal(profitability(0,0).markup,null);
});
test('new fields round-trip independently and reject negative or string Registered Price',()=>{
 const {d,p}=setup();p.sellingPrice=987.65;p.registeredPrice=1234.56;const loaded=migrate(validateImport(JSON.parse(JSON.stringify(d))));const wine=loaded.catalog.find(w=>w.id===p.id);assert.equal(wine.sellingPrice,987.65);assert.equal(wine.registeredPrice,1234.56);
 for(const invalid of [-1,'690',Infinity]){wine.registeredPrice=invalid;assert.throws(()=>validateImport(loaded),/Registered Price/);}
});
test('quick estimate uses the same excise formula and ignores Sales Price',()=>{
 const q={sourceCost:10,discount:0,fx:33,ml:750,abv:14,registeredPrice:690,rrp:9000,palletQty:672,freight:0,clearance:0,other:0,duty:0,valueRate:5,alcoholRate:1000,localRate:10};const a=quickCost(q);assert.equal(a.excise,139.5);assert.deepEqual(quickCost({...q,sellingPrice:9000}),a);assert.equal(quickCost({...q,registeredPrice:790}).excise,144.5);
});

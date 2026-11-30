import test from 'node:test';
import assert from 'node:assert/strict';
import {seed} from './fixtures/seed.mjs';
import {migrate,addProduct,freezeForecast} from './fixtures/model.mjs';
import {calculate} from '../calculations/engine.mjs';
import {plannerContexts,plannerCost,createPlannerState,setPlannerPrice,resetPlannerRecommendation,plannerAnalysis} from '../calculations/excise-planner-model.mjs';
const setup=()=>{
 const d=migrate({format:'gs-import-review-v1',active:seed.id,shipments:[structuredClone(seed)]});
 const p=d.catalog.find(p=>p.id==='estampa-1');p.registeredPrice=1000;p.sellingPrice=700;
 const s=d.shipments[0];s.wines=[];s.taxMode='model';addProduct(s,p,60,s.pallets[0]);
 const context=plannerContexts(d,p.id)[0],state=createPlannerState(p,context);return {d,p,s,context,state};
};
test('planner loads exact saved library prices and shipment inputs, matches engine for higher and lower prices',()=>{
 const {p,s,context,state}=setup();assert.equal(state.registeredPrice,1000);assert.equal(state.salesPrice,700);
 const baseline=plannerCost(context,p.id,1000);
 for(const price of [0,500,1000,1400,10000.123]){
  const result=plannerCost(context,p.id,price),copy=structuredClone(s);copy.wines[0].registeredPrice=price;copy.importVatMode='sku-7';
  const line=calculate(copy).lines[0];assert.deepEqual(result.errors,[]);
  for(const key of ['cost','excise','local','funds','goods','shared','importVat'])assert.equal(result[key],line[key]/line.qty);
  assert.equal(Math.sign(result.excise-baseline.excise),Math.sign(price-1000));
  assert.equal(Math.sign(result.cost-baseline.cost),Math.sign(price-1000));
 }
});
test('Sales Price changes only profitability; Registered Price caps it without auto-recommending',()=>{
 const {p,context,state}=setup(),before=plannerAnalysis(p,context,state);
 setPlannerPrice(state,'salesPrice',650);const after=plannerAnalysis(p,context,state);
 assert.deepEqual(after.proposed,before.proposed);assert.equal(after.proposedProfit.profit,before.proposedProfit.profit-50);
 setPlannerPrice(state,'registeredPrice',1200);assert.equal(state.salesPrice,650);
 setPlannerPrice(state,'registeredPrice',600);assert.equal(state.salesPrice,600);
 setPlannerPrice(state,'salesPrice',900);assert.equal(state.salesPrice,600);
});
test('recommendation is 50% markup, capped when necessary, and reset restores current valid prices',()=>{
 const {p,context,state}=setup();assert.ok(resetPlannerRecommendation(state,400));assert.equal(state.salesPrice,600);
 setPlannerPrice(state,'registeredPrice',500);resetPlannerRecommendation(state,400);assert.equal(state.salesPrice,500);
 assert.deepEqual(createPlannerState(p,context,{recommend:false}),{productId:p.id,contextId:context.id,registeredPrice:1000,salesPrice:700,quantity:null});
 assert.equal(resetPlannerRecommendation(state,undefined),false);
 p.sellingPrice=1200;assert.equal(createPlannerState(p,context,{recommend:false}).salesPrice,1000);assert.equal(p.sellingPrice,1200);
});
test('new manual wines receive one initial recommendation while existing saved prices are preserved',()=>{
 const {p,context}=setup();p.sourceNote='Manually created library record.';p.sellingPrice=0;
 const state=createPlannerState(p,context);assert.ok(state.salesPrice>0);assert.ok(state.salesPrice<=p.registeredPrice);
 assert.equal(createPlannerState(p,context,{recommend:false}).salesPrice,0);
 p.sellingPrice=123;assert.equal(createPlannerState(p,context).salesPrice,123);
});
test('missing, nonfinite and invalid inputs never produce a complete cost; no workbook fallback',()=>{
 const {p,context}=setup();assert.equal(plannerCost(null,p.id,1000).cost,undefined);
 for(const value of [null,undefined,NaN,Infinity,-1,'1000'])assert.ok(plannerCost(context,p.id,value).errors.length);
 for(const [key,value] of [['abv',null],['ml',null],['casePrice',null],['discount',null],['duty',null],['caseSize',0],['qty',0]]){
  const c=structuredClone(context);c.data.wines[0][key]=value;const r=plannerCost(c,p.id,1000);assert.ok(r.errors.length,key);assert.equal(r.cost,undefined);
 }
 for(const key of ['fx','rules','expenses']){const c=structuredClone(context);c.data[key]=null;assert.ok(plannerCost(c,p.id,1000).errors.length,key);}
 const empty=structuredClone(context);empty.data.expenses=[];assert.equal(plannerCost(empty,p.id,1000).cost,undefined);
});
test('missing saved Registered Price starts an explicitly temporary scenario at Sales Price without fabricating a current baseline',()=>{
 const {p,context}=setup();p.registeredPrice=null;const state=createPlannerState(p,context);
 assert.equal(state.registeredPrice,p.sellingPrice);assert.equal(p.registeredPrice,null);setPlannerPrice(state,'registeredPrice',1000);
 const a=plannerAnalysis(p,context,state);assert.equal(a.current.cost,undefined);assert.ok(a.proposed.cost>0);assert.equal(a.currentProfit.profit,null);
 setPlannerPrice(state,'registeredPrice',null);setPlannerPrice(state,'salesPrice',200);assert.equal(state.salesPrice,null);
});
test('unrelated missing Registered Prices never block the selected wine or change its allocations',()=>{
 const {d,p,s,context,state}=setup();
 const other=d.catalog.find(w=>w.id==='estampa-2');other.registeredPrice=null;addProduct(s,other,120,s.pallets[0]);
 p.registeredPrice=null;s.wines[0].registeredPrice=null;
 const unchanged=JSON.stringify(d),a=plannerAnalysis(p,context,{...state,registeredPrice:700});
 assert.deepEqual(a.proposed.errors,[]);assert.ok(a.proposed.cost>0);assert.ok(a.proposed.tax>0);assert.ok(Number.isFinite(a.proposedProfit.margin));assert.equal(a.current.cost,undefined);
 const completed=structuredClone(s);completed.wines[0].registeredPrice=700;completed.wines[1].registeredPrice=1234;
 const expected=calculate(completed).lines[0];
 assert.equal(a.proposed.cost,expected.unit);assert.equal(a.proposed.tax,expected.tax/expected.qty);assert.equal(a.proposed.shared,expected.shared/expected.qty);
 const b=plannerAnalysis(p,context,{...state,registeredPrice:900});assert.ok(b.proposed.cost>a.proposed.cost);assert.ok(b.proposed.tax>a.proposed.tax);
 assert.equal(JSON.stringify(d),unchanged);
 // Still reject inputs that actually determine this wine's goods allocation.
 s.wines[1].casePrice=null;assert.ok(plannerCost(context,p.id,700).errors.length);
});
test('multiple pallets retain engine allocations and weighted per-bottle costs',()=>{
 const {d,p,s}=setup();s.pallets.push('Extra');addProduct(s,p,120,'Extra');
 const context=plannerContexts(d,p.id)[0],r=plannerCost(context,p.id,1000),c=calculate(s);
 assert.equal(r.quantity,180);assert.equal(r.cost,c.total/180);assert.equal(r.excise,c.lines.reduce((a,l)=>a+l.excise,0)/180);
});
test('frozen assessed context is modelled only on copies; all data remains byte-identical through edits and resets',()=>{
 const {d,p,s}=setup();freezeForecast(s);s.taxMode='assessed';s.importVatMode='recorded';d.cashFlow={transactions:[{amount:123}]};
 const before=JSON.stringify(d),contexts=plannerContexts(d,p.id);assert.ok(contexts[0].id.includes('/'));
 for(const context of contexts){const state=createPlannerState(p,context);for(const price of [500,800,1800]){setPlannerPrice(state,'registeredPrice',price);const a=plannerAnalysis(p,context,state);resetPlannerRecommendation(state,a.proposed.cost);setPlannerPrice(state,'salesPrice',600);}createPlannerState(p,context,{recommend:false});}
 assert.equal(JSON.stringify(d),before);
});

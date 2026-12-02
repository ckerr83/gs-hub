import './resolve.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {calculate}=await import('../calculations/shipment-costing.ts');
const {inputIssues}=await import('../calculations/input-issues.ts');
const {newShipment,productLine,applyAction}=await import('../data/model.ts');
const {wines}=JSON.parse(readFileSync(new URL('../../wine-database/data/catalogue.json',import.meta.url)));
function order(){
 const s=newShipment();s.name='Borsao test';s.currency='EUR';s.fx=35.3582;s.version=1;
 s.wines=wines.filter(w=>w.producer==='Borsao').map(w=>productLine(w,'Pallet 1'));
 s.wines[0].caseSize=4;s.wines[0].casePrice=4*4.95;
 [352,192,96].forEach((qty,i)=>s.wines[i].qty=qty);
 s.expenses=[{id:'freight',name:'Freight',category:'International freight',amount:12000,vat:null,fx:1,currency:'THB',pallet:'all',status:'actual',note:''}];
 return s;
}
test('new Borsao order keeps known purchase costs visible and names blank duty and VAT',()=>{
 const s=order(),before=JSON.stringify(s),c=calculate(s),issues=inputIssues(s);
 assert.equal(c.quantity,640);assert.equal(c.source,3168);assert.equal(c.goods,112014.78);assert.equal(c.expenses,12000);
 assert.equal(c.purchaseLines.length,3);assert.equal(c.lines.length,0);
 assert.equal(c.total,null);assert.equal(c.cash,null);assert.equal(c.tax,null);
 assert.deepEqual(issues.map(x=>x.fields),[['Customs duty'],['Customs duty'],['Customs duty'],['VAT']]);
 assert.deepEqual(issues.map(x=>x.name),['Red BiB','White BiB','Rose BiB','Freight']);
 assert.equal(JSON.stringify(s),before);assert.throws(()=>applyAction(s,s,'confirm'),/Complete wine/);
});
test('explicit zero duty and VAT resolve the block without changing purchase costs',()=>{
 const s=order(),partial=calculate(s);s.wines.forEach(w=>w.duty=0);s.expenses[0].vat=0;
 const c=calculate(s);assert.deepEqual(c.errors,[]);assert.deepEqual(inputIssues(s),[]);
 assert.equal(c.goods,partial.goods);assert.equal(c.source,partial.source);assert.equal(c.expenses,partial.expenses);
 assert.ok(c.total>c.goods);assert.ok(c.cash>c.total);assert.equal(c.lines.length,3);
 assert.equal(applyAction(s,s,'confirm').snapshots.at(-1).kind,'Forecast');
});
test('purchase input failures stay unknown and expense FX never defaults to one',()=>{
 const s=order();s.wines[0].casePrice=null;s.expenses[0].fx=null;
 const c=calculate(s);assert.equal(c.goods,null);assert.equal(c.source,null);assert.deepEqual(c.purchaseLines,[]);assert.equal(c.expenses,null);
 assert.ok(inputIssues(s)[0].fields.includes('Supplier price / bottle'));assert.ok(inputIssues(s).at(-1).fields.includes('Rate to THB'));
 s.fx=null;assert.ok(calculate(s).errors.includes('Enter the supplier exchange rate.'));
});
test('record diagnostics cover invalid quantities and registered prices separately',()=>{
 const s=order();s.wines[0].qty=351;s.wines[1].registeredPrice=null;s.wines[2].abv=101;
 const issues=inputIssues(s);assert.ok(issues[0].fields.includes('Whole-case quantity'));assert.ok(issues[1].fields.includes('Registered Price'));assert.ok(issues[2].fields.includes('ABV %'));
});

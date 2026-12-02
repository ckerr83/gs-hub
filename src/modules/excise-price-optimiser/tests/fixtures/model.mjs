import {registeredPrice,migratePrices} from '../../calculations/prices.mjs';
import {calculate,round,uid,excisePerUnit} from '../../calculations/engine.mjs';
import {catalogSeed} from './catalog-seed.mjs';
export function deleteShipment(data,id){
 const index=data.shipments.findIndex(s=>s.id===id);
 if(index<0)throw Error('Shipment not found.');
 data.shipments.splice(index,1);
 if(data.active===id||!data.shipments.some(s=>s.id===data.active))data.active=data.shipments[Math.min(index,data.shipments.length-1)]?.id||'';
}
export function migrate(data){
 if(!Array.isArray(data.catalog)){
  data.catalog=structuredClone(catalogSeed);
  // Preserve the user's existing wine edits over starter values.
  for(const s of data.shipments)for(const w of s.wines){
   const id=w.productId||w.id;let p=data.catalog.find(x=>x.id===id);
   if(!p){p={id,variety:'',wineType:'',landedReference:null,sourceNote:'Migrated from an existing review shipment.'};data.catalog.push(p);}
   Object.assign(p,{name:w.name,producer:w.producer,vintage:w.vintage,abv:w.abv,ml:w.ml,sourceCost:w.casePrice/w.caseSize,currency:s.currency,discount:w.discount,rrp:w.rrp,sellingPrice:w.prices?.Wholesale||0,country:w.country,sku:w.sku});
  }
 }
 for(const s of data.shipments){s.stage||='proposed';s.importVatMode||=(['ordered','closed'].includes(s.stage)?'recorded':'sku-7');for(const v of s.snapshots)v.data.importVatMode||='recorded';s.forecastId||=null;s.arrivalDate||='';for(const w of s.wines)w.productId||=w.id;}
 return migratePrices(data);
}
export function addProduct(s,p,qty,pallet){
 if(!p.currency||p.currency!==s.currency)throw Error(`This order uses ${s.currency}. Confirm the wine's source currency or use a separate order for ${p.currency||'an unknown currency'}.`);
 if(![p.sourceCost,p.ml,p.abv].every(v=>Number.isFinite(v)&&v>=0)||!p.ml)throw Error('Complete the library source cost, ABV, unit size first.');
 const caseSize=p.caseSize||6;
 const w={id:uid(),productId:p.id,name:p.name,producer:p.producer,sku:p.sku||'',vintage:p.vintage,variety:p.variety||'',country:p.country||'',qty,pallet,caseSize,casePrice:p.sourceCost*caseSize,discount:p.discount||0,abv:p.abv,ml:p.ml,rrp:p.rrp??0,registeredPrice:registeredPrice(p)??null,registeredPriceSource:'library',excise:0,local:0,funds:0,duty:0,assessedQty:qty,prices:{Wholesale:p.sellingPrice||0}};
 s.wines.push(w);return w;
}
export function productSelectionIssue(s,p,pallet){
 if(s.wines.some(w=>w.productId===p.id&&w.pallet===pallet))return 'Already on this pallet';
 if(!p.currency||p.currency!==s.currency)return `${p.currency||'Unknown currency'} · shipment uses ${s.currency}`;
 if(![p.sourceCost,p.ml,p.abv].every(v=>Number.isFinite(v)&&v>=0)||!p.ml)return 'Complete source cost, ABV, size in the library';
 return '';
}
export function addProducts(s,products,pallet){
 if(['ordered','closed'].includes(s.stage))throw Error('This order is frozen. Open an editable draft first.');
 if(!s.pallets.includes(pallet))throw Error('Choose a pallet in this shipment.');
 if(!products.length)throw Error('Select at least one wine.');
 if(s.wines.length+products.length>1000)throw Error('A shipment can contain at most 1,000 wine lines.');
 // Validate the whole selection before changing the shipment.
 const draft={...s,wines:[...s.wines]};
 for(const p of products){const issue=productSelectionIssue(draft,p,pallet);if(issue)throw Error(`${p.name}: ${issue}`);addProduct(draft,p,p.caseSize||6,pallet);}
 s.wines=draft.wines;
}
export function setWineQuantity(s,id,qty){
 if(['ordered','closed'].includes(s.stage))throw Error('This order is frozen. Open an editable draft first.');
 if(!Number.isSafeInteger(qty)||qty<1)throw Error('Enter a whole number of bottles, at least 1.');
 const wine=s.wines.find(w=>w.id===id);if(!wine)throw Error('Wine not found in this shipment.');
 validateCaseQuantity(s,wine,qty);
 // Keep the assessed quantity intact so changed quantities require tax review.
 wine.qty=qty;
}
export function validateCaseQuantity(s,w,qty){
 if(!Number.isSafeInteger(w.caseSize)||w.caseSize<1)throw Error('Enter a whole number of bottles per case, at least 1.');
 if((s.stage||'proposed')==='proposed'&&qty%w.caseSize!==0)throw Error(`${w.name}: order whole cases of ${w.caseSize} bottles (for example ${w.caseSize}, ${w.caseSize*2}, ${w.caseSize*3}).`);
}
export function stepCaseQuantity(qty,caseSize,direction){
 return Math.max(caseSize,(direction>0?Math.floor(qty/caseSize)+1:Math.ceil(qty/caseSize)-1)*caseSize);
}
export function setBottlePrice(w,bottlePrice,caseSize){
 if(!Number.isFinite(bottlePrice)||bottlePrice<0)throw Error('Enter a valid price per bottle.');
 if(!Number.isSafeInteger(caseSize)||caseSize<1)throw Error('Enter a whole number of bottles per case, at least 1.');
 // Retain the legacy storage format so saved calculations and exports keep their meaning.
 w.caseSize=caseSize;w.casePrice=bottlePrice*caseSize;
}
export function freezeForecast(s){
 for(const w of s.wines)validateCaseQuantity(s,w,w.qty);
 const c=calculate(s);if(c.errors.length)throw Error(c.errors[0]);
 s.importVatMode||='sku-7';const d=structuredClone(s);delete d.snapshots;delete d.notes;
 const v={id:uid(),name:`Order forecast ${s.snapshots.filter(v=>v.kind==='Forecast').length+1}`,kind:'Forecast',note:'Frozen at order confirmation',created:new Date().toISOString(),data:d};
 s.snapshots.push(v);s.forecastId=v.id;s.stage='ordered';return v;
}
export function arrive(s,date){
 if(!s.forecastId)throw Error('Save the order forecast before recording arrival.');
 if(s.stage!=='ordered')throw Error('Only an ordered shipment can be marked arrived.');
 const c=calculate(s);
 if(s.taxMode==='model')s.wines.forEach((w,i)=>{w.excise=c.lines[i].excise;w.local=c.lines[i].local;w.funds=c.lines[i].funds;w.assessedQty=w.qty;});
 s.importVatMode='sku-7';s.taxMode='assessed';s.stage='arrived';s.arrivalDate=date;s.actualConfirmed=false;
 s.expenses.forEach(e=>e.status='estimate');
}
export function costReference(data,p){
 const candidates=[];
 for(const s of data.shipments)for(const v of s.snapshots){
  const rows=v.data.wines.map((w,i)=>({w,i})).filter(({w})=>(w.productId||w.id)===p.id);
  if(!rows.length)continue;const c=calculate(v.data),qty=rows.reduce((a,{w})=>a+w.qty,0),total=rows.reduce((a,{i})=>a+c.lines[i].cost,0);
  if(v.kind==='Actual (complete)'||v.kind==='Forecast')candidates.push({cost:total/qty,basis:v.kind==='Actual (complete)'?'Actual':'Forecast',date:v.kind==='Actual (complete)'?(v.data.arrivalDate||v.created):v.created,detail:`${s.name} · ${v.name}`,shipmentId:s.id,versionId:v.id});
 }
 candidates.sort((a,b)=>(a.basis==='Actual'?0:1)-(b.basis==='Actual'?0:1)||new Date(b.date)-new Date(a.date));
 return candidates[0]||(Number.isFinite(p.landedReference)?{cost:p.landedReference,basis:'Workbook · unverified',detail:p.sourceNote}:null);
}
export function quickCost(q){
 const source=q.sourceCost*(1-q.discount/100)*q.fx;
 const excise=excisePerUnit(q,q);
 const local=excise*q.localRate/100,funds=excise*.075;
 const shared=(q.freight+q.clearance+q.other)/q.palletQty;
 const cost=source+excise+local+funds+shared+q.duty;
 const vatBase=source+excise+local,vat=round(vatBase*.07);
 return {source,excise,local,funds,shared,duty:q.duty,cost,vatBase,vat,cash:cost+vat};
}

// A fresh projection never changes the saved shipment used as its context.
export function projectedCost(data,p){
 const matches=s=>s.wines.some(w=>(w.productId||w.id)===p.id);
 const draft=data.shipments.find(s=>(s.stage||'proposed')==='proposed'&&s.taxMode==='model'&&matches(s));
 const ref=costReference(data,p);
 const historic=ref?.shipmentId?data.shipments.find(s=>s.id===ref.shipmentId)?.snapshots.find(v=>v.id===ref.versionId)?.data:null;
 const context=draft||historic;if(!context)return null;
 const s=structuredClone(context);s.taxMode='model';s.importVatMode='sku-7';
 const indices=[];s.wines.forEach((w,i)=>{if((w.productId||w.id)===p.id){w.registeredPrice=p.registeredPrice;indices.push(i);}});
 const c=calculate(s),qty=indices.reduce((n,i)=>n+s.wines[i].qty,0);
 const cost=indices.reduce((n,i)=>n+c.lines[i].cost,0)/qty;
 return {cost,basis:'Projected',detail:`Current Registered Price · ${context.name} assumptions`,excise:indices.reduce((n,i)=>n+c.lines[i].excise,0)/qty};
}

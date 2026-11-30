import {calculate,exciseComponents} from './engine.mjs';
import {validPrice,profitability,recommendedSalesPrice} from './prices.mjs';

const matches=(w,id)=>(w.productId||w.id)===id;
// Contexts are references for selection only. Every calculation works on a copy.
export function plannerContexts(data,id){
 const drafts=[],saved=[],other=[];
 for(const s of data.shipments){
  if(s.wines.some(w=>matches(w,id))){
   const entry={id:s.id,label:`${s.name} · ${s.stage||'proposed'} shipment`,data:s};
   ((s.stage||'proposed')==='proposed'&&s.taxMode==='model'?drafts:other).push(entry);
  }
  for(const v of s.snapshots||[])if(v.data.wines.some(w=>matches(w,id)))saved.push({id:`${s.id}/${v.id}`,label:`${s.name} · ${v.name} · ${v.kind}`,data:v.data,kind:v.kind,date:v.created});
 }
 saved.sort((a,b)=>(a.kind==='Actual (complete)'?0:1)-(b.kind==='Actual (complete)'?0:1)||new Date(b.date)-new Date(a.date));
 return [...drafts,...saved,...other];
}

export function plannerCost(context,productId,price){
 const errors=[];
 if(!context)return {errors:['No shipment costing context is available. Add this wine to a shipment with supplier FX, quantities, tax rules and charges before projecting landed cost.']};
 const s=structuredClone(context.data),rows=s.wines.filter(w=>matches(w,productId));
 if(!rows.length)return {errors:['The wine is no longer present in this costing context.']};
 if(!validPrice(price))errors.push('Registered Price is missing or invalid. Enter a temporary price to model this wine.');
 if(!Number.isFinite(s.fx)||s.fx<=0)errors.push('Supplier exchange rate is missing or invalid.');
 if(!s.currency)errors.push('Supplier currency is missing.');
 if(!['valueRate','alcoholRate','localRate'].every(k=>validPrice(s.rules?.[k])))errors.push('Shipment tax rates are missing or invalid.');
 for(const w of s.wines){
  if(!['casePrice','discount','abv','duty'].every(k=>validPrice(w[k]))||!Number.isFinite(w.ml)||w.ml<=0||!Number.isInteger(w.qty)||w.qty<=0||!Number.isInteger(w.caseSize)||w.caseSize<=0||w.discount>100||w.abv>100)errors.push(`${w.name}: complete purchase cost, discount, ABV, bottle size, quantity, case size and duty.`);
 }
 if(!Array.isArray(s.expenses)||!s.expenses.length)errors.push('No shipment charges are recorded. Complete the shipment charges, including explicit zero amounts where applicable, before projecting landed cost.');
 else for(const e of s.expenses)if(!validPrice(e.amount)||!validPrice(e.vat))errors.push(`${e.name}: complete charge amount and recoverable VAT.`);
 if(errors.length)return {errors:[...new Set(errors)]};
 s.taxMode='model';s.importVatMode='sku-7';
 rows.forEach(w=>w.registeredPrice=price);
 const result=calculate(s);
 // Other wines' tax prices do not participate in goods or shared-charge allocation.
 // Keep those rows (and their unknown taxes) intact, but do not let their missing
 // Registered Prices suppress this wine's complete line results. Never use the
 // incomplete shipment totals, and retain every other engine validation error.
 const relevantErrors=result.errors.filter(e=>!e.endsWith(': Registered Price needs review before costing or confirming this order.'));
 if(relevantErrors.length)return {errors:relevantErrors};
 const lines=result.lines.filter(l=>rows.some(w=>w.id===l.id)),qty=rows.reduce((n,w)=>n+w.qty,0);
 const unit=k=>lines.reduce((n,l)=>n+l[k],0)/qty;
 const components=rows.map(w=>({qty:w.qty,...exciseComponents(w,s.rules)}));
 const cost=unit('cost');
 if(!Number.isFinite(cost))return {errors:['The shipment contains incomplete costing inputs.']};
 return {errors:[],cost,quantity:qty,tax:unit('tax'),goods:unit('goods'),excise:unit('excise'),local:unit('local'),funds:unit('funds'),shared:unit('shared'),importVat:unit('importVat'),
  duty:rows.reduce((n,w)=>n+w.duty,0)/qty,
  value:components.reduce((n,c)=>n+c.value*c.qty,0)/qty,alcohol:components.reduce((n,c)=>n+c.alcohol*c.qty,0)/qty,
  estimated:result.estimated,expenses:result.allocations.map(e=>({name:e.name,value:e.values.reduce((n,v,i)=>n+(matches(s.wines[i],productId)?v:0),0)/qty}))};
}

export function setPlannerPrice(state,key,value){
 state[key]=validPrice(value)?value:null;
 if(key==='registeredPrice'&&validPrice(state.registeredPrice)&&validPrice(state.salesPrice))state.salesPrice=Math.min(state.salesPrice,state.registeredPrice);
 if(key==='salesPrice')state.salesPrice=validPrice(state.registeredPrice)&&validPrice(value)?Math.min(value,state.registeredPrice):null;
}
export function resetPlannerRecommendation(state,cost){
 const recommended=recommendedSalesPrice(cost);
 if(recommended===null||!validPrice(state.registeredPrice))return false;
 state.salesPrice=Math.min(recommended,state.registeredPrice);return true;
}
export function createPlannerState(product,context,{recommend=true}={}){
 const state={productId:product.id,contextId:context?.id||'',registeredPrice:validPrice(product.registeredPrice)?product.registeredPrice:validPrice(product.sellingPrice)?product.sellingPrice:null,salesPrice:validPrice(product.sellingPrice)?product.sellingPrice:null,quantity:null};
 // A new manual record with no commercial price gets one initial recommendation.
 if(recommend&&(state.salesPrice===null||(state.salesPrice===0&&product.sourceNote==='Manually created library record.')))resetPlannerRecommendation(state,plannerCost(context,product.id,state.registeredPrice).cost);
 if(validPrice(state.registeredPrice)&&validPrice(state.salesPrice))state.salesPrice=Math.min(state.salesPrice,state.registeredPrice);
 return state;
}
export function plannerAnalysis(product,context,state){
 const current=plannerCost(context,product.id,product.registeredPrice),proposed=plannerCost(context,product.id,state.registeredPrice);
 return {current,proposed,currentProfit:profitability(product.sellingPrice,current.cost),proposedProfit:profitability(state.salesPrice,proposed.cost),recommended:recommendedSalesPrice(proposed.cost)};
}

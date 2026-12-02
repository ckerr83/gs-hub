import {plannerContexts,createPlannerState,plannerAnalysis,setPlannerPrice,resetPlannerRecommendation} from '../calculations/excise-planner-model.mjs';
import {validPrice} from '../calculations/prices.mjs';
import {formatPercentage} from '../../../lib/percentage.mjs';

export function createExcisePlanner({root,getData,esc,baht,money,bottleGraphic,heading,render}){
 let state=null,search='',rangeMax=100;
 let priceEdit=null;
 const $=s=>root.querySelector(s),fmt=v=>Number.isFinite(v)?baht(v):'—',pct=v=>Number.isFinite(v)?`${money(v)}%`:'—';
 const inputPercentage=value=>formatPercentage(value,root.ownerDocument.documentElement.lang||'en');
 const product=()=>getData().catalog.find(p=>p.id===state?.productId);
 const contexts=()=>plannerContexts(getData(),state?.productId);
 const context=()=>contexts().find(c=>c.id===state?.contextId);
 const analysis=()=>plannerAnalysis(product(),context(),state);
 const detail=(label,value)=>`<div class="detail"><span>${label}</span><strong>${value}</strong></div>`;
 const delta=(old,next)=>Number.isFinite(old)&&Number.isFinite(next)?next-old:null;
 const diff=(v,percent=false)=>v===null?'No saved baseline':`${v>0?'+':''}${percent?money(v)+' pp':baht(v)}`;
 const color=(v,direction)=>v===null||Math.abs(v)<0.000001?'':v*direction>0?'planner-positive':'planner-negative';
 const options=()=>getData().catalog.filter(p=>`${p.name} ${p.producer} ${p.vintage} ${p.sku}`.toLowerCase().includes(search.toLowerCase())||p.id===state?.productId).map(p=>`<option value="${esc(p.id)}" ${p.id===state?.productId?'selected':''}>${esc(p.name)} · ${esc(p.producer)} · ${esc(p.vintage)||'Vintage not set'}${p.sku?` · ${esc(p.sku)}`:''}</option>`).join('');
 function registeredMax(){if(validPrice(state?.registeredPrice)&&state.registeredPrice>rangeMax)rangeMax=Math.ceil(state.registeredPrice*1.5/100)*100;return rangeMax;}
 function priceControl(key,label,tone){
  const value=state[key],disabled=key==='salesPrice'&&!validPrice(state.registeredPrice);
  return `<div class="planner-price ${tone}"><div class="planner-price-head"><label for="planner-${key}">${label}</label><strong id="planner-display-${key}">${fmt(value)}</strong><input aria-label="Exact ${label} · THB" id="planner-${key}" data-planner-price="${key}" type="number" min="0" step="any" value="${value??''}" ${disabled?'disabled':''}></div><div class="planner-scale"><span>฿0</span><input class="planner-range" id="planner-range-${key}" data-planner-price="${key}" type="range" min="0" max="${key==='salesPrice'?state.registeredPrice??0:registeredMax()}" step="0.01" value="${value??0}" aria-label="${label} slider" ${disabled?'disabled':''}><span id="planner-bound-${key}"></span></div></div>`;
 }
 function summary(a){
  const {current,proposed,currentProfit,proposedProfit}=a;
  const costChange=delta(current.cost,proposed.cost),taxChange=delta(current.tax,proposed.tax),marginChange=delta(currentProfit.margin,proposedProfit.margin);
  return `<div class="planner-summary" aria-live="polite"><div><span>Landed cost / bottle</span><strong id="planner-landed-cost">${fmt(proposed.cost)}</strong><small class="${color(costChange,-1)}">${diff(costChange)}${costChange===null?'':' vs current'}</small></div><div><span>Import tax / bottle</span><strong id="planner-import-tax">${fmt(proposed.tax)}</strong><small class="${color(taxChange,-1)}">${diff(taxChange)}${taxChange===null?'':' vs current'}</small></div><div><span>Gross margin</span><strong id="planner-margin" class="${proposedProfit.margin<0?'planner-negative':''}">${pct(proposedProfit.margin)}</strong><small>${fmt(proposedProfit.profit)} profit / bottle</small><small class="${color(marginChange,1)}">${diff(marginChange,true)}${marginChange===null?'':' vs current'}</small></div></div>`;
 }
 function notices(a){
  const errors=[...a.proposed.errors];
  if(!validPrice(state.salesPrice))errors.push('Enter a valid Sales Price to calculate margin.');
  const p=product();
  return `${errors.length?`<div class="notice error" role="status">${[...new Set(errors)].map(esc).join('<br>')}</div>`:''}${!validPrice(p.registeredPrice)?`<p class="planner-note">Registered Price is not saved. This temporary scenario starts at the saved Sales Price (${fmt(p.sellingPrice)}); adjust it above. Current-cost comparisons remain unavailable.</p>`:''}${validPrice(p.registeredPrice)&&p.sellingPrice>p.registeredPrice?'<p class="planner-note">Saved Sales Price exceeds Registered Price. The proposed price is capped; saved prices are unchanged.</p>':''}`;
 }
 function recommendation(a){
  const capped=a.recommended!==null&&validPrice(state.registeredPrice)&&a.recommended>state.registeredPrice;
  return `<div class="planner-recommend"><span>50% markup Sales Price: <strong>${fmt(a.recommended)}</strong></span><button type="button" class="button" data-planner-action="recommend" ${a.recommended===null||!validPrice(state.registeredPrice)?'disabled':''}>Reset to 50% Markup</button></div>${capped?`<p class="planner-note">The recommendation exceeds Registered Price; reset caps Sales Price at ${fmt(state.registeredPrice)}.</p>`:''}`;
 }
 function breakdown(a){
  const {proposed,proposedProfit}=a;
  return `<div class="twocol"><div><h3>Excise and Costing · per bottle</h3>${detail('Registered Price',fmt(state.registeredPrice))}${detail('Value-based excise',fmt(proposed.value))}${detail('Alcohol-based excise',fmt(proposed.alcohol))}${detail('Total excise',fmt(proposed.excise))}${detail('Local / Ministry of Interior tax',fmt(proposed.local))}${detail('Funds and levies',fmt(proposed.funds))}${detail('Import duty',fmt(proposed.duty))}${detail('Total import tax · ex VAT',fmt(proposed.tax))}${detail('Net supplier purchase cost',fmt(proposed.goods))}${detail('Allocated shipment charges',fmt(proposed.shared))}${(proposed.expenses||[]).map(e=>detail(esc(e.name),fmt(e.value))).join('')}${detail('Landed cost · ex recoverable VAT',fmt(proposed.cost))}${detail('Recoverable import VAT · excluded',fmt(proposed.importVat))}</div><div><h3>Commercial Pricing</h3>${detail('Proposed Sales Price',fmt(state.salesPrice))}${detail('50% markup recommendation',fmt(a.recommended))}${detail('Gross profit / bottle',fmt(proposedProfit.profit))}${detail('Gross margin',pct(proposedProfit.margin))}${detail('Markup on landed cost',pct(proposedProfit.markup))}<p class="help">Excise uses the existing engine’s SKU rounding. Import tax includes excise, local tax, funds and duty. Recoverable import and service VAT are excluded from landed cost. ${proposed.estimated?`${proposed.estimated} shipment charge(s) are estimates.`:''}</p></div></div>`;
 }
 function comparison(a){
  const p=product(),{current,proposed,currentProfit,proposedProfit}=a;
  const rows=[['Registered Price',p.registeredPrice,state.registeredPrice,0],['Excise Tax / Bottle',current.excise,proposed.excise,-1],['Import Tax / Bottle',current.tax,proposed.tax,-1],['Landed Cost / Bottle',current.cost,proposed.cost,-1],['Sales Price',p.sellingPrice,state.salesPrice,0],['Gross Profit / Bottle',currentProfit.profit,proposedProfit.profit,1],['Gross Margin',currentProfit.margin,proposedProfit.margin,1,true]];
  return `<p class="help">Current uses saved library prices. Both columns use the selected shipment assumptions; these are modelled costs, not historical assessments.</p><div class="tablewrap"><table><thead><tr><th>Metric</th><th class="right">Current</th><th class="right">Proposed</th><th class="right">Difference</th></tr></thead><tbody>${rows.map(([label,old,next,dir,percent])=>{const d=delta(old,next);return `<tr><th scope="row">${label}</th><td class="right">${percent?pct(old):fmt(old)}</td><td class="right">${percent?pct(next):fmt(next)}</td><td class="right ${dir?color(d,dir):''}">${d===null?'—':diff(d,percent)}</td></tr>`;}).join('')}</tbody></table></div>`;
 }
 function costingInputs(){
  const p=product(),c=context();
  return `<label class="field">Shipment costing context<select id="planner-context"><option value="" ${!c?'selected':''}>${contexts().length?'Choose shipment assumptions…':'No shipment context available'}</option>${contexts().map(c=>`<option value="${esc(c.id)}" ${c.id===state.contextId?'selected':''}>${esc(c.label)}</option>`).join('')}</select></label>${c?`<p class="help">FX ${money(c.data.fx,4)} THB / ${esc(c.data.currency)}. Uses the selected shipment’s purchase inputs, tax rules and allocated charges; all saved records remain unchanged.</p><div class="tablewrap"><table><thead><tr><th>Pallet</th><th>Bottles</th><th>Purchase / case</th><th>Bottles / case</th><th>Discount</th><th>ABV</th><th>Size</th></tr></thead><tbody>${c.data.wines.filter(w=>(w.productId||w.id)===p.id).map(w=>`<tr><td>${esc(w.pallet)}</td><td>${w.qty}</td><td>${esc(c.data.currency)} ${money(w.casePrice)}</td><td>${w.caseSize}</td><td>${inputPercentage(w.discount)}</td><td>${inputPercentage(w.abv)}</td><td>${w.ml??'—'} ml</td></tr>`).join('')}</tbody></table></div>`:'<p class="help">No linked shipment assumptions are available. No workbook cost or invented charges are substituted.</p>'}`;
 }
 function impact(a=analysis()){
  if(!state.quantity)return '<p class="help">Enter a bottle quantity to scale the per-bottle differences.</p>';
  const q=state.quantity,change=(old,next)=>Number.isFinite(old)&&Number.isFinite(next)?(next-old)*q:null;
  const tax=change(a.current.excise,a.proposed.excise),cost=change(a.current.cost,a.proposed.cost),profit=change(a.currentProfit.profit,a.proposedProfit.profit);
  return `<p class="help">${money(q,0)} bottles · linear estimate using existing allocations; this does not resize the shipment.</p>${detail(tax!==null&&tax<0?'Total excise saving':'Total excise increase',fmt(tax===null?null:Math.abs(tax)))}${detail(cost!==null&&cost<0?'Total landed-cost saving':'Total landed-cost increase',fmt(cost===null?null:Math.abs(cost)))}${detail('Total gross profit change',profit===null?'—':`${profit>0?'+':''}${fmt(profit)}`)}`;
 }
 function syncControls(){
  if(!state)return;
  for(const key of ['registeredPrice','salesPrice']){
   const input=$(`#planner-${key}`),range=$(`#planner-range-${key}`),value=state[key],max=key==='salesPrice'?state.registeredPrice??0:registeredMax();
   if(!input)return;
   if(priceEdit?.control!==input)input.value=value??'';
   input.setAttribute('aria-invalid',String(!validPrice(value)));
   range.max=max;
   if(priceEdit?.control!==range)range.value=value??0;
   const disabled=key==='salesPrice'&&!validPrice(state.registeredPrice);input.disabled=disabled;range.disabled=disabled;
   if(key==='salesPrice')input.max=state.registeredPrice??0;
   $(`#planner-display-${key}`).textContent=fmt(value);$(`#planner-bound-${key}`).textContent=fmt(max);
  }
 }
 function refresh(){
  syncControls();const a=analysis();
  $('#planner-results').innerHTML=summary(a);$('#planner-notices').innerHTML=notices(a);$('#planner-recommendation').innerHTML=recommendation(a);$('#planner-breakdown').innerHTML=breakdown(a);$('#planner-comparison').innerHTML=comparison(a);$('#planner-impact').innerHTML=impact(a);
 }
 function html(){
  priceEdit=null;
  const p=product();if(state&&!p)state=null;
  const a=p?analysis():null;
  return `<div class="excise-planner">${heading('COSTING & PURCHASING','Excise Price Optimiser','','<span class="pill rose">Analysis only · unsaved</span>')}<section class="card planner-workspace"><div class="planner-selector"><label class="field">Search Wine Database<input id="planner-search" type="search" value="${esc(search)}" placeholder="Wine, producer or SKU…"></label><label class="field">Select wine<select id="planner-wine"><option value="">Choose a wine…</option>${options()}</select></label></div>${p?`<div class="planner-wine">${bottleGraphic(p)}<div><strong>${esc(p.name)}</strong><small>${esc(p.producer)} · ${esc(p.vintage)||'Vintage not set'} · ${p.ml??'—'} ml · ${inputPercentage(p.abv)} · Purchase: ${Number.isFinite(p.sourceCost)?`${esc(p.currency)} ${money(p.sourceCost)}`:'Missing'}</small></div></div><div class="planner-controls">${priceControl('registeredPrice','Registered Price','planner-registered')}${priceControl('salesPrice','Sales Price','planner-sales')}</div><div id="planner-results">${summary(a)}</div><p class="planner-basis">THB per bottle · prices and costs exclude VAT · import tax includes excise, levies and duty.</p><div id="planner-recommendation">${recommendation(a)}</div><div id="planner-notices">${notices(a)}</div><div class="planner-toolbar"><span>${context()?`Cost basis: ${esc(context().label)}`:'No shipment cost basis'}</span><button type="button" class="button" data-planner-action="reset">Reset to Current Prices</button></div>`:'<div class="empty"><h2>Start with a wine</h2><p>Select a wine to explore prices, tax and margin.</p></div>'}</section>${p?`<details class="planner-more" id="planner-costing-details"><summary>Costing inputs &amp; shipment context</summary>${costingInputs()}</details><details class="planner-more" id="planner-breakdown-details"><summary>Tax &amp; profitability breakdown</summary><div id="planner-breakdown">${breakdown(a)}</div></details><details class="planner-more" id="planner-comparison-details"><summary>Compare with current prices</summary><div id="planner-comparison">${comparison(a)}</div></details><details class="planner-more" id="planner-shipment-details"><summary>Shipment impact</summary><label class="field planner-quantity">Shipment Quantity · bottles (optional)<input id="planner-quantity" type="number" min="1" step="1" value="${state.quantity??''}"></label><div id="planner-impact">${impact(a)}</div></details>`:''}</div>`;
 }
 function handleInput(el){
  if(el.id==='planner-search'){search=el.value;$('#planner-wine').innerHTML='<option value="">Choose a wine…</option>'+options();return true;}
  if(el.dataset.plannerPrice){
   if(priceEdit?.control!==el)priceEdit={control:el,salesPrice:state.salesPrice};
   const key=el.dataset.plannerPrice,value=el.value===''?null:Number(el.value);
   // Each preview starts with the sales price from before this edit, so a
   // partial number or slider position cannot carry its cap into the next preview.
   if(key==='registeredPrice')state.salesPrice=priceEdit.salesPrice;
   setPlannerPrice(state,key,value);
   refresh();return true;
  }
  if(el.id==='planner-quantity'){
   const n=Number(el.value);state.quantity=Number.isSafeInteger(n)&&n>0?n:null;
   el.setCustomValidity(el.value&&!state.quantity?'Enter a whole number of bottles greater than zero.':'');
   $('#planner-impact').innerHTML=el.value&&!state.quantity?'<p class="notice error">Enter a whole number of bottles greater than zero.</p>':impact();return true;
  }
  return false;
 }
 function handleChange(el){
  if(priceEdit?.control===el){priceEdit=null;syncControls();return true;}
  if(el.id==='planner-wine'){const p=getData().catalog.find(p=>p.id===el.value);state=p?createPlannerState(p,plannerContexts(getData(),p.id)[0]):null;rangeMax=Math.max(100,Math.ceil(Math.max(p?.registeredPrice||0,p?.sellingPrice||0)*1.5/100)*100);render();return true;}
  if(el.id==='planner-context'){state.contextId=el.value;render();return true;}
  return false;
 }
 function handleClick(b){
  if(!b.dataset.plannerAction)return false;
  if(b.dataset.plannerAction==='reset'){state=createPlannerState(product(),context(),{recommend:false});render();}
  if(b.dataset.plannerAction==='recommend'){resetPlannerRecommendation(state,analysis().proposed.cost);refresh();}
  return true;
 }
 return {html,handleInput,handleChange,handleClick,syncControls};
}


const STATE_KEY='squishfolio_state';
const LEGACY_STATE_KEY='squishcheck_state';
const DEFAULT_STATE={owned:[],wanted:[],trading:[],settings:{showMoney:false,aiScanEnabled:false},snapLearning:[],snapHistory:[],localCustomItems:[],itemPhotos:{},photoCandidates:[],ownedMeta:{},ratingHistory:[],photoSignatures:[],aiEmbeddings:{},appVersion:'squishfolio-v14'};
function loadState(){
  let raw=null;
  try{raw=localStorage.getItem(STATE_KEY)||localStorage.getItem(LEGACY_STATE_KEY);}catch(e){}
  if(!raw)return structuredClone(DEFAULT_STATE);
  try{const parsed=JSON.parse(raw);return {...structuredClone(DEFAULT_STATE),...parsed,settings:{...DEFAULT_STATE.settings,...(parsed.settings||{})},appVersion:'squishfolio-v14'};}
  catch(e){return structuredClone(DEFAULT_STATE);}
}
const state=loadState();
['owned','wanted','trading','snapLearning','snapHistory','localCustomItems','photoCandidates','ratingHistory','photoSignatures'].forEach(k=>{if(!Array.isArray(state[k]))state[k]=[];});
['itemPhotos','ownedMeta','aiEmbeddings'].forEach(k=>{if(!state[k]||typeof state[k]!=='object'||Array.isArray(state[k]))state[k]={};});
state.settings={...DEFAULT_STATE.settings,...(state.settings||{})};
const trade = {you:[], them:[]};
let brandFilter='All', categoryFilter='All', sortMode='score', collectionTab='owned';

function esc(s){return String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'})[m]);}
function toastMsg(msg){const t=document.getElementById('toast');t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),1500);}
let lastStorageError='';
function approximateStateKB(){try{return Math.round(new Blob([JSON.stringify(state)]).size/1024);}catch(e){return 0;}}
function pruneLearnedStorage(){
  state.photoSignatures=(state.photoSignatures||[]).slice(0,100);
  state.snapHistory=(state.snapHistory||[]).slice(0,20);
  for(const id of Object.keys(state.aiEmbeddings||{}))state.aiEmbeddings[id]=(state.aiEmbeddings[id]||[]).slice(0,1);
}
function saveState(){
  state.appVersion='squishfolio-v14';
  try{localStorage.setItem(STATE_KEY,JSON.stringify(state));lastStorageError='';updateStorageStatus();return true;}
  catch(e){
    try{pruneLearnedStorage();localStorage.setItem(STATE_KEY,JSON.stringify(state));lastStorageError='Storage was nearly full, so old learned scan references were trimmed.';updateStorageStatus();return true;}
    catch(e2){lastStorageError='Device storage is full. Export a backup, then remove old photo-only items or browser data.';updateStorageStatus();try{toastMsg('Storage full — export a backup');}catch(_){}return false;}
  }
}
function updateStorageStatus(){
  const kb=approximateStateKB(),pct=Math.min(100,Math.round(kb/5000*100));
  const fill=document.getElementById('storageFill'),text=document.getElementById('storageText'),status=document.getElementById('storageStatus'),warn=document.getElementById('storageWarning');
  if(fill)fill.style.width=pct+'%';if(text)text.textContent=`About ${kb} KB used locally`;if(status)status.textContent=pct>=85?'HIGH':pct>=60?'WATCH':'OK';if(warn){warn.style.display=lastStorageError?'block':'none';warn.textContent=lastStorageError;}
}
function copyDiagnostics(){
  const r=calculateBackpackRating(),info={version:'v14',catalog:CATALOG.length,owned:state.owned.length,wanted:state.wanted.length,trading:state.trading.length,customItems:state.localCustomItems.length,candidates:state.photoCandidates.length,photoRefs:state.photoSignatures.length,mlRefs:Object.values(state.aiEmbeddings||{}).reduce((s,a)=>s+(a?.length||0),0),rating:r.rating,eligible:r.eligible.length,storageKB:approximateStateKB(),lastStorageError};
  const txt='Squishfolio diagnostics\\n'+JSON.stringify(info,null,2);if(navigator.clipboard?.writeText)navigator.clipboard.writeText(txt).then(()=>toastMsg('Diagnostics copied')).catch(()=>prompt('Copy diagnostics',txt));else prompt('Copy diagnostics',txt);
}
function showView(id){
  document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  document.querySelectorAll('.nav button').forEach(b=>b.classList.toggle('active',b.dataset.view===id));
  if(id==='explore')renderCatalog();
  if(id==='collection')renderCollection();
  if(id==='finder')populateFinder();
  if(id==='grownup'){syncMoneySwitch();updateStorageStatus();renderAIStats();setMLStatus(state.settings.aiScanEnabled?'off':'off',state.settings.aiScanEnabled?'ML enabled · model loads when Snap is used':'ML image model off · SmartScan fallback active');renderPhotoCandidates();renderAIStats();setMLStatus(state.settings.aiScanEnabled?(mlEmbedder?'ready':mlRuntimeStatus==='loading'?'loading':'off'):'off');}
  const q=document.getElementById('quickStartCard');if(q)q.style.display=state.owned.length?'none':'block';
  window.scrollTo({top:0,behavior:'smooth'});
}
document.querySelectorAll('.nav button').forEach(b=>b.onclick=()=>showView(b.dataset.view));
const snapDropEl=document.getElementById('snapDrop');if(snapDropEl)snapDropEl.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();document.getElementById('photoInput').click();}});

function money(v){return v==null?'—':'$'+Number(v).toFixed(2)+' USD';}
function isBundle(x){return /\b(lot|pack|case|bundle|display|set of|[23456812]x)\b/i.test(x.name||'');}
function fullCatalog(){return [...CATALOG,...state.localCustomItems];}
function photoFor(id){return state.itemPhotos[id]||'';}
function itemVisual(x){const p=photoFor(x.id);return p?`<img class="itemPhoto" src="${p}" alt="">`:artHTML(x,true);}
function marketHTML(x){
  if(!state.settings.showMoney) return '<div class="infoCard"><h3>💵 Market snapshot</h3><p>🔒 Hidden in Kid Mode. A grown-up can reveal cash values in the Grown-up Zone.</p></div>';
  return `<div class="infoCard"><h3>💵 Market snapshot</h3><p><b>Retail:</b> ${money(x.retail)}<br><b>Observed resale:</b> ${money(x.resale)}</p>${isBundle(x)?'<div class="bundleTag">Bundle / lot value</div>':''}</div>`;
}
function rarityClass(r){return ['Rare','Chase','Grail'].includes(r)?'rare':r==='Limited'?'limited':r==='Uncommon'?'uncommon':'';}
function artClass(x){
  const t=(x.category+' '+x.name+' '+x.brand).toLowerCase();
  if(t.includes('dumpling')||t.includes('bun'))return 'dumpling';
  if(t.includes('cube')||t.includes('needoh'))return 'cube';
  if(t.includes('paw')||t.includes('taba'))return 'paw';
  if(t.includes('butter')||t.includes('food')||t.includes('cheese'))return 'butter';
  return 'star';
}
function artHTML(x,small=false){return `<div class="toy ${artClass(x)} ${small?'miniToy':''} artShape"></div>`;}


function markOwnedDate(id,source='manual'){
  if(!state.ownedMeta[id]) state.ownedMeta[id]={addedAt:new Date().toISOString(),source};
}
function daysSinceAdded(id){
  const at=state.ownedMeta[id]?.addedAt;
  if(!at)return null;
  const ms=Date.now()-new Date(at).getTime();
  return Number.isFinite(ms)?Math.max(0,ms/86400000):null;
}
function recencyFactor(id){
  const d=daysSinceAdded(id);
  if(d==null)return 1.00;
  if(d<=30)return 1.06;
  if(d<=90)return 1.04;
  if(d<=180)return 1.02;
  if(d<=365)return 1.00;
  return .97;
}
function confidenceFactor(c){
  return ({A:1.00,B:.98,C:.95,D:.90})[c]||.92;
}
function backpackClass(r){
  if(r>=90)return {name:'Legendary Bag',emoji:'🌟'};
  if(r>=82)return {name:'Epic Bag',emoji:'✨'};
  if(r>=74)return {name:'Loaded Bag',emoji:'🔥'};
  if(r>=66)return {name:'Strong Bag',emoji:'💪'};
  if(r>=56)return {name:'Rising Bag',emoji:'🚀'};
  return {name:'Fresh Bag',emoji:'🌱'};
}
function calculateBackpackRating(){
  const owned=state.owned.map(id=>fullCatalog().find(x=>x.id===id)).filter(Boolean);
  const eligible=owned.filter(x=>Number(x.trade_score||0)>0 && !isBundle(x) && x.source_label!=='Photo-only backpack item');
  const graded=eligible.map(x=>{
    const rf=recencyFactor(x.id),cf=confidenceFactor(x.confidence);
    const adjusted=Math.min(100,Number(x.trade_score||0)*rf*cf);
    return {x,base:Number(x.trade_score||0),rf,cf,adjusted,days:daysSinceAdded(x.id)};
  }).sort((a,b)=>b.adjusted-a.adjusted||b.base-a.base);
  const best=graded.slice(0,10);
  const rating=best.length?Math.round((best.reduce((s,g)=>s+g.adjusted,0)/best.length)*10)/10:null;
  const neutral=best.length?Math.round((best.reduce((s,g)=>s+g.base*g.cf,0)/best.length)*10)/10:null;
  const recencyEffect=(rating!=null&&neutral!=null)?Math.round((rating-neutral)*10)/10:0;
  return {owned,eligible,graded,best,rating,neutral,recencyEffect,provisional:best.length<10};
}
function formatRecency(g){
  if(g.days==null)return 'date unknown · neutral';
  if(g.days<=30)return 'recent +6%';
  if(g.days<=90)return 'recent +4%';
  if(g.days<=180)return 'recent +2%';
  if(g.days<=365)return 'neutral';
  return 'older -3%';
}

function recordRatingSnapshot(reason='update'){
  const r=calculateBackpackRating();
  if(r.rating==null)return;
  const last=state.ratingHistory[state.ratingHistory.length-1];
  const current={rating:r.rating,at:new Date().toISOString(),reason,eligible:r.eligible.length};
  if(!last || Math.abs(Number(last.rating)-r.rating)>=0.1 || last.eligible!==current.eligible){
    state.ratingHistory.push(current);
    state.ratingHistory=state.ratingHistory.slice(-40);
    saveState();
  }
}
function ratingTrend(){
  const h=state.ratingHistory||[];
  if(h.length<2)return {change:null,text:'Build history by adding identified squishies.'};
  const now=Number(h[h.length-1].rating),prev=Number(h[h.length-2].rating);
  const change=Math.round((now-prev)*10)/10;
  return {
    change,
    text:change>0?`▲ ${change.toFixed(1)} since your last backpack change`
      :change<0?`▼ ${Math.abs(change).toFixed(1)} since your last backpack change`
      :'No change since your last backpack update'
  };
}

function renderBackpackRating(){
  const r=calculateBackpackRating();
  const cls=r.rating==null?{name:'Add squishies',emoji:'🎒'}:backpackClass(r.rating);
  const scoreText=r.rating==null?'—':r.rating.toFixed(1);
  const status=r.provisional?'PROVISIONAL':'ESTABLISHED';

  const set=(id,val)=>{const el=document.getElementById(id);if(el)el.textContent=val;};
  set('homeBagRating',scoreText);
  set('homeBagClass',cls.emoji+' '+cls.name);
  set('homeBagCount',r.best.length+'/10');
  set('homeBagEligible',r.eligible.length);
  set('homeBagStatus',status);
  const hp=document.getElementById('homeBagProgress');if(hp)hp.style.width=(r.rating||0)+'%';
  const ht=document.getElementById('homeBagText');
  if(ht){
    if(r.rating==null)ht.textContent='Snap or add identified squishies to start your Backpack Rating.';
    else {
      const form=r.recencyEffect>0?` Recent adds are boosting it by ${r.recencyEffect.toFixed(1)} points.`:r.recencyEffect<0?` Older inventory is trimming ${Math.abs(r.recencyEffect).toFixed(1)} points.`:' Recency is neutral right now.';
      ht.textContent=`${cls.name}. Your best ${r.best.length} eligible item${r.best.length===1?'':'s'} are scoring.${form}`;
    }
  }

  set('bagRating',scoreText);
  set('bagClass',cls.emoji+' '+cls.name);
  set('bagRatingStatus',status);
  const explain=document.getElementById('bagRatingExplain');
  if(explain){
    explain.textContent=r.rating==null
      ? 'Add identified squishies to start.'
      : `Best ${r.best.length} of ${r.eligible.length} eligible. Recency effect: ${r.recencyEffect>=0?'+':''}${r.recencyEffect.toFixed(1)}.`;
  }

  const list=document.getElementById('topTenList');
  if(list){
    list.innerHTML=r.best.length?r.best.map((g,i)=>`
      <div class="topTenRow">
        <div class="topTenRank">${i+1}</div>
        <div>
          <b>${esc(g.x.name)}</b>
          <div class="topTenMeta">${esc(g.x.brand)} · ${esc(g.x.rarity)} · Confidence ${g.x.confidence} · ${formatRecency(g)}</div>
        </div>
        <div class="topTenScore"><b>${g.adjusted.toFixed(1)}</b><span>base ${g.base}</span></div>
      </div>`).join(''):'<div class="empty">Add identified squishies to build your rating.</div>';
  }
  const excluded=document.getElementById('ratingExcludedNote');
  if(excluded){
    const excludedCount=r.owned.length-r.eligible.length;
    excluded.textContent=`${excludedCount} backpack item${excludedCount===1?' is':'s are'} currently excluded from rating (photo-only, unidentified or bundle).`;
  }
  const tr=ratingTrend();
  ['homeBagTrend','bagRatingTrend'].forEach(id=>{
    const el=document.getElementById(id);if(!el)return;
    el.textContent=tr.text;
    el.className='trendLine '+(tr.change==null||tr.change===0?'trendFlat':tr.change>0?'trendUp':'trendDown');
  });
}

function toggleState(bucket,id){
  const a=state[bucket],i=a.indexOf(id);
  if(i>=0){a.splice(i,1);}
  else {a.push(id);if(bucket==='owned')markOwnedDate(id,'manual');}
  saveState();renderCatalog();renderCollection();updateCounts();renderBackpackRating();recordRatingSnapshot(bucket==='owned'?'manual collection change':'list change');toastMsg(i>=0?'Removed':'Saved!');
}
function updateCounts(){
  document.getElementById('ownedCount').textContent=state.owned.length;
  document.getElementById('wantedCount').textContent=state.wanted.length;
  document.getElementById('tradeCount').textContent=state.trading.length;
  const ho=document.getElementById('homeOwnedCount'),hw=document.getElementById('homeWantedCount'),hc=document.getElementById('homeCatalogCount');if(ho)ho.textContent=state.owned.length;if(hw)hw.textContent=state.wanted.length;if(hc)hc.textContent=CATALOG.length;
}
function card(x){
  const own=state.owned.includes(x.id),want=state.wanted.includes(x.id),tr=state.trading.includes(x.id),unrated=Number(x.trade_score||0)<=0;
  return `<article class="item">
    <div class="itemTop"><div class="itemArt">${itemVisual(x)}</div><div><div class="brand">${esc(x.brand)}</div><h3>${esc(x.name)}</h3><span class="badge ${rarityClass(x.rarity)}">${esc(x.rarity)}</span>${isBundle(x)?'<span class="bundleTag">Bundle</span>':''}${x.source_label==='Photo-only backpack item'?'<span class="photoOnlyTag">photo-only</span>':''}</div></div>
    <div class="scoreRow"><div class="score ${unrated?'unratedScore':''}">${unrated?'—':x.trade_score}</div><div class="scoreMeta"><b>${unrated?'Not rated yet':'Squish Points'}</b><span>Confidence ${x.confidence} · ${esc(x.exclusivity)}</span></div></div>
    <button class="details" onclick="openItem('${x.id}')">${unrated?'View photo / identify later':'Why this score?'} →</button>
    <div class="cardActions"><button class="${own?'on':''}" onclick="toggleState('owned','${x.id}')">💚 Mine</button><button class="${want?'on':''}" onclick="toggleState('wanted','${x.id}')">⭐ Want</button><button class="${tr?'on':''}" onclick="toggleState('trading','${x.id}')">🔁 Trade</button></div>
  </article>`;
}

function renderHot(){
  const arr=[...CATALOG].filter(x=>x.popularity>=75).sort((a,b)=>b.popularity-a.popularity||b.trade_score-a.trade_score).slice(0,12);
  document.getElementById('hotStrip').innerHTML=arr.map(x=>`<button class="hotCard" onclick="openItem('${x.id}')"><div class="hotVisual">${artHTML(x)}</div><b>${esc(x.name)}</b><span>${esc(x.brand)} · ${x.trade_score} pts · ${esc(x.rarity)}</span></button>`).join('');
}
function quickExplore(q){showView('explore');document.getElementById('catalogSearch').value=q;renderCatalog();}

function renderCategoryChips(){
  const cats=['All',...new Set(CATALOG.map(x=>x.category))];
  document.getElementById('categoryChips').innerHTML=cats.map(c=>`<button class="chip ${categoryFilter===c?'on':''}">${esc(c)}</button>`).join('');
  [...document.querySelectorAll('#categoryChips .chip')].forEach((el,i)=>el.onclick=()=>{categoryFilter=cats[i];renderCatalog();});
}
function renderBrandChips(){
  const brands=['All',...new Set(CATALOG.map(x=>x.brand))];
  document.getElementById('brandChips').innerHTML=brands.map(b=>`<button class="chip ${brandFilter===b?'on':''}">${esc(b)}</button>`).join('');
  [...document.querySelectorAll('#brandChips .chip')].forEach((el,i)=>el.onclick=()=>{brandFilter=brands[i];renderCatalog();});
}
function renderCatalog(){
  renderCategoryChips();renderBrandChips();
  const q=(document.getElementById('catalogSearch').value||'').toLowerCase().trim();
  let arr=CATALOG.filter(x=>(brandFilter==='All'||x.brand===brandFilter)&&(categoryFilter==='All'||x.category===categoryFilter)&&(!q||(x.name+' '+x.brand+' '+x.category+' '+x.rarity+' '+x.exclusivity).toLowerCase().includes(q)));
  const cr={A:4,B:3,C:2,D:1};
  if(sortMode==='score')arr.sort((a,b)=>b.trade_score-a.trade_score||a.name.localeCompare(b.name));
  if(sortMode==='confidence')arr.sort((a,b)=>(cr[b.confidence]||0)-(cr[a.confidence]||0)||b.trade_score-a.trade_score);
  if(sortMode==='az')arr.sort((a,b)=>a.name.localeCompare(b.name));
  if(sortMode==='price')arr.sort((a,b)=>(b.resale||0)-(a.resale||0)||b.trade_score-a.trade_score);
  document.getElementById('resultCount').textContent=`${arr.length} shown`;
  document.getElementById('catalogGrid').innerHTML=arr.length?arr.map(card).join(''):`<div class="empty">No match yet. Try fewer words.</div>`;
}
document.getElementById('catalogSearch').addEventListener('input',renderCatalog);
document.getElementById('sortSelect').addEventListener('change',e=>{sortMode=e.target.value;renderCatalog();});
function clearExplore(){brandFilter='All';categoryFilter='All';document.getElementById('catalogSearch').value='';renderCatalog();}

function updateCollectionInsights(){
  const arr=state.owned.map(id=>fullCatalog().find(x=>x.id===id)).filter(Boolean),rated=arr.filter(x=>Number(x.trade_score||0)>0&&!isBundle(x));
  const avg=rated.length?Math.round(rated.reduce((s,x)=>s+Number(x.trade_score||0),0)/rated.length):0;
  const rare=rated.filter(x=>['Rare','Chase','Grail','Limited'].includes(x.rarity)).length;
  const valued=rated.filter(x=>x.resale!=null),known=valued.reduce((s,x)=>s+Number(x.resale||0),0),coverage=rated.length?Math.round(valued.length/rated.length*100):0;
  document.getElementById('avgScore').textContent=rated.length?avg:'—';document.getElementById('rareCount').textContent=rare;document.getElementById('knownValue').textContent=state.settings.showMoney?(valued.length?'$'+known.toFixed(0):'—'):'🔒';document.getElementById('valueCoverage').textContent=coverage+'%';
}
function renderCollection(){
  document.querySelectorAll('.collectionTabs button').forEach(b=>b.classList.toggle('on',b.dataset.tab===collectionTab));
  const arr=state[collectionTab].map(id=>fullCatalog().find(x=>x.id===id)).filter(Boolean);
  document.getElementById('collectionGrid').innerHTML=arr.length?arr.map(card).join(''):`<div class="empty">Nothing here yet. Tap Mine, Want or Trade on any squishy.</div>`;
  updateCounts();updateCollectionInsights();renderBackpackRating();
}
document.querySelectorAll('.collectionTabs button').forEach(b=>b.onclick=()=>{collectionTab=b.dataset.tab;renderCollection();});

function populateFinder(){
  const types=[...new Set(CATALOG.map(x=>x.category))].sort();
  const brands=[...new Set(CATALOG.map(x=>x.brand))].sort();
  const ft=document.getElementById('findType'),fb=document.getElementById('findBrand');
  if(ft.options.length===1)types.forEach(v=>ft.add(new Option(v,v)));
  if(fb.options.length===1)brands.forEach(v=>fb.add(new Option(v,v)));
}
function runFinder(){
  const type=document.getElementById('findType').value,brand=document.getElementById('findBrand').value,q=document.getElementById('findWord').value.toLowerCase().trim();
  let arr=CATALOG.filter(x=>(!type||x.category===type)&&(!brand||x.brand===brand)&&(!q||(x.name+' '+x.rarity+' '+x.exclusivity).toLowerCase().includes(q)));
  arr.sort((a,b)=>b.confidence.localeCompare(a.confidence)||b.popularity-a.popularity||b.trade_score-a.trade_score);
  arr=arr.slice(0,8);
  document.getElementById('findResult').innerHTML=arr.length?arr.map(x=>`<div class="tradeItem" style="margin-bottom:7px"><div><b>${esc(x.name)}</b><div class="meta">${esc(x.brand)} · ${esc(x.rarity)} · ${x.trade_score} pts · confidence ${x.confidence}</div></div><button class="chip" onclick="openItem('${x.id}')">See</button></div>`).join(''):`<div class="empty">No close matches. Try removing one choice.</div>`;
}
document.getElementById('findWord').addEventListener('keydown',e=>{if(e.key==='Enter')runFinder();});

function scoreForRarity(r){return ({Standard:30,Uncommon:55,Rare:75,Limited:80,Chase:92,Grail:100,Seasonal:60,Unknown:35})[r]||35;}
function scoreForEx(e){return ({None:30,Featured:45,Seasonal:60,Limited:82,Exclusive:92,Special:72,Licensed:70,Unknown:35})[e]||35;}
function openItem(id){
  const x=fullCatalog().find(i=>i.id===id); if(!x)return;
  const unrated=Number(x.trade_score||0)<=0;
  const vals=unrated?[]:[['Rarity',scoreForRarity(x.rarity)],['Exclusivity',scoreForEx(x.exclusivity)],['Demand',x.popularity],['Scarcity',x.scarcity],['Market',x.market_signal]];
  const scoreBlock=unrated?`<div class="scoreRow" style="margin-top:12px"><div class="score unratedScore" style="width:68px;height:68px;font-size:28px">—</div><div class="scoreMeta"><b style="font-size:18px">Not rated yet</b><span>Identify this squishy before using it in Backpack Rating or SquishCheck.</span></div></div><div class="unratedDetail">📸 This photo is safely in the Backpack, but Squishfolio has not identified the exact item. No Squish Points or cash value are being guessed.</div>`:`<div class="scoreRow" style="margin-top:12px"><div class="score" style="width:68px;height:68px;font-size:28px">${x.trade_score}</div><div class="scoreMeta"><b style="font-size:18px">Squish Points</b><span>Confidence ${x.confidence} · ${esc(x.exclusivity)}</span></div></div><div class="breakdown">${vals.map(v=>`<div class="barRow"><span>${v[0]}</span><div class="bar"><div style="width:${v[1]}%"></div></div><b>${v[1]}</b></div>`).join('')}</div>`;
  const tradeActions=unrated?'':`<div class="sheetActions"><button onclick="addDirect('you','${x.id}')">💙 Add to You Give</button><button onclick="addDirect('them','${x.id}')">💗 Add to You Get</button></div>`;
  const market=unrated?'':marketHTML(x);
  document.getElementById('sheet').innerHTML=`<div class="sheetTop"><div style="display:flex;gap:11px;align-items:center"><div class="itemArt" style="width:70px;height:70px">${photoFor(x.id)?`<img class="itemPhoto" src="${photoFor(x.id)}" alt="">`:artHTML(x)}</div><div><div class="brand">${esc(x.brand)} · ${esc(x.category)}</div><h2 style="margin:2px 0">${esc(x.name)}</h2><span class="badge ${rarityClass(x.rarity)}">${esc(x.rarity)}</span>${isBundle(x)?'<span class="bundleTag">Bundle</span>':''}</div></div><button class="close" onclick="closeModal()">×</button></div>${scoreBlock}${tradeActions}${market}${x.notes?`<div class="infoCard"><h3>📝 Note</h3><p>${esc(x.notes)}</p></div>`:''}<div class="infoCard"><h3>🔎 Source status</h3><p>${esc(x.source_label||'No verified source yet')}</p>${x.source_url?`<a class="sourceLink" href="${esc(x.source_url)}" target="_blank" rel="noopener">Open source ↗</a>`:''}</div><div class="small">Guide only — not a guaranteed sale price or appraisal.</div>`;
  document.getElementById('modal').classList.add('show');
}
function closeModal(){document.getElementById('modal').classList.remove('show');}
function addDirect(side,id){trade[side].push({id,cond:'Great'});closeModal();showView('trade');renderTrade();toastMsg('Added to trade');}

const conds={'New / like new':1,'Great':.95,'Played with':.85,'Worn':.70,'Damaged':.50};
function setupTradeSearch(inputId,resultId,side){
  const input=document.getElementById(inputId),box=document.getElementById(resultId);
  function go(){
    const q=input.value.toLowerCase().trim();
    if(!q){box.style.display='none';return;}
    const hits=fullCatalog().filter(x=>(x.name+' '+x.brand).toLowerCase().includes(q)).sort((a,b)=>(b.popularity||0)-(a.popularity||0)).slice(0,9);
    box.innerHTML=hits.map(x=>`<div class="result" data-id="${x.id}"><b>${esc(x.name)}</b><small>${esc(x.brand)} · ${Number(x.trade_score||0)>0?x.trade_score+' pts':'not rated'} · confidence ${x.confidence}</small></div>`).join('');
    box.style.display=hits.length?'block':'none';
    [...box.querySelectorAll('.result')].forEach(el=>el.onclick=()=>{trade[side].push({id:el.dataset.id,cond:'Great'});input.value='';box.style.display='none';renderTrade();});
  }
  input.addEventListener('input',go);input.addEventListener('focus',go);
}
setupTradeSearch('searchYou','resultsYou','you');setupTradeSearch('searchThem','resultsThem','them');

function renderTradeSide(side){
  const holder=document.getElementById(side==='you'?'itemsYou':'itemsThem');
  holder.innerHTML=trade[side].length?trade[side].map((t,idx)=>{const x=fullCatalog().find(i=>i.id===t.id);if(!x)return '';return `<div class="tradeItem"><div><b>${esc(x.name)}</b><div class="meta">${esc(x.brand)} · ${Number(x.trade_score||0)>0?'base '+x.trade_score+' pts':'not rated'} · confidence ${x.confidence}</div><select onchange="trade['${side}'][${idx}].cond=this.value;renderTrade()">${Object.keys(conds).map(c=>`<option ${t.cond===c?'selected':''}>${c}</option>`).join('')}</select></div><button class="remove" onclick="trade['${side}'].splice(${idx},1);renderTrade()">×</button></div>`;}).join(''):`<div class="empty">Search above to add a squishy.</div>`;
}
function sideTotal(side){return Math.round(trade[side].reduce((s,t)=>{const x=fullCatalog().find(i=>i.id===t.id);return x?s+Number(x.trade_score||0)*conds[t.cond]:s;},0));}
function overallConfidence(){
  const rank={A:4,B:3,C:2,D:1},rev={4:'A',3:'B',2:'C',1:'D'};
  const all=[...trade.you,...trade.them].map(t=>fullCatalog().find(x=>x.id===t.id)).filter(Boolean);
  if(!all.length)return '';return rev[Math.min(...all.map(x=>rank[x.confidence]||1))];
}
function tradeText(a,b,diff,title){
  return `Squishfolio: ${title}. You give ${a} points; you get ${b} points; difference about ${diff.toFixed(0)}%. Guide only — favorites and condition still matter.`;
}
async function shareTrade(){
  const a=sideTotal('you'),b=sideTotal('them'),max=Math.max(a,b),diff=max?Math.abs(a-b)/max*100:0;
  const title=document.querySelector('#verdict h2')?.textContent||'Trade Check';
  const txt=tradeText(a,b,diff,title);
  try{if(navigator.share)await navigator.share({title:'Squishfolio trade',text:txt});else{await navigator.clipboard.writeText(txt);toastMsg('Trade summary copied');}}catch(e){}
}
function clearTrade(){trade.you=[];trade.them=[];renderTrade();toastMsg('Trade cleared');}
function renderTrade(){
  renderTradeSide('you');renderTradeSide('them');
  const a=sideTotal('you'),b=sideTotal('them');document.getElementById('totalYou').textContent=a;document.getElementById('totalThem').textContent=b;
  const v=document.getElementById('verdict'),items=[...trade.you,...trade.them].map(t=>fullCatalog().find(x=>x.id===t.id)).filter(Boolean),hasUnrated=items.some(x=>Number(x.trade_score||0)<=0);
  if(hasUnrated){v.innerHTML='<div class="face">🕵️</div><h2>Identify every squishy first</h2><p>At least one photo-only or unrated item is in this trade. Squishfolio will not guess its value, so a fairness rating would be misleading.</p><button class="clearTradeBtn" onclick="clearTrade()">Clear trade</button>';return;}
  if(!a||!b){v.innerHTML='<div class="face">🫧</div><h2>Add both sides</h2><p>We compare them without calling anyone a winner or loser.</p>';return;}
  const max=Math.max(a,b),diff=Math.abs(a-b)/max*100;let face='🟢',title='Looks fair!',msg='These sides are close in Squish Points.';
  if(diff>10&&diff<=20){face='🟡';title='Pretty close';msg='There is a small value gap. A favorite color or character could matter more.';}
  else if(diff>20&&diff<=35){face='🟠';title='A bit uneven';msg='One side has noticeably more Squish Points. Double-check before trading.';}
  else if(diff>35){face='🔴';title='Big difference';msg='The model sees a large gap. Make sure the squishies and their condition are identified correctly.';}
  const better=a>b?'your give side':'your get side',c=overallConfidence();
  const hasBundle=items.some(x=>isBundle(x)),bundleNote=hasBundle?' ⚠️ A bundle/lot is included — confirm the full bundle is really being traded.':'';
  const sideConcentration=side=>{const vals=trade[side].map(t=>{const x=fullCatalog().find(i=>i.id===t.id);return x?Number(x.trade_score||0)*conds[t.cond]:0;}).filter(Boolean),sum=vals.reduce((s,n)=>s+n,0);return {n:vals.length,max:vals.length?Math.max(...vals):0,share:sum?Math.max(...vals)/sum:0};};
  const cy=sideConcentration('you'),ct=sideConcentration('them'),concentrationNote=((cy.n>=3&&ct.n===1&&ct.share>.9)||(ct.n>=3&&cy.n===1&&cy.share>.9))?' ⚠️ One side is many squishies for one high-value item; point totals may not capture collector preference perfectly.':'';
  if(c==='D'){v.innerHTML=`<div class="face">🟡</div><h2>Not enough data yet</h2><p>At least one item has Confidence D. Squishfolio can show the point totals (${a} vs ${b}), but it will not call this trade fair or unfair until the item data improves.</p><div class="confidenceGate">Low-confidence data should not decide a real trade.${bundleNote}${concentrationNote}</div><button class="shareBtn" onclick="shareTrade()">📤 Share / Copy</button><button class="clearTradeBtn" onclick="clearTrade()">Clear</button>`;return;}
  const confNote=c==='C'?' Data confidence is moderate, so treat this as a rough guide.':'';
  v.innerHTML=`<div class="face">${face}</div><h2>${title}</h2><p>${msg} Difference: <b>${diff.toFixed(0)}%</b>. ${better} scores higher.</p><div class="small">Overall confidence: <b>${c}</b>.${confNote} A trade can still be fair if both people are happy.${bundleNote}${concentrationNote}</div><button class="shareBtn" onclick="shareTrade()">📤 Share / Copy Trade Check</button><button class="clearTradeBtn" onclick="clearTrade()">Clear</button>`;
}


function syncMoneySwitch(){
  const sw=document.getElementById('moneySwitch');if(sw)sw.classList.toggle('on',state.settings.showMoney);
}
function toggleMoney(){state.settings.showMoney=!state.settings.showMoney;saveState();syncMoneySwitch();renderCollection();toastMsg(state.settings.showMoney?'Cash values shown':'Kid Mode: cash hidden');}
function runSafetyCheck(){
  const checks=[...document.querySelectorAll('.safeCheck')],n=checks.filter(c=>c.checked).length,box=document.getElementById('safetyResult');
  if(n===6)box.innerHTML='🟢 <b>All six checks look good.</b> This still does not prove authenticity, but there are no obvious checklist concerns.';
  else if(n>=4)box.innerHTML='🟡 <b>Mostly checked.</b> Ask a grown-up about the missing items before buying or trading.';
  else box.innerHTML='🔴 <b>Stop and ask a grown-up.</b> Too many basic source/condition checks are missing.';
}


function exportSquishfolioData(){
  const payload={schema:'squishfolio-v14',exportedAt:new Date().toISOString(),state};
  const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}),a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download='Squishfolio_Backup.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
const squishfolioImport=document.getElementById('squishfolioImport');
if(squishfolioImport){squishfolioImport.addEventListener('change',async e=>{
  const f=e.target.files&&e.target.files[0];if(!f)return;
  try{
    const parsed=JSON.parse(await f.text()),incoming=parsed.state||parsed;
    if(!incoming||!Array.isArray(incoming.owned)||!Array.isArray(incoming.wanted)||!Array.isArray(incoming.trading))throw new Error('invalid');
    const arrayKeys=['owned','wanted','trading','localCustomItems','photoCandidates','snapLearning','snapHistory','ratingHistory','photoSignatures'];
    const objectKeys=['itemPhotos','ownedMeta','aiEmbeddings'];
    arrayKeys.forEach(k=>{if(Array.isArray(incoming[k]))state[k]=incoming[k];});objectKeys.forEach(k=>{if(incoming[k]&&typeof incoming[k]==='object'&&!Array.isArray(incoming[k]))state[k]=incoming[k];});
    if(incoming.settings&&typeof incoming.settings==='object')state.settings={...DEFAULT_STATE.settings,...incoming.settings};
    saveState();renderBackpackRating();renderCatalog();renderCollection();renderPhotoCandidates();syncMoneySwitch();renderAIStats();updateCounts();updateStorageStatus();toastMsg('Backup imported');
  }catch(err){alert('That file is not a valid Squishfolio backup.');}
  e.target.value='';
});}

function resetLocal(){
  if(confirm('Clear Mine, Want and Trade lists on this device? Photos/candidates/settings will stay.')){state.owned=[];state.wanted=[];state.trading=[];state.ownedMeta={};saveState();renderCollection();updateCounts();renderBackpackRating();toastMsg('Lists cleared');}
}
function eraseAllLocalData(){
  if(!confirm('Erase ALL Squishfolio data from this browser, including photos, candidates, learned scan references and settings?'))return;
  Object.keys(state).forEach(k=>delete state[k]);Object.assign(state,structuredClone(DEFAULT_STATE));try{localStorage.removeItem(STATE_KEY);localStorage.removeItem(LEGACY_STATE_KEY);}catch(e){}saveState();renderCatalog();renderCollection();renderBackpackRating();renderPhotoCandidates();renderAIStats();syncMoneySwitch();updateCounts();updateStorageStatus();toastMsg('All local Squishfolio data erased');
}


let snapDetectedColor='', snapShape='', snapFinish='', snapPhotoLoaded=false; let currentPhotoThumb='', lastTopSnapScore=0; let rejectedSnapIds=new Set(); let currentScan=null,secondScan=null,currentSignature=null,secondSignature=null,showAllMatches=false,lastSnapResults=[]; let mlEmbedder=null,mlInitPromise=null,mlCurrentVec=null,mlSecondVec=null,mlRuntimeStatus='off';

function setupSnapChoices(holderId, setter){
  const holder=document.getElementById(holderId);
  [...holder.querySelectorAll('.snapChoice')].forEach(btn=>{
    btn.onclick=(e)=>{
      e.stopPropagation();
      const isOn=btn.classList.contains('on');
      [...holder.querySelectorAll('.snapChoice')].forEach(b=>b.classList.remove('on'));
      if(!isOn){btn.classList.add('on');setter(btn.dataset.value);} else setter('');
    };
  });
}
setupSnapChoices('shapeButtons',v=>{snapShape=v;});
setupSnapChoices('finishButtons',v=>{snapFinish=v;});


const MEDIAPIPE_MODULE='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/vision_bundle.mjs';
const MEDIAPIPE_WASM='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm';
const MEDIAPIPE_MODEL='https://storage.googleapis.com/mediapipe-models/image_embedder/mobilenet_v3_small/float32/1/mobilenet_v3_small.tflite';
function setMLStatus(status,msg){
  mlRuntimeStatus=status;
  const cls=status==='ready'?'ready':status==='loading'?'loading':status==='error'?'error':'off';
  const text=msg||(status==='ready'?'ML image model ready':status==='loading'?'Loading ML image model…':status==='error'?'ML unavailable · SmartScan fallback active':'ML image model off · SmartScan fallback active');
  ['mlSnapStatus','aiModelStatus'].forEach(id=>{const el=document.getElementById(id);if(el){el.className='mlStatus '+cls;el.innerHTML=`<span class="mlDot"></span><span>${esc(text)}</span>`;}});
  renderAIStats();
}
function renderAIStats(){
  const obj=state.aiEmbeddings||{},ids=Object.keys(obj).filter(id=>(obj[id]||[]).length),count=ids.reduce((s,id)=>s+(obj[id]?.length||0),0);
  const a=document.getElementById('aiRefItems'),b=document.getElementById('aiRefCount'),sw=document.getElementById('aiSwitch');
  if(a)a.textContent=ids.length;if(b)b.textContent=count;if(sw)sw.classList.toggle('on',!!state.settings.aiScanEnabled);
}
function quantizeEmbedding(vec){return Array.from(vec||[],v=>Math.max(-127,Math.min(127,Math.round(Number(v)*127))));}
function cosineInt(a,b){if(!a||!b||a.length!==b.length||!a.length)return 0;let dot=0,aa=0,bb=0;for(let i=0;i<a.length;i++){const x=a[i],y=b[i];dot+=x*y;aa+=x*x;bb+=y*y;}return aa&&bb?dot/Math.sqrt(aa*bb):0;}
function mlSimilarity(id){
  if(!mlCurrentVec)return 0;const refs=state.aiEmbeddings?.[id]||[];if(!refs.length)return 0;const q1=quantizeEmbedding(mlCurrentVec),q2=mlSecondVec?quantizeEmbedding(mlSecondVec):null;let best=-1;
  for(const ref of refs){best=Math.max(best,cosineInt(q1,ref.v));if(q2)best=Math.max(best,cosineInt(q2,ref.v));}
  return Math.max(0,Math.min(100,Math.round(best*100)));
}
function saveMLReference(id,vec){if(!vec||!vec.length)return;state.aiEmbeddings[id] ||= [];state.aiEmbeddings[id].unshift({v:quantizeEmbedding(vec),at:new Date().toISOString(),model:'mobilenet_v3_small'});state.aiEmbeddings[id]=state.aiEmbeddings[id].slice(0,3);saveState();renderAIStats();}
async function initMLModel(force=false){
  if(!state.settings.aiScanEnabled&&!force)return false;if(mlEmbedder)return true;if(mlInitPromise)return mlInitPromise;
  mlInitPromise=(async()=>{try{setMLStatus('loading','Loading pretrained MobileNet V3 model…');const mod=await import(MEDIAPIPE_MODULE);const vision=await mod.FilesetResolver.forVisionTasks(MEDIAPIPE_WASM);mlEmbedder=await mod.ImageEmbedder.createFromOptions(vision,{baseOptions:{modelAssetPath:MEDIAPIPE_MODEL},runningMode:'IMAGE'});setMLStatus('ready','ML image model ready · confirmed photos improve matching');indexKnownPhotos(12);return true;}catch(e){console.warn('ML model failed',e);mlEmbedder=null;setMLStatus('error','ML unavailable · SmartScan fallback active');return false;}finally{mlInitPromise=null;}})();return mlInitPromise;
}
function embedWithML(img){try{if(!mlEmbedder||!img)return null;const r=mlEmbedder.embed(img);const v=r?.embeddings?.[0]?.floatEmbedding;return v&&v.length?Array.from(v):null;}catch(e){console.warn('ML embed failed',e);return null;}}
function imageFromDataUrl(src){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=reject;im.src=src;});}
async function indexKnownPhotos(limit=12){
  if(!mlEmbedder||!state.settings.aiScanEnabled)return;let done=0;for(const [id,src] of Object.entries(state.itemPhotos||{})){if(done>=limit)break;const item=CATALOG.find(x=>x.id===id);if(!item||Number(item.trade_score||0)<=0||(state.aiEmbeddings[id]||[]).length)continue;try{const im=await imageFromDataUrl(src);const v=embedWithML(im);if(v){saveMLReference(id,v);done++;}await new Promise(r=>setTimeout(r,0));}catch(e){}}
}
async function toggleAIModel(){state.settings.aiScanEnabled=!state.settings.aiScanEnabled;saveState();renderAIStats();if(state.settings.aiScanEnabled){await initMLModel(true);if(snapPhotoLoaded&&mlEmbedder){mlCurrentVec=embedWithML(document.getElementById('photoPreview'));const second=document.getElementById('secondPreview');if(secondScan&&second?.src)mlSecondVec=embedWithML(second);runSnapMatch();}}else{mlCurrentVec=null;mlSecondVec=null;setMLStatus('off');runSnapMatch();}}
function clearAIReferences(){if(!confirm('Clear the learned ML photo references on this device? Your backpack photos will stay.'))return;state.aiEmbeddings={};saveState();renderAIStats();runSnapMatch();toastMsg('ML references cleared');}
async function maybeRunMLOnPrimary(img){mlCurrentVec=null;if(!state.settings.aiScanEnabled){setMLStatus('off');return;}if(await initMLModel()){setMLStatus('loading','Analyzing photo with MobileNet V3…');await new Promise(r=>setTimeout(r,0));mlCurrentVec=embedWithML(img);setMLStatus(mlCurrentVec?'ready':'error',mlCurrentVec?'ML photo embedding ready':'ML embedding failed · using SmartScan fallback');runSnapMatch();}}
async function maybeRunMLOnSecond(img){mlSecondVec=null;if(!state.settings.aiScanEnabled)return;if(await initMLModel()){mlSecondVec=embedWithML(img);runSnapMatch();}}

function rgbToHsv(r,g,b){
  r/=255;g/=255;b/=255;
  const max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min;
  let h=0;
  if(d){
    if(max===r)h=((g-b)/d)%6;
    else if(max===g)h=(b-r)/d+2;
    else h=(r-g)/d+4;
    h*=60;if(h<0)h+=360;
  }
  const s=max===0?0:d/max;
  return [h,s,max];
}
function colorName(r,g,b){
  const [h,s,v]=rgbToHsv(r,g,b);
  if(v<.24)return 'black';
  if(v>.86 && s<.13)return 'white';
  if(s<.16)return 'silver';
  if(h<15||h>=345)return 'red';
  if(h<38)return 'orange';
  if(h<68)return 'yellow';
  if(h<165)return 'green';
  if(h<205)return 'teal';
  if(h<252)return 'blue';
  if(h<292)return 'purple';
  if(h<345)return 'pink';
  return 'multicolor';
}
function analyzePhoto(img){
  const c=document.createElement('canvas'),ctx=c.getContext('2d',{willReadFrequently:true});const size=96;c.width=size;c.height=size;ctx.drawImage(img,0,0,size,size);
  const d=ctx.getImageData(0,0,size,size).data,bins={};let sr=0,sg=0,sb=0,n=0,sumLum=0,sumLum2=0,sumSat=0,highlight=0,dark=0;const gray=new Float32Array(size*size);
  for(let y=0;y<size;y++){for(let x=0;x<size;x++){const i=(y*size+x)*4,r=d[i],g=d[i+1],b=d[i+2],a=d[i+3],lum=.299*r+.587*g+.114*b;gray[y*size+x]=lum;if(x<10||x>=size-10||y<10||y>=size-10||a<180)continue;const mx=Math.max(r,g,b),mn=Math.min(r,g,b);if(mx>249&&mn>244)continue;const sat=mx===0?0:(mx-mn)/mx;sr+=r;sg+=g;sb+=b;n++;sumLum+=lum;sumLum2+=lum*lum;sumSat+=sat;if(lum>225&&sat>.08)highlight++;if(lum<55)dark++;const qr=Math.round(r/43)*43,qg=Math.round(g/43)*43,qb=Math.round(b/43)*43,key=`${qr},${qg},${qb}`;bins[key]=(bins[key]||0)+1;}}
  if(!n)return {r:190,g:170,b:220,name:'unknown',palette:[],brightness:0,contrast:0,saturation:0,edgeDensity:0,sharpness:0,diversity:0,finishGuess:'regular',quality:20};
  const r=Math.round(sr/n),g=Math.round(sg/n),b=Math.round(sb/n),brightness=sumLum/n,variance=Math.max(0,sumLum2/n-brightness*brightness),contrast=Math.sqrt(variance),saturation=sumSat/n;let edges=0,edgeCount=0,lapSum=0,lap2=0,lapN=0;
  for(let y=1;y<size-1;y++){for(let x=1;x<size-1;x++){const center=gray[y*size+x],gx=gray[y*size+x+1]-gray[y*size+x-1],gy=gray[(y+1)*size+x]-gray[(y-1)*size+x],mag=Math.sqrt(gx*gx+gy*gy);if(mag>28)edges++;edgeCount++;const lap=gray[(y-1)*size+x]+gray[(y+1)*size+x]+gray[y*size+x-1]+gray[y*size+x+1]-4*center;lapSum+=lap;lap2+=lap*lap;lapN++;}}
  const edgeDensity=edgeCount?edges/edgeCount:0,lapMean=lapN?lapSum/lapN:0,sharpness=lapN?Math.sqrt(Math.max(0,lap2/lapN-lapMean*lapMean)):0;
  const palette=Object.entries(bins).sort((a,b)=>b[1]-a[1]).slice(0,4).map(([k,count])=>{const [pr,pg,pb]=k.split(',').map(Number);return {r:pr,g:pg,b:pb,name:colorName(pr,pg,pb),count};});
  const diversity=Math.min(1,Object.keys(bins).length/45),highlightRatio=highlight/n;let finishGuess='regular';const unique=[...new Set(palette.map(p=>p.name))];
  if(highlightRatio>.10&&contrast>55&&saturation>.28)finishGuess='glitter';if(unique.length>=3&&diversity>.65&&saturation>.34)finishGuess='tie dye';if(brightness>165&&saturation<.22&&contrast<45)finishGuess='clear';if(unique.includes('silver')&&highlightRatio>.07)finishGuess='holographic';
  let quality=100;if(brightness<55)quality-=28;if(brightness>225)quality-=24;if(sharpness<22)quality-=28;if(contrast<18)quality-=12;quality=Math.max(15,Math.min(100,Math.round(quality)));
  return {r,g,b,name:colorName(r,g,b),palette,brightness,contrast,saturation,edgeDensity,sharpness,diversity,highlightRatio,finishGuess,quality};
}

function averageHash(img){const c=document.createElement('canvas'),ctx=c.getContext('2d',{willReadFrequently:true});c.width=8;c.height=8;ctx.drawImage(img,0,0,8,8);const d=ctx.getImageData(0,0,8,8).data,g=[];for(let i=0;i<d.length;i+=4)g.push(.299*d[i]+.587*d[i+1]+.114*d[i+2]);const avg=g.reduce((a,b)=>a+b,0)/g.length;let bits='';g.forEach(v=>bits+=v>=avg?'1':'0');let hex='';for(let i=0;i<64;i+=4)hex+=parseInt(bits.slice(i,i+4),2).toString(16);return hex;}
function hammingHex(a,b){if(!a||!b||a.length!==b.length)return 64;let d=0;for(let i=0;i<a.length;i++){const x=parseInt(a[i],16)^parseInt(b[i],16);d+=((x&1)>0)+((x&2)>0)+((x&4)>0)+((x&8)>0);}return d;}
function colorDist(a,b){if(!a||!b)return 441;const dr=a.r-b.r,dg=a.g-b.g,db=a.b-b.b;return Math.sqrt(dr*dr+dg*dg+db*db);}
function makeSignature(img,scan){return {hash:averageHash(img),color:{r:scan.r,g:scan.g,b:scan.b},brightness:scan.brightness,edgeDensity:scan.edgeDensity,sharpness:scan.sharpness,finish:scan.finishGuess};}
function learnedPhotoSimilarity(id){const sigs=state.photoSignatures.filter(s=>s.id===id).slice(0,8);if(!sigs.length||!currentSignature)return 0;const nowSigs=[currentSignature,secondSignature].filter(Boolean);let best=0;for(const now of nowSigs)for(const old of sigs){const hs=Math.max(0,100-hammingHex(now.hash,old.hash)*3),cs=Math.max(0,100-colorDist(now.color,old.color)/3.2),bs=Math.max(0,100-Math.abs((now.brightness||0)-(old.brightness||0))*1.4),es=Math.max(0,100-Math.abs((now.edgeDensity||0)-(old.edgeDensity||0))*260);best=Math.max(best,hs*.48+cs*.27+bs*.12+es*.13);}return Math.round(best);}
function scanQualityAdvice(scan){if(!scan)return'';const issues=[];if(scan.brightness<55)issues.push('more light');if(scan.brightness>225)issues.push('less glare');if(scan.sharpness<22)issues.push('hold camera steadier');return issues.length?'For a better match: '+issues.join(' · ')+'.':'Photo quality looks good.';}
function renderSmartScan(){const box=document.getElementById('smartScanSummary');if(!box||!currentScan)return;box.style.display='block';const badge=document.getElementById('scanBadge'),headline=document.getElementById('scanHeadline');document.getElementById('qualityFill').style.width=currentScan.quality+'%';let cls='scanBadge good',label='GOOD PHOTO';if(currentScan.quality>=82){cls='scanBadge strong';label='GREAT PHOTO';}else if(currentScan.quality<55){cls='scanBadge poor';label='RETAKE HELPS';}badge.className=cls;badge.textContent=label;headline.textContent=currentScan.quality>=55?'SmartScan found useful clues':'SmartScan can still try this photo';document.getElementById('scanAdvice').textContent=scanQualityAdvice(currentScan);const colors=[...new Set((currentScan.palette||[]).map(p=>p.name))].slice(0,3);document.getElementById('smartClues').innerHTML=[...colors.map(c=>`<span class="smartClue">🎨 ${esc(c)}</span>`),`<span class="smartClue">✨ ${esc(currentScan.finishGuess)}</span>`,`<span class="smartClue">📷 quality ${currentScan.quality}/100</span>`].join('');}
function matchLabel(score,margin,learned){if(learned>=82)return{text:'Known photo match',cls:'strong'};if(score>=84&&margin>=10)return{text:'Strong match',cls:'strong'};if(score>=72&&margin>=6)return{text:'Good match',cls:'good'};return{text:'Possible match',cls:'maybe'};}
function shouldAskForSecondAngle(top,margin){return !!snapPhotoLoaded&&currentScan&&currentScan.quality>=45&&!secondScan&&(top<72||margin<6);}
function makePhotoThumb(img){
  const max=220,ratio=Math.min(1,max/Math.max(img.naturalWidth||img.width,img.naturalHeight||img.height));
  const c=document.createElement('canvas'),ctx=c.getContext('2d');
  c.width=Math.max(1,Math.round((img.naturalWidth||img.width)*ratio));
  c.height=Math.max(1,Math.round((img.naturalHeight||img.height)*ratio));
  ctx.drawImage(img,0,0,c.width,c.height);
  return c.toDataURL('image/jpeg',.68);
}
function autoPhotoName(){
  const bits=[];
  if(snapDetectedColor&&snapDetectedColor!=='unknown')bits.push(snapDetectedColor);
  if(snapFinish&&snapFinish!=='regular')bits.push(snapFinish);
  if(snapShape)bits.push(snapShape);
  return bits.length?bits.map(s=>s.charAt(0).toUpperCase()+s.slice(1)).join(' ')+' Squishy':'Unidentified Squishy';
}
function retakeSnapPhoto(){currentScan=null;secondScan=null;currentSignature=null;secondSignature=null;mlCurrentVec=null;mlSecondVec=null;showAllMatches=false;document.getElementById('secondPhotoBox').classList.remove('show');document.getElementById('secondPhotoInput').value='';document.getElementById('photoInput').value='';document.getElementById('photoInput').click();}
function addPhotoToBackpack(){
  if(!snapPhotoLoaded||!currentPhotoThumb){toastMsg('Take a photo first');return;}
  const id='photo_'+Date.now().toString(36);
  state.localCustomItems.unshift({id,name:autoPhotoName(),brand:'Unknown',category:'Photo-only',retail:null,resale:null,currency:'USD',rarity:'Unknown',exclusivity:'Unknown',popularity:0,scarcity:0,market_signal:0,trade_score:0,confidence:'D',source_label:'Photo-only backpack item',source_url:'',notes:'Saved from a photo. Identify later before using a trade value.'});
  state.itemPhotos[id]=currentPhotoThumb;
  if(!state.owned.includes(id))state.owned.unshift(id);markOwnedDate(id,'photo-only');
  saveState();updateCounts();renderCollection();renderBackpackRating();recordRatingSnapshot('photo added');toastMsg('Photo added to Backpack');
}
function savePhotoCandidate(){
  if(!snapPhotoLoaded||!currentPhotoThumb){toastMsg('Take a photo first');return;}
  if(!confirm('Grown-up check: save this photo as an UNVERIFIED possible-new squishy on this device? It will not get a value or public listing.'))return;
  state.photoCandidates.unshift({cid:'c_'+Date.now().toString(36),name:autoPhotoName(),color:snapDetectedColor||'unknown',shape:snapShape||'unknown',finish:snapFinish||'unknown',thumb:currentPhotoThumb,topMatch:lastTopSnapScore});
  state.photoCandidates=state.photoCandidates.slice(0,50);saveState();renderPhotoCandidates();toastMsg('Saved as possible new squishy');
}
function renderPhotoCandidates(){
  const box=document.getElementById('photoCandidateQueue');if(!box)return;const arr=state.photoCandidates||[];
  box.innerHTML=arr.length?arr.map(c=>`<div class="queueCard"><div class="queueTop"><img class="queueThumb" src="${c.thumb}" alt=""><div><b>${esc(c.name)}</b><div class="queueMeta">${esc(c.color)} · ${esc(c.shape)} · ${esc(c.finish)}</div><span class="statusPill">Possible new · best match ${c.topMatch}%</span><div class="photoActionBar"><button class="photoBagBtn" onclick="addCandidateToBag('${c.cid}')">🎒 Add to My Bag</button><button class="photoRetakeBtn" onclick="removeCandidate('${c.cid}')">Remove</button></div></div></div></div>`).join(''):'<div class="empty">No possible-new candidates on this device yet.</div>';
}
function addCandidateToBag(cid){
  const c=state.photoCandidates.find(x=>x.cid===cid);if(!c)return;const id='photo_'+Date.now().toString(36);
  state.localCustomItems.unshift({id,name:c.name,brand:'Unknown',category:'Photo-only',retail:null,resale:null,currency:'USD',rarity:'Unknown',exclusivity:'Unknown',popularity:0,scarcity:0,market_signal:0,trade_score:0,confidence:'D',source_label:'Photo-only backpack item',source_url:'',notes:'Possible new squishy saved locally. Not verified.'});
  state.itemPhotos[id]=c.thumb;if(!state.owned.includes(id))state.owned.unshift(id);markOwnedDate(id,'candidate-photo');
  saveState();renderPhotoCandidates();renderCollection();updateCounts();renderBackpackRating();recordRatingSnapshot('candidate added');toastMsg('Added to Backpack');
}
function removeCandidate(cid){state.photoCandidates=state.photoCandidates.filter(x=>x.cid!==cid);saveState();renderPhotoCandidates();}

document.getElementById('photoInput').addEventListener('change',e=>{
  const file=e.target.files&&e.target.files[0];if(!file)return;const url=URL.createObjectURL(file),img=document.getElementById('photoPreview');
  img.onload=()=>{currentScan=analyzePhoto(img);currentSignature=makeSignature(img,currentScan);currentPhotoThumb=makePhotoThumb(img);snapDetectedColor=currentScan.name;snapPhotoLoaded=true;rejectedSnapIds=new Set();secondScan=null;secondSignature=null;showAllMatches=false;document.getElementById('snapDrop').classList.add('hasPhoto');document.getElementById('photoActionBar').style.display='flex';document.getElementById('snapPrompt').style.display='none';document.getElementById('secondPhotoBox').classList.remove('show');document.getElementById('detectedBox').innerHTML=`<div class="detected"><div><b>🎨 Main palette: ${esc(currentScan.palette.map(p=>p.name).filter((v,i,a)=>a.indexOf(v)===i).slice(0,3).join(' + ')||currentScan.name)}</b><div class="small">SmartScan finish guess: ${esc(currentScan.finishGuess)}</div></div><div class="palette">${(currentScan.palette.length?currentScan.palette:[currentScan]).slice(0,3).map(p=>`<div class="paletteDot" title="${esc(p.name)}" style="background:rgb(${p.r},${p.g},${p.b})"></div>`).join('')}</div></div>`;renderSmartScan();runSnapMatch();maybeRunMLOnPrimary(img);URL.revokeObjectURL(url);};img.src=url;
});
document.getElementById('secondPhotoInput').addEventListener('change',e=>{const file=e.target.files&&e.target.files[0];if(!file)return;const url=URL.createObjectURL(file),img=document.getElementById('secondPreview');img.onload=()=>{secondScan=analyzePhoto(img);secondSignature=makeSignature(img,secondScan);document.getElementById('secondPhotoBox').classList.add('show');document.getElementById('secondPhotoText').textContent=`Extra clues: ${secondScan.name} · ${secondScan.finishGuess} · quality ${secondScan.quality}/100`;runSnapMatch();maybeRunMLOnSecond(img);URL.revokeObjectURL(url);};img.src=url;});
function hasAny(text,words){return words.some(w=>text.includes(w));}
function snapScoreItem(x){
  const text=(x.name+' '+x.brand+' '+x.category+' '+x.rarity+' '+x.exclusivity).toLowerCase();let score=12+Math.min(18,(x.popularity||50)/5.5),why=[];
  const colorMap={red:['red','cherry','strawberry'],orange:['orange','peach','sunset'],yellow:['yellow','gold','golden','lemon','butter'],green:['green','lime','apple','mint'],teal:['teal','aqua','turquoise'],blue:['blue','aqua'],purple:['purple','lavender','grape'],pink:['pink','fuchsia','rose'],white:['white','clear'],black:['black'],silver:['silver','clear','holographic']};
  const scans=[currentScan,secondScan].filter(Boolean),seen=[...new Set(scans.flatMap(s=>(s.palette||[]).map(p=>p.name).concat(s.name)).filter(Boolean))],hits=seen.filter(c=>colorMap[c]&&hasAny(text,colorMap[c]));if(hits.length){score+=Math.min(34,24+hits.length*5);why.push(hits.slice(0,2).join('/')+' color');}else if(snapPhotoLoaded)score-=3;
  if(snapShape){const map={dumpling:['dumpling','bun','bao'],cube:['cube','berg','ice'],paw:['paw'],food:['donut','dohnut','cookie','butter','cheese','cake','food','bread','bun'],animal:['cat','dog','bear','hamster','turtle','shark','fish','crab','dolphin','pig','pup','axolotl'],star:['star']};if(hasAny(text,map[snapShape]||[])){score+=34;why.push(snapShape+' shape');}else score-=7;}
  const finishToUse=snapFinish||currentScan?.finishGuess||'';if(finishToUse){const map={glitter:['glitter','bling','sparkle','confetti'],holographic:['holographic','holo','iridescent','galaxy'],'tie dye':['tie dye','tie-dye','rainbow','swirl'],clear:['clear','transparent','crystal'],regular:[]};if(finishToUse==='regular')score+=2;else if(hasAny(text,map[finishToUse]||[])){score+=snapFinish?25:15;why.push((snapFinish?'chosen ':'auto ')+finishToUse);}else if(snapFinish)score-=4;}
  const photoSim=learnedPhotoSimilarity(x.id);if(photoSim>=60){score+=Math.min(30,Math.round((photoSim-55)*.65));why.push(`photo fingerprint ${photoSim}%`);}const learned=state.snapLearning.find(l=>l.id===x.id&&l.color===snapDetectedColor&&l.shape===snapShape&&l.finish===snapFinish);if(learned){score+=12;why.push('confirmed before');}if(x.confidence==='A'){score+=4;why.push('strong catalog data');}if(['Chase','Rare','Uncommon'].includes(x.rarity))score+=2;if(currentScan&&currentScan.quality<45)score-=8;if(rejectedSnapIds.has(x.id))score-=70;const aiSim=state.settings.aiScanEnabled?mlSimilarity(x.id):0;if(aiSim>=90){score+=34;why.unshift(`ML photo ${aiSim}%`);}else if(aiSim>=82){score+=26;why.unshift(`ML photo ${aiSim}%`);}else if(aiSim>=72){score+=16;why.unshift(`ML photo ${aiSim}%`);}else if(aiSim>=62){score+=8;why.unshift(`ML photo ${aiSim}%`);}return {score:Math.max(1,Math.min(99,Math.round(score))),why,learned:!!learned,photoSim,aiSim};
}
function runSnapMatch(){
  if(!snapPhotoLoaded&&!snapShape&&!snapFinish){document.getElementById('snapMatches').innerHTML='<div class="empty">Take a photo or choose a shape/finish first.</div>';return;}
  const arr=CATALOG.filter(x=>!isBundle(x)).map(x=>({x,...snapScoreItem(x)})).sort((a,b)=>(b.aiSim||0)-(a.aiSim||0)||b.score-a.score||b.photoSim-a.photoSim||b.x.popularity-a.x.popularity).slice(0,10);lastSnapResults=arr;lastTopSnapScore=arr[0]?.score||0;const margin=arr.length>1?arr[0].score-arr[1].score:arr[0]?.score||0,topLabel=arr[0]?matchLabel(arr[0].score,margin,arr[0].photoSim):{text:'No match',cls:'maybe'};document.getElementById('snapCount').textContent=arr.length?`${topLabel.text} · top score ${arr[0].score}%`:'No matches';const secondBtn=document.getElementById('secondAngleBtn');if(secondBtn)secondBtn.style.display=shouldAskForSecondAngle(lastTopSnapScore,margin)?'inline-block':'none';const newBtn=document.getElementById('possibleNewBtn');const learnedRefCount=Object.values(state.aiEmbeddings||{}).reduce((s,a)=>s+(a?.length||0),0),maxAI=arr.reduce((m,o)=>Math.max(m,o.aiSim||0),0);if(newBtn)newBtn.style.display=(snapPhotoLoaded&&(lastTopSnapScore<58||rejectedSnapIds.size>=3||(state.settings.aiScanEnabled&&learnedRefCount>=5&&maxAI<58)))?'inline-block':'none';const visible=showAllMatches?arr:arr.slice(0,3);document.getElementById('showMoreMatches').style.display=arr.length>3?'inline-block':'none';document.getElementById('showMoreMatches').textContent=showAllMatches?'Show top 3 only':'Show more matches';document.getElementById('snapMatches').innerHTML=visible.map((o,index)=>{const next=arr[index+1],m=next?o.score-next.score:o.score,label=matchLabel(o.score,m,o.photoSim);return `<div class="matchRow smartMatch"><div class="itemArt">${itemVisual(o.x)}</div><div><b>${esc(o.x.name)}${o.photoSim>=82?'<span class="scanHistoryPill">photo learned</span>':''}</b>${o.aiSim?`<div class="aiPill ${o.aiSim>=90?'strong':o.aiSim>=80?'good':'weak'}">🧠 ML similarity ${o.aiSim}%</div>`:''}<div class="brand">${esc(o.x.brand)} · ${esc(o.x.rarity)}</div><span class="matchStrength ${label.cls}">${label.text}</span><div class="smartReason">${o.why.length?o.why.slice(0,4).join(' · '):'Catalog popularity match'}</div></div><div><div class="matchPct">${o.score}%</div><button class="fastConfirm" onclick="confirmSnap('${o.x.id}')">✓ Add</button><button class="nopeBtn" onclick="rejectSnap('${o.x.id}')">Not it</button><button class="chip" onclick="openItem('${o.x.id}')">Details</button></div></div>`;}).join('');
}
function toggleMoreMatches(){showAllMatches=!showAllMatches;runSnapMatch();}
function rejectSnap(id){rejectedSnapIds.add(id);runSnapMatch();toastMsg('Okay — SmartScan is trying other matches');}
function confirmSnap(id){const x=CATALOG.find(i=>i.id===id);if(!x)return;const sig={id,color:snapDetectedColor,shape:snapShape,finish:snapFinish};if(!state.snapLearning.some(l=>l.id===id&&l.color===sig.color&&l.shape===sig.shape&&l.finish===sig.finish))state.snapLearning.unshift(sig);state.snapLearning=state.snapLearning.slice(0,80);if(currentSignature)state.photoSignatures.unshift({...currentSignature,id,at:new Date().toISOString()});if(secondSignature)state.photoSignatures.unshift({...secondSignature,id,at:new Date().toISOString()});state.photoSignatures=state.photoSignatures.slice(0,240);state.snapHistory.unshift({id,at:new Date().toISOString(),score:lastSnapResults.find(r=>r.x.id===id)?.score||null});state.snapHistory=state.snapHistory.slice(0,30);if(currentPhotoThumb)state.itemPhotos[id]=currentPhotoThumb;if(mlCurrentVec)saveMLReference(id,mlCurrentVec);if(mlSecondVec)saveMLReference(id,mlSecondVec);if(!state.owned.includes(id)){state.owned.push(id);markOwnedDate(id,'mlscan-match');}saveState();updateCounts();renderCollection();renderBackpackRating();recordRatingSnapshot('smartscan match added');runSnapMatch();toastMsg('Matched + added to Backpack');}

syncMoneySwitch();
function migrateOwnedMetadata(){
  state.owned.forEach(id=>{
    if(!state.ownedMeta[id])state.ownedMeta[id]={addedAt:null,source:'legacy'};
  });
  saveState();
}

migrateOwnedMetadata();renderBackpackRating();recordRatingSnapshot('initial');renderHot();renderCatalog();renderCollection();renderTrade();populateFinder();updateCounts();renderPhotoCandidates();updateStorageStatus();const q=document.getElementById('quickStartCard');if(q)q.style.display=state.owned.length?'none':'block';
if('serviceWorker' in navigator && location.protocol.startsWith('http')){navigator.serviceWorker.register('./sw.js').catch(()=>{});}

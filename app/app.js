/* Pharmacy Assistant — shared app.js
   Merge stage 3, batch 1 (2026-12-30): utilities only.
   Moved verbatim from app.html head (country selection, IndexedDB big-data
   store, theme/font pre-paint, early settings/font handlers) plus the
   duplicated pure utilities that existed identically in both country
   blocks (esc/bdi, update-date/forced/classify helpers, SHA-256/size
   update-integrity helpers). No data schema, storage key, shape or
   behaviour change. Batches 2-7 (search, product/favourites/share,
   cosmetics, dosing, interactions/pregnancy/monographs, settings/
   translation) are appended below in order. Loaded in <head> after config-sa/eg.js and
   before styles.css so theme/font pre-paint still runs before first paint. */
/* Merge stage 2 (2026-12-30): one app.html skeleton for both countries.
   Country comes from ?country=sa|eg, else the saved choice; with neither,
   go to the chooser. Storage keys (pa_country etc.) are unchanged. */
window.PA_VERSION_LABEL='v3.6.31 (125)';
(function(){
  var code='';
  try{var q=new URLSearchParams(location.search).get('country')||'';code=q.toUpperCase();}catch(e){}
  if(code!=='SA'&&code!=='EG'){try{code=(localStorage.getItem('pa_country')||'').toUpperCase();}catch(e){}}
  if(code!=='SA'&&code!=='EG'){location.replace('index.html');return;}
  window.PA_COUNTRY_CONFIG=window.PA_COUNTRY_CONFIGS[code];
  try{localStorage.setItem('pa_country',code);}catch(e){}
  document.documentElement.setAttribute('data-pa-css-country',window.PA_COUNTRY_CONFIG.cssCountry);
  document.title=window.PA_COUNTRY_CONFIG.title;
})();
function paApplyCountryConfig(){
  var cfg=window.PA_COUNTRY_CONFIG;if(!cfg)return;
  document.querySelectorAll('[data-pa-config-text]').forEach(function(el){
    var v=cfg.labels[el.getAttribute('data-pa-config-text')];if(v!=null)el.textContent=v;});
  document.querySelectorAll('[data-pa-config-placeholder]').forEach(function(el){
    var v=cfg.labels[el.getAttribute('data-pa-config-placeholder')];if(v!=null)el.setAttribute('placeholder',v);});
  var about=document.getElementById('paAboutBox');
  if(about&&!about.innerHTML.trim())about.innerHTML=cfg.aboutArHtml.split('{{VERSION}}').join(window.PA_VERSION_LABEL);
  var egBtn=document.getElementById('paCountryEG'),saBtn=document.getElementById('paCountrySA');
  if(egBtn){egBtn.classList.toggle('active',cfg.code==='EG');egBtn.setAttribute('aria-pressed',cfg.code==='EG'?'true':'false');}
  if(saBtn){saBtn.classList.toggle('active',cfg.code==='SA');saBtn.setAttribute('aria-pressed',cfg.code==='SA'?'true':'false');}
}

/* Phase 2 item 1 (2026-12-30): explicit promise API for big data in
   IndexedDB (localStorage ~5MB quota in WebView).
   paBigSet/paBigGet/paBigDel resolve ONLY after the IDB transaction
   completes (tx.oncomplete) and reject on any failure. There is NO silent
   localStorage fallback for BIG keys: if IDB is unavailable or a write
   fails, the write FAILS explicitly and the caller must report failure
   (chosen + documented decision, phase 2). Legacy localStorage copies are
   read once for migration and deleted only after the IDB put confirms;
   if migration fails the legacy copy stays readable for this session but
   new writes still fail explicitly instead of pretending to succeed.
   Settings, favourites and history stay in localStorage.
   The Storage.prototype patch remains only as a synchronous READ cache
   for legacy call sites; setItem/removeItem on a BIG key now throw, so a
   missed writer fails loudly instead of fire-and-forget false success.
   All real writers use paBigSet/paBigDel and await them before any
   success message. */
(function(){
 var BIG={'egypt_data_update_v1':1,'egypt_cos_update_v1':1,'egypt_preg_update_v1':1,
          'sfda_price_update_v1':1,'sfda_data_update_v1':1,'pa_gtin_update_v1':1};
 var cache={},db=null,dbFailed=false,readyResolve,readyDone=false;
 window.paBigReady=new Promise(function(r){readyResolve=r;});
 var _get=Storage.prototype.getItem,_set=Storage.prototype.setItem,_del=Storage.prototype.removeItem;
 function idbTx(mode,fn){return new Promise(function(resolve,reject){
   if(!db){reject(new Error('idb-unavailable'));return;}
   var tx,req,result;
   try{tx=db.transaction('kv',mode);req=fn(tx.objectStore('kv'));}
   catch(e){reject(e);return;}
   if(req){req.onsuccess=function(){result=req.result;};
     req.onerror=function(){reject(req.error||new Error('idb-request-failed'));};}
   tx.oncomplete=function(){resolve(result);};
   tx.onerror=function(){reject(tx.error||new Error('idb-tx-failed'));};
   tx.onabort=function(){reject(tx.error||new Error('idb-tx-aborted'));};}
 );}
 function checkKey(k){if(!BIG[k])throw new Error('not-big-key:'+k);}
 window.paBigSet=function(k,v){checkKey(k);var str=String(v);
   return window.paBigReady.then(function(){
     return idbTx('readwrite',function(os){return os.put(str,k);});})
   .then(function(){cache[k]=str;
     try{_del.call(window.localStorage,k);}catch(e){}
     return true;});};
 window.paBigGet=function(k){checkKey(k);
   return window.paBigReady.then(function(){
     return idbTx('readonly',function(os){return os.get(k);});})
   .then(function(v){if(typeof v==='string'){cache[k]=v;return v;}
     delete cache[k];return null;});};
 window.paBigDel=function(k){checkKey(k);
   return window.paBigReady.then(function(){
     return idbTx('readwrite',function(os){return os.delete(k);});})
   .then(function(){delete cache[k];
     try{_del.call(window.localStorage,k);}catch(e){}
     return true;});};
 Storage.prototype.getItem=function(k){
   if(this===window.localStorage&&BIG[k]&&Object.prototype.hasOwnProperty.call(cache,k))return cache[k];
   return _get.call(this,k);};
 Storage.prototype.setItem=function(k,v){
   if(this===window.localStorage&&BIG[k])throw new Error('paBigSet required for '+k);
   return _set.call(this,k,v);};
 Storage.prototype.removeItem=function(k){
   if(this===window.localStorage&&BIG[k])throw new Error('paBigDel required for '+k);
   return _del.call(this,k);};
 window.paBigStore={cache:cache,keys:Object.keys(BIG),
   available:function(){return !!db&&!dbFailed;}};
 function finish(){if(!readyDone){readyDone=true;readyResolve(true);}}
 function cacheLegacy(){Object.keys(BIG).forEach(function(k){
   try{var v=_get.call(window.localStorage,k);if(v)cache[k]=v;}catch(e){}});}
 try{
  if(!window.indexedDB){dbFailed=true;cacheLegacy();finish();return;}
  var req=indexedDB.open('pa-big-data',1);
  req.onupgradeneeded=function(){try{req.result.createObjectStore('kv');}catch(e){}};
  req.onerror=function(){dbFailed=true;cacheLegacy();finish();};
  req.onblocked=function(){dbFailed=true;cacheLegacy();finish();};
  req.onsuccess=function(){
    db=req.result;
    var keys=Object.keys(BIG),pending=keys.length;
    if(!pending){finish();return;}
    keys.forEach(function(k){
      var local=null;try{local=_get.call(window.localStorage,k);}catch(e){}
      var done=function(){if(--pending===0)finish();};
      idbTx('readonly',function(os){return os.get(k);}).then(function(v){
        if(typeof v==='string'&&v){cache[k]=v;
          if(local&&local!==v){try{_del.call(window.localStorage,k);}catch(e){}}
          done();}
        else if(local){cache[k]=local;
          idbTx('readwrite',function(os){return os.put(local,k);})
            .then(function(){try{_del.call(window.localStorage,k);}catch(e){}done();},
                  function(){done();});}
        else done();
      },function(){if(local)cache[k]=local;done();});
    });};
 }catch(e){dbFailed=true;cacheLegacy();finish();}
})();

  /* v2.9: apply the saved theme before first paint (no flash of the wrong theme) */
  (function(){try{if(localStorage.getItem('pa_theme')==='light')document.documentElement.classList.add('light');}catch(e){}})();

/* v3.4.5 CRITICAL: self-contained early handlers. Defined in <head> so gear
   and country buttons work even if a later script block errors on device.
   No dependency on $, closeDrawers or any later function. */
window.paGoCountry=function(c){try{localStorage.setItem('pa_country',c);}catch(e){}
  location.replace('app.html?country='+(c==='EG'?'eg':'sa'));};
window.paOpenSettings=function(){
  try{var d=document.getElementById('paSettingsDrawer'),s=document.getElementById('scrim');
    if(d&&s){s.classList.add('open');d.classList.add('open');
      document.body.style.overflow='hidden';
      try{if(window.paSyncDrawerLabels)paSyncDrawerLabels();}catch(e){}try{if(window.paSyncSettingsPanel)paSyncSettingsPanel();}catch(e){}
      return;}}catch(e){}
  try{if(window.showTab)showTab('about');}catch(e){}};
window.paCloseSettings=function(){
  try{var d=document.getElementById('paSettingsDrawer'),s=document.getElementById('scrim');
    if(d)d.classList.remove('open');if(s)s.classList.remove('open');
    document.body.style.overflow='';}catch(e){}};
/* v3.4.14: font handlers defined EARLY in head, self-contained, so they fire
   in English too even if a later script/walker misbehaves on device. */
window.paSetFontScale=function(v){var s=Math.min(1.4,Math.max(0.85,parseFloat(v)||1));
  try{localStorage.setItem('pa_fontscale',String(s));}catch(e){}
  try{document.documentElement.style.setProperty('--pa-fs',s);}catch(e){}
  try{if(document.body)document.body.style.fontSize=(16*s)+'px';}catch(e){}
  var sl=document.getElementById('paFontSlider');if(sl&&parseFloat(sl.value)!==s)sl.value=s;
  var pc=document.getElementById('paFontPct');if(pc)pc.textContent=Math.round(s*100)+'%';
  var pv=document.getElementById('paFontPreview');
  if(pv){pv.style.fontSize=(20*s)+'px';
    var en=false;try{en=localStorage.getItem('pa_lang')==='en';}catch(e){}
    pv.textContent=en?'Font size':'حجم الخط';}};
window.paFontStep=function(d){var s=1;try{s=parseFloat(localStorage.getItem('pa_fontscale')||'1')||1;}catch(e){}
  window.paSetFontScale(Math.round((s+d)*100)/100);};
window.paDeb=function(k,fn){clearTimeout(window['_paDeb_'+k]);window['_paDeb_'+k]=setTimeout(fn,220);};
window.__paCosDirty=true;window.__paDoseDirty=true;
/* Pinch zoom (Mohamed 2026-12-19, like AlBayan): two fingers enlarge/shrink
   the app font via the same --pa-fs scale as the settings slider. */
(function(){
  var startDist=0,startScale=1,pinching=false,raf=0,pending=null;
  function dist(t){var dx=t[0].clientX-t[1].clientX,dy=t[0].clientY-t[1].clientY;return Math.sqrt(dx*dx+dy*dy);}
  document.addEventListener('touchstart',function(e){
    if(e.touches.length===2){startDist=dist(e.touches);
      try{startScale=parseFloat(localStorage.getItem('pa_fontscale')||'1')||1;}catch(err){startScale=1;}
      pinching=startDist>0;}
  },{passive:true});
  document.addEventListener('touchmove',function(e){
    if(pinching&&e.touches.length===2&&startDist>0){
      e.preventDefault();
      pending=startScale*(dist(e.touches)/startDist);
      if(!raf)raf=requestAnimationFrame(function(){raf=0;if(pending!=null)window.paSetFontScale(Math.round(pending*100)/100);});
    }},{passive:false});
  function end(e){if(e.touches.length<2){pinching=false;startDist=0;}}
  document.addEventListener('touchend',end,{passive:true});
  document.addEventListener('touchcancel',end,{passive:true});
  document.addEventListener('gesturestart',function(e){e.preventDefault();},{passive:false});
})();
document.addEventListener('input',function(e){if(e.target&&e.target.id==='paFontSlider')window.paSetFontScale(e.target.value);},true);
/* Drawer is exempt from translation walker; labels set explicitly per language. */
window.paSyncDrawerLabels=function(){
  var en=false;try{en=localStorage.getItem('pa_lang')==='en';}catch(e){}
  var L=en?{paSetTitle:'⚙️ Settings',paSetCountry:'Country',paSetLang:'🌐 App language',paSetTheme:'Day / Dark mode',paSetFont:'Font size',paSetNotify:'🔔 Notifications',paCountryEG:'🇪🇬 Egypt',paCountrySA:'🇸🇦 Saudi Arabia',paLangAr:'Arabic',paThemeDay:'☀️ Day mode',paThemeDark:'🌙 Dark mode',paFontPreview:'Font size',paSupportTitle:'🤲 Support Pharmacy Assistant development',paSupportBtn:'🤲 Support app development',paWebVisitsTitle:'🌐 Web version visits',paVersionTitle:'Version'}
          :{paSetTitle:'⚙️ الإعدادات',paSetCountry:'الدولة',paSetLang:'🌐 لغة التطبيق',paSetTheme:'الوضع الفاتح / الداكن',paSetFont:'حجم الخط',paSetNotify:'🔔 التنبيهات',paCountryEG:'🇪🇬 مصر',paCountrySA:'🇸🇦 السعودية',paLangAr:'العربية',paThemeDay:'☀️ الوضع الفاتح',paThemeDark:'🌙 الوضع الداكن',paFontPreview:'حجم الخط',paSupportTitle:'🤲 ادعم تطوير مساعد الصيدلي',paSupportBtn:'🤲 دعم تطوير التطبيق',paWebVisitsTitle:'🌐 زيارات نسخة الويب',paVersionTitle:'الإصدار'};
  for(var id in L){var el=document.getElementById(id);if(el)el.textContent=L[id];}
  var d=document.getElementById('paSettingsDrawer');if(d)d.setAttribute('aria-label',en?'Settings':'الإعدادات');
  var g=document.getElementById('paSettingsGear');if(g){g.setAttribute('aria-label',en?'Settings':'الإعدادات');g.setAttribute('title',en?'Settings':'الإعدادات');}};
document.addEventListener('DOMContentLoaded',function(){window.paSyncDrawerLabels();
  var fs=1;try{fs=parseFloat(localStorage.getItem('pa_fontscale')||'1')||1;}catch(e){}
  window.paSetFontScale(fs);});

try{var _pafs=parseFloat(localStorage.getItem('pa_fontscale')||'1')||1;document.documentElement.style.setProperty('--pa-fs',Math.min(1.4,Math.max(0.85,_pafs)));}catch(e){}

if(location.protocol.indexOf("http")===0&&"serviceWorker" in navigator){navigator.serviceWorker.register("sw.js").catch(function(){});}

/* ===== Stage 3 batch 1: deduplicated pure utilities (were identical
   copies in the SA and EG country blocks) ===== */
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}
function bdi(x){return '<bdi dir="ltr">'+esc(x)+'</bdi>';}

function paValidUpdDate(s){
  if(!s)return null;
  const t=Date.parse(String(s).trim().replace(' ','T'));
  if(isNaN(t))return null;
  if(t>Date.now()+2*864e5)return null; /* future-dated file must never freeze updates */
  if(t<Date.parse('2020-01-01T00:00:00Z'))return null;
  return String(s);}
function paMinCount(cur,floor){return Math.max(floor,Math.ceil((cur||0)*0.5));}
/* Phase 2 item 1: date comparison by parsed time, never by string
   (e.g. "2026-12-30T10:00" is newer than "2026-12-30"). */
function paUpdTime(s){if(!s)return NaN;const t=Date.parse(String(s).trim().replace(' ','T'));return isNaN(t)?NaN:t;}
function paIsNewerDate(cand,cur){const c=paUpdTime(cand);if(isNaN(c))return false;const u=paUpdTime(cur);return isNaN(u)||c>u;}
function paDateCmp(a,b){const x=paUpdTime(a),y=paUpdTime(b);if(isNaN(x)||isNaN(y))return NaN;return x<y?-1:x>y?1:0;}
/* Phase 2 item 1: forced update ONLY from an explicit, valid
   minSupportedVersionCode in manifest.json (top level or app.*).
   Absent/invalid/non-positive = not forced. No diff>3 heuristic. */
function paMinSupportedVersionCode(man){
  if(!man||typeof man!=='object')return null;
  const cands=[man.minSupportedVersionCode,
    (man.app&&typeof man.app==='object')?man.app.minSupportedVersionCode:undefined];
  for(const v of cands){
    if(typeof v==='number'&&Number.isInteger(v)&&v>0)return v;
    if(typeof v==='string'&&/^[0-9]+$/.test(v.trim())){const n=parseInt(v,10);if(n>0)return n;}}
  return null;}
function paForcedUpdate(man,curCode){
  const m=paMinSupportedVersionCode(man),c=Number(curCode);
  return m!==null&&isFinite(c)&&c<m;}
/* Phase 2 item 1: update result codes 1=updated+stored confirmed,
   2/0=already up to date, -1=failed. Classification for the UI:
   updated / uptodate / partial (some ok, some failed) / failed. */
function paClassifyUpdate(codes){
  if(!Array.isArray(codes)||!codes.length)return 'failed';
  const failed=codes.some(c=>c<0),updated=codes.some(c=>c===1),
        ok=codes.some(c=>c>=0);
  if(failed)return ok?'partial':'failed';
  return updated?'updated':'uptodate';}

/* ===== error-fixes 2026-12-30: update integrity + section errors =====
   SHA-256: when manifest.json carries sha256/size for a data file, the
   downloaded bytes MUST match or the update is rejected untouched.
   (Live manifest has no hashes yet: bounds below always apply, hash
   enforcement activates automatically once hashes are published.)
   Bounds: hard byte cap per file + record-count caps at apply time. */
const PA_MAX_UPDATE_BYTES=32*1024*1024;
const PA_COUNT_CAPS={products:30000,records:40000,cosmetics:30000,interactions:5000,pregnancy:5000,prices:30000,gtin:60000};
function paCountOk(n,cap){return typeof n==='number'&&isFinite(n)&&n>=0&&n<=cap;}
async function paSha256Hex(buf){
  if(!(window.crypto&&crypto.subtle&&crypto.subtle.digest))return null;
  const h=await crypto.subtle.digest('SHA-256',buf);
  return Array.from(new Uint8Array(h)).map(b=>b.toString(16).padStart(2,'0')).join('');}
function paManifestEntryFor(url){
  const mf=window.__paManifestFiles;if(!mf)return null;
  const name=String(url).split('?')[0].split('/').pop();
  const key={'prices.json':'prices','updates.json':'updates','egypt.json':'egypt','egypt-cosmetics.json':'egyptCosmetics'}[name];
  return key?(mf[key]||null):null;}
async function paVerifyUpdateBytes(url,bytes){
  if(bytes.length>PA_MAX_UPDATE_BYTES)throw new Error('too-large');
  const ent=paManifestEntryFor(url);if(!ent)return true;
  if(ent.size&&Number(ent.size)>0&&Number(ent.size)!==bytes.length)throw new Error('size-mismatch');
  if(ent.sha256){
    const hex=await paSha256Hex(bytes);
    if(!hex||hex!==String(ent.sha256).toLowerCase())throw new Error('sha256-mismatch');}
  return true;}

/* ===== merge stage 3 batch 2 (2026-12-30): search/filter -> app.js =====
   Moved verbatim from both country blocks (verified byte-identical in SA
   and EG before removal): norm + Arabic/Latin phonetic search
   (PA_ALIAS/PA_AR/paSkel/paHaySkels/paEdit1/paCompileQ/qMatch/paScore),
   dosage-form filter (paFormFilter/PA_FORM_KEYS/paFormMatch/paSetForm),
   paCloseFavBoxes + search-input listener + onSearch, openDrawer.
   Country-specific applyFilter/renderDrugs/clearDrugFilters/selLegalDrawer/
   closeDrawers stay in app.html (they differ per country). Dosing untouched.
   applyFilter/closeDrawers/$ resolve at call time from the country block. */
function norm(s){if(!s)return'';s=String(s).toLowerCase();
  s=s.replace(/[ً-ٰٟ]/g,'').replace(/إ|أ|آ/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[٠-٩]/g,d=>'0123456789'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)]);
  return s.replace(/[^a-z0-9\u0600-\u06FF *]/g,' ').replace(/\s+/g,' ').trim();}
/* Arabic<->Latin phonetic search (2026-12-26): بنادول اكسترا = Panadol Extra.
   Consonant skeleton of the Arabic transliteration vs the English name,
   so either script finds the product. Exact substring still wins first. */
const PA_ALIAS={'بنادول':'panadol','باراسيتامول':'paracetamol','ايبوبروفين':'ibuprofen','بروفين':'brufen','فولتارين':'voltaren','كتافلام':'cataflam','كيتوفان':'ketofan','ديكلوفيناك':'diclofenac','نابروكسين':'naproxen','سيليكوكسيب':'celecoxib','ميلوكسيكام':'meloxicam','ترامادول':'tramadol','مورفين':'morphine','كودايين':'codeine','اسبرين':'aspirin','كلوبيدوجريل':'clopidogrel','وارفارين':'warfarin','هيبارين':'heparin','اينوكسابارين':'enoxaparin','انسولين':'insulin','ميتفورمين':'metformin','جليميبرايد':'glimepiride','جليكلازيد':'gliclazide','سيتاجليبتين':'sitagliptin','امباجليفلوزين':'empagliflozin','داباجليفلوزين':'dapagliflozin','سيماجلوتايد':'semaglutide','اتورفاستاتين':'atorvastatin','روزوفاستاتين':'rosuvastatin','سيمفاستاتين':'simvastatin','املوديبين':'amlodipine','لوسارتان':'losartan','فالسارتان':'valsartan','اولميسارتان':'olmesartan','اربيسارتان':'irbesartan','ليسينوبريل':'lisinopril','انالابريل':'enalapril','راميبريل':'ramipril','بيسوبرولول':'bisoprolol','ميتوبرولول':'metoprolol','اتينولول':'atenolol','كارفيديلول':'carvedilol','فوروسيميد':'furosemide','سبيرونولاكتون':'spironolactone','اوميبرازول':'omeprazole','ايسوميبرازول':'esomeprazole','بانتوبرازول':'pantoprazole','لانسوبرازول':'lansoprazole','فاموتيدين':'famotidine','رانيتيدين':'ranitidine','دومبيريدون':'domperidone','ميتوكلوبراميد':'metoclopramide','اوندانسيترون':'ondansetron','لوبيراميد':'loperamide','لاكتولوز':'lactulose','بيساكوديل':'bisacodyl','لوراتادين':'loratadine','سيتيريزين':'cetirizine','ليفوسيتيريزين':'levocetirizine','فيكسوفينادين':'fexofenadine','ديسلوراتادين':'desloratadine','كلورفينيرامين':'chlorpheniramine','ديفينهيدرامين':'diphenhydramine','سالبوتامول':'salbutamol','فينتولين':'ventolin','بوديزونيد':'budesonide','فلوتيكازون':'fluticasone','مونتيليوكاست':'montelukast','بريدنيزولون':'prednisolone','ديكساميثازون':'dexamethasone','هيدروكورتيزون':'hydrocortisone','بيتاميثازون':'betamethasone','موميتازون':'mometasone','كلوتريمازول':'clotrimazole','فلوكونازول':'fluconazole','ايتراكونازول':'itraconazole','كيتوكونازول':'ketoconazole','تيربينافين':'terbinafine','اسيكلوفير':'acyclovir','فالاسيكلوفير':'valacyclovir','اوسيلتاميفير':'oseltamivir','تاميفلو':'tamiflu','البندازول':'albendazole','ميبندازول':'mebendazole','ايفرمكتين':'ivermectin','برازيكوانتيل':'praziquantel','ميترونيدازول':'metronidazole','تينيدازول':'tinidazole','سيكنيدازول':'secnidazole','سيبروفلوكساسين':'ciprofloxacin','ليفوفلوكساسين':'levofloxacin','موكسيفلوكساسين':'moxifloxacin','نورفلوكساسين':'norfloxacin','ازيثرومايسين':'azithromycin','ازيثروميسين':'azithromycin','كلاريثرومايسين':'clarithromycin','اريثرومايسين':'erythromycin','دوكسيسيكلين':'doxycycline','تتراسيكلين':'tetracycline','اموكسيسيلين':'amoxicillin','اوجمنتين':'augmentin','امبيسيلين':'ampicillin','بنسلين':'penicillin','سيفالكسين':'cephalexin','سيفوروكسيم':'cefuroxime','سيفيكسيم':'cefixime','سيفدينير':'cefdinir','سيفترياكسون':'ceftriaxone','سيفوتاكسيم':'cefotaxime','سيفازولين':'cefazolin','جنتاميسين':'gentamicin','اميكاسين':'amikacin','فانكومايسين':'vancomycin','ميروبينيم':'meropenem','اميبينيم':'imipenem','لينيزوليد':'linezolid','نيتروفورانتوين':'nitrofurantoin','فوسفومايسين':'fosfomycin','سلفاميثوكسازول':'sulfamethoxazole','سبترين':'septrin','باكتريم':'bactrim','فلاجيل':'flagyl','انتينال':'antinal','سمكتا':'smecta','ايموديوم':'imodium','جافيسكون':'gaviscon','ريني':'rennie','مالوكس':'maalox','نكسيوم':'nexium','لوسيك':'losec','كونترولوك':'controloc','زوركال':'zurcal','باريت':'pariet','جلوكوفاج':'glucophage','جانوفيا':'januvia','جالفوس':'galvus','تراجينتا':'trajenta','جارديانس':'jardiance','فورسيجا':'forxiga','اوزمبيك':'ozempic','ساكسيندا':'saxenda','فيكتوزا':'victoza','ليبيتور':'lipitor','كريستور':'crestor','زوكور':'zocor','كونكور':'concor','نورفاسك':'norvasc','بلافيكس':'plavix','اسبوسيد':'aspocid','ماريفان':'marevan','كليكسان':'clexane','فراجمين':'fragmin','سيمبيكورت':'symbicort','سيريتيد':'seretide','بولميكورت':'pulmicort','فليكسوتيد':'flixotide','نازونيكس':'nasonex','افاميس':'avamys','كلارينيز':'clarinase','زيرتك':'zyrtec','كلاريتين':'claritine','تلفاست':'telfast','ايريوس':'aerius','زيزال':'xyzal','سنجولير':'singulair','زيثروماكس':'zithromax','كلاسيد':'klacid','تافانيك':'tavanic','سيبروباي':'ciprobay','سيبرو':'cipro','ديفلوكان':'diflucan','كانيستين':'canesten','داكتارين':'daktarin','لاميزيل':'lamisil','زوفيراكس':'zovirax','فالتريكس':'valtrex','فيفادول':'fevadol','ادول':'adol','اكسترا':'extra','ادفانس':'advance','بلاس':'plus','بلس':'plus','فورت':'forte','جونيور':'junior','سينس':'sinus','كولد':'cold','فلو':'flu','نايت':'night','لايت':'light','ماكس':'max','الترا':'ultra','سوبر':'super','كومبليت':'complete','مالتي':'multi','فيتامين':'vitamin','كالسيوم':'calcium','مغنيسيوم':'magnesium','زنك':'zinc','اوميجا':'omega','بروبيوتيك':'probiotic','كولاجين':'collagen','هيالورونيك':'hyaluronic','ريتينول':'retinol','نياسيناميد':'niacinamide','سيراميد':'ceramide','بانثينول':'panthenol','يوريا':'urea','ساليسيليك':'salicylic','جليكوليك':'glycolic','ازيليك':'azelaic','كوجيك':'kojic','اربوتين':'arbutin','لاروش':'laroche','بوزيه':'posay','ايفاكلار':'effaclar','سيكابلاست':'cicaplast','انثيليوس':'anthelios','فيشي':'vichy','يورياج':'uriage','افين':'avene','بيوديرما':'bioderma','سينسيبيو':'sensibio','سيبيوم':'sebium','نوكس':'nuxe','كودالي':'caudalie','سيرافي':'cerave','سيتافيل':'cetaphil','يوسيرين':'eucerin','نيفيا':'nivea','دوف':'dove','لوريال':'loreal','غارنييه':'garnier','مايبيلين':'maybelline','ريفلون':'revlon','شانيل':'chanel','ديور':'dior','كلينيك':'clinique','لانكوم':'lancome','اورديناري':'ordinary','كريم':'cream','جل':'gel','شامبو':'shampoo','صابون':'soap','لوشن':'lotion','سيروم':'serum','ماسك':'mask','قطره':'drops','بخاخ':'spray','شراب':'syrup','اقراص':'tablets','كبسولات':'capsules','حقن':'injection','مرهم':'ointment','لبوس':'suppository'};
const PA_AR={'ا':'a','ب':'b','ت':'t','ث':'th','ج':'g','ح':'h','خ':'kh','د':'d','ذ':'z','ر':'r','ز':'z','س':'s','ش':'sh','ص':'s','ض':'d','ط':'t','ظ':'z','ع':'','غ':'g','ف':'f','ق':'k','ك':'k','ل':'l','م':'m','ن':'n','ه':'h','و':'w','ي':'y','ه':'h','ى':'a','ؤ':'w','ئ':'y','ء':'','پ':'b','چ':'ch','ڤ':'f','گ':'g'};
function paSkel(w){
  if(!w)return'';
  w=String(w);
  if(PA_ALIAS[w])w=PA_ALIAS[w];
  else if(w.length>4&&w.startsWith('ال')&&PA_ALIAS[w.slice(2)])w=PA_ALIAS[w.slice(2)];
  else if(w.length>4&&w.startsWith('ال'))w=w.slice(2);
  let t='';
  for(let i=0;i<w.length;i++){
    if(w[i]==='ت'&&w[i+1]==='ش'){t+='ch';i++;continue;}
    const c=w[i];
    t+=(PA_AR[c]!==undefined?PA_AR[c]:c);}
  t=t.replace(/igh/g,'i').replace(/gh/g,'').replace(/ph/g,'f').replace(/ck/g,'k').replace(/tch/g,'ch');
  t=t.replace(/c(?=[eiy])/g,'s').replace(/c/g,'k').replace(/x/g,'ks').replace(/q/g,'k').replace(/v/g,'f').replace(/p/g,'b').replace(/j/g,'g');
  t=t.replace(/[aeiouwy]/g,'').replace(/(.)\1+/g,'$1');
  return t;}
const _paHayCache=new Map();
function paHaySkels(hay){
  let v=_paHayCache.get(hay);
  if(!v){const ws=hay.split(' ').filter(Boolean).map(paSkel).filter(Boolean);
    v={ws:ws,joined:ws.join('')};
    if(_paHayCache.size>40000)_paHayCache.clear();
    _paHayCache.set(hay,v);}
  return v;}
function paEdit1(a,b){
  if(Math.abs(a.length-b.length)>1)return false;
  let i=0,j=0,d=0;
  while(i<a.length&&j<b.length){
    if(a[i]===b[j]){i++;j++;}
    else{d++;if(d>1)return false;
      if(a.length>b.length)i++;else if(b.length>a.length)j++;else{i++;j++;}}}
  return d+(a.length-i)+(b.length-j)<=1;}
/* Compiled once per query (2026-12-30): wildcard RegExp + skeletons are
   built a single time, not per record. Consecutive * collapse to one and
   each * matches within one word only, matched by sequential
   indexOf, so patterns like a*b*c*d can never backtrack. */
const _paQCache=new Map();
function paCompileQ(q){
  let terms=_paQCache.get(q);
  if(terms)return terms;
  terms=q.split(' ').filter(Boolean).map(w=>{
    if(w.includes('*')){
      /* Literal parts matched in order with indexOf: no RegExp, so a
         pattern like a*a*a*b can never backtrack. A * never crosses a
         space (each query term is one word). */
      return {parts:w.replace(/\*+/g,'*').split('*')};}
    return {w:w,sk:paSkel(w),gib:/^[a-z]+$/.test(w)&&w.length>=4&&new Set(w).size<=2};});
  if(_paQCache.size>200)_paQCache.clear();
  _paQCache.set(q,terms);
  return terms;}
function qMatch(hay,q){
  return paCompileQ(q).every(t=>{
    if(t.parts)return hay.split(' ').some(word=>{let pos=0;
      for(const part of t.parts){
        if(!part)continue;
        const idx=word.indexOf(part,pos);
        if(idx<0)return false;
        pos=idx+part.length;}
      return true;});
    if(hay.includes(t.w))return true;
    if(t.gib)return false;
    const sk=t.sk;
    if(sk.length<2)return false;
    const h=paHaySkels(hay);
    if(sk.length<=3)return h.ws.some(s=>s===sk);
    if(h.ws.some(s=>s.includes(sk)))return true;
    for(let i=0;i+1<h.ws.length;i++)if((h.ws[i]+h.ws[i+1]).includes(sk)&&sk.length>=7)return true;
    return sk.length>=6&&h.ws.some(s=>s[0]===sk[0]&&paEdit1(s,sk));});}
function paScore(hay,q){
  let sc=0;
  for(const w of q.split(' ').filter(Boolean)){
    if(hay.includes(w)){sc+=4;continue;}
    if(PA_ALIAS[w]&&hay.includes(PA_ALIAS[w])){sc+=4;continue;}
    const sk=paSkel(w);const h=paHaySkels(hay);
    if(h.ws.some(s=>s===sk))sc+=3;
    else if(h.ws.some(s=>s.includes(sk)))sc+=2;
    else sc+=1;}
  return sc;}
/* UI simplify 2026-12-26: quick dosage-form filter (Delil-style), data field only */
var paFormFilter='';
var PA_FORM_KEYS={tab:['tablet','caplet'],cap:['capsule'],syr:['syrup','suspension','oral solution','elixir','oral drops'],inj:['injection','infusion','vial','ampoule','ampoules'],top:['cream','ointment','gel','lotion','paste','foam','shampoo'],drop:['eye drops','ear drops','nasal drops','drops'],spray:['spray','inhaler','inhalation','aerosol','nebul'],supp:['suppositor','pessary','enema']};
function paFormMatch(r){if(!paFormFilter)return true;var f=String(r['Dosage Form']||'').toLowerCase();var ks=PA_FORM_KEYS[paFormFilter]||[];for(var i=0;i<ks.length;i++){if(f.indexOf(ks[i])>=0)return true;}return false;}
window.paSetForm=function(v,el){paFormFilter=v||'';document.querySelectorAll('#formChips .fchip').forEach(function(c){c.classList.toggle('active',c===el);});applyFilter();};
function paCloseFavBoxes(){document.querySelectorAll('.favbox.open').forEach(function(b){b.classList.remove('open');});}
document.addEventListener('input',function(e){if(e.target&&e.target.type==='search')paCloseFavBoxes();},true);
function onSearch(){paCloseFavBoxes();clearTimeout(window._t);window._t=setTimeout(applyFilter,180);}
function openDrawer(which){
  closeDrawers();
  $('scrim').classList.add('open');
  $(which==='cos'?'cosDrawer':'drugDrawer').classList.add('open');
  document.body.style.overflow='hidden';}

/* ===== merge stage 3 batch 3 (2026-12-30): product/alternatives/
   favourites/share -> app.js =====
   Moved verbatim: strengthOf/pvOf/altKeyOf/buildAlt/closeModal existed
   byte-identically in both country blocks (verified before removal).
   openDrug/altHtml stay in app.html (they differ per country: price
   field/currency/photo source/labels). The favourites/history/share
   block was already a single shared copy after the country blocks; it
   moves verbatim into paInitFavShare() and app.html calls it at the
   exact same point, so execution timing, DOM readiness, monkey-patch
   order (openDrug/renderCos/hooks) and storage keys are unchanged.
   COUNTRY/CUR/load/save/applyFont are passed in from that call site.
   Dosing untouched. priceOf/fmtP/packOf/$/DRUGS/ALT resolve at call
   time from the country block, as before. */
function strengthOf(r){let s=(r['Strength']||'')+'';const u=(r['Strength Unit']||'').replace(/,\s*$/,'');if(u&&!s.includes(u))s=(s+' '+u).trim();return s;}
function pvOf(r){const p=priceOf(r);return p==null?1e12:p;}
function altKeyOf(r){
  const comps=(r['Scientific Name']||'').split(/[,/]/).map(s=>s.trim()).filter(Boolean).map(baseCompJS);
  const unit=((r['Strength Unit']||'').replace(/,\s*$/,'').trim().toLowerCase());
  const rawParts=String(r['Strength']||'').split(',').map(s=>s.trim().toLowerCase());
  if(comps.length>1&&rawParts.length===comps.length){
    const pairs=comps.map((c,i)=>[c,rawParts[i]]).sort((a,b)=>a[0]<b[0]?-1:1);
    return pairs.map(p=>p[0]).join('+')+'|'+pairs.map(p=>p[1]).join(',')+'|'+unit;}
  return comps.join('+')+'|'+strengthOf(r).toLowerCase().replace(/\s+/g,'');}
function buildAlt(){ALT={};DRUGS.forEach((r,i)=>{const k=altKeyOf(r);(ALT[k]=ALT[k]||[]).push(i);});}
function closeModal(){$('modal').classList.remove('open');}
function paInitFavShare(COUNTRY,CUR,load,save,applyFont){
var FAVK='pa_fav_'+COUNTRY, RECK='pa_recent_'+COUNTRY;
/* v3.1.3: history + favourites in EVERY tab (drugs/cos/dose/inter/preg), per tab + country */
function favKeyT(tab){return tab==='drugs'?FAVK:'pa_fav_'+COUNTRY+'_'+tab;}
function recKeyT(tab){return tab==='drugs'?RECK:'pa_recent_'+COUNTRY+'_'+tab;}
/* Safe delegated actions (2026-12-30): values travel in data-*
   attributes (escaped by esc) instead of inline JS string literals. */
function paActBtn(act,tab,val,cls,style,title,inner){
  return '<button class="'+cls+'"'+(style?' style="'+style+'"':'')+(title?' title="'+esc(title)+'"':'')
    +' data-pa-act="'+act+'" data-pa-tab="'+esc(tab||'')+'" data-pa-val="'+esc(val)+'">'+inner+'</button>';}
document.addEventListener('click',function(e){
  var b=e.target&&e.target.closest?e.target.closest('[data-pa-act]'):null;if(!b)return;
  var act=b.getAttribute('data-pa-act'),tab=b.getAttribute('data-pa-tab'),val=b.getAttribute('data-pa-val');
  if(act==='recentGo')paRecentGo(val,tab);
  else if(act==='removeRecent')paRemoveRecent(tab,val);
  else if(act==='historyGo')paHistoryGo(val);
  else if(act==='historyRemove')paHistoryRemove(val);
  else if(act==='favGo')paFavGo(val);
  else if(act==='favTabGo')paFavTabGo(tab,val);
  else if(act==='removeFav')paRemoveFav(tab,val);
});
/* v3.2.1: remove ANY favourite (incl. old active-ingredient ones) via X on chip */
window.paRemoveFav=function(tab,val){var k=favKeyT(tab);var favs=load(k).filter(function(x){return x!==val;});save(k,favs);renderFavRecent();paToast('اتشال من المفضلة');};
window.paToggleFavTab=function(tab,label,btn){label=String(label||'').trim();if(!label)return;var k=favKeyT(tab);var favs=load(k);
  var ix=favs.indexOf(label);if(ix>=0){favs.splice(ix,1);paToast('اتشال من المفضلة');}else{favs.unshift(label);paToast('⭐ اتضاف للمفضلة');}
  save(k,favs.slice(0,60));renderFavRecent();if(btn)syncFavTabBtn(btn,tab,label);};
function syncFavTabBtn(btn,tab,label){var on=load(favKeyT(tab)).indexOf(label)>=0;btn.textContent=on?'⭐ في المفضلة':'☆ أضف للمفضلة';btn.classList.toggle('favon',on);}
window.paFavTabGo=function(tab,label){
  if(tab==='cos'){var e=document.getElementById('cq');if(e){e.value=label;renderCos();}}
  else if(tab==='dose'){if(label.indexOf('BRAND|')===0){var bi=findDrugByKey(label.slice(6));if(bi>=0){setBrandDose(bi);}else paToast('الصنف ده مش موجود في البيانات الحالية');}else if(typeof DOSING!=='undefined'&&DOSING[label]){openCalc(label);}else{var d=document.getElementById('dq');if(d){d.value=label;renderDoseList();}var b=document.getElementById('bq');if(b){b.value=label;renderBrandPick();}}}
  else if(tab==='inter'){var ix=(typeof ING_LIST!=='undefined')?ING_LIST.indexOf(label):-1;if(ix>=0){setPick(1,ix);}else{var i1=document.getElementById('iq1');if(i1){i1.value=label;renderPick(1);}}}
  else if(tab==='preg'){var pq=document.getElementById('pq');if(pq){pq.value=label;renderPreg();}}
  window.scrollTo(0,0);};
function drugKey(r){return [(r['Registration Number']||''),(r['Drug Name']||''),(r['Scientific Name']||''),(r['Strength']||''),(r['Strength Unit']||''),(r['Dosage Form']||''),(r['Package Size']||''),(r['Pack Description']||''),(r['Volume / Size']||''),(r['Size Unit']||''),(r['Manufacturing Company']||'')].join('|');}
function findDrugByKey(k){for(var i=0;i<DRUGS.length;i++)if(drugKey(DRUGS[i])===k)return i;var p=String(k||'').split('|');if(p.length===4){for(var j=0;j<DRUGS.length;j++){var r=DRUGS[j];if((r['Registration Number']||'')===p[0]&&(r['Drug Name']||'')===p[1]&&(r['Scientific Name']||'')===p[2]&&(r['Strength']||'')===p[3])return j;}}return -1;}
/* v3.2.0: favourites are BRAND + strength (Mohamed), never the active alone.
   Dose favourites store BRAND|<drugKey> so tapping reopens that exact product. */
function favBrandLabel(r){var nm=(r&&r['Drug Name'])||'';var st='';try{st=(typeof strengthOf==='function')?strengthOf(r):(r['Strength']||'');}catch(e){}st=String(st||'').trim().replace(/,$/,'');
  return (st&&nm.toUpperCase().indexOf(st.toUpperCase())<0)?nm+' \u2014 '+st:nm;}
function favDisplay(tab,t){if(tab==='dose'&&String(t).indexOf('BRAND|')===0){var i=findDrugByKey(String(t).slice(6));return i>=0?favBrandLabel(DRUGS[i]):(String(t).split('|')[2]||t);}return t;}
window.paToggleFav=function(i,btn){var r=DRUGS[i];if(!r)return;var k=drugKey(r);var favs=load(FAVK);
  var ix=favs.indexOf(k);if(ix>=0){favs.splice(ix,1);paToast('اتشال من المفضلة');}else{favs.unshift(k);paToast('⭐ اتضاف للمفضلة');}
  save(FAVK,favs.slice(0,60));renderFavRecent();if(btn)syncFavBtn(btn,k);};
function syncFavBtn(btn,k){var on=load(FAVK).indexOf(k)>=0;btn.textContent=on?'⭐ في المفضلة':'☆ أضف للمفضلة';btn.classList.toggle('favon',on);}
function pushRecent(term,tab){term=String(term||'').trim();if(term.length<2)return;tab=tab||'drugs';var rk=recKeyT(tab);var rec=load(rk).filter(function(x){return x!==term;});rec.unshift(term);save(rk,rec.slice(0,15));renderFavRecent();}
/* v3.2.2: history stays as-is (active/search term); X per item + Clear history (Mohamed) */
window.paRemoveRecent=function(tab,val){var k=recKeyT(tab);save(k,load(k).filter(function(x){return x!==val;}));renderFavRecent();paToast('اتشال من الهيستوري');};
window.paHistoryRemove=function(val){var m=document.getElementById('paHistModal');var tab=m?m._tab:'drugs';save(recKeyT(tab),load(recKeyT(tab)).filter(function(x){return x!==val;}));renderFavRecent();paHistoryOpen(tab);};
window.paRecentGo=function(term,tab){tab=tab||'drugs';
  function setv(id,fn){var e=document.getElementById(id);if(e){e.value=term;if(fn&&window[fn])window[fn]();}}
  if(tab==='drugs')setv('q','onSearch');
  else if(tab==='cos')setv('cq','renderCos');
  else if(tab==='dose'){setv('dq','renderDoseList');setv('bq','renderBrandPick');}
  else if(tab==='inter'){var e=document.getElementById('iq1');if(e){e.value=term;renderPick(1);}}
  else if(tab==='preg')setv('pq','renderPreg');
  window.scrollTo(0,0);};
window.paFavGo=function(k){var i=findDrugByKey(k);if(i>=0)openDrug(i);else paToast('الصنف ده مش موجود في البيانات الحالية');};
/* v3.1.9: recent searches capped at 5 chips + full history list (Mohamed) */
function recentHtml(rec,tab){
  var h='<div class="secttl">🕘 آخر بحث:</div><div class="chips">'+rec.slice(0,5).map(function(t){return '<span class="favchip">'+paActBtn('recentGo',tab,t,'chip','','',esc(t))+paActBtn('removeRecent',tab,t,'favx','','شيل من الهيستوري','✕')+'</span>';}).join('');
  if(rec.length>5)h+='<button class="chip" style="background:var(--teal);color:#fff" onclick="paHistoryOpen(\''+tab+'\')">📜 قائمة التاريخ ('+Math.min(rec.length,15)+')</button>';
  else if(rec.length)h+='<button class="chip" onclick="paHistoryOpen(\''+tab+'\')">📜 قائمة التاريخ</button>';
  return h+'</div>';}
window.paHistoryOpen=function(tab){tab=tab||'drugs';var rec=load(recKeyT(tab));
  var m=document.getElementById('paHistModal');
  if(!m){m=document.createElement('div');m.id='paHistModal';m.className='modal';
    m.innerHTML='<div style="background:var(--card);color:var(--ink,#111);width:100%;max-width:560px;max-height:82vh;overflow:auto;border-radius:16px 16px 0 0;padding:16px" dir="'+((typeof paLang==='function'&&paLang()==='en')?'ltr':'rtl')+'"><div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:calc(17px * var(--pa-fs,1))">📜 قائمة التاريخ — آخر 15 بحث</b><button class="chip" onclick="paHistoryClose()">✕ إغلاق</button></div><button class="chip" style="display:block;width:100%;margin-top:12px;padding:11px;color:#c0392b;border-color:#c0392b;font-weight:800" onclick="paHistoryClear()">🗑️ Clear history — مسح الهيستوري كله</button><div id="paHistList" style="margin-top:10px"></div></div>';
    m.addEventListener('click',function(e){if(e.target===m)paHistoryClose();});
    document.body.appendChild(m);}
  m._tab=tab;
  var list=document.getElementById('paHistList');
  list.innerHTML=rec.length?rec.slice(0,15).map(function(t){return '<div style="display:flex;gap:6px;margin:6px 0">'+paActBtn('historyGo','',t,'chip','flex:1;text-align:right;border-radius:10px;padding:10px 12px','','🕘 '+esc(t))+paActBtn('historyRemove','',t,'chip','color:#e0655a;font-weight:800;border-radius:10px;padding:10px 13px','شيل من الهيستوري','✕')+'</div>';}).join(''):'<p>السجل فاضي</p>';
  m.classList.add('open');};
window.paHistoryClose=function(){var m=document.getElementById('paHistModal');if(m)m.classList.remove('open');};
window.paHistoryGo=function(term){var m=document.getElementById('paHistModal');var tab=m?m._tab:'drugs';paHistoryClose();paRecentGo(term,tab);};
window.paHistoryClear=function(){var m=document.getElementById('paHistModal');var tab=m?m._tab:'drugs';save(recKeyT(tab),[]);paHistoryClose();renderFavRecent();paToast('اتمسح سجل البحث');};
function renderFavRecent(){
  var box=document.getElementById('favRecent');
  if(box){var favs=load(FAVK),rec=load(RECK);var h='';
    h+='<div class="secttl">⭐ المفضلة:</div>';if(!favs.length)h+='<div class="favempty">لا توجد مفضلة بعد</div>';if(favs.length){h+='<div><div class="chips">'+favs.slice(0,12).map(function(k){var i=findDrugByKey(k);var nm=i>=0?favBrandLabel(DRUGS[i]):k.split('|')[1];return '<span class="favchip">'+paActBtn('favGo','',k,'chip','','',esc(nm))+paActBtn('removeFav','drugs',k,'favx','','شيل من المفضلة','✕')+'</span>';}).join('')+'</div></div>';}
    if(rec.length){h+=recentHtml(rec,'drugs');}else{h+='<div class="secttl">🕘 آخر بحث:</div><div class="favempty">لا يوجد سجل بحث بعد</div>';}
    box.innerHTML='<button class="favtoggle" onclick="this.parentNode.classList.toggle(\'open\')"><span>⭐ المفضلة والتاريخ</span><span class="arr">▾</span></button><div class="favbody">'+h+'</div>';box.classList.remove('hidden');}
  ['cos','dose','inter','preg'].forEach(function(tab){
    var b=document.getElementById('favRecent_'+tab);if(!b)return;
    var fv=load(favKeyT(tab)),rc=load(recKeyT(tab));var hh='';
    hh+='<div class="secttl">⭐ المفضلة:</div>';if(!fv.length)hh+='<div class="favempty">لا توجد مفضلة بعد</div>';if(fv.length){hh+='<div><div class="chips">'+fv.slice(0,12).map(function(t){return '<span class="favchip">'+paActBtn('favTabGo',tab,t,'chip','','',esc(favDisplay(tab,t)))+paActBtn('removeFav',tab,t,'favx','','شيل من المفضلة','✕')+'</span>';}).join('')+'</div></div>';}
    if(rc.length){hh+=recentHtml(rc,tab);}else{hh+='<div class="secttl">🕘 آخر بحث:</div><div class="favempty">لا يوجد سجل بحث بعد</div>';}
    b.innerHTML='<button class="favtoggle" onclick="this.parentNode.classList.toggle(\'open\')"><span>⭐ المفضلة والتاريخ</span><span class="arr">▾</span></button><div class="favbody">'+hh+'</div>';b.classList.remove('hidden');});}
window.renderFavRecent=renderFavRecent;
/* insert favourites/recent box at top of drugs view */
[['viewDrugs','favRecent'],['viewCos','favRecent_cos'],['viewDose','favRecent_dose'],['viewInter','favRecent_inter'],['viewPreg','favRecent_preg']].forEach(function(pair){
  var v=document.getElementById(pair[0]);if(v&&!document.getElementById(pair[1])){var fb=document.createElement('div');fb.id=pair[1];fb.className='favbox hidden';v.insertBefore(fb,v.firstChild);}});
/* record search terms on change (Enter/blur) for every search input */
var _tabOf={q:'drugs',cq:'cos',bq:'dose',dq:'dose',iq1:'inter',iq2:'inter',pq:'preg'};Object.keys(_tabOf).forEach(function(id){var tab=_tabOf[id];var el=document.getElementById(id);if(el)el.addEventListener('change',function(){pushRecent(el.value,tab);});});
/* ---- share + cheaper alternative + favourite in drug sheet ---- */
function shareText(r){var p=(typeof priceOf==='function')?priceOf(r):null;
  var lines=['💊 '+r['Drug Name']];
  if(r['Scientific Name'])lines.push('المادة الفعالة: '+r['Scientific Name']);
  var st=(typeof strengthOf==='function')?strengthOf(r):'';if(st)lines.push('التركيز: '+st);
  if(r['Dosage Form'])lines.push('الشكل: '+r['Dosage Form']);
  lines.push(p!=null?(paLbl('السعر: ','Price: ')+fmtP(p)+' '+CUR):paLbl('السعر: غير متوفر حاليًا','Price: currently unavailable'));
  lines.push('— من تطبيق Pharmacy Assistant');lines.push('https://mohamedsaad225.github.io/pharmacy-assistant-prices/');
  return lines.join('\n');}
window.paShareDrug=function(i){var r=DRUGS[i];if(!r)return;var txt=shareText(r);
  var photo='';try{if(typeof PHOTOS!=='undefined'&&PHOTOS[r['Registration Number']])photo=PHOTOS[r['Registration Number']];}catch(e){}
  if(window.AndroidShare&&AndroidShare.shareProduct){AndroidShare.shareProduct(txt,photo);return;}
  window.open('https://wa.me/?text='+encodeURIComponent(txt),'_blank');};
window.paShareCos=function(name,actives,price,photo){var lines=['💄 '+name];if(actives)lines.push('المادة الفعالة: '+actives);
  lines.push(price?(paLbl('السعر: ','Price: ')+price+' '+CUR):paLbl('السعر: غير متوفر حاليًا','Price: currently unavailable'));lines.push('— من تطبيق Pharmacy Assistant');lines.push('https://mohamedsaad225.github.io/pharmacy-assistant-prices/');
  var txt=lines.join('\n');
  if(window.AndroidShare&&AndroidShare.shareProduct){AndroidShare.shareProduct(txt,photo||'');return;}
  window.open('https://wa.me/?text='+encodeURIComponent(txt),'_blank');};
window.paCheaper=function(i){var r=DRUGS[i];if(!r||typeof altKeyOf!=='function')return;
  var group=(ALT[altKeyOf(r)]||[]).filter(function(j){return j!==i;});
  var priced=group.filter(function(j){return priceOf(DRUGS[j])!=null;}).sort(function(a,b){return pvOf(DRUGS[a])-pvOf(DRUGS[b]);});
  if(priced.length){openDrug(priced[0]);paToast('💰 ده أرخص بديل بنفس المادة والتركيز');}
  else if(group.length){openDrug(group[0]);paToast('فيه بدائل بس من غير سعر موثّق');}
  else paToast('لا يوجد بديل مسجل بنفس المادة والتركيز');};
var _openDrug=window.openDrug;
window.openDrug=function(i){_openDrug(i);var r=DRUGS[i];if(!r)return;pushRecent(r['Drug Name'],'drugs');
  var sheet=document.getElementById('sheet');if(!sheet)return;
  var bar=document.createElement('div');bar.className='actionbar';
  var favBtn=document.createElement('button');syncFavBtn(favBtn,drugKey(r));
  favBtn.onclick=function(){paToggleFav(i,favBtn);};
  var shBtn=document.createElement('button');shBtn.textContent='📲 مشاركة واتساب';
  shBtn.onclick=function(){paShareDrug(i);};
  var chBtn=document.createElement('button');chBtn.className='cheapbtn';chBtn.textContent='💰 بديل أرخص';
  chBtn.onclick=function(){paCheaper(i);};
  bar.appendChild(chBtn);bar.appendChild(shBtn);bar.appendChild(favBtn);
  var sub=sheet.querySelector('.sub');var anchor=sub?sub.nextSibling:sheet.children[2];
  sheet.insertBefore(bar,anchor||null);
  applyFont(parseFloat(localStorage.getItem('pa_fontscale')||'1')||1);};
/* cosmetics share buttons after each render */
var _renderCos=window.renderCos;
if(typeof _renderCos==='function'){window.renderCos=function(more){_renderCos(more);
  document.querySelectorAll('#clist .card').forEach(function(card){
    if(card.querySelector('.actionbar'))return;
    var c=(typeof cosShown!=='undefined'&&card.dataset.cidx!=null)?cosShown[Number(card.dataset.cidx)]:null;
    if(!c){var gn=card.querySelector('.bname');if(!gn)return;var nm=gn.textContent.trim();
    for(var i=0;i<COS.length;i++)if(COS[i].name===nm){c=COS[i];break;}}
    if(!c)return;var bar=document.createElement('div');bar.className='actionbar';
    var b=document.createElement('button');b.textContent='📲 مشاركة واتساب';
    b.onclick=function(){paShareCos(c.name+' — '+c.brand,c.actives,c.price?fmtP(c.price):'',c.photo||'');};
    var fb2=document.createElement('button');syncFavTabBtn(fb2,'cos',c.name);
    fb2.onclick=function(){paToggleFavTab('cos',c.name,fb2);};
    bar.appendChild(b);bar.appendChild(fb2);card.appendChild(bar);});};}
/* v3.1.3 hooks: dose / interactions / pregnancy history + favourites */
(function(){
  function favBtn(tab,label){var b=document.createElement('button');syncFavTabBtn(b,tab,label);b.onclick=function(){paToggleFavTab(tab,label,b);};return b;}
  if(typeof window.openCalc==='function'){var _oc=window.openCalc;window.openCalc=function(key){_oc(key);pushRecent(key,'dose');};}
  if(typeof window.gotoCalc==='function'){var _gc=window.gotoCalc;window.gotoCalc=function(key){_gc(key);pushRecent(key,'dose');};}
  if(typeof window.setBrandDose==='function'){var _sb=window.setBrandDose;window.setBrandDose=function(i){_sb(i);try{if(DRUGS[i])pushRecent(DRUGS[i]['Drug Name'],'dose');}catch(e){}};}
  if(typeof window.renderCalc==='function'){var _rc=window.renderCalc;window.renderCalc=function(){_rc();
    try{var box=document.getElementById('dosecalc');if(box&&typeof doseSel!=='undefined'&&doseSel&&!box.querySelector('.paFavBar')){
      var bar=document.createElement('div');bar.className='actionbar paFavBar';
      if(typeof doseBrand!=='undefined'&&doseBrand!=null&&DRUGS[doseBrand]){bar.appendChild(favBtn('dose','BRAND|'+drugKey(DRUGS[doseBrand])));}
      else{var nb=document.createElement('button');nb.textContent='\u2606 \u0623\u0636\u0641 \u0627\u0644\u0628\u0631\u0627\u0646\u062f \u0644\u0644\u0645\u0641\u0636\u0644\u0629';nb.onclick=function(){paToast('\u0627\u062e\u062a\u0627\u0631 \u0627\u0644\u0628\u0631\u0627\u0646\u062f \u0628\u062a\u0631\u0643\u064a\u0632\u0647 \u0627\u0644\u0623\u0648\u0644 \u0645\u0646 \u0628\u062d\u062b \u0627\u0644\u0628\u0631\u0627\u0646\u062f \u0641\u0648\u0642\u060c \u0648\u0628\u0639\u062f\u064a\u0646 \u0636\u064a\u0641\u0647 \u0644\u0644\u0645\u0641\u0636\u0644\u0629');};bar.appendChild(nb);}
      var res=box.querySelector('.dres');if(res)res.appendChild(bar);else box.appendChild(bar);}}catch(e){}};}
  if(typeof window.setPick==='function'){var _sp=window.setPick;window.setPick=function(n,i){_sp(n,i);
    try{var ing=ING_LIST[i];if(ing){pushRecent(ing,'inter');
      var sel=document.querySelector('#ipick'+n+' .picksel');if(sel&&!sel.querySelector('.paFavBar')){
        var bar=document.createElement('div');bar.className='actionbar paFavBar';bar.appendChild(favBtn('inter',ing));sel.appendChild(bar);}}}catch(e){}};}
  if(typeof window.renderPreg==='function'){var _rp=window.renderPreg;window.renderPreg=function(){_rp.apply(null,arguments);
    try{document.querySelectorAll('#pglist .pregcard:not(.paNoData)').forEach(function(card){
      if(card.querySelector('.paFavBar'))return;var gn=card.querySelector('.gname');if(!gn)return;var nm=gn.textContent.trim();if(!nm)return;
      var bar=document.createElement('div');bar.className='actionbar paFavBar';bar.appendChild(favBtn('preg',nm));card.appendChild(bar);});}catch(e){}};}
})();
}

/* Merge stage 3 batch 4 (2026-12-30): cosmetics -> app.js.
   cosKeyOf (x3), validEgCos/updateCosUI/clearCosBrand/selBrand (x2 each)
   were byte-identical in both country blocks and moved verbatim.
   buildBrandChips was SA-only; EG built chips inline in applyEgyptCos
   resetting the active brand, preserved via buildBrandChips(true).
   renderCos differed in exactly 2 lines (price format/currency and the
   no-price text); unified via fmtP()+paCur() (SA fmtP = round-to-2 +
   toFixed(2), identical for the verified <=2dp prices; EG fmtP/paCur
   unchanged) and a country check for the no-price text. openCos moved
   from the shared scripts; its Egypt check tested location.pathname for
   eg.html, which never matches since stage 2 (app.html?country=eg), so
   Egypt cosmetics detail showed SAR formatting - now uses the country
   config, restoring pre-merge Egypt behaviour. decorateCos/cosUrl moved
   into paInitCosDecorate(webBtn), called at the exact original point so
   wrapper order (renderCos -> favourites/share -> decorate) is unchanged.
   No data schema, storage key, shape or behaviour change otherwise.
   Dosing logic untouched. */
function cosKeyOf(c){return String((c&&c.brand)||'').trim()+'|'+String((c&&c.name)||'').trim()+'|'+String((c&&c.size)||'').trim();}
function validEgCos(list,curN){let cap=30000;try{cap=PA_COUNT_CAPS.cosmetics;}catch(e){}if(!Array.isArray(list)||!paCountOk(list.length,cap))return null;const clean=list.filter(c=>c&&typeof c==='object'&&c.brand&&c.name);return clean.length>=paMinCount(curN||476,200)?clean:null;}
/* Rebuild the cosmetics brand chips from the current COS, keeping the active brand
   selected when it still exists (resetActive=true: Egypt applyEgyptCos behaviour). */
function buildBrandChips(resetActive){
  const box=$('brandChips');if(!box||typeof COS==='undefined'||!Array.isArray(COS))return;
  const cur=document.querySelector('#brandChips .chip.active');
  const bf=resetActive?'':(cur&&cur.dataset?cur.dataset.brand:'');
  const brands=[...new Set(COS.map(c=>c.brand))];
  const keep=bf&&brands.indexOf(bf)>=0?bf:'';
  box.innerHTML='<button class="chip'+(keep?'':' active')+'" data-brand="" onclick="selBrand(this)">كل البراندات</button>'+brands.map(b=>'<button class="chip'+(b===keep?' active':'')+'" data-brand="'+esc(b)+'" onclick="selBrand(this)">'+esc(b)+'</button>').join('');}
function updateCosUI(){
  const bsel=document.querySelector('#brandChips .chip.active');
  const bf=bsel?bsel.dataset.brand:'';
  $('cosFilterBtn').classList.toggle('on',!!bf);
  const st=$('cosFilterState');
  st.classList.toggle('hidden',!bf);
  if(bf)st.innerHTML='<span>🔎 البراند الحالي: '+esc(bf)+'</span><button onclick="clearCosBrand()">✕ كل البراندات</button>';}
function clearCosBrand(){
  const all=document.querySelector('#brandChips .chip');
  if(all)selBrand(all);closeDrawers();}
function selBrand(el){document.querySelectorAll('#brandChips .chip').forEach(c=>c.classList.remove('active'));el.classList.add('active');renderCos();updateCosUI();closeDrawers();}
let cosShown=[],cosShownN=0,cosLastBrand=null;
/* Paginated (50/page), deferred until the cosmetics tab opens, search haystack
   cached per item (lag fix 2026-12-19: was rendering ALL cosmetics at startup). */
function renderCos(more){
  window.__paCosDirty=false;
  if(!more){
    const q=norm($('cq').value);
    const bsel=document.querySelector('#brandChips .chip.active');
    const bf=bsel?bsel.dataset.brand:'';
    cosShown=COS.filter(c=>{if(bf&&c.brand!==bf)return false;if(!q)return true;
      if(!c._hay)c._hay=norm(c.brand+' '+c.name+' '+(c.nameAr||'')+' '+c.actives+' '+c.use);
      return qMatch(c._hay,q);});
    if(q)cosShown.sort((a,b)=>paScore(b._hay,q)-paScore(a._hay,q));
    cosShownN=0;cosLastBrand=null;$('clist').innerHTML='';
    $('ccount').textContent=paLbl('المنتجات: ','Products: ')+cosShown.length.toLocaleString(paIsEn()?'en-US':'ar-EG');}
  const slice=cosShown.slice(cosShownN,cosShownN+50);cosShownN+=slice.length;
  let html='';
  slice.forEach((c,_ci)=>{const _cidx=(cosShownN-slice.length+_ci);
    if(c.brand!==cosLastBrand){html+='<div class="brandttl">'+esc(c.brand)+'</div>';cosLastBrand=c.brand;}
    html+=`
    <div class="card cos-row" data-cidx="${_cidx}" onclick="openCos(${_cidx})">
      ${c.photo?`<img class="packimg cos-thumb" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none'" src="${esc(c.photo)}" alt="">`:''}
      <div class="cos-main"><div class="rowflex"><div class="bname" style="font-size:calc(15px * var(--pa-fs,1))">${bdi(c.name)}${c.size&&String(c.size).trim()?` <span style="color:var(--muted);font-size:calc(12.5px * var(--pa-fs,1))">(${bdi(c.size)})</span>`:''}</div>
      ${c.price?`<div class="cprice">${fmtP(c.price)} ${paCur()}</div>`:''}</div>
      ${c.actives&&String(c.actives).trim()?`<div class="cact">المادة الفعالة: ${bdi(c.actives)}</div>`:''}
      ${c.use&&String(c.use).trim()?`<div class="meta" style="color:var(--ink)">${esc(c.use)}</div>`:''}
      ${c.price?'':(window.PA_COUNTRY_CONFIG.code==='EG'?`<div class="meta"><span class="noprice">السعر غير معروف</span> — تحقق من الصيدلية</div>`:`<div class="meta">السعر: غير موثّق حاليًا — تحقق من الصيدلية</div>`)}
      </div></div>`;});
  $('clist').insertAdjacentHTML('beforeend',html||(cosShownN===0?'<div class="loading">لا توجد نتائج مطابقة</div>':''));
  const mb=$('cmore');if(mb)mb.classList.toggle('hidden',cosShownN>=cosShown.length);}
function openCos(idx){
  var c=(typeof cosShown!=='undefined')?cosShown[idx]:null;if(!c)return;
  var eg=window.PA_COUNTRY_CONFIG.code==='EG';
  var price=c.price?(eg?fmtP(c.price)+' '+paCurEG():Number(c.price).toFixed(2)+' '+paCurSA()):paLbl(window.PA_COUNTRY_CONFIG.priceUnavailableAr,'Price unavailable');
  var rows='';
  function row(k,v){if(v)rows+='<tr><td class="k">'+k+'</td><td>'+esc(v)+'</td></tr>';}
  row('البراند',c.brand);row('الحجم',c.size);row('السعر',price);
  document.getElementById('sheet').innerHTML=
    '<button type="button" onclick="closeModal()" style="position:sticky;top:0;float:right;margin-inline-end:8px;background:var(--teal);color:#fff;border:0;border-radius:20px;padding:8px 14px;font-size:calc(14px * var(--pa-fs,1));font-weight:800;cursor:pointer;z-index:2">رجوع للقائمة ←</button>'
    +'<h2>'+bdi(c.name)+'</h2><div class="sub">'+esc(c.nameAr||c.brand||'')+'</div>'
    +(c.photo?'<img class="packimg" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display=\'none\'" src="'+esc(c.photo)+'" alt="">':'')
    +'<table class="fields">'+rows+'</table>'
    +'<div class="secttl" style="margin-top:16px">الاستخدام والمواد:</div>'
    +'<div class="brief">'
    +(c.actives&&String(c.actives).trim()
      ?'<p><span class="lbl">المواد الفعالة:</span> <span dir="ltr">'+esc(c.actives)+'</span></p>'
      :'<p>المواد الفعالة: لا توجد بيانات مؤكدة لهذا المنتج في التطبيق بعد.</p>')
    +(c.use&&String(c.use).trim()
      ?'<p><span class="lbl">الاستخدام:</span> '+esc(c.use)+'</p>'
      :'<p>الاستخدام: لا توجد بيانات مؤكدة لهذا المنتج في التطبيق بعد — راجع تعليمات العبوة.</p>')
    +'</div>';
  document.getElementById('modal').classList.add('open');
  document.getElementById('sheet').scrollTop=0;}
function paInitCosDecorate(webBtn){
var PART=window.PA_COUNTRY_CONFIG.part;
var WEB_BASE='https://mohamedsaad225.github.io/pharmacy-assistant-prices/catalog.html?p=';
function cosUrl(c){
  if(!c||!c.brand||!c.name)return null;
  return WEB_BASE+PART+':cos:'+encodeURIComponent(c.brand+'|'+c.name);}
function decorateCos(){
  document.querySelectorAll('#clist .card').forEach(function(card){
    if(card.querySelector('.paWebBtn'))return;
    var _dc=(typeof cosShown!=='undefined'&&card.dataset.cidx!=null)?cosShown[Number(card.dataset.cidx)]:null;
    if(_dc){var _url=cosUrl(_dc);if(!_url)return;
      var _bar=card.querySelector('.actionbar');
      if(!_bar){_bar=document.createElement('div');_bar.className='actionbar';card.appendChild(_bar);}
      _bar.appendChild(webBtn(_url));return;}
    var gn=card.querySelector('.bname');if(!gn)return;var nm=gn.textContent.trim();
    var brand='',el=card.previousElementSibling;
    while(el){if(el.classList&&el.classList.contains('brandttl')){brand=el.textContent.trim();break;}el=el.previousElementSibling;}
    var c=null;
    if(typeof COS!=='undefined'){
      for(var i=0;i<COS.length;i++){if(COS[i].name===nm&&(!brand||COS[i].brand===brand)){c=COS[i];break;}}
      if(!c)for(var j=0;j<COS.length;j++)if(COS[j].name===nm){c=COS[j];break;}}
    var url=cosUrl(c);if(!url)return;
    var bar=card.querySelector('.actionbar');
    if(!bar){bar=document.createElement('div');bar.className='actionbar';card.appendChild(bar);}
    bar.appendChild(webBtn(url));});}
if(typeof window.renderCos==='function'){
  var _rc=window.renderCos;
  window.renderCos=function(more){_rc(more);try{decorateCos();}catch(e){}};}
try{decorateCos();}catch(e){}
}

/* Merge stage 3 batch 5 (dosing -> app.js, 2026-12-30): moved verbatim
   from the SA/EG country blocks after byte-identical verification.
   Liquid-dose, cap, rounding, co-trimoxazole and ferrous-sulfate logic
   unchanged; only paCurSA/paCurEG unified to the country paCur() and
   doseProdsHtml header/no-price kept per-country verbatim. SUF moved
   with it (briefFor/baseCompJS still read the same global). */
const SUF=['dihydrochloride','hydrochloride','hemihydrate','monohydrate','trihydrate','dihydrate','sesquihydrate','hexahydrate','besilate','mesilate','maleate','fumarate','succinate','tartrate','bitartrate','phosphate','sulphate','sulfate','valerate','propionate','furoate','dipropionate','butyrate','acetate','lactate','bicarbonate','chloride','bromide','sodium','potassium','calcium','magnesium','hydrated','etexilate','hydroxide','acetonide','disoproxil','mofetil','axetil','pivoxil','cilexetil','medoxomil','arginine','erbumine','xinafoate','embonate','pamoate','decanoate','enanthate','tromethamine','disodium','hydrobromide','nitrate','citrate','gluconate'];
function doseKeyFor(comp){
  let c=comp.replace(/\s*\([^)]*\)/g,'').trim().toUpperCase();
  if(DOSING[c])return c;
  let cur=c;
  for(let i=0;i<3;i++){const p=cur.split(' ');if(p.length>1&&SUF.includes(p[p.length-1].toLowerCase())){cur=p.slice(0,-1).join(' ');if(DOSING[cur])return cur;}else break;}
  const p=c.split(' ');if(p.length>1&&['SODIUM','POTASSIUM','CALCIUM','MAGNESIUM'].includes(p[0])){const rest=p.slice(1).join(' ');if(DOSING[rest])return rest;}
  return null;}
function fmtMo(m){if(m<12)return m+' '+paLbl('شهر','months');if(m>=215)return '18 '+paLbl('سنة','years');const y=Math.round(m/12*2)/2;return y+' '+paLbl('سنة','years');}
function ageLbl(f,t){return fmtMo(f)+' – '+fmtMo(t);}
function wbandLbl(wbs,i){const prev=i===0?0:wbs[i-1].maxW;if(wbs[i].maxW>=999)return paLbl('أكثر من ','over ')+prev+' '+paLbl('كجم','kg');if(i===0)return paLbl('حتى ','up to ')+wbs[i].maxW+' '+paLbl('كجم','kg');return prev+' – '+wbs[i].maxW+' '+paLbl('كجم','kg');}
function doseSummaryHtml(title,key){
  const e=DOSING[key];if(!e)return '';
  let h='<div class="dosebox"><h3>'+esc(title)+'</h3>';
  if(e.sp){h+='<p class="warn">⚕️ '+esc(e.sp)+'</p></div>';return h;}
  if(e.adult)h+='<p><b>🧑 البالغون:</b> '+esc(paTxt(e.adult))+(e.amax?' <span class="note">(الحد الأقصى '+e.amax+' مجم/يوم)</span>':'')+'</p>';
  let kids='';
  if(e.inds){kids=e.inds.map(ind=>'<p>• <b>'+esc(paTxt(ind.n))+':</b> '+ind.lo+(ind.hi!==ind.lo?'–'+ind.hi:'')+' مجم/كجم'+(ind.basis==='day'?'/يوم':'/للجرعة')+' — '+ind.freq+' جرعة/يوم'+(ind.dmax?' (حتى '+ind.dmax+' مجم/جرعة)':'')+'</p>').join('');}
  else if(e.bands){kids=e.bands.map(b=>'<p>• '+esc(ageLbl(b.f,b.t))+': '+esc(b.txt)+'</p>').join('');}
  else if(e.wbands){kids=e.wbands.map((w,i)=>'<p>• '+esc(wbandLbl(e.wbands,i))+': '+esc(w.txt)+'</p>').join('');}
  else if(e.psum){kids='<p>'+esc(e.psum)+'</p>';}
  if(kids)h+='<p><b>👶 الأطفال:</b></p>'+kids;
  if(e.c)h+='<p class="warn">⚠️ '+esc(paTxt(e.c))+'</p>';
  if(e.inds||e.bands||e.wbands)h+='<button class="calcbtn" onclick="gotoCalc(\''+key.replace(/'/g,"\\'")+'\')">🧮 احسب الجرعة بالوزن والعمر</button>';
  h+='</div>';
  return h;}
/* ---------- Dosing calculator ---------- */
function hasCalc(e){return !!(e&&(e.inds||e.bands||e.wbands));}
let doseShown=[],doseShownN=0;const DOSE_HAY={};
/* Paginated (60/page) + deferred until the dose tab opens (lag fix 2026-12-19). */
function renderDoseList(more){
  window.__paDoseDirty=false;
  if(!more){
    const q=norm($('dq').value);
    const keys=Object.keys(DOSING);const _doseRank={};keys.forEach((k,i)=>{_doseRank[k]=i;});
    doseShown=keys.filter(k=>{if(!q)return true;const hay=DOSE_HAY[k]||(DOSE_HAY[k]=norm(k+' '+((BRIEFS[k]&&BRIEFS[k].u)||'')));return qMatch(hay,q);});if(q)doseShown.sort((a,b)=>(((DOSING[a]&&DOSING[a].sp)?1:0)-((DOSING[b]&&DOSING[b].sp)?1:0))||(_doseRank[a]-_doseRank[b]));
    doseShownN=0;$('doselist').innerHTML='';
    $('dcount2').textContent=paLbl('المواد الفعالة: ','Active ingredients: ')+doseShown.length.toLocaleString((function(){try{return localStorage.getItem('pa_lang')==='en'?'en-US':'ar-EG';}catch(e){return 'ar-EG';}})());}
  const list=doseShown.slice(doseShownN,doseShownN+60);doseShownN+=list.length;
  $('doselist').insertAdjacentHTML('beforeend',list.map(k=>{
    const e=DOSING[k];const b=BRIEFS[k];
    const badge=e.sp?'<span class="badge sp">'+paLbl('تخصصي','Specialist')+'</span>':(hasCalc(e)?'<span class="badge calc">'+paLbl('حاسبة جرعات','Dosing calculator')+'</span>':'<span class="badge ref">'+paLbl('مرجع سريع','Quick reference')+'</span>');
    return `<div class="card" onclick="openCalc('${k.replace(/'/g,"\\'")}')">
      <div class="gname">${esc(k)}${badge}</div>
      ${b?`<div class="meta" style="color:var(--ink)">${esc(b.u)}</div>`:''}
    </div>`;}).join('')||(doseShownN===0?'<div class="loading">لا توجد نتائج مطابقة</div>':''));
  const mb=$('dmore2');if(mb)mb.classList.toggle('hidden',doseShownN>=doseShown.length);}
function openCalc(key){
  doseEst=null;doseBrand=null;doseBrandConc=null;const bp=$('brandpick');if(bp)bp.innerHTML='';const bq=$('bq');if(bq)bq.value='';
  doseSel=key;const e=DOSING[key];dmode=hasCalc(e)?'kid':'adult';renderCalc();
  const el=$('dosecalc');if(el)el.scrollIntoView({behavior:'smooth',block:'start'});}
function gotoCalc(key){
  closeModal();doseEst=null;doseBrand=null;doseBrandConc=null;doseSel=key;const e=DOSING[key];dmode=hasCalc(e)?'kid':'adult';showTab('dose');renderCalc();window.scrollTo(0,0);}
function renderCalc(){
  const box=$('dosecalc');const key=doseSel;doseEst=null;
  if(!Object.keys(DOSING).length){box.innerHTML='<div class="loading" role="alert">⚠️ بيانات الجرعات لسه ما اتحمّلتش — ما تحسبش جرعة دلوقتي. <button class="calcbtn" data-pa-retry="dose">🔄 إعادة المحاولة</button></div>';if(window.paEnsureSection)paEnsureSection('dose');return;}
  if(!key||!DOSING[key]){box.innerHTML='';return;}
  const e=DOSING[key];const b=BRIEFS[key];
  let h='<div class="dres"><div class="rowflex"><div class="bname" style="direction:ltr;font-size:calc(17px * var(--pa-fs,1))">'+esc(key)+'</div><button class="close" onclick="doseSel=null;doseBrand=null;doseBrandConc=null;renderCalc()">✕</button></div>';
  if(b)h+='<div class="meta" style="color:var(--ink)">'+esc(b.u)+'</div>';
  if(doseBrand!=null&&DRUGS[doseBrand]){const br=DRUGS[doseBrand];
    h+='<div class="picksel" style="margin-top:8px">💊 <b>'+paLbl('المنتج المختار:','Selected product:')+'</b> '+esc(br['Drug Name'])+'<br><span class="note">'+esc(strengthOf(br))+' • '+esc(br['Dosage Form']||'')+(packOf(br)?' • '+esc(packOf(br)):'')+(priceOf(br)!=null?' • '+fmtP(priceOf(br))+' '+paCur():'')+'</span>'+(doseBrandConc?'<br><span class="note">تركيز هذا المنتج: <b>'+doseBrandConc.mg5+' مجم/5 مل</b> — سيُستخدم لحساب الملليلتر.</span>':'')+' <button class="calcbtn" style="background:var(--input);color:var(--teal-dark);border:1.5px solid var(--teal)" onclick="clearBrandDose()">إلغاء البراند</button></div>';}
  if(e.sp){h+='<div class="ebox" style="margin-top:10px">⚕️ '+esc(e.sp)+'</div></div>';box.innerHTML=h+doseProdsHtml(key);return;}
  h+='<div class="seg"><button class="'+(dmode==='kid'?'active':'')+'" onclick="dmode=\'kid\';renderCalc()">🧒 طفل</button><button class="'+(dmode==='adult'?'active':'')+'" onclick="dmode=\'adult\';renderCalc()">🧑 بالغ</button></div>';
  if(dmode==='adult'||!hasCalc(e)){
    if(e.adult)h+='<div class="row"><b>جرعة البالغ المعتادة:</b> '+esc(paTxt(e.adult))+'</div>';
    if(e.amax)h+='<div class="row"><b>الحد الأقصى للبالغ:</b> '+e.amax+' مجم/يوم</div>';
    if(e.psum)h+='<div class="row"><b>الأطفال:</b> '+esc(e.psum)+'</div>';
    if(hasCalc(e))h+='<div class="note">لحساب جرعة طفل بالوزن والعمر اختر «🧒 طفل».</div>';
    if(e.c)h+='<div class="wbox">⚠️ '+esc(paTxt(e.c))+'</div>';
  }else{
    if(e.inds&&e.inds.length>1){
      h+='<div class="fld"><label>الاستخدام / الحالة</label><select id="dcInd" onchange="calcNow()">'+e.inds.map((ind,i)=>'<option value="'+i+'">'+esc(paTxt(ind.n))+'</option>').join('')+'</select></div>';
    }else if(e.inds){
      h+='<div class="fld"><label>الاستخدام</label><div class="row" style="font-weight:700">'+esc(e.inds[0].n)+'</div></div>';
    }
    h+='<div class="ageflex"><div class="fld"><label>العمر (سنوات)</label><input id="dcY" type="number" inputmode="numeric" min="0" max="18" placeholder="مثال: 5" oninput="calcNow()"></div><div class="fld"><label>العمر (شهور إضافية)</label><input id="dcM" type="number" inputmode="numeric" min="0" max="11" placeholder="مثال: 6" oninput="calcNow()"></div></div>';
    if(e.inds||e.wbands)h+='<div class="fld"><label>وزن الطفل (كجم) — اختياري</label><input id="dcW" type="number" inputmode="decimal" min="1" max="150" placeholder="مثال: 15" oninput="calcNow()"><div class="hint">لو تركته فاضيًا سيُقدَّر الوزن من العمر تلقائيًا (APLS) ويُذكر ذلك في النتيجة.</div></div>';
    if(e.inds||e.wbands)h+='<div style="margin:-2px 0 4px"><button class="calcbtn" style="background:var(--input);color:var(--teal-dark);border:1.5px solid var(--teal);margin-top:0" onclick="showEst()">⚖️ اعرض الوزن التقديري من العمر (APLS)</button></div><div id="dcEst"></div>';
    /* ml-line fix 2026-12-30: with no brand chosen the select used to
       default to "— دون حساب ملليلتر —", so the ml line never appeared
       unless the concentration was picked by hand. Default to the first
       listed syrup concentration instead (it is named in the select and
       again in the result, and can be changed). A chosen brand whose own
       concentration is not documented keeps no assumed concentration:
       calcNow then lists the ml for every recorded concentration. */
    if(e.concs||doseBrandConc)h+='<div class="fld"><label>تركيز الشراب / المعلق (مجم/5 مل)</label><select id="dcConc" onchange="calcNow()">'+(doseBrandConc?'<option value="brand" selected>تركيز المنتج المختار: '+doseBrandConc.mg5+' مجم/5 مل</option>':'')+'<option value="">— دون حساب ملليلتر —</option>'+(e.concs||[]).map((c,i)=>'<option value="'+i+'"'+(!doseBrandConc&&doseBrand==null&&i===0?' selected':'')+'>'+esc(paTxt(c[1]))+'</option>').join('')+'</select></div>';
    h+='<div id="dcOut"><div class="note">أدخل العمر لحساب الجرعة'+(e.inds||e.wbands?' (والوزن الفعلي إن عرفته — وإلا سيُقدَّر من العمر)':'')+'.</div></div>';
    if(e.c)h+='<div class="wbox">⚠️ '+esc(paTxt(e.c))+'</div>';
  }
  h+='</div>';
  box.innerHTML=h+doseProdsHtml(key);
  if(dmode==='kid'&&hasCalc(e))calcNow();}
function rmg(x,cap){var v=x<10?Math.round(x*2)/2:(x<100?Math.round(x):Math.round(x/5)*5);if(cap!=null&&isFinite(cap)&&v>cap){v=x<10?Math.floor(cap*2)/2:(x<100?Math.floor(cap):Math.floor(cap/5)*5);if(v>cap)v=cap;}return v;}
function rml(x){return x>=10?Math.round(x*2)/2:Math.round(x*10)/10;}
function fmtRange(lo,hi,u){return (lo===hi?lo:lo+' – '+hi)+' '+u;}
function calcNow(){
  const e=DOSING[doseSel];const out=$('dcOut');if(!e||!out)return;
  const yEl=$('dcY'),mEl=$('dcM'),wEl=$('dcW');
  const ageGiven=(yEl&&yEl.value!=='')||(mEl&&mEl.value!=='');
  const yV=parseFloat(yEl&&yEl.value),mV=parseFloat(mEl&&mEl.value);
  if(ageGiven&&((yEl&&yEl.value!==''&&(isNaN(yV)||yV<0))||(mEl&&mEl.value!==''&&(isNaN(mV)||mV<0)))){
    out.innerHTML='<div class="ebox">⛔ العمر المُدخل غير صحيح — أدخل سنوات وشهورًا بأرقام موجبة.</div>';return;}
  const ageM=((isNaN(yV)?0:yV)*12)+(isNaN(mV)?0:mV);
  if(ageGiven&&ageM>216){
    out.innerHTML='<div class="ebox">⛔ العمر أكبر من 18 سنة — استخدم وضع «🧑 بالغ» لجرعة البالغ المرجعية.</div>';return;}
  const wGiven=!!(wEl&&wEl.value!=='');
  const W=wGiven?parseFloat(wEl.value):0;
  if(wGiven&&(isNaN(W)||W<1||W>150)){
    out.innerHTML='<div class="ebox">⛔ الوزن المُدخل غير منطقي ('+esc(wEl.value)+' كجم) — أدخل وزن الطفل الفعلي بالكيلوجرام (1–150 كجم) أو اتركه فارغًا لتقديره من العمر.</div>';return;}
  if((e.minM||0)>0&&!ageGiven){
    out.innerHTML='<div class="ebox">⛔ لهذا الدواء حد أدنى للعمر ('+fmtMo(e.minM)+') — أدخل عمر الطفل أولًا، ولا تُحسب جرعة دون عمر.</div>';return;}
  if(ageGiven&&(e.minM||0)>0&&ageM<e.minM){
    out.innerHTML='<div class="ebox">⛔ عمر الطفل أقل من الحد الأدنى لهذا الدواء ('+fmtMo(e.minM)+') — لا تُحسب جرعة. راجع الطبيب أو نشرة المنتج.</div>';return;}
  if(ageGiven&&e.maxM&&ageM>e.maxM){
    out.innerHTML='<div class="ebox">⛔ هذا الاستخدام حتى عمر '+fmtMo(e.maxM)+' فقط — راجع الطبيب أو نشرة المنتج.</div>';return;}
  let doseLo=null,doseHi=null,dayLo=null,dayHi=null,freq=1,basisTxt='',capped=false;
  let effW=W, estUsed=false;
  if(e.inds){
    if(!effW){const est=ageGiven?aplsEst(ageM):null;if(est!=null){effW=est;estUsed=true;}else{out.innerHTML=noWeightHtml(ageGiven,ageM);return;}}
    const ind=e.inds[parseInt((($('dcInd')||{}).value)||'0')]||e.inds[0];
    if(ind.minM&&!ageGiven){out.innerHTML='<div class="ebox">⛔ هذا الاستخدام من عمر '+fmtMo(ind.minM)+' فأكثر — أدخل عمر الطفل أولًا.</div>';return;}
    if(ind.minM&&ageGiven&&ageM<ind.minM){out.innerHTML='<div class="ebox">⛔ هذا الاستخدام من عمر '+fmtMo(ind.minM)+' فأكثر — راجع الطبيب.</div>';return;}
    if(ind.maxM&&ageGiven&&ageM>ind.maxM){out.innerHTML='<div class="ebox">⛔ هذا الاستخدام حتى عمر '+fmtMo(ind.maxM)+' فقط — راجع الطبيب.</div>';return;}
    if(ind.maxM&&!ageGiven){out.innerHTML='<div class="ebox">⛔ هذا الاستخدام له حد أقصى للعمر ('+fmtMo(ind.maxM)+') — أدخل عمر الطفل أولًا.</div>';return;}
    if(ind.minW&&effW<ind.minW){out.innerHTML='<div class="ebox">⛔ هذا الاستخدام لوزن '+ind.minW+' كجم فأكثر (الوزن '+(estUsed?'التقديري':'المُدخل')+' '+effW+' كجم) — لا تُحسب جرعة.</div>';return;}
    freq=ind.freq;
    const capDay=Math.min(ind.maxkg?ind.maxkg*effW:Infinity,(ind.maxday||e.amax||Infinity));
    if(ind.basis==='day'){
      dayLo=ind.lo*effW;dayHi=ind.hi*effW;
      if(dayHi>capDay){dayHi=capDay;capped=true;}
      doseLo=dayLo/freq;doseHi=dayHi/freq;
      if(ind.dmax&&doseHi>ind.dmax){doseHi=ind.dmax;capped=true;}
      if(doseLo>doseHi)doseLo=doseHi;
      dayLo=doseLo*freq;dayHi=doseHi*freq;
      basisTxt=ind.lo+(ind.hi!==ind.lo?'–'+ind.hi:'')+' مجم/كجم/يوم';
    }else{
      doseLo=ind.lo*effW;doseHi=ind.hi*effW;
      if(ind.dmax&&doseHi>ind.dmax){doseHi=ind.dmax;capped=true;}
      if(doseLo>doseHi)doseLo=doseHi;
      dayLo=doseLo*freq;dayHi=doseHi*freq;
      if(dayHi>capDay){doseHi=capDay/freq;dayHi=capDay;capped=true;if(doseLo>doseHi)doseLo=doseHi;dayLo=doseLo*freq;}
      basisTxt=ind.lo+(ind.hi!==ind.lo?'–'+ind.hi:'')+' مجم/كجم/للجرعة';
    }
    basisTxt+=' — '+ind.n+' ('+ind.every+')';
  }else if(e.bands){
    if(!ageGiven){out.innerHTML='<div class="note">أدخل عمر الطفل لحساب الجرعة.</div>';return;}
    const b=e.bands.find(x=>ageM>=x.f&&ageM<=x.t);
    if(!b){out.innerHTML='<div class="ebox">⛔ لا توجد جرعة قياسية لهذا العمر في هذا المرجع — راجع الطبيب أو نشرة المنتج.</div>';return;}
    if(b.mg==null){out.innerHTML='<div class="dres"><div class="big">'+esc(b.txt)+'</div><div class="row note">حسب العمر ('+esc(ageLbl(b.f,b.t))+')</div></div>';return;}
    const mg=Array.isArray(b.mg)?b.mg:[b.mg,b.mg];
    doseLo=mg[0];doseHi=mg[1];freq=b.freq;dayLo=doseLo*freq;dayHi=doseHi*freq;
    basisTxt='حسب العمر ('+ageLbl(b.f,b.t)+') — '+b.txt;
  }else if(e.wbands){
    if(!effW){const est=ageGiven?aplsEst(ageM):null;if(est!=null){effW=est;estUsed=true;}else{out.innerHTML=noWeightHtml(ageGiven,ageM);return;}}
    if(e.minW&&effW<e.minW){out.innerHTML='<div class="ebox">⛔ هذا الاستخدام لوزن '+e.minW+' كجم فأكثر (الوزن '+(estUsed?'التقديري':'المُدخل')+' '+effW+' كجم) — لا تُحسب جرعة.</div>';return;}
    const wb=e.wbands.find(x=>effW<=x.maxW)||e.wbands[e.wbands.length-1];
    if(wb.mg==null){out.innerHTML='<div class="dres"><div class="big">'+esc(wb.txt)+'</div><div class="row note">حسب شريحة الوزن ('+esc(wbandLbl(e.wbands,e.wbands.indexOf(wb)))+')'+(estUsed?' — وزن تقديري من العمر ≈ '+effW+' كجم (APLS)':'')+'</div></div>';return;}
    const mg=Array.isArray(wb.mg)?wb.mg:[wb.mg,wb.mg];
    doseLo=mg[0];doseHi=mg[1];freq=wb.freq;dayLo=doseLo*freq;dayHi=doseHi*freq;
    basisTxt='حسب الوزن — '+wb.txt;
  }
  if(doseLo==null){out.innerHTML='<div class="ebox">⛔ لا توجد جرعة قياسية محسوبة لهذه البيانات في هذا المرجع — راجع الطبيب أو نشرة المنتج.</div>';return;}
  let h='<div class="dres"><div class="big">الجرعة: '+fmtRange(Math.min(rmg(doseLo),rmg(doseHi,doseHi)),rmg(doseHi,doseHi),'مجم')+' — '+freq+' '+(freq===1?'مرة':freq===2?'مرتان':'مرات')+' يوميًا</div>';
  h+='<div class="row">إجمالي الجرعة اليومية: '+fmtRange(Math.min(rmg(dayLo),rmg(dayHi,dayHi)),rmg(dayHi,dayHi),'مجم')+'</div>';
  h+='<div class="row note">'+esc(basisTxt)+'</div>';
  if(estUsed)h+='<div class="row warn">⚖️ <b>وزن تقديري من العمر</b> (APLS): ≈ '+effW+' كجم — لم يُدخل وزن فعلي، والجرعة محسوبة على هذا التقدير؛ الأفضل دائمًا الوزن الفعلي.</div>';
  else if(doseEst!=null&&W>0&&Math.abs(W-doseEst)<0.001)h+='<div class="row warn">⚖️ محسوبة على وزن تقديري ('+W+' كجم — تقدير APLS من العمر) — الأفضل دائمًا الوزن الفعلي.</div>';
  const cs=$('dcConc');
  if(cs&&cs.value!==''&&(e.concs||doseBrandConc)){
    let conc=null,clbl='';
    if(cs.value==='brand'&&doseBrandConc){conc=doseBrandConc.mg5;clbl='تركيز المنتج المختار: '+doseBrandConc.mg5+' مجم/5 مل';}
    else if(e.concs){const ci=parseInt(cs.value);if(!isNaN(ci)&&e.concs[ci]){conc=e.concs[ci][0];clbl=e.concs[ci][1];}}
    if(conc)h+='<div class="big" style="font-size:calc(17px * var(--pa-fs,1))">بالملليلتر: '+fmtRange(rml(doseLo*5/conc),rml(doseHi*5/conc),'مل')+' في الجرعة الواحدة</div><div class="row note">بتركيز: '+esc(clbl)+'</div>';}
  else if(cs&&cs.value===''&&e.concs&&doseBrand!=null&&!doseBrandConc){
    /* Chosen brand, undocumented concentration: never assume one, but
       still show the ml numbers — one row per recorded concentration,
       to be read against the bottle in hand. */
    h+='<div class="big" style="font-size:calc(17px * var(--pa-fs,1))">بالملليلتر حسب تركيز العبوة:</div>'
      +e.concs.map(c=>'<div class="row">'+esc(paTxt(c[1]))+': <b>'+fmtRange(rml(doseLo*5/c[0]),rml(doseHi*5/c[0]),'مل')+'</b> في الجرعة الواحدة</div>').join('')
      +'<div class="row note">تركيز هذا المنتج غير موثّق في البيانات — اختر التركيز المطابق للعبوة من القائمة أعلاه.</div>';}
  h+='</div>';
  if(capped)h+='<div class="wbox">⚠️ تم تطبيق الحد الأقصى المسموح — الجرعة المحسوبة بالوزن تجاوزت السقف الآمن فخُفّضت إليه.</div>';
  if(ageGiven&&effW>0&&((ageM<12&&effW>20)||(ageM<60&&effW>40)||(ageM<144&&effW>80)))h+='<div class="wbox">⚠️ الوزن المُدخل ('+effW+' كجم) غير معتاد لعمر '+esc(fmtMo(ageM))+' — تأكد أن الوزن بالكيلوجرام وليس بالرطل، وأن العمر صحيح، قبل الاعتماد على الجرعة.</div>';
  if(effW>=50)h+='<div class="wbox">ℹ️ الوزن كبير (≥50 كجم) — تأكد من عدم تجاوز جرعة البالغ المعتادة لهذا الدواء.</div>';
  if(e.minM&&!ageGiven)h+='<div class="wbox">ℹ️ لم تُدخل العمر — تأكد أن الطفل أكبر من '+fmtMo(e.minM)+'.</div>';
  out.innerHTML=h;}

/* ---------- v1.5: brand-first dosing ---------- */
function brandDoseKey(r){
  const full=(r['Scientific Name']||'').trim().toUpperCase();
  if(DOSING[full])return full;
  const comps=(r['Scientific Name']||'').split(/[,/]/).map(x=>x.trim()).filter(Boolean);
  for(const c of comps){const k=doseKeyFor(c);if(k)return k;}
  return null;}
function brandConcOf(r){
  /* Critical fix 2026-12-30: only ORAL liquids with an EXPLICIT
     concentration (mg per stated ml) may drive ml calculation.
     Injections/ampoules/vials/sachets/eye-ear-nose/topical/inhalation
     are rejected, and a bare "mg" is never assumed to mean mg/5 ml. */
  const form=String(r['Dosage Form']||'').toLowerCase();
  const route=String(r['Administration Route']||'').toLowerCase();
  const name=String(r['Drug Name']||'');
  const hay=form+' '+route+' '+name.toLowerCase();
  if(/inject|infusion|ampoule|ampule|\bvial\b|sachet|ophthalmic|otic|\beye\b|\bear\b|nasal|topical|cutaneous|scalp|inhal|nebulis|nebuliz|rectal|vaginal|irrigation|dialysis|parenteral|intravenous|intramuscular|subcutaneous/.test(hay))return null;
  if(route&&!/oral/.test(route))return null;
  const oralLiquid=/syrup|elixir|oral\s+(suspension|solution|drops|liquid|emulsion)|powder\s+for\s+oral\s+(suspension|solution)|granules\s+for\s+oral\s+(suspension|solution)/.test(form)
    ||/^suspension\b/.test(form)||(/^(solution|drops|liquid|emulsion)\b/.test(form)&&/oral/.test(route));
  if(!oralLiquid)return null;
  const sci=String(r['Scientific Name']||'').toUpperCase();
  const comps=sci.split(/[,+]/).map(x=>x.trim()).filter(Boolean);
  let unit=String(r['Strength Unit']||'').toLowerCase().replace(/,/g,' ').replace(/\s+/g,' ').trim();
  let strength=String(r['Strength']||'').trim();
  /* Explicit concentration may live in Strength+Unit ("1000/200","mg/10 ml"),
     in Strength alone ("240 mg/5 ml"), or in the trade name
     ("228.5 mg/5 ml Suspension"). Anything else is ambiguous: reject. */
  let vals=null,perMl=null,vol=null;
  function parseConc(valsStr,unitStr){
    const m=String(unitStr).match(/^(mg|g|mcg|µg|ug)\s*\/\s*(\d+(?:\.\d+)?)?\s*ml$/i);
    if(!m)return false;
    const u=m[1].toLowerCase();const factor=u==='g'?1000:(u==='mg'?1:0.001);
    vol=m[2]?parseFloat(m[2]):1;
    vals=String(valsStr).split(/[,/]/).map(x=>parseFloat(x)*factor);
    return vals.length&&vals.every(v=>isFinite(v)&&v>0)&&vol>0;
  }
  if(!parseConc(strength,unit)){
    const sm=strength.match(/^([\d.,\/\s]+?)\s*(mg|g|mcg|µg|ug)\s*\/\s*(\d+(?:\.\d+)?)?\s*ml$/i);
    if(sm&&parseConc(sm[1],sm[2]+'/'+(sm[3]||'')+'ml')){}
    else{
      /* Saudi SFDA names write the same explicit concentration with a
         hyphen ("AUGMENTIN 457MG-5ML SUSPENSION"); accept it as the
         separator, exactly like the slash form. Bare "mg" still rejected. */
      const nm=name.match(/(\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)*)\s*(mg|g|mcg|µg|ug)\s*[/-]\s*(\d+(?:\.\d+)?)?\s*ml/i);
      if(!nm||!parseConc(nm[1],nm[2]+'/'+(nm[3]||'')+'ml'))return null;
    }
  }
  const mg5of=function(v){return v*5/vol;};
  /* Co-trimoxazole dose is by TRIMETHOPRIM (200/40 mg per 5 ml). */
  if(sci.includes('SULFAMETHOXAZOLE')&&sci.includes('TRIMETHOPRIM')){
    const ti=comps.findIndex(c=>c.includes('TRIMETHOPRIM'));
    if(vals.length>1&&ti>=0&&vals[ti]!=null)return {mg5:mg5of(vals[ti])};
    if(vals.length===1)return {mg5:mg5of(vals[0])/6}; /* total 240/5 ml = TMP 40/5 ml */
    return null;}
  /* Ferrous sulfate: dose is ELEMENTAL iron. 125 mg/ml salt = 25 mg/ml
     elemental = 125 mg/5 ml elemental; likewise 625 mg/5 ml salt.
     Already-elemental labelling (<=250 mg/5 ml) stays as-is. */
  if(sci.includes('FERROUS SULFATE')||sci.includes('FERROUS SULPHATE')){
    const mg5=mg5of(vals[0]);
    return {mg5:mg5>250?mg5/5:mg5};}
  return {mg5:mg5of(vals[0])};}
function renderBrandPick(){
  const q=norm($('bq').value);const box=$('brandpick');
  if(!q){box.innerHTML='';return;}
  const hits=[];
  for(let i=0;i<DRUGS.length&&hits.length<12;i++){const r=DRUGS[i];if(!qMatch(r._hay,q))continue;const k=brandDoseKey(r);if(k)hits.push(i);}
  /* Card shape mirrors the normal drug list (Mohamed 2026-12-30): price
     as the same .price badge beside the name, pack size (packOf) in the
     meta line so look-alike cards (e.g. AZI-ONCE 15/22.5/30 ml) differ. */
  box.innerHTML='<div class="pickres">'+hits.map(i=>{const r=DRUGS[i];return '<div class="card" onclick="setBrandDose('+i+')"><div class="rowflex"><div class="bname" style="font-size:calc(14.5px * var(--pa-fs,1))">'+bdi(r['Drug Name'])+'</div>'+(priceOf(r)!=null?'<div class="price">'+fmtP(priceOf(r))+' '+paCur()+'</div>':(window.PA_COUNTRY_CONFIG.code==='EG'?'<div><span class="noprice">'+paLbl('السعر غير معروف','Price unavailable')+'</span></div>':''))+'</div><div class="gname">'+esc(r['Scientific Name'])+'</div><div class="meta">'+bdi(strengthOf(r))+' • '+esc(r['Dosage Form']||'')+(packOf(r)?' • '+bdi(packOf(r)):'')+'</div></div>';}).join('')+(hits.length?'':'<div class="loading">لا توجد منتجات مطابقة لها بيانات جرعات</div>')+'</div>';}
function setBrandDose(i){
  const r=DRUGS[i];const k=brandDoseKey(r);if(!k)return;
  doseEst=null;doseBrand=i;doseSel=k;doseBrandConc=brandConcOf(r);
  const e=DOSING[k];dmode=hasCalc(e)?'kid':'adult';
  $('brandpick').innerHTML='';
  renderCalc();
  const el=$('dosecalc');if(el)el.scrollIntoView({behavior:'smooth',block:'start'});}
function clearBrandDose(){doseBrand=null;doseBrandConc=null;const bq=$('bq');if(bq)bq.value='';const bp=$('brandpick');if(bp)bp.innerHTML='';renderCalc();}

/* ---------- v1.4: products inside the calculator + APLS estimated weight ---------- */
function buildDoseProds(){
  DOSEPRODS={};
  DRUGS.forEach((r,i)=>{
    const keys=new Set();
    const full=(r['Scientific Name']||'').trim().toUpperCase();
    if(DOSING[full])keys.add(full);
    (r['Scientific Name']||'').split(/[,/]/).map(s=>s.trim()).filter(Boolean).forEach(c=>{const k=doseKeyFor(c);if(k)keys.add(k);});
    keys.forEach(k=>{(DOSEPRODS[k]=DOSEPRODS[k]||[]).push(i);});});}
function doseProdsHtml(key){
  const idxs=DOSEPRODS[key]||[];
  if(!idxs.length)return '';
  const sorted=idxs.slice().sort((a,b)=>pvOf(DRUGS[a])-pvOf(DRUGS[b]));
  const CAP=40;
  let h='<div class="secttl" style="margin-top:14px">💊 '+paLbl('المنتجات المسجلة بهذه المادة','Registered products with this ingredient')+' ('+idxs.length+') — '+(window.PA_COUNTRY_CONFIG.code==='EG'?paLbl('مرتبة بالسعر تصاعديًا (الأصناف ذات السعر الموثّق أولًا)','sorted by price ascending (documented prices first)'):paLbl('مرتبة بالسعر المسجل تصاعديًا','sorted by recorded price ascending'))+paLbl('، واضغط أي منتج لعرض تفاصيله كاملة:',', tap any product for full details:')+'</div>';
  h+=sorted.slice(0,CAP).map(i=>{const r=DRUGS[i];return '<div class="altrow" onclick="openDrug('+i+')"><div><div class="an">'+bdi(r['Drug Name'])+'</div><div class="am">'+bdi(strengthOf(r))+' • '+esc(r['Dosage Form']||'')+(packOf(r)?' • '+bdi(packOf(r)):'')+'</div></div><div class="price" style="font-size:calc(14px * var(--pa-fs,1))">'+(priceOf(r)!=null?fmtP(priceOf(r))+' '+paCur():(window.PA_COUNTRY_CONFIG.code==='EG'?paLbl('السعر غير معروف','Price unavailable'):'—'))+'</div></div>';}).join('');
  if(idxs.length>CAP)h+='<p class="note">'+paLbl('يُعرض أول','Showing first')+' '+CAP+' '+paLbl('منتجًا (الأرخص) من أصل','products (cheapest) of')+' '+idxs.length+paLbl(' — للاطلاع على الباقي ابحث باسم المنتج في تبويب «الأدوية».',' — search the product name in the Drugs tab for the rest.')+'</p>';
  return h;}
function aplsEst(ageM){
  if(ageM==null||isNaN(ageM)||ageM<0)return null;
  if(ageM<12)return Math.round((0.5*ageM+4)*10)/10;
  const yrs=Math.floor(ageM/12);
  if(yrs<=5)return 2*yrs+8;
  if(yrs<=12)return 3*yrs+7;
  return null;}
function estAgeM(){
  const yEl=$('dcY'),mEl=$('dcM');
  const given=(yEl&&yEl.value!=='')||(mEl&&mEl.value!=='');
  if(!given)return null;
  const yV=parseFloat(yEl&&yEl.value),mV=parseFloat(mEl&&mEl.value);
  if((yEl&&yEl.value!==''&&(isNaN(yV)||yV<0))||(mEl&&mEl.value!==''&&(isNaN(mV)||mV<0)))return -1;
  return ((isNaN(yV)?0:yV)*12)+(isNaN(mV)?0:mV);}
function showEst(){
  const box=$('dcEst');if(!box)return;
  const ageM=estAgeM();
  if(ageM===-1){box.innerHTML='<div class="wbox">⛔ العمر المُدخل غير صحيح — أدخل سنوات وشهورًا بأرقام موجبة.</div>';return;}
  if(ageM==null){box.innerHTML='<div class="wbox">أدخل عمر الطفل أولًا (سنوات وشهور) ثم اضغط زر التقدير.</div>';return;}
  const est=aplsEst(ageM);
  if(est==null){box.innerHTML='<div class="wbox">⚠️ لا يُقدَّر الوزن من العمر بعد 12 سنة — أدخل الوزن الفعلي للطفل.</div>';return;}
  doseEst=est;
  box.innerHTML='<div class="wbox">⚖️ <b>الوزن التقديري لعمر '+esc(fmtMo(ageM))+' ≈ '+est+' كجم</b> (تقدير APLS — الأفضل دائمًا الوزن الفعلي)<br><button class="calcbtn" onclick="useEst()">✔ استخدم التقدير ('+est+' كجم)</button></div>';}
function useEst(){
  if(doseEst==null)return;
  const wEl=$('dcW');if(wEl)wEl.value=doseEst;
  calcNow();}
function noWeightHtml(ageGiven,ageM){
  if(ageGiven){
    const est=aplsEst(ageM);
    if(est!=null){doseEst=est;return '<div class="wbox">⚖️ لم تُدخل الوزن. <b>الوزن التقديري لعمر '+esc(fmtMo(ageM))+' ≈ '+est+' كجم</b> (تقدير APLS — الأفضل دائمًا الوزن الفعلي).<br><button class="calcbtn" onclick="useEst()">✔ استخدم التقدير ('+est+' كجم)</button> أو أدخل الوزن الفعلي في خانة الوزن بالأعلى.</div>';}
    return '<div class="wbox">⚠️ لا يُقدَّر الوزن من العمر بعد 12 سنة — أدخل الوزن الفعلي للطفل لحساب الجرعة.</div>';}
  return '<div class="note">أدخل وزن الطفل لحساب الجرعة — أو أدخل العمر ثم اضغط «قدّر الوزن من العمر».</div>';}

/* Merge stage 3 batch 6 (interactions/pregnancy/monographs -> app.js,
   2026-12-30): moved verbatim from the SA/EG country blocks after
   normalized byte comparison (the copies differed only by blank lines
   at chunk boundaries), plus the already-shared monograph block from
   app.html. altHtml and the country data loaders/update overlays stay
   in app.html. Interaction rules are unchanged: caution warnings are
   never deleted when an avoid exists, all matchPair results are shown
   avoid-first, and missing pregnancy data renders the explicit
   no-confirmed-data card, never "safe". State declarations move once
   here; storage keys and data schema are unchanged. The monograph
   openDrug wrapper is installed by paInitMonoOpenDrug(), called from
   app.html at the exact original point so wrapper order is unchanged.
   $/DRUGS/BRIEFS/DOSING/paLbl/paEnsureSection resolve at call time
   from the selected country block, as before. */
let INTER={classes:{},classNames:{},aliases:{},rules:[]}, PHOTOS={}, ALT={}, pick1=null, pick2=null, ING_LIST=[];
function briefFor(comp){
  let c=comp.replace(/\s*\([^)]*\)/g,'').trim().toUpperCase();
  if(BRIEFS[c])return BRIEFS[c];
  let cur=c;
  for(let i=0;i<3;i++){const p=cur.split(' ');if(p.length>1&&SUF.includes(p[p.length-1].toLowerCase())){cur=p.slice(0,-1).join(' ');if(BRIEFS[cur])return BRIEFS[cur];}else break;}
  const p=c.split(' ');if(p.length>1&&['SODIUM','POTASSIUM','CALCIUM','MAGNESIUM'].includes(p[0])){const rest=p.slice(1).join(' ');if(BRIEFS[rest])return BRIEFS[rest];}
  return null;}
function baseCompJS(c){
  let cur=c.replace(/\s*\([^)]*\)/g,'').trim().toUpperCase().replace(/\s+/g,' ');
  for(let i=0;i<3;i++){const p=cur.split(' ');if(p.length>1&&SUF.includes(p[p.length-1].toLowerCase()))cur=p.slice(0,-1).join(' ');else break;}
  const p=cur.split(' ');if(p.length>1&&['SODIUM','POTASSIUM','CALCIUM','MAGNESIUM'].includes(p[0]))cur=p.slice(1).join(' ');
  if(cur==='CLAVULANATE'||cur.endsWith(' CLAVULANATE'))cur=cur.replace(/CLAVULANATE$/,'CLAVULANIC ACID');
  return cur;}
function resolveIng(c){
  let x=c.replace(/\s*\([^)]*\)/g,'').trim().toUpperCase().replace(/\s+/g,' ');
  if(INTER.aliases[x])return INTER.aliases[x];
  if(x.startsWith('INSULIN'))return 'INSULIN';
  const y=baseCompJS(x);
  return INTER.aliases[y]||y;}
function drugIngs(r){return (r['Scientific Name']||'').split(/[,/]/).map(s=>s.trim()).filter(Boolean).map(resolveIng).filter((v,i,a)=>a.indexOf(v)===i);}
function tokensFor(ing){const t=new Set([ing]);(INTER.classes[ing]||[]).forEach(c=>t.add('class:'+c));return t;}
function specOf(rule){return (rule.a.startsWith('class:')?0:1)+(rule.b.startsWith('class:')?0:1);}
function matchPair(ia,ib){
  if(ia===ib)return [];
  const ta=tokensFor(ia),tb=tokensFor(ib);
  let hits=INTER.rules.filter(r=>(ta.has(r.a)&&tb.has(r.b))||(tb.has(r.a)&&ta.has(r.b)));
  if(!hits.length)return [];
  const seen=new Set();hits=hits.filter(r=>{const k=r.a+'|'+r.b+'|'+r.sev+'|'+r.txt;if(seen.has(k))return false;seen.add(k);return true;});
  hits.sort((x,y)=>((y.sev==='avoid')-(x.sev==='avoid'))||(specOf(y)-specOf(x)));
  return hits;}
function ingInteractions(ing){
  const t=tokensFor(ing);const out=[];
  INTER.rules.forEach(r=>{
    let partner=null,viaClass=false;
    if(r.a===ing){partner=r.b;}
    else if(r.b===ing){partner=r.a;}
    else if(t.has(r.a)){partner=r.b;viaClass=r.a;}
    else if(t.has(r.b)){partner=r.a;viaClass=r.b;}
    if(partner)out.push({partner,viaClass,sev:r.sev,txt:r.txt,act:r.act,spec:specOf(r)});});
  out.sort((x,y)=>((y.sev==='avoid')-(x.sev==='avoid'))||(y.spec-x.spec));
  const seen=new Set();return out.filter(o=>{const k=o.partner+o.sev;if(seen.has(k))return false;seen.add(k);return true;}).slice(0,10);}
function partnerLbl(p){return p.startsWith('class:')?esc(INTER.classNames[p.slice(6)]||p):'<span dir="ltr">'+esc(p)+'</span>';}
function interDetailHtml(r){
  const ings=drugIngs(r);if(!ings.length||!INTER.rules.length)return '';
  let blocks='';
  ings.forEach(ing=>{
    const list=ingInteractions(ing);if(!list.length)return;
    blocks+='<div class="dosebox"><h3>'+esc(ing)+'</h3>'+list.map(o=>'<p><span class="'+(o.sev==='avoid'?'sevA':'sevC')+'">'+(o.sev==='avoid'?'تجنّب':'حذر')+'</span> <b>مع:</b> '+partnerLbl(o.partner)+(o.viaClass?' <span class="note">(قاعدة فئة: '+esc(INTER.classNames[o.viaClass.slice(6)]||'')+')</span>':'')+'<br>'+esc(o.txt)+'</p>').join('')+'</div>';});
  const food=foodHtmlForIngs(ings);
  if(!blocks)return food;
  return '<div class="secttl" style="margin-top:16px">🔁 تداخلات مهمة موثقة في قاعدة التطبيق (مرجع سريع — ليست قائمة شاملة):</div>'+blocks+food;}


/* ---------- drug-food interactions (v3.6.10) ---------- */
function foodRulesFor(ing){
  const toks=tokensFor(ing);
  const list=(INTER.food||[]).filter(r=>toks.has(r.a));
  /* exact-active rule wins over a class rule about the same food */
  return list.filter(r=>r.a===ing||!list.some(x=>x.a===ing&&
    x.foodEn.split(' ').some(w=>w.length>3&&r.foodEn.split(' ').includes(w))));}
function foodRuleHtml(r,ing){
  const sev=r.sev==='avoid'?['sevA','تجنّب']:r.sev==='info'?['sevC','معلومة مهمة']:['sevC','حذر ومراقبة'];
  const who=ing?('<b dir="ltr">'+esc(ing)+'</b>'):('<b>'+esc(r.a.startsWith('class:')?(INTER.classNames[r.a.slice(6)]||r.a):r.a)+'</b>');
  return '<p style="margin:7px 0"><span class="'+sev[0]+'">'+sev[1]+'</span> '+who+' × <b>'+esc(paIsEn()&&r.foodEn?r.foodEn:paTxt(r.food))+'</b><br>'+esc(paTxt(r.txt))+'<br><b>'+paLbl('الإجراء:','Action:')+'</b> '+esc(paTxt(r.act))+(r.src?'<br><span class="note">'+paLbl('المصدر: ','Source: ')+esc(r.src)+'</span>':'')+'</p>';}
function foodHtmlForIngs(ings){
  let blocks='';
  (ings||[]).forEach(ing=>{
    const list=foodRulesFor(ing);if(!list.length)return;
    blocks+='<div class="dosebox"><h3>'+esc(ing)+'</h3>'+list.map(r=>foodRuleHtml(r,ing)).join('')+'</div>';});
  if(!blocks)return '';
  return '<div class="secttl" style="margin-top:16px">🍽️ تداخل مع الأكل موثّق في قاعدة التطبيق (مرجع سريع — ليست قائمة شاملة):</div>'+blocks;}
function renderFood(){
  const box=$('fresult');if(!box)return;
  const q=norm(($('fq')||{}).value||'');
  let list=(INTER.food||[]).slice();
  if(q)list=list.filter(r=>qMatch(norm(r.a+' '+r.food+' '+r.foodEn+' '+r.txt),q)||
    Object.keys(INTER.classes||{}).some(k=>qMatch(norm(k),q)&&foodRulesFor(k).includes(r)));
  const c=$('fcount');if(c)c.textContent=list.length?(paLbl('القواعد: ','Rules: ')+list.length.toLocaleString(paIsEn()?'en-US':'ar-EG')):'';
  box.innerHTML=list.length?list.map(r=>'<div class="dosebox">'+foodRuleHtml(r,null)+'</div>').join('')
    :'<div class="loading">لا توجد قاعدة تداخل مع الأكل مطابقة في قاعدة التطبيق — هذا لا يعني أن الجمع آمن، راجع نشرة المنتج.</div>';}

function buildIngList(){
  const st=new Set();
  Object.keys(INTER.classes||{}).forEach(k=>st.add(k));
  (INTER.rules||[]).forEach(r=>{if(r.a&&!r.a.startsWith('class:'))st.add(r.a);if(r.b&&!r.b.startsWith('class:'))st.add(r.b);});
  Object.values(INTER.aliases||{}).forEach(v=>st.add(v));
  ING_LIST=[...st].sort();}
function ingClassesLbl(ing){return (INTER.classes[ing]||[]).map(c=>INTER.classNames[c]||c).join('، ');}
function renderPick(n){
  const q=norm($('iq'+n).value);const box=$('ipick'+n);
  if(!q){box.innerHTML='';return;}
  const hits=[];for(let i=0;i<ING_LIST.length&&hits.length<12;i++){if(qMatch(norm(ING_LIST[i]),q))hits.push(i);}
  box.innerHTML='<div class="pickres">'+hits.map(i=>{const ing=ING_LIST[i];const cl=ingClassesLbl(ing);return '<div class="card" onclick="setPick('+n+','+i+')"><div class="gname" style="font-size:calc(15px * var(--pa-fs,1))">'+esc(ing)+'</div>'+(cl?'<div class="meta">'+esc(cl)+'</div>':'')+'</div>';}).join('')+(hits.length?'':'<div class="loading">لا توجد مادة فعالة مطابقة في قاعدة التداخلات</div>')+'</div>';}
function setPick(n,i){
  const ing=ING_LIST[i];if(!ing)return;
  if(n===1)pick1=ing;else pick2=ing;
  $('ipick'+n).innerHTML='<div class="picksel">✅ <b dir="ltr">'+esc(ing)+'</b> <button class="calcbtn" style="background:var(--input);color:var(--teal-dark);border:1.5px solid var(--teal)" onclick="clearPick('+n+')">تغيير</button></div>';
  checkInter();}
function clearPick(n){if(n===1)pick1=null;else pick2=null;$('iq'+n).value='';$('ipick'+n).innerHTML='';checkInter();}
/* Same-class therapeutic duplication (aggressive test): two different
   actives from one pharmacologic class used to read as "no interaction".
   Classes are the ones present in interactions.json; enzyme/transporter
   classes (CYP*, PGP, QT, SEROTONERGIC...) are deliberately excluded here
   because pair rules already cover them. Cross pairs: ACEI+ARB (dual RAAS
   blockade), rate-limiting + dihydropyridine CCB, SSRI+SNRI. */
const PA_DUP={
 NSAID:['avoid','ازدواج مضادات الالتهاب غير الستيرويدية يرفع خطر قرحة ونزف المعدة وقصور الكلى دون فائدة إضافية غالبًا.'],
 ANTICOAG:['avoid','ازدواج مضادات التخثر يرفع خطر النزف بشدة؛ لا يُجمع بينهما إلا كتحويل مؤقت (bridging/switching) بأمر متخصص.'],
 ANTIPLATELET:['caution','ازدواج مضادات الصفيحات يرفع خطر النزف — قد يكون مقصودًا كعلاج مزدوج (DAPT) بعد دعامة/جلطة بأمر طبيب القلب؛ لا توقف أيًا منهما دون الرجوع له.'],
 ACEI:['avoid','ازدواج مثبطات ACE يرفع خطر هبوط الضغط وارتفاع البوتاسيوم وقصور الكلى.'],
 ARB:['avoid','ازدواج حاصرات مستقبلات الأنجيوتنسين يرفع خطر هبوط الضغط وارتفاع البوتاسيوم وقصور الكلى.'],
 BB:['avoid','ازدواج حاصرات بيتا قد يسبب بطء قلب شديدًا وهبوط ضغط وإخفاء أعراض هبوط السكر.'],
 CCB_RL:['avoid','ازدواج حاصرات قنوات الكالسيوم المبطئة للقلب قد يسبب بطء قلب وهبوط ضغط شديدين.'],
 CCB_DHP:['avoid','ازدواج حاصرات قنوات الكالسيوم يرفع خطر هبوط الضغط وتورم الكاحلين دون فائدة معتادة.'],
 STATIN:['avoid','ازدواج الستاتينات يرفع خطر آلام وتلف العضلات دون فائدة إضافية معتادة.'],
 SSRI:['avoid','ازدواج مثبطات استرداد السيروتونين يرفع خطر متلازمة السيروتونين، خاصة مع فلوكسيتين/باروكسيتين.'],
 SNRI:['avoid','ازدواج مثبطات استرداد السيروتونين والنورأدرينالين يرفع خطر متلازمة السيروتونين وارتفاع الضغط.'],
 TCA:['avoid','ازدواج مضادات الاكتئاب ثلاثية الحلقات يرفع خطر اضطراب نظم القلب والتشنجات والآثار المضادة للكولين.'],
 MAOI:['avoid','ازدواج مثبطات أكسيداز أحادي الأمين خطر — أزمة ضغط/متلازمة سيروتونين.'],
 SEDATIVE:['avoid','ازدواج المهدئات/البنزوديازيبينات يرفع خطر النعاس الشديد والسقوط وتثبيط التنفس والاعتماد.'],
 OPIOID:['avoid','ازدواج المسكنات الأفيونية يرفع خطر تثبيط التنفس والنعاس والاعتماد؛ التحويل بينها يكون بجرعات مكافئة محسوبة بأمر الطبيب.'],
 SULFONYLUREA:['avoid','ازدواج السلفونيل يوريا يرفع خطر هبوط سكر الدم دون فائدة إضافية معتادة.'],
 K_SPARING:['avoid','ازدواج مدرات البول الحافظة للبوتاسيوم يرفع خطر ارتفاع البوتاسيوم وقصور الكلى.'],
 GABAPENTINOID:['avoid','ازدواج الغابابنتينويدات يرفع خطر النعاس والدوخة وتثبيط التنفس خاصة مع الأفيونات.'],
 AMINOGLYCOSIDE:['avoid','ازدواج الأمينوغليكوزيدات يرفع خطر سمية الكلى والأذن.'],
 PDE5I:['avoid','ازدواج مثبطات PDE5 يرفع خطر هبوط ضغط شديد.'],
 ALPHA_BLOCKER:['caution','ازدواج حاصرات ألفا يرفع خطر هبوط الضغط عند الوقوف والإغماء.'],
 LOOP:['caution','ازدواج مدرات البول العروية يرفع خطر الجفاف واضطراب الأملاح وقصور الكلى.'],
 THIAZIDE:['caution','ازدواج مدرات البول الثيازيدية يرفع خطر اضطراب الأملاح وهبوط الضغط.'],
 PPI:['caution','ازدواج مثبطات مضخة البروتون دون فائدة إضافية معتادة — راجع سبب الجمع.'],
 MACROLIDE:['caution','ازدواج الماكروليدات دون فائدة معتادة ويرفع خطر إطالة QT واضطراب المعدة.'],
 AZOLE:['caution','ازدواج مضادات الفطريات الآزولية يرفع خطر إطالة QT وسمية الكبد والتداخلات.'],
 FQ:['caution','ازدواج الفلوروكينولونات دون فائدة معتادة ويرفع خطر إطالة QT والتهاب الأوتار.'],
 TETRACYCLINES:['caution','ازدواج التتراسيكلينات دون فائدة معتادة.'],
 CORTICOSTEROID:['caution','ازدواج الكورتيكوستيرويدات الجهازية يرفع خطر ارتفاع السكر والضغط وتثبيط المناعة — تأكد أن الجمع مقصود ومحسوب.'],
 DOPAMINE_BLOCKER:['caution','ازدواج حاصرات الدوبامين يرفع خطر الأعراض خارج الهرمية وإطالة QT.']};
const PA_DUP_CROSS=[
 [['ACEI'],['ARB'],'avoid','جمع مثبط ACE مع حاصر مستقبلات أنجيوتنسين (حظر مزدوج لنظام الرينين) يرفع خطر قصور الكلى وارتفاع البوتاسيوم وهبوط الضغط، ولا يُنصح به روتينيًا.'],
 [['CCB_RL'],['CCB_DHP'],'caution','جمع حاصر قنوات كالسيوم مبطئ للقلب مع ديهيدروبيريدين ازدواج لنفس الفئة العلاجية — قد يكون مقصودًا أحيانًا بأمر متخصص، مع مراقبة الضغط ونبض القلب والتورم.'],
 [['SSRI'],['SNRI'],'avoid','جمع SSRI مع SNRI يرفع خطر متلازمة السيروتونين.']];
function sameClassDup(A,B){
  const ca=INTER.classes[A]||[],cb=INTER.classes[B]||[];const out=[];
  ca.forEach(function(c){if(cb.indexOf(c)>=0&&PA_DUP[c])
    out.push({sev:PA_DUP[c][0],cls:c,txt:PA_DUP[c][1]});});
  PA_DUP_CROSS.forEach(function(x){
    const hit=(x[0].some(c=>ca.indexOf(c)>=0)&&x[1].some(c=>cb.indexOf(c)>=0))||
              (x[1].some(c=>ca.indexOf(c)>=0)&&x[0].some(c=>cb.indexOf(c)>=0));
    if(hit)out.push({sev:x[2],cls:x[0][0]+'+'+x[1][0],txt:x[3]});});
  /* one warning is enough: prefer avoid, then the most specific class */
  out.sort(function(x,y){return (y.sev==='avoid')-(x.sev==='avoid');});
  return out.slice(0,1);}
function checkInter(){
  const box=$('iresult');
  if(!INTER||!Array.isArray(INTER.rules)||!INTER.rules.length){box.innerHTML='<div class="loading" role="alert">⚠️ بيانات التداخلات لسه ما اتحمّلتش — ما تعتبرش غياب النتيجة أمان. <button class="calcbtn" data-pa-retry="inter">🔄 إعادة المحاولة</button></div>';if(window.paEnsureSection)paEnsureSection('inter');return;}
  if(pick1==null||pick2==null){box.innerHTML='';return;}
  const A=pick1,B=pick2;
  let h='';
  if(A===B){
    h+='<div class="wbox">ℹ️ اخترت <b>نفس المادة الفعالة</b> مرتين (<b dir="ltr">'+esc(A)+'</b>) — لا يوجد «تداخل» بين المادة ونفسها؛ لكن تنبيه عملي: صرف منتجين يحتويان على نفس المادة الفعالة معًا قد يعني جرعة مضاعفة منها. اختر مادة فعالة ثانية مختلفة للفحص.</div>';
    box.innerHTML=h;return;}
  const dups=sameClassDup(A,B);
  dups.forEach(function(d){
    const lbl=(INTER.classNames[d.cls]||d.cls);
    h+='<div class="'+(d.sev==='avoid'?'ebox':'wbox')+'"><b>'+(d.sev==='avoid'?'🔴':'🟠')+' ازدواج علاجي من نفس الفئة ('+esc(paTxt(lbl))+'):</b> <b dir="ltr">'+esc(A)+'</b> × <b dir="ltr">'+esc(B)+'</b><br>'+esc(paTxt(d.txt))+'<br><b>'+paLbl('الإجراء:','Action:')+'</b> '+paLbl('لا تصرف الاثنين معًا إلا إذا كان الجمع مقصودًا وموثقًا من الطبيب المعالج','Do not dispense both together unless the combination is intended and documented by the treating doctor')+'</div>';});
  const hits=matchPair(A,B);
  const avoid=hits.filter(r=>r.sev==='avoid'),caution=hits.filter(r=>r.sev==='caution');
  const render=r=>'<p style="margin:7px 0"><span class="'+(r.sev==='avoid'?'sevA':'sevC')+'">'+(r.sev==='avoid'?paLbl('تجنّب تمامًا','Avoid completely'):paLbl('حذر ومراقبة','Caution and monitoring'))+'</span> <b dir="ltr">'+esc(A)+'</b> × <b dir="ltr">'+esc(B)+'</b><br>'+esc(paTxt(r.txt))+'<br><b>'+paLbl('الإجراء:','Action:')+'</b> '+esc(paTxt(r.act))+'</p>';
  if(avoid.length)h+='<div class="ebox"><b>🔴 '+paLbl('تداخلات خطيرة موثقة:','Documented serious interactions:')+'</b>'+avoid.map(render).join('')+'</div>';
  if(caution.length)h+='<div class="wbox"><b>🟠 '+paLbl('تداخلات تستدعي الحذر والمراقبة:','Interactions requiring caution and monitoring:')+'</b>'+caution.map(render).join('')+'</div>';
  if(!avoid.length&&!caution.length&&!dups.length)h+='<div class="dosebox"><p style="font-size:calc(14.5px * var(--pa-fs,1))">لا يوجد تداخل موثّق في قاعدة بيانات التطبيق بين <b dir="ltr">'+esc(A)+'</b> و<b dir="ltr">'+esc(B)+'</b>.</p><p class="note">هذا لا يعني بالضرورة أن الجمع آمن تمامًا — القاعدة تغطي التداخلات الأشهر للمواد والفئات الشائعة فقط. راجع مصدر تداخلات متخصص أو النشرة الداخلية قبل الصرف.</p></div>';
  h+=foodHtmlForIngs([A,B]);
    box.innerHTML=h;}
/* ---------- v3.0: pregnancy & breastfeeding reference (by active ingredient) ----------
   PREG_BASE = bundled pregnancy.json entries; PREG_OVR = entries delivered later via the
   online data update (Saudi updates.json "pregnancy" section / egypt.json "pregnancy"
   section). PREG = merged view. An active with NO entry is NEVER shown as safe: the UI
   prints the explicit no-data message instead. */
let PREG={}, PREG_BASE={}, PREG_OVR={}, PREG_ALIAS={};
const PREG_LBL={ok:'آمن غالبًا',caution:'يُستخدم بحذر عند الحاجة',avoid:'يُتجنب / ممنوع',nodata:'لا توجد بيانات مؤكدة'};
const PREG_LBL_EN={ok:'Generally safe',caution:'Use with caution if needed',avoid:'Avoid / contraindicated',nodata:'No confirmed data'};
function pregLbl(v){return (typeof paIsEn==='function'&&paIsEn())?PREG_LBL_EN[v]:PREG_LBL[v];}
const PREG_CLS={ok:'pvOk',caution:'pvCau',avoid:'pvAvoid',nodata:'pvNd'};
function validPregMap(m){
  if(!m||typeof m!=='object'||Array.isArray(m))return null;
  const out={};
  Object.keys(m).forEach(k=>{
    const e=m[k];
    if(!e||typeof e!=='object')return;
    const pv=String(e.pv||''),bv=String(e.bv||'');
    if(!PREG_LBL[pv]||!PREG_LBL[bv])return;
    out[String(k).trim().toUpperCase()]={pv:pv,bv:bv,pn:String(e.pn||''),bn:String(e.bn||''),src:String(e.src||''),route:String(e.route||'')};});
  return Object.keys(out).length?out:null;}
function applyPreg(){
  PREG={};
  Object.keys(PREG_BASE).forEach(k=>{PREG[k]=PREG_BASE[k];});
  Object.keys(PREG_OVR).forEach(k=>{PREG[k]=PREG_OVR[k];});}
function pregKeyFor(comp){
  let c=String(comp||'').replace(/\s*\([^)]*\)/g,'').trim().toUpperCase();
  if(!c)return null;
  if(PREG[c])return c;
  let cur=c;
  for(let i=0;i<3;i++){const p=cur.split(' ');if(p.length>1&&SUF.includes(p[p.length-1].toLowerCase())){cur=p.slice(0,-1).join(' ');if(PREG[cur])return cur;}else break;}
  const p=c.split(' ');if(p.length>1&&['SODIUM','POTASSIUM','CALCIUM','MAGNESIUM'].includes(p[0])){const rest=p.slice(1).join(' ');if(PREG[rest])return rest;}
  return null;}
function pregCardHtml(key,brandName){
  const e=PREG[key];if(!e)return '';
  let h='<div class="pregcard"><div class="gname" style="font-size:calc(16px * var(--pa-fs,1))">'+esc(key)+'</div>';
  if(brandName)h+='<div class="meta">'+paLbl('من المنتج: ','From product: ')+esc(brandName)+'</div>';
  /* Route basis: a verdict documented for eye drops / topical / inhaled use
     must not be read as a systemic verdict (and vice versa). */
  const routeTxt=e.route||((/قطرة العين|قطرات العين/.test(e.pn+e.bn))?'أساس الحكم: قطرة العين (موضعي عيني) — لا يُعمَّم على الاستخدام الجهازي (فموي/حقن).'
    :(/موضعي|جلدي|كريم|مرهم|على الجلد|على الثدي|على الحلمة/.test(e.pn+e.bn))?'أساس الحكم يشمل الاستخدام الموضعي/الجلدي كما هو موضح في النص — لا يُعمَّم تلقائيًا على الاستخدام الجهازي.'
    :(/استنشاق|بخاخ/.test(e.pn+e.bn))?'أساس الحكم يشمل الاستخدام الاستنشاقي كما هو موضح في النص.':'');
  if(routeTxt)h+='<div class="wbox">ℹ️ '+esc(paTxt(routeTxt))+'</div>';
  h+='<div class="prow">🤰 <b>'+paLbl('الحمل:','Pregnancy:')+'</b> <span class="'+PREG_CLS[e.pv]+'">'+pregLbl(e.pv)+'</span>'+(e.pn?'<br>'+esc(paTxt(e.pn)):'')+'</div>';
  h+='<div class="prow">🤱 <b>'+paLbl('الرضاعة:','Breastfeeding:')+'</b> <span class="'+PREG_CLS[e.bv]+'">'+pregLbl(e.bv)+'</span>'+(e.bn?'<br>'+esc(paTxt(e.bn)):'')+'</div>';
  if(e.src)h+='<p class="note">'+paLbl('المصدر: ','Source: ')+'<span dir="ltr">'+esc(e.src)+'</span></p>';
  else h+='<p class="note">'+paLbl('المصدر: غير مذكور في بيانات هذا الحكم — تحقق من نشرة المنتج قبل الاعتماد عليه.','Source: not stated in this verdict data — check the product leaflet before relying on it.')+'</p>';
  h+='<p class="note">مرجع سريع — القرار النهائي للطبيب المعالج، وراجع دائمًا نشرة المنتج.</p></div>';
  return h;}
function pregNoDataHtml(name){
  return '<div class="pregcard paNoData"><div class="gname" style="font-size:calc(16px * var(--pa-fs,1))">'+esc(name)+'</div><div class="prow"><span class="pvNd">'+paLbl('لا توجد بيانات مؤكدة','No confirmed data')+'</span></div><p style="font-size:calc(14px * var(--pa-fs,1));line-height:1.7;margin:6px 0">'+paLbl('لا توجد بيانات مؤكدة داخل التطبيق لهذه المادة — تحقق من مصدر موثوق (نشرة المنتج أو قاعدة LactMed) قبل الصرف للحامل أو المرضع.','No confirmed data in the app for this ingredient — check a trusted source (product leaflet or LactMed) before dispensing in pregnancy or breastfeeding.')+'</p></div>';}
/* Suggestions while typing (Mohamed 2026-12-30): typing shows matching
   actives / Arabic aliases / brands to choose from; the verdict card only
   appears after a choice. Gibberish gets a "no matching suggestions"
   notice, never a fake no-data card. The explicit no-data card stays for
   a real chosen active that truly has no pregnancy entry. */
function pregNoMatchHtml(){
  return '<div class="loading">⚠️ '+paLbl('لا توجد اقتراحات مطابقة — راجع اسم المادة أو البراند واختر من الاقتراحات اللي تظهر أثناء الكتابة.','No matching suggestions — check the ingredient or brand name and choose from the suggestions shown while typing.')+'</div>';}
function pregSugScore(label,q){
  const n=norm(label);
  if(n===q)return 0;
  if(n.startsWith(q))return 1;
  if(n.includes(q))return 2;
  return 3;}
function pregSuggestions(q){
  const out=[];const seenActive=new Set();
  const addActive=(name)=>{
    const key=pregKeyFor(name);
    const id=key||String(name).trim().toUpperCase();
    if(!id||seenActive.has(id))return;
    seenActive.add(id);
    out.push({kind:'active',label:key||id,sub:paLbl('مادة فعالة','Active ingredient'),
      keys:key?[key]:[],nodata:key?[]:[id],score:pregSugScore(key||id,q),pri:0});};
  Object.keys(PREG).forEach(k=>{if(qMatch(norm(k),q))addActive(k);});
  Object.keys(DOSING||{}).forEach(k=>{if(qMatch(norm(k),q))addActive(k);});
  Object.keys(BRIEFS||{}).forEach(k=>{if(qMatch(norm(k),q))addActive(k);});
  Object.keys(PREG_ALIAS).forEach(a=>{
    if(!qMatch(norm(a),q))return;
    const keys=[],nodata=[];
    (PREG_ALIAS[a]||[]).forEach(k=>{const key=pregKeyFor(k);if(key){if(!keys.includes(key))keys.push(key);}else if(!nodata.includes(k))nodata.push(k);});
    if(keys.length||nodata.length)out.push({kind:'alias',label:a,
      sub:keys.concat(nodata).join(' + '),keys:keys,nodata:nodata,
      score:pregSugScore(a,q),pri:1});});
  const seenBrand=new Set();let rawHits=0;
  for(let i=0;i<DRUGS.length&&rawHits<80;i++){
    const r=DRUGS[i];if(!r._hay||!qMatch(r._hay,q))continue;rawHits++;
    const nm=r['Drug Name']||'';const sci=r['Scientific Name']||'';
    const id=norm(nm)+'|'+norm(sci);
    if(!nm||seenBrand.has(id))continue;seenBrand.add(id);
    out.push({kind:'brand',label:nm,sub:sci,brand:nm,sci:sci,
      score:pregSugScore(nm,q),pri:2});}
  out.sort((a,b)=>(a.score-b.score)||(a.pri-b.pri)||(a.label.length-b.label.length)||a.label.localeCompare(b.label));
  const caps={active:8,alias:3,brand:6};const used={active:0,alias:0,brand:0};const picked=[];
  for(const s of out){
    if(picked.length>=12)break;
    if(used[s.kind]>=caps[s.kind])continue;
    used[s.kind]++;picked.push(s);}
  return picked;}
function renderPregSuggest(){
  const q=norm($('pq').value);const box=$('pglist');const cnt=$('pcount');
  window._paPregSug=[];
  if(!q){box.innerHTML='<div class="loading">'+paLbl('اكتب اسم دواء أو مادة فعالة للبحث','Type a drug or active ingredient to search')+'</div>';if(cnt)cnt.textContent='';return;}
  if(q.replace(/[* ]/g,'').length<2){
    box.innerHTML='<div class="loading">'+paLbl('كمّل كتابة الاسم وهتظهر الاقتراحات تحت…','Keep typing the name and suggestions will appear below…')+'</div>';
    if(cnt)cnt.textContent='';return;}
  const sugs=pregSuggestions(q);
  window._paPregSug=sugs;
  if(!sugs.length){
    box.innerHTML=pregNoMatchHtml();
    if(cnt)cnt.textContent=paLbl('الاقتراحات: ','Suggestions: ')+(0).toLocaleString(paIsEn()?'en-US':'ar-EG');
    return;}
  box.innerHTML='<div class="secttl">'+paLbl('اختر من الاقتراحات:','Choose from the suggestions:')+'</div><div class="pickres paPregSug">'
    +sugs.map((s,i)=>'<div class="card" role="button" tabindex="0" onclick="paPregPick('+i+')" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();paPregPick('+i+');}"><div class="gname" style="font-size:calc(15px * var(--pa-fs,1))">'+esc(s.label)+'</div>'
      +(s.sub?'<div class="meta">'+esc(s.sub)+'</div>':'')+'</div>').join('')+'</div>';
  if(cnt)cnt.textContent=paLbl('الاقتراحات: ','Suggestions: ')+sugs.length.toLocaleString(paIsEn()?'en-US':'ar-EG');}
window.paPregPick=function(i){
  const s=(window._paPregSug||[])[i];if(!s)return;
  $('pq').value=s.label;
  renderPreg(s);};
window.paPregEnter=function(ev){
  if(ev.key!=='Enter')return;
  if((window._paPregSug||[]).length){ev.preventDefault();paPregPick(0);}};
function renderPreg(pick){
  const q=norm($('pq').value);const box=$('pglist');const cnt=$('pcount');
  if(!pick&&!q){box.innerHTML='<div class="loading">اكتب اسم دواء أو مادة فعالة للبحث</div>';if(cnt)cnt.textContent='';return;}
  const cards=[];const seen=new Set();const noData=[];const seenNd=new Set();
  const addCard=(k,brand)=>{if(k&&!seen.has(k)&&seen.size<10){seen.add(k);cards.push(pregCardHtml(k,brand));}};
  const addNd=(nm)=>{if(nm&&!seenNd.has(nm)&&noData.length<6){seenNd.add(nm);noData.push(nm);}};
  if(pick){
    if(pick.kind==='brand'){
      String(pick.sci||'').split(/[,/]/).map(x=>x.trim()).filter(Boolean).forEach(c=>{
        const k=pregKeyFor(c);
        if(k)addCard(k,pick.brand);else addNd(baseCompJS(c));});
      if(!cards.length&&!noData.length)addNd(pick.label.toUpperCase());
    }else{
      (pick.keys||[]).forEach(k=>addCard(k));
      (pick.nodata||[]).forEach(nm=>addNd(nm));}
  }else{
  /* 0) Arabic alias match (Arabic INN names + famous Arabic brand names) */
  Object.keys(PREG_ALIAS).forEach(a=>{if(qMatch(norm(a),q)){(PREG_ALIAS[a]||[]).forEach(k=>addCard(k));}});
  /* 1) product (brand) match -> resolve each active ingredient of the product */
  let prodHits=0;
  for(let i=0;i<DRUGS.length&&prodHits<8;i++){
    const r=DRUGS[i];if(!r._hay||!qMatch(r._hay,q))continue;prodHits++;
    (r['Scientific Name']||'').split(/[,/]/).map(s=>s.trim()).filter(Boolean).forEach(c=>{
      const k=pregKeyFor(c);
      if(k)addCard(k,r['Drug Name']);else addNd(baseCompJS(c));});}
  /* 2) direct active-ingredient match against the pregnancy dataset */
  Object.keys(PREG).sort().forEach(k=>{if(qMatch(norm(k),q))addCard(k);});
  /* 3) the query names a known active (dosing/briefs) that has no pregnancy entry */
  if(!cards.length){
    const cand=new Set();
    Object.keys(DOSING||{}).forEach(k=>{if(qMatch(norm(k),q))cand.add(k);});
    Object.keys(BRIEFS||{}).forEach(k=>{if(qMatch(norm(k),q))cand.add(k);});
    cand.forEach(k=>{const key=pregKeyFor(k);if(key)addCard(key);else addNd(k);});}
  }
  let html=cards.join('');
  noData.forEach(nm=>{html+=pregNoDataHtml(nm);});
  if(!html)html=pregNoMatchHtml();
  box.innerHTML=html;
  if(cnt)cnt.textContent=paLbl('النتائج: ','Results: ')+(seen.size+noData.length).toLocaleString(paIsEn()?'en-US':'ar-EG')+(paIsEn()?' active ingredients':' مادة فعالة');}
/* Product page: uses + ingredients from bundled verified monographs (650 actives).
   No invented data: a component/product without verified data says so plainly. */
var MONO=null,MONO_IDX=null;
window.__paMonoPromise=null;
window.paEnsureMono=function(){
  if(window.__paMonoPromise)return window.__paMonoPromise;
  window.__paSectionRetry.mono=function(){window.__paMonoPromise=null;MONO=null;MONO_IDX=null;return window.paEnsureMono();};
  window.__paMonoPromise=fetch('monographs.json').then(function(r){if(!r.ok)throw new Error('http '+r.status);return r.json();}).then(function(d){
    MONO=(d&&d.entries)||[];if(!MONO.length)throw new Error('mono-data');
    MONO_IDX={};
    MONO.forEach(function(e){MONO_IDX[String(e.inn||'').toUpperCase()]=e;
      (e.aliases||[]).forEach(function(a){MONO_IDX[String(a).toUpperCase()]=e;});});
    paClearSectionError('mono');
    var ph=document.getElementById('paMonoPending');
    if(ph&&window.__paMonoPendingComps){
      var sheet=document.getElementById('sheet');
      var st=sheet?sheet.scrollTop:0;
      ph.outerHTML=productInfoHtml(window.__paMonoPendingComps);
      document.querySelectorAll('[data-pa-brief]').forEach(function(el){
        if(monoFor(el.getAttribute('data-pa-brief')))el.remove();});
      if(sheet)sheet.scrollTop=st;}
    return true;
  }).catch(function(){window.__paMonoPromise=null;MONO=[];MONO_IDX={};
    paSectionError('mono','بيانات الاستخدامات والمواد الفعالة','uses & ingredients data','viewDrugs');
    var ph=document.getElementById('paMonoPending');
    if(ph)ph.innerHTML='<p>⚠️ تعذّر تحميل بيانات الاستخدامات والمواد الفعالة — القسم ده ناقص دلوقتي.</p>';
    return false;});
  return window.__paMonoPromise;};
function monoFor(comp){
  if(!MONO_IDX)return null;
  var c=String(comp||'').replace(/\s*\([^)]*\)/g,'').trim().toUpperCase();
  if(MONO_IDX[c])return MONO_IDX[c];
  var cur=c;
  for(var i=0;i<3;i++){var p=cur.split(' ');
    if(p.length>1&&typeof SUF!=='undefined'&&SUF.includes(p[p.length-1].toLowerCase())){
      cur=p.slice(0,-1).join(' ');if(MONO_IDX[cur])return MONO_IDX[cur];}
    else break;}
  var q=c.split(' ');
  if(q.length>1&&['SODIUM','POTASSIUM','CALCIUM','MAGNESIUM'].includes(q[0])){
    var rest=q.slice(1).join(' ');if(MONO_IDX[rest])return MONO_IDX[rest];}
  return null;}
function paList(title,arr){
  if(!arr||!arr.length)return '';
  return '<p><span class="lbl">'+title+'</span></p><ul style="margin:2px 0 8px;padding-inline-start:20px;line-height:1.65;font-size:calc(13.5px * var(--pa-fs,1))">'
    +arr.map(function(x){return '<li>'+esc(x)+'</li>';}).join('')+'</ul>';}
function productInfoHtml(comps){
  if(!comps||!comps.length)return '';
  if(MONO_IDX===null){window.__paMonoPendingComps=comps;if(window.paEnsureMono)paEnsureMono();return '<div class="brief" id="paMonoPending"><p>جارٍ تحميل بيانات الاستخدامات والمواد الفعالة…</p></div>';}
  var seen={},html='';
  comps.forEach(function(c){
    var e=monoFor(c);
    if(e){
      if(seen[e.inn])return;seen[e.inn]=1;
      html+='<div class="brief"><h3>'+esc(e.inn)+'</h3>'
        +(e.classAr?'<p><span class="lbl">الفئة:</span> '+esc(e.classAr)+'</p>':'')
        +paList('الاستخدامات:',e.uses)
        +(e.mechanism?'<p><span class="lbl">آلية العمل:</span> '+esc(e.mechanism)+'</p>':'')
        +(e.dose?'<p><span class="lbl">الجرعة المعتادة:</span> '+esc(e.dose)+'</p>':'')
        +paList('إرشادات للمريض:',e.counselling)
        +paList('تحذيرات:',e.warnings)
        +paList('موانع الاستعمال:',e.contraindications)
        +paList('تداخلات مهمة:',e.interactions)
        +(e.pregnancyNote?'<p><span class="lbl warn">🤰 الحمل:</span> '+esc(e.pregnancyNote)+'</p>':'')
        +(e.breastfeedingNote?'<p><span class="lbl">🤱 الرضاعة:</span> '+esc(e.breastfeedingNote)+'</p>':'')
        +(e.sources?'<p class="note">'+paLbl('المصدر: ','Source: ')+esc(e.sources)+'</p>':'')
        +'</div>';
    }else if(!(typeof briefFor==='function'&&briefFor(c))){
      html+='<div class="brief"><h3>'+esc(c)+'</h3><p>لا توجد بيانات استخدامات مؤكدة لهذه المادة في التطبيق بعد — راجع النشرة الداخلية للمنتج.</p></div>';
    }});
  if(!html)return '';
  return '<div class="secttl" style="margin-top:16px">الاستخدامات والمواد الفعالة (مرجع سريع — النشرة الداخلية للمنتج هي المرجع الأساسي):</div>'+html;}
function paInitMonoOpenDrug(){
var _paOpenDrug=window.openDrug;
if(typeof _paOpenDrug==='function'){
  window.openDrug=function(i){window.__paLastDrug=i;return _paOpenDrug(i);};}
}

/* ===== Stage 3 batch 7 (2026-12-30): settings + English translation.
   Moved verbatim from app.html (theme/country helpers, font apply,
   notifications opt-in, language dictionaries + translation walker,
   settings-panel binding, support link, web-visits counter). Init calls
   stay in app.html at their original points (syncThemeBtn, paInitNotify,
   paInitLang + showTab wrap, paBindSettings, paInitWebVisits) so
   execution order/timing is unchanged. Duplicate paGoCountry and EG-block switchCountry copies in
   app.html were dropped; the app.js versions are byte-identical in behaviour.
   One fix: web-visits country key tested /eg.html$/ which never matches
   app.html?country=eg since stage 2, so Egypt web visits counted as
   web-sa; now read from PA_COUNTRY_CONFIG (total counter unchanged).
   No data schema, storage key, shape or behaviour change otherwise. */
function switchCountry(){try{localStorage.removeItem('pa_country');}catch(e){}location.replace('index.html');}
/* v2.9: dark/light theme toggle — choice persisted in localStorage 'pa_theme',
   applied pre-paint by the head script on every page (chooser + partitions). */
function themeIsLight(){return document.documentElement.classList.contains('light');}
function syncThemeBtn(){var b=document.getElementById('themeBtn');if(b)b.textContent=themeIsLight()?'\u2600\uFE0F':'\uD83C\uDF19';}
function toggleTheme(){var l=document.documentElement.classList.toggle('light');try{localStorage.setItem('pa_theme',l?'light':'dark');}catch(e){}syncThemeBtn();}
function paApplyFont(s){s=Math.min(1.4,Math.max(0.85,s));try{localStorage.setItem('pa_fontscale',String(s));}catch(e){}
  document.documentElement.style.setProperty('--pa-fs',s);if(document.body)document.body.style.fontSize=(16*s)+'px';}
window.fontStep=function(d){var s=parseFloat(localStorage.getItem('pa_fontscale')||'1')||1;paApplyFont(Math.round((s+d)*100)/100);};
function paInitNotify(){
/* v3.1: opt-in new-price/data notifications, no server. Native side schedules
   an inexact 12h alarm that fetches the public data files and notifies only
   when a newer date than the in-app baseline appears. */
(function(){
function curDates(){var sa='',eg='';
  try{if(typeof DATA_DATE!=='undefined')sa=DATA_DATE||'';}catch(e){}
  try{if(typeof PRICE_DATE!=='undefined'&&PRICE_DATE>sa)sa=PRICE_DATE;}catch(e){}
  try{if(typeof EG_DATA_DATE!=='undefined')eg=EG_DATA_DATE||'';}catch(e){}
  return {sa:sa,eg:eg};}
function syncBtn(){var b=document.getElementById('notifyBtn');if(!b)return;
  var on=false;try{on=!!(window.AndroidNotify&&AndroidNotify.isEnabled());}catch(e){}
  b.textContent=on?'🔔 تنبيهات الأسعار الجديدة: مفعّلة (اضغط للإيقاف)':'🔕 تنبيهات الأسعار الجديدة: غير مفعّلة (اضغط للتفعيل)';}
window.paToggleNotify=function(){
  if(!window.AndroidNotify){if(window.paToast)paToast('التنبيهات تعمل داخل التطبيق على الموبايل');return;}
  var on=!AndroidNotify.isEnabled();var d=curDates();
  AndroidNotify.setEnabled(on,d.sa,d.eg);syncBtn();
  if(window.paToast)paToast(on?'🔔 اتفعّلت تنبيهات الأسعار الجديدة':'اتوقفت التنبيهات');};
try{if(window.AndroidNotify&&AndroidNotify.setLang)AndroidNotify.setLang((function(){try{return localStorage.getItem('pa_lang')||'ar';}catch(e){return 'ar';}})());}catch(e){}
try{if(window.AndroidNotify&&AndroidNotify.isEnabled()){var d=curDates();AndroidNotify.syncDates(d.sa,d.eg);}}catch(e){}
syncBtn();
})();
}
/* v3.3.0-test: language (ar/en) + theme settings inside About; drug names,
   actives and medical concepts stay English in both languages. */
var PA_PART=window.PA_COUNTRY_CONFIG.code;
function paLang(){try{return localStorage.getItem('pa_lang')||'ar';}catch(e){return 'ar';}}
function paSetLang(l){try{localStorage.setItem('pa_lang',l);}catch(e){}try{if(window.AndroidNotify&&AndroidNotify.setLang)AndroidNotify.setLang(l);}catch(e){}location.reload();}
function paSetTheme(light){document.documentElement.classList.toggle('light',!!light);try{localStorage.setItem('pa_theme',light?'light':'dark');}catch(e){}if(typeof syncThemeBtn==='function')syncThemeBtn();paSyncSettings();}
function paSyncSettings(){
  var l=paLang(),light=document.documentElement.classList.contains('light');
  var a=document.getElementById('paLangAr'),e=document.getElementById('paLangEn');
  if(a){a.classList.toggle('active',l!=='en');a.setAttribute('aria-pressed',l!=='en'?'true':'false');a.textContent=(l==='en'?'Arabic':'العربية');}
  if(e){e.classList.toggle('active',l==='en');e.setAttribute('aria-pressed',l==='en'?'true':'false');}
  var d=document.getElementById('paThemeDay'),n=document.getElementById('paThemeDark');
  if(d){d.classList.toggle('active',light);d.setAttribute('aria-pressed',light?'true':'false');}
  if(n){n.classList.toggle('active',!light);n.setAttribute('aria-pressed',!light?'true':'false');}
}
var PA_EN=[
['حول التطبيق','About'],['رابط التطبيق','App link'],['حول قسم مصر','About Egypt'],['الإعدادات','Settings'],['إغلاق','Close'],
['لغة التطبيق','App language'],['الدولة','Country'],['حجم الخط','Font size'],['التنبيهات','Notifications'],['العربية','Arabic'],['الوضع الفاتح','Day mode'],['الوضع الداكن','Dark mode'],
['الأدوية','Drugs'],['الجرعات','Dosing'],['التداخلات','Interactions'],['الحمل والرضاعة','Pregnancy & Breastfeeding'],['التجميل','Cosmetics'],
['مصر','Egypt'],['السعودية','Saudi Arabia'],['ابحث باسم الدواء أو المادة الفعالة… (عربي أو إنجليزي)','Search by drug name or active ingredient…'],
['ابحث في التجميل: براند أو منتج أو مادة فعالة…','Search cosmetics: brand, product or active ingredient…'],
['ابحث باسم البراند / المنتج التجاري… (بانادول، أوجمنتين)','Search by brand / trade product… (Panadol, Augmentin)'],
['ابحث باسم البراند / المنتج التجاري… (بروفين، أوجمنتين)','Search by brand / trade product… (Brufen, Augmentin)'],
['ابحث عن مادة فعالة… (paracetamol، amoxicillin)','Search an active ingredient… (paracetamol, amoxicillin)'],
['ابحث باسم المادة الفعالة… (warfarin، ibuprofen)','Search by active ingredient… (warfarin, ibuprofen)'],
['ابحث باسم البراند أو المادة الفعالة… (بانادول، paracetamol)','Search by brand or active ingredient… (Panadol, paracetamol)'],
['عرض المزيد','Show more'],['جارٍ تحميل قاعدة الأدوية…','Loading drug database…'],['جارٍ تحميل قاعدة الأدوية المصرية…','Loading Egyptian drug database…'],
['جارٍ التحميل…','Loading…'],['النتائج:','Results:'],['منتجًا','products'],['منتج','product'],['المواد الفعالة:','Active ingredients:'],
['المادة الفعالة الأولى:','First active ingredient:'],['المادة الفعالة الثانية:','Second active ingredient:'],
['تنبيهات الأسعار والبيانات الجديدة','New price & data alerts'],['تحديث البيانات والأسعار','Update data & prices'],
['تصفية وتصفح الأدوية','Filter & browse drugs'],['تصفية حسب البراند','Filter by brand'],['عرض الكل — مسح التصفية','Show all — clear filter'],
['كل البراندات — مسح التصفية','All brands — clear filter'],['الحالة القانونية:','Legal status:'],['الكل','All'],
['بدون وصفة (OTC)','OTC'],['بوصفة طبية','Prescription'],['تصفح حسب المجموعة العلاجية (ATC):','Browse by therapeutic group (ATC):'],
['تصفح حسب الحرف الأول من الاسم التجاري:','Browse by first letter of trade name:'],['اختر البراند:','Choose brand:'],
['لا توجد نتائج مطابقة','No matching results'],['لا توجد منتجات مطابقة لها بيانات جرعات','No products with dosing data match'],
['لا توجد مادة فعالة مطابقة في قاعدة التداخلات','No active ingredient in the interactions database matches'],
['اكتب اسم دواء أو مادة فعالة للبحث','Type a drug or active ingredient to search'],
['لا توجد بيانات مؤكدة','No confirmed data'],['تجنّب تمامًا','Avoid completely'],['حذر ومراقبة','Caution & monitor'],
['الإجراء:','Action:'],['تغيير','Change'],['إلغاء البراند','Clear brand'],['المنتج المختار:','Selected product:'],
['تركيز هذا المنتج:','This product concentration:'],['سيُستخدم لحساب الملليلتر.','will be used to calculate millilitres.'],
['اعرض الوزن التقديري من العمر (APLS)','Show estimated weight from age (APLS)'],
['حاسبة جرعات','Dosing calculator'],['تخصصي','Specialist'],['مرجع سريع','Quick reference'],
['الاسم التجاري','Trade name'],['المادة الفعالة (الاسم العلمي)','Active ingredient (scientific name)'],['التركيز','Strength'],
['وحدة التركيز','Strength unit'],['الشكل الصيدلاني','Dosage form'],['السعر المسجل (ر.س)','Registered price (SAR)'],['السعر (ج.م)','Price (EGP)'],
['نوع العبوة','Package type'],['حجم العبوة','Package size'],['الحجم','Volume / size'],['وحدة الحجم','Size unit'],
['طريقة الإعطاء','Administration route'],['الشركة المصنّعة','Manufacturer'],['بلد التصنيع','Country of manufacture'],
['الشركة المسوّقة / الوكيل السعودي','Marketing company / Saudi agent'],['اسم الشركة','Company name'],['بلد الشركة','Company country'],
['رقم التسجيل','Registration number'],['سنة التسجيل','Registration year'],['نوع الدواء','Drug type'],['المجال','Domain'],
['حالة التسويق','Marketing status'],['حالة الترخيص','Authorization status'],['الرقابة','Control'],['منطقة التوزيع','Distribution area'],
['ظروف التخزين (حسب التسجيل)','Storage conditions (as registered)'],['مدة الصلاحية (شهر)','Shelf life (months)'],
['كود ATC الرئيسي','Main ATC code'],['كود ATC الفرعي','Sub ATC code'],['الباركود (GTIN)','Barcode (GTIN)'],['الباركود','Barcode'],
['مصدر السعر','Price source'],['تاريخ التحقق من السعر','Price checked date'],['وصف العبوة','Pack description'],
[window.PA_COUNTRY_CONFIG.priceUnavailableAr,'Price unavailable'],['ر.س','SAR'],['ج.م','EGP'],['الأرخص','Cheapest'],
['قسم الأدوية:','Drugs section:'],['قسم التجميل:','Cosmetics section:'],['قسم الجرعات:','Dosing section:'],
['قسم التداخلات:','Interactions section:'],['البدائل:','Alternatives:'],['صور العبوات:','Pack photos:'],
['آخر تحديث للأسعار:','Last price update:'],['آخر تحديث للبيانات:','Last data update:'],
['أسعار الأدوية المسجلة: هيئة الغذاء والدواء السعودية (SFDA)','Registered drug prices: Saudi Food & Drug Authority (SFDA)'],
['النشرة الداخلية هي المرجع','The package leaflet is the reference'],
['قسم مصر — الأسعار بالجنيه المصري حيثما توفرت موثقة','Egypt section — prices in EGP where verified'],
['حاسبة مرجعية سريعة:','Quick reference calculator:'],['فاحص تداخلات مرجعي:','Reference interaction checker:'],
['مرجع سريع للحمل والرضاعة:','Quick pregnancy & breastfeeding reference:']
];
var PA_FORM_AR=[['Solution for injection','حقن'],['Powder for solution for injection','بودرة للحقن'],['Effervescent tablet','أقراص فوارة'],
['Film-coated tablet','أقراص مغلفة'],['Chewable tablet','أقراص مضغ'],['Tablet','أقراص'],['Capsule','كبسولات'],['Soft gelatin capsule','كبسولات جيلاتينية'],
['Syrup','شراب'],['Suspension','معلق'],['Cream','كريم'],['Ointment','مرهم'],['Gel','جل'],['Drops','نقط'],['Eye drops','قطرة عين'],
['Nasal spray','بخاخ أنف'],['Inhaler','بخاخ'],['Spray','بخاخ'],['Suppository','__SUPP__'],['Sachet','أكياس'],['Powder','بودرة'],
['Ampoule','أمبول'],['Vial','فيال'],['Patch','لصقة'],['Lotion','لوشن'],['Shampoo','شامبو'],['Solution','محلول'],['Emulsion','مستحلب']];
var PA_DIALECT_SA=[['زرار','زر'],['كمان','بعد'],['دلوقتي','الحين'],['مش فاكره','مو متذكره'],['تنفع','تصلح'],['تقدر','تقدر']];
var PA_DIALECT_EG=[['يمكنك','تقدر'],['يُقدَّر','بيتقدّر']];

var PA_EN2=[
['ازدواج علاجي من نفس الفئة','Same-class therapeutic duplication'],['المصدر:','Source:'],
['إعادة تعيين البيانات المنزلة (الرجوع للمدمجة)','Reset downloaded data (back to bundled)'],
['الوزن المُدخل غير منطقي','Entered weight is not plausible'],['العمر المُدخل غير صحيح','Entered age is not valid'],
['لهذا الدواء حد أدنى للعمر','This drug has a minimum age'],['أدخل عمر الطفل أولًا','enter the child age first'],
['تعذّر إكمال التحديث (انقطع الاتصال أو طال التنزيل) — التطبيق شغال بالبيانات المحفوظة، دوس «إعادة المحاولة».','Could not complete the update (connection lost or download too slow) — the app is running on saved data. Tap "Retry".'],
['حصل خطأ أثناء التحديث — البيانات المحفوظة زي ما هي، دوس «إعادة المحاولة».','An error occurred during the update — your saved data is unchanged. Tap "Retry".'],
['اتحدّثت بيانات مصر — آخر تحديث:','Egypt data updated — last update:'],
['اتحدّثت البيانات — آخر تحديث:','Data updated — last update:'],
['انت على آخر تحديث','You are up to date'],
['أعدت تحميل البيانات وتطبيقها','data reloaded and applied'],
['جاري فحص التحديثات…','Checking for updates…'],['جاري التحديث…','Updating…'],
['جاري تطبيق البيانات…','Applying data…'],['جاري تنزيل','Downloading'],
['إعادة المحاولة','Retry'],['البيانات المدمجة في التطبيق','data bundled in the app'],
['الأدوية:','Drugs:'],['التجميل:','Cosmetics:'],['في المفضلة','In favourites'],
['الباركودات','barcodes'],['تجميل مصر','Egypt cosmetics'],['أدوية مصر','Egypt drugs'],
['بيانات السعودية','Saudi data'],['فحص التحديثات','update check'],['الأسعار','prices'],
['ميجا','MB'],[' من ',' of '],['صباحًا','AM'],['مساءً','PM'],
['النتائج:','Results:'],['المنتجات:','Products:'],['آخر بحث:','Recent searches:'],['قائمة التاريخ','History'],
['لا توجد مفضلة بعد','No favourites yet'],['لا يوجد سجل بحث بعد','No search history yet'],['المفضلة:','Favourites:'],['المفضلة','Favourites'],['أضف للمفضلة','Add to favourites'],
['مشاركة واتساب','Share on WhatsApp'],['سعر مرجعي','Reference price'],['سعر موثّق','Verified price'],
['قد يتغير مع العروض','may change with offers'],['المادة الفعالة:','Active ingredient:'],
['السعر: غير موثّق حاليًا — تحقق من الصيدلية','Price not verified — check at the pharmacy'],
['لم يتوفر سعر موثّق من مصدر مصري؛ تحقق من الصيدلية','no verified price from an Egyptian source; check at the pharmacy'],
['مادة فعالة','active ingredients'],['تصغير الخط','Decrease font size'],['تكبير الخط','Increase font size'],
['حول التطبيق','About'],['تصفية وتصفح','Filter & browse'],['تصفية حسب البراند','Filter by brand'],
['الوضع الفاتح / الداكن','Day / Dark mode'],['عدد المنتجات:','Product count:'],['بيانات ديسمبر 2026','December 2026 data'],
['ديسمبر 2026','December 2026'],['ديسمبر','December'],['يناير','January'],['فبراير','February'],['مارس','March'],
['مايو','May'],['يونيو','June'],['يوليو','July'],['أغسطس','August'],['سبتمبر','September'],['أكتوبر','October'],['نوفمبر','November'],
['عربي','Arabic'],['الكل','All'],['تغيير','Change'],['إلغاء','Cancel'],['حذف','Delete'],['مسح الكل','Clear all'],
['مسح الهيستوري كله','Clear all history'],
['البالغون:','Adults:'],['الأطفال:','Children:'],['الحمل:','Pregnancy:'],['الرضاعة:','Breastfeeding:'],
['الاستخدام:','Use:'],['نصيحة صرف:','Dispensing tip:'],['الحد الأقصى','maximum'],['مجم/يوم','mg/day'],['مجم','mg'],['كجم','kg'],
['ملليلتر','millilitres'],['مع:','with:'],['تجنّب','Avoid'],['حذر','Caution'],['آمن','Safe'],['لا توجد بيانات مؤكدة','No confirmed data'],
['حدث خطأ أثناء تحميل البيانات','Error loading data'],
['أو اكتب رقم الباركود (GTIN) / رقم التسجيل يدويًا','Or type the barcode (GTIN) / registration number manually'],
['التطبيق مجاني وبدون إعلانات، وجزء منه بيطلع لوجه الله تعالى.','The app is free with no ads, and part of it goes for the sake of Allah.'],
['🆕 تقدر تبدأ باسم البراند نفسه: اختر المنتج التجاري المسجل وستعمل الحاسبة بمادته الفعالة، وللشراب/المعلق تستخدم تركيز هذا المنتج نفسه لحساب الملليلتر. ⭐ النجمة (*) تنفع مكان الجزء اللي مش فاكره من الاسم.','🆕 You can start with the brand itself: choose the registered trade product and the calculator will use its active ingredient, and for syrup/suspension its own concentration to calculate millilitres. ⭐ The asterisk (*) can replace the part of the name you do not remember.'],
['🆕 تقدر تبدأ باسم البراند المصري نفسه: اختر المنتج التجاري وستعمل الحاسبة بمادته الفعالة، وللشراب/المعلق تستخدم تركيز هذا المنتج نفسه لحساب الملليلتر. ⭐ النجمة (*) تنفع مكان الجزء اللي مش فاكره من الاسم.','🆕 You can start with the Egyptian brand itself: choose the trade product and the calculator will use its active ingredient, and for syrup/suspension its own concentration to calculate millilitres. ⭐ The asterisk (*) can replace the part of the name you do not remember.'],
['أو اختر المادة الفعالة مباشرة لحساب جرعة الأطفال بالعمر (يُقدَّر الوزن من العمر تلقائيًا بمعادلات APLS إذا لم تعرف الوزن الفعلي)، أو لعرض جرعة البالغ المرجعية وحدّها الأقصى. ⭐ النجمة (*) تنفع هنا كمان — مثال: amox* أو *cillin.','Or choose the active ingredient directly to calculate a child dose by age (weight is estimated from age automatically with APLS equations if actual weight is unknown), or to show the reference adult dose and its maximum. ⭐ The asterisk (*) works here too — e.g. amox* or *cillin.'],
['الاختيار هنا بالمادة الفعالة (الاسم العلمي INN) التي تغطيها قاعدة التداخلات — وليس باسم البراند. ⭐ النجمة (*) تنفع مكان الجزء اللي مش فاكره من الاسم — مثال: warf* أو *cillin.','Selection here is by active ingredient (INN scientific name) covered by the interactions database — not by brand name. ⭐ The asterisk (*) can replace the part of the name you do not remember — e.g. warf* or *cillin.'],
['الاختيار هنا بالمادة الفعالة (الاسم العلمي INN) التي تغطيها قاعدة التداخلات — وليس باسم البراند. ويمكنك أيضًا فتح أي دواء مصري من تبويب «الأدوية» لعرض تداخلاته المهمة داخل صفحته. ⭐ النجمة (*) تنفع مكان الجزء اللي مش فاكره من الاسم — مثال: warf* أو *cillin.','Selection here is by active ingredient (INN scientific name) covered by the interactions database — not by brand name. You can also open any Egyptian drug from the Drugs tab to see its important interactions on its page. ⭐ The asterisk (*) can replace the part of the name you do not remember — e.g. warf* or *cillin.'],
['اكتب اسم البراند التجاري أو المادة الفعالة (عربي أو إنجليزي) واختر من الاقتراحات اللي هتظهر تحت، وستظهر بطاقة لكل مادة فعالة: 🤰 حكم الحمل و🤱 حكم الرضاعة. ⭐ النجمة (*) تنفع مكان الجزء اللي مش فاكره من الاسم.','Type a trade brand or active ingredient (Arabic or English) and choose from the suggestions below; a card will appear for each active ingredient: 🤰 pregnancy verdict and 🤱 breastfeeding verdict. ⭐ The asterisk (*) can replace the part of the name you do not remember.'],['جارٍ التحميل','Loading'],['عرض المزيد','Show more'],
['لا توجد نتائج مطابقة','No matching results'],['البدائل الأرخص','Cheaper alternatives'],['بديل أرخص','Cheaper alternative'],
['معلومات أكتر على الموقع','More info on the website'],['معلومات أكثر على الموقع','More info on the website'],
['تنبيهات الأسعار الجديدة: مفعّلة (اضغط للإيقاف)','New price alerts: on (tap to turn off)'],
['تنبيهات الأسعار الجديدة: غير مفعّلة (اضغط للتفعيل)','New price alerts: off (tap to turn on)'],
['اتفعّلت تنبيهات الأسعار الجديدة','New price alerts turned on'],['اتوقفت التنبيهات','Alerts turned off'],
['التنبيهات تعمل داخل التطبيق على الموبايل','Alerts work inside the mobile app'],
['أدخل العمر لحساب الجرعة','Enter age to calculate the dose'],['أدخل عمر الطفل لحساب الجرعة.','Enter the child age to calculate the dose.'],
['أدخل وزن الطفل لحساب الجرعة','Enter the child weight to calculate the dose'],
['وزن تقديري من العمر','Estimated weight from age'],['محسوبة على وزن تقديري','Calculated on an estimated weight'],
['تقدير APLS من العمر','APLS age estimate'],['الأفضل دائمًا الوزن الفعلي','actual weight is always better'],
['لم يُدخل وزن فعلي، والجرعة محسوبة على هذا التقدير؛','no actual weight entered; dose calculated on this estimate;'],
['لحساب جرعة طفل بالوزن والعمر اختر','For a child dose by weight and age choose'],
['يُعرض أول','Showing first'],['بديلًا من أصل','alternatives of'],['جميعها بنفس المادة الفعالة والتركيز','all with the same active ingredient and strength'],
['منتجًا (الأرخص) من أصل','products (cheapest) of'],['لا يوجد تداخل موثّق في قاعدة بيانات التطبيق بين','No documented interaction in the app database between'],
['اخترت','You chose'],['نفس المادة الفعالة','the same active ingredient'],['مرتين','twice'],
['قاعدة فئة:','class rule:'],['تداخلات مهمة موثقة في قاعدة التطبيق','Important documented interactions in the app database'],
['ملخص سريع للمادة الفعالة','Quick active-ingredient summary'],['الجرعات المرجعية','Reference doses'],
['صورة العبوة لأشهر المنتجات','Pack photo for popular products'],['قد يختلف شكل العبوة أو حجمها حسب الدفعة والسوق','pack appearance or size may vary by batch and market'],
['البيانات من قاعدة الأدوية المسجلة لدى هيئة الغذاء والدواء السعودية (SFDA)، ديسمبر 2026. السعر المعروض مرجعي وغير معتمد رسميًا وقد يتغير — النشرة الداخلية والطبيب أو الصيدلي المختص هم الأساس.','Data from the SFDA registered-drugs database, December 2026. Shown prices are reference only, not officially approved, and may change — the package leaflet and the treating doctor/pharmacist are the reference.'],
['بيانات السوق المصري','Egyptian market data'],['الأسعار بالجنيه المصري','prices in EGP'],
['الهيئة العامة للغذاء والدواء السعودية','Saudi Food & Drug Authority'],['هيئة الغذاء والدواء السعودية','Saudi Food & Drug Authority'],
['النشرة الداخلية هي المرجع','The package leaflet is the reference'],['النشرة الداخلية للمنتج هي المرجع الأساسي','The package leaflet is the main reference'],
['النشرة الداخلية هي المرجع الأساسي','The package leaflet is the main reference'],
['مرجع سريع — القرار النهائي للطبيب المعالج، وراجع دائمًا نشرة المنتج.','Quick reference — final decision is the treating doctor; always check the leaflet.'],
['هذا التطبيق مرجع معلوماتي سريع ولا يغني عن النشرة الداخلية للمنتج ولا عن قرار الطبيب أو الصيدلي المختص.','This app is a quick information reference and does not replace the package leaflet or a doctor/pharmacist decision.'],
['اختياري: التطبيق يفحص دوريًا (كل 12 ساعة تقريبًا) ملفات الأسعار والبيانات المنشورة، ولو نزل تحديث أحدث يبعت لك إشعار. من غير سيرفر ومن غير حساب.','Optional: the app periodically checks published price/data files (about every 12 hours) and notifies you if a newer update is available. No server, no account.'],
['صور العبوات:','Pack photos:'],['البدائل:','Alternatives:'],['قسم الأدوية:','Drugs section:'],['قسم التجميل:','Cosmetics section:'],
['قسم الجرعات:','Dosing section:'],['قسم التداخلات:','Interactions section:'],['قسم الحمل والرضاعة (جديد):','Pregnancy & breastfeeding section:'],
['الملخصات السريعة للمواد الفعالة:','Quick active-ingredient summaries:'],['تحديث البيانات والأسعار أونلاين:','Online data & price update:'],
['آخر تحديث للأسعار:','Last price update:'],['آخر تحديث للبيانات:','Last data update:'],
['السعودية','Saudi Arabia'],['مصر','Egypt'],['المصري','Egyptian'],['السعودي','Saudi'],['السعودية','Saudi Arabia'],
['ر.س','SAR'],['ج.م','EGP'],['منتجًا','products'],['منتج','product'],['صنف','item'],['أصناف','items'],['العمر (سنوات)','Age (years)'],['العمر (شهور إضافية)','Age (extra months)'],
['وزن الطفل (كجم) — اختياري','Child weight (kg) — optional'],
['لو تركته فاضيًا سيُقدَّر الوزن من العمر تلقائيًا (APLS) ويُذكر ذلك في النتيجة.','If left empty, weight is estimated from age automatically (APLS) and this is stated in the result.'],
['الاستخدام / الحالة','Indication / condition'],['تركيز الشراب / المعلق (مجم/5 مل)','Syrup / suspension concentration (mg/5 ml)'],
['تركيز المنتج المختار:','Selected product concentration:'],['مجم/5 مل','mg/5 ml'],['5 مل','5 ml'],['دون حساب ملليلتر','No millilitre calculation'],
['مثال: 5','e.g. 5'],['مثال: 6','e.g. 6'],['مثال: 15','e.g. 15'],
['جرعة البالغ المعتادة:','Usual adult dose:'],['الحد الأقصى للبالغ:','Adult maximum:'],
['احسب الجرعة بالوزن والعمر','Calculate dose by weight and age'],
['(والوزن الفعلي إن عرفته — وإلا سيُقدَّر من العمر)','(and actual weight if you know it — otherwise estimated from age)'],
['إجمالي الجرعة اليومية:','Total daily dose:'],['الجرعة:','Dose:'],
['مرتان يوميًا','twice daily'],['مرة يوميًا','once daily'],['مرات يوميًا','times daily'],
['بالملليلتر:','In millilitres:'],['في الجرعة الواحدة','per dose'],['بتركيز:','At concentration:'],
['حسب العمر','By age'],['حسب الوزن','By weight'],
['مجم/كجم/يوم','mg/kg/day'],['مجم/كجم/للجرعة','mg/kg/dose'],['مجم/كجم','mg/kg'],['جرعة/يوم','doses/day'],
['عمر الطفل أقل من الحد الأدنى لهذا الدواء','Child age is below the minimum for this drug'],
['لا تُحسب جرعة','No dose calculated'],['راجع الطبيب أو نشرة المنتج','Check with the doctor or the leaflet'],
['🧒 طفل','🧒 Child'],['🧑 بالغ','🧑 Adult'],['الاستخدام','Indication'],['شهر','months'],['سنة','years']
];
var PA_AR_UI=[['Designed by Dr. Mohamed Saad','تصميم د. محمد سعد'],['History','قائمة التاريخ'],['Recent searches','آخر بحث']];


var PA_EN3=[
['المفضلة والتاريخ','Favourites & history'],
['⭐ المفضلة والتاريخ','⭐ Favourites & history'],
['أقراص','Tablets'],['كبسولات','Capsules'],['شراب ومعلق','Syrup & suspension'],
['حقن ومحاليل','Injections & solutions'],['كريم ومرهم','Cream & ointment'],['قطرات','Drops'],
['بخاخ واستنشاق','Spray & inhalation'],['لبوس','Suppositories'],['تحاميل','Suppositories'],
['تصفية بالشكل الدوائي','Filter by dosage form'],['بحث صوتي','Voice search'],['مسح البحث','Clear search'],
['تصفية وتصفح','Filter & browse'],['تصفية حسب البراند','Filter by brand'],
['التصنيفات:','Categories:'],['حموضة','Acidity'],['برد','Cold'],['حساسية','Allergy'],['مسكنات','Painkillers'],
['معدة','Stomach'],['صدر','Chest'],['سكر','Diabetes'],['عين وأذن','Eye & ear'],
['الحالة القانونية:','Legal status:'],['بدون وصفة (OTC)','OTC (no prescription)'],['بوصفة طبية','Prescription only'],
['تصفح حسب المجموعة العلاجية (ATC):','Browse by therapeutic group (ATC):'],
['تصفح حسب الحرف الأول من الاسم التجاري:','Browse by first letter of trade name:'],
['اختر البراند:','Choose brand:'],['كل البراندات — مسح التصفية','All brands — clear filter'],
['عرض الكل — مسح التصفية','Show all — clear filter'],['تصفية وتصفح الأدوية','Filter & browse drugs'],
['الجرعات قياسية من المراجع الدوائية المعتمدة (BNF/BNFc) ونشرات المنتجات المسجلة. لا تغني عن نشرة المنتج ولا عن قرار الطبيب أو الصيدلي — تحقق دائمًا من التركيز والجرعة قبل الصرف.','Standard doses from approved references (BNF/BNFc) and registered product leaflets. This does not replace the product leaflet or a doctor/pharmacist decision — always verify strength and dose before dispensing.'],
['الجرعات قياسية من المراجع الدوائية المعتمدة (BNF/BNFc) ونشرات المنتجات. لا تغني عن نشرة المنتج ولا عن قرار الطبيب أو الصيدلي — تحقق دائمًا من التركيز والجرعة قبل الصرف.','Standard doses from approved references (BNF/BNFc) and product leaflets. This does not replace the product leaflet or a doctor/pharmacist decision — always verify strength and dose before dispensing.'],
['يعتمد على قاعدة تداخلات موثقة داخل التطبيق (قواعد للمواد الفعالة والفئات الدوائية الشائعة).','Based on a documented interaction rule base inside the app (rules for common active ingredients and drug classes).'],
['عدم ظهور تداخل لا يعني أن الجمع آمن','No interaction shown does not mean the combination is safe'],
['بل يعني فقط أنه غير موثّق في قاعدة هذا التطبيق. راجع دائمًا مصدر تداخلات متخصص والنشرة الداخلية قبل الصرف.','It only means it is not documented in this app database. Always check a specialised interaction source and the package leaflet before dispensing.'],
['تداخل الدواء مع الأكل:','Drug–food interactions:'],
['ابحث بمادة فعالة أو أكل… (warfarin، جريب فروت، ألبان)','Search by active ingredient or food… (warfarin, grapefruit, dairy)'],
['قواعد موثقة لأشهر تداخلات الدواء مع الأكل والمشروبات. عدم ظهور قاعدة لا يعني أن الجمع آمن — راجع نشرة المنتج.','Documented rules for the most common drug–food and drink interactions. No rule shown does not mean the combination is safe — check the product leaflet.'],
['القواعد:','Rules:'],['معلومة مهمة','Important information'],
['لا توجد قاعدة تداخل مع الأكل مطابقة في قاعدة التطبيق — هذا لا يعني أن الجمع آمن، راجع نشرة المنتج.','No matching drug–food interaction rule in the app database — this does not mean the combination is safe; check the product leaflet.'],
['أحكام موثقة بالمادة الفعالة من نشرات الأدوية المعتمدة وقاعدة LactMed للرضاعة.','Documented verdicts by active ingredient from approved drug leaflets and the LactMed breastfeeding database.'],
['هذا مرجع سريع فقط ولا يغني عن نشرة المنتج — والقرار النهائي للطبيب المعالج.','This is a quick reference only and does not replace the product leaflet — the final decision is the treating doctor.'],
['براندات صيدلية عالمية تباع في الصيدليات السعودية، مع المادة الفعالة والاستخدام. الأسعار مرجعية من متاجر صيدليات سعودية وقد تتغير مع العروض. ☰ من زرار القائمة تقدر تصفّي حسب البراند.','International pharmacy brands sold in Saudi pharmacies, with active ingredient and use. Prices are reference prices and may change with offers. Use the ☰ menu button to filter by brand.'],
['براندات تجميل عالمية ومحلية تباع في الصيدليات المصرية، مع المادة الفعالة والاستخدام. الأسعار بالجنيه المصري ولا تظهر إلا حيثما توفّرت موثّقة من مصادر صيدليات مصرية. ☰ من زرار القائمة تقدر تصفّي حسب البراند.','International and local cosmetics brands sold in Egyptian pharmacies, with active ingredient and use. Prices in EGP are shown only where verified from Egyptian pharmacy sources. Use the ☰ menu button to filter by brand.'],
['الإصدار:','Version:'],['الإصدار','Version'],['رجوع للقائمة ←','← Back to list'],
['ادعم تطوير مساعد الصيدلي','Support Pharmacy Assistant development'],
['دعم تطوير التطبيق','Support app development'],['زيارات نسخة الويب','Web version visits'],
['الرجوع لفوق','Back to top'],['إغلاق','Close'],
['اتكلم دلوقتي…','Speak now…'],['البحث الصوتي غير متاح على هذا الجهاز','Voice search is not available on this device'],
['ما سمعناش كويس، جرّب تاني','We did not hear that clearly — try again'],
['فيه نسخة أحدث من التطبيق','A newer version of the app is available'],
['متاحة على Google Play، وانت على','is available on Google Play; you are on'],
['التحديث ده إجباري عشان تكمل استخدام التطبيق.','This update is mandatory to keep using the app.'],
['تحديث','Update'],['لاحقًا','Later'],
['بدائل مسجلة بنفس المادة الفعالة والتركيز','Registered alternatives with the same active ingredient and strength'],
['مرتبة بالسعر المسجل تصاعديًا:','sorted by registered price ascending:'],
['الأرخص رسميًا','Cheapest officially'],['أخرى','Other'],
['تداخلات مهمة موثقة في قاعدة التطبيق (مرجع سريع — ليست قائمة شاملة):','Important documented interactions in the app database (quick reference — not a complete list):'],
['تداخل مع الأكل موثّق في قاعدة التطبيق (مرجع سريع — ليست قائمة شاملة):','Documented drug–food interactions in the app database (quick reference — not a complete list):'],
['تداخلات خطيرة موثقة:','Documented serious interactions:'],
['تداخلات تستدعي الحذر والمراقبة:','Interactions requiring caution and monitoring:'],
['ازدواج علاجي من نفس الفئة','Same-class therapeutic duplication'],
['لا يوجد تداخل موثّق في قاعدة بيانات التطبيق بين','No documented interaction in the app database between'],
['هذا لا يعني بالضرورة أن الجمع آمن تمامًا — القاعدة تغطي التداخلات الأشهر للمواد والفئات الشائعة فقط. راجع مصدر تداخلات متخصص أو النشرة الداخلية قبل الصرف.','This does not necessarily mean the combination is completely safe — the database covers only the most common interactions for common ingredients and classes. Check a specialised interaction source or the package leaflet before dispensing.'],
['من المنتج:','From product:'],['آمن غالبًا','Generally safe'],['يُستخدم بحذر عند الحاجة','Use with caution if needed'],
['يُتجنب / ممنوع','Avoid / contraindicated'],
['المصدر: غير مذكور في بيانات هذا الحكم — تحقق من نشرة المنتج قبل الاعتماد عليه.','Source: not stated in this verdict data — check the product leaflet before relying on it.'],
['مرجع سريع — القرار النهائي للطبيب المعالج، وراجع دائمًا نشرة المنتج.','Quick reference — final decision is the treating doctor; always check the leaflet.'],
['لا توجد بيانات مؤكدة داخل التطبيق لهذه المادة — تحقق من مصدر موثوق (نشرة المنتج أو قاعدة LactMed) قبل الصرف للحامل أو المرضع.','No confirmed data in the app for this ingredient — check a trusted source (product leaflet or LactMed) before dispensing in pregnancy or breastfeeding.'],
['النتائج:','Results:'],['مادة فعالة','active ingredients'],['المنتجات:','Products:'],
['المواد الفعالة:','Active ingredients:'],['الاستخدام:','Use:'],['الفئة:','Class:'],['الاستخدامات:','Uses:'],
['آلية العمل:','Mechanism:'],['الجرعة المعتادة:','Usual dose:'],['إرشادات للمريض:','Patient counselling:'],
['تحذيرات:','Warnings:'],['موانع الاستعمال:','Contraindications:'],['تداخلات مهمة:','Important interactions:'],
['جارٍ تحميل بيانات الاستخدامات والمواد الفعالة…','Loading uses and active-ingredient data…'],
['السعر غير معروف','Price unknown'],['تحقق من الصيدلية','check at the pharmacy'],
['حدث خطأ أثناء تحميل البيانات','Error loading data'],
['أو اكتب رقم الباركود (GTIN) / رقم التسجيل يدويًا','Or type the barcode (GTIN) / registration number manually'],
['التطبيق مجاني وبدون إعلانات، وجزء منه بيطلع لوجه الله تعالى.','The app is free with no ads, and part of it goes for the sake of Allah.'],
['🆕 تقدر تبدأ باسم البراند نفسه: اختر المنتج التجاري المسجل وستعمل الحاسبة بمادته الفعالة، وللشراب/المعلق تستخدم تركيز هذا المنتج نفسه لحساب الملليلتر. ⭐ النجمة (*) تنفع مكان الجزء اللي مش فاكره من الاسم.','🆕 You can start with the brand itself: choose the registered trade product and the calculator will use its active ingredient, and for syrup/suspension its own concentration to calculate millilitres. ⭐ The asterisk (*) can replace the part of the name you do not remember.'],
['🆕 تقدر تبدأ باسم البراند المصري نفسه: اختر المنتج التجاري وستعمل الحاسبة بمادته الفعالة، وللشراب/المعلق تستخدم تركيز هذا المنتج نفسه لحساب الملليلتر. ⭐ النجمة (*) تنفع مكان الجزء اللي مش فاكره من الاسم.','🆕 You can start with the Egyptian brand itself: choose the trade product and the calculator will use its active ingredient, and for syrup/suspension its own concentration to calculate millilitres. ⭐ The asterisk (*) can replace the part of the name you do not remember.'],
['أو اختر المادة الفعالة مباشرة لحساب جرعة الأطفال بالعمر (يُقدَّر الوزن من العمر تلقائيًا بمعادلات APLS إذا لم تعرف الوزن الفعلي)، أو لعرض جرعة البالغ المرجعية وحدّها الأقصى. ⭐ النجمة (*) تنفع هنا كمان — مثال: amox* أو *cillin.','Or choose the active ingredient directly to calculate a child dose by age (weight is estimated from age automatically with APLS equations if actual weight is unknown), or to show the reference adult dose and its maximum. ⭐ The asterisk (*) works here too — e.g. amox* or *cillin.'],
['الاختيار هنا بالمادة الفعالة (الاسم العلمي INN) التي تغطيها قاعدة التداخلات — وليس باسم البراند. ⭐ النجمة (*) تنفع مكان الجزء اللي مش فاكره من الاسم — مثال: warf* أو *cillin.','Selection here is by active ingredient (INN scientific name) covered by the interactions database — not by brand name. ⭐ The asterisk (*) can replace the part of the name you do not remember — e.g. warf* or *cillin.'],
['الاختيار هنا بالمادة الفعالة (الاسم العلمي INN) التي تغطيها قاعدة التداخلات — وليس باسم البراند. ويمكنك أيضًا فتح أي دواء مصري من تبويب «الأدوية» لعرض تداخلاته المهمة داخل صفحته. ⭐ النجمة (*) تنفع مكان الجزء اللي مش فاكره من الاسم — مثال: warf* أو *cillin.','Selection here is by active ingredient (INN scientific name) covered by the interactions database — not by brand name. You can also open any Egyptian drug from the Drugs tab to see its important interactions on its page. ⭐ The asterisk (*) can replace the part of the name you do not remember — e.g. warf* or *cillin.'],
['اكتب اسم البراند التجاري أو المادة الفعالة (عربي أو إنجليزي) واختر من الاقتراحات اللي هتظهر تحت، وستظهر بطاقة لكل مادة فعالة: 🤰 حكم الحمل و🤱 حكم الرضاعة. ⭐ النجمة (*) تنفع مكان الجزء اللي مش فاكره من الاسم.','Type a trade brand or active ingredient (Arabic or English) and choose from the suggestions below; a card will appear for each active ingredient: 🤰 pregnancy verdict and 🤱 breastfeeding verdict. ⭐ The asterisk (*) can replace the part of the name you do not remember.'],
['مرجع استرشادي سريع: الأسعار المعروضة مرجعية وغير معتمدة رسميًا وقد تتغير — النشرة الداخلية والطبيب أو الصيدلي المختص هم الأساس دائمًا.','Quick reference: shown prices are reference prices, not officially approved, and may change — the package leaflet and the treating doctor or specialist pharmacist are always the reference.'],
['زنك','zinc']
];

var PA_EN_CONTENT=null;
function paContentLookup(t){
  if(!PA_EN_CONTENT||!t)return null;
  var core=t.trim();if(!core)return null;
  if(Object.prototype.hasOwnProperty.call(PA_EN_CONTENT,core))return t.replace(core,PA_EN_CONTENT[core]);
  var changed=false,out=t;
  out=out.split(/(\s*[×•|]\s*|\s+—\s+|:\s+)/).map(function(seg){
    var c=seg.trim();
    if(c&&Object.prototype.hasOwnProperty.call(PA_EN_CONTENT,c)){changed=true;return seg.replace(c,PA_EN_CONTENT[c]);}
    return seg;}).join('');
  return changed?out:null;
}
/* Boundary-aware phrase replacement (2026-12-30): a dictionary phrase
   only replaces when it is not glued inside a longer Arabic word
   (الكل inside الكلية, مصر inside مصرية, حذر inside يحذر stay intact). */
function paReplacePhrase(t,from,to){
  if(!from||t.indexOf(from)<0)return t;
  var out='',i=0,ar=/[\u0600-\u06FF]/;
  while(i<t.length){
    var j=t.indexOf(from,i);
    if(j<0){out+=t.slice(i);break;}
    var before=j>0?t[j-1]:'',after=j+from.length<t.length?t[j+from.length]:'';
    var glued=(ar.test(before)&&ar.test(from[0]))||(ar.test(after)&&ar.test(from[from.length-1]));
    if(glued){out+=t.slice(i,j+1);i=j+1;}
    else{out+=t.slice(i,j)+to;i=j+from.length;}
  }
  return out;
}
/* Render-time localisation of documented data text (2026-12-30): exact
   faithful English from en-content.json when present; Arabic mode and
   untranslated strings stay exactly as documented. */
function paTxt(t){
  if(!t||typeof paIsEn!=='function'||!paIsEn())return t;
  if(PA_EN_CONTENT&&Object.prototype.hasOwnProperty.call(PA_EN_CONTENT,t))return PA_EN_CONTENT[t];
  var v=paContentLookup(t);return v!==null?v:t;
}
function paTranslateText(t){
  if(paLang()==='en'){
    var _pc=paContentLookup(t);if(_pc!==null)t=_pc;
    var exact=window.__paEn3Sorted||(window.__paEn3Sorted=PA_EN3.slice().sort(function(a,b){return b[0].length-a[0].length;}));
    for(var x=0;x<exact.length;x++){if(exact[x][0].length<12&&Math.abs(t.trim().length-exact[x][0].length)>4)continue;if(t.indexOf(exact[x][0])>=0)t=paReplacePhrase(t,exact[x][0],exact[x][1]);}
    /* Documented Arabic medical content stays Arabic as verified. Do not
       sprinkle partial English dictionary words inside it. */
    var all=window.__paEnSorted||(window.__paEnSorted=PA_EN.concat(PA_EN2).sort(function(a,b){return b[0].length-a[0].length;}));
    /* Long exact UI phrases first (placeholders, warnings, labels). */
    for(var i=0;i<all.length;i++){if(all[i][0].length>=25&&t.indexOf(all[i][0])>=0)t=paReplacePhrase(t,all[i][0],all[i][1]);}
    var arCount=(t.match(/[\u0600-\u06FF]/g)||[]).length;
    if(arCount>=35)return t.replace(/\s{2,}/g,' ');
    for(var j=0;j<all.length;j++){if(all[j][0].length<12&&Math.abs(t.trim().length-all[j][0].length)>4)continue;if(all[j][0].length<25&&t.indexOf(all[j][0])>=0)t=paReplacePhrase(t,all[j][0],all[j][1]);}
    t=t.replace(/زنك/g,'zinc').replace(/(\d)\s*مل(?![\u0600-\u06FF])/g,'$1 ml').replace(/(\d)\s*جم(?![\u0600-\u06FF])/g,'$1 g');
    t=t.replace(/[\u0660-\u0669]/g,function(d){return '0123456789'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)];}).replace(/\u066c/g,',').replace(/\u066b/g,'.');
    /* Aggressive-test fix: Arabic medical summaries/verdicts are shown
       AS DOCUMENTED in English mode — never silently stripped/mutilated.
       Only known UI phrases above are translated. */
    t=t.replace(/\s{2,}/g,' ');
    return t;}
  for(var q=0;q<PA_AR_UI.length;q++){if(t.indexOf(PA_AR_UI[q][0])>=0)t=paReplacePhrase(t,PA_AR_UI[q][0],PA_AR_UI[q][1]);}
  /* Dosage-form words are translated only when the whole text, or one
     bullet-separated segment of it, IS the dosage form. Product/company
     names containing Gel/Solution/Cream/etc. stay exactly as registered. */
  t=t.split('•').map(function(seg){
    var core=seg.trim();
    for(var j=0;j<PA_FORM_AR.length;j++){
      if(core.toLowerCase()===PA_FORM_AR[j][0].toLowerCase()){
        var f=PA_FORM_AR[j][1].replace('__SUPP__',PA_PART==='EG'?'لبوس':'تحاميل');
        return seg.replace(core,f);
      }
    }
    return seg;
  }).join('•');
  var d=PA_PART==='EG'?PA_DIALECT_EG:PA_DIALECT_SA;
  for(var k=0;k<d.length;k++){if(t.indexOf(d[k][0])>=0)t=paReplacePhrase(t,d[k][0],d[k][1]);}
  return t;
}

function paMarkDir(node){
  try{if(paLang()!=='en'||!node||!node.parentNode)return;
    var t=node.nodeValue||'',ar=(t.match(/[\u0600-\u06FF]/g)||[]).length;
    if(ar>=20){var el=node.parentNode;
      if(el&&el.classList&&!el.closest('#dhikrLine'))el.classList.add('pa-ar');}}catch(e){}
}
function paTranslateNode(root){
  if(!root)return;
  var w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,null,false),n;
  while(n=w.nextNode()){var p=n.parentNode;if(p&&(p.tagName==='SCRIPT'||p.tagName==='STYLE'))continue;if(p&&p.closest&&p.closest('#dhikrLine,#paSettingsDrawer,#paSettingsGear,.bname,.gname,.cact,.sub,.an,.brandttl'))continue;
    var v=paTranslateText(n.nodeValue);if(v!==n.nodeValue)n.nodeValue=v;paMarkDir(n);}
  if(root.querySelectorAll){root.querySelectorAll('input[placeholder]').forEach(function(el){
    var v=paTranslateText(el.getAttribute('placeholder'));el.setAttribute('placeholder',v);});
    root.querySelectorAll('[title],[aria-label]').forEach(function(el){if(el.closest&&el.closest('#paSettingsDrawer,#paSettingsGear'))return;['title','aria-label'].forEach(function(a){
      if(el.getAttribute(a))el.setAttribute(a,paTranslateText(el.getAttribute(a)));});});}
}

function paAboutEn(){
  if(paLang()!=='en')return;
  var box=document.querySelector('#viewAbout .about');if(!box||box.dataset.paEn==='1')return;box.dataset.paEn='1';
  box.innerHTML=window.PA_COUNTRY_CONFIG.aboutEnHtml;
  if(window.PA_COUNTRY_CONFIG.code==='EG'){
    try{if(typeof refreshEgLabels==='function')refreshEgLabels();}catch(e){}
    try{var cc=document.getElementById('aboutCosCount');if(cc&&typeof COS!=='undefined'&&COS.length)cc.textContent=COS.length.toLocaleString('en-US');}catch(e){}
  }else{
    try{if(typeof refreshPriceLabels==='function')refreshPriceLabels();}catch(e){}
    try{if(typeof refreshDataLabels==='function')refreshDataLabels();}catch(e){}
  }
  try{var ac=document.getElementById('aboutCount');if(ac&&typeof DRUGS!=='undefined'&&DRUGS.length)ac.textContent=DRUGS.length.toLocaleString('en-US');}catch(e){}
}

function paInitLang(){
  if(paLang()==='en'&&!PA_EN_CONTENT){PA_EN_CONTENT={};fetch('en-content.json').then(function(r){return r.json();}).then(function(d){PA_EN_CONTENT=d||{};paTranslateNode(document.body);}).catch(function(){});}
  paAboutEn();
  if(paLang()==='en'){document.documentElement.lang='en';document.documentElement.dir='ltr';}
  paSyncSettings();paTranslateNode(document.body);
  var busy=false;
  var paObs=new MutationObserver(function(ms){if(busy)return;busy=true;
    ms.forEach(function(m){
      if(m.type==='characterData'){var tn=m.target,p=tn.parentNode;
        if(p&&!(p.closest&&p.closest('#dhikrLine,#paSettingsDrawer,#paSettingsGear,.bname,.gname,.cact,.sub,.an,.brandttl'))){var v=paTranslateText(tn.nodeValue);if(v!==tn.nodeValue)tn.nodeValue=v;paMarkDir(tn);}}
      else if(m.type==='attributes'){var el=m.target,a=m.attributeName;if(el.closest&&el.closest('#paSettingsDrawer,#paSettingsGear'))return;
        if(el.getAttribute&&el.getAttribute(a))el.setAttribute(a,paTranslateText(el.getAttribute(a)));}
      else{m.addedNodes.forEach(function(nd){
        if(nd.nodeType===1){if(!(nd.closest&&nd.closest('#paSettingsDrawer,#paSettingsGear,.bname,.gname,.cact,.sub,.an,.brandttl')))paTranslateNode(nd);}
        else if(nd.nodeType===3){var pp=nd.parentNode;
          if(pp&&!(pp.closest&&pp.closest('#dhikrLine,#paSettingsDrawer,#paSettingsGear,.bname,.gname,.cact,.sub,.an,.brandttl'))){var vv=paTranslateText(nd.nodeValue);if(vv!==nd.nodeValue)nd.nodeValue=vv;paMarkDir(nd);}}});}});
    paObs.takeRecords();busy=false;});
  paObs.observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['placeholder','title','aria-label']});
}
/* v3.3.9: gear settings menu - robust binding (Mohamed: menu not opening on device).
   Inline handlers removed; explicit listeners + same-tap close guard + panel
   moved to end of body with top z-index so nothing can cover or instantly
   close it. All controls bound by delegation. */
function paSetFontScaleLate(v){var s=Math.min(1.4,Math.max(0.85,parseFloat(v)||1));
  try{localStorage.setItem('pa_fontscale',String(s));}catch(e){}
  document.documentElement.style.setProperty('--pa-fs',s);
  ['header','main','footer'].forEach(function(q){var e=document.querySelector(q);if(e)e.style.zoom='';});
  var sh=document.getElementById('sheet');if(sh)sh.style.zoom='';
  document.body.style.fontSize=(16*s)+'px';
  var sl=document.getElementById('paFontSlider');if(sl&&parseFloat(sl.value)!==s)sl.value=s;
  var pc=document.getElementById('paFontPct');if(pc)pc.textContent=Math.round(s*100)+'%';
  var pv=document.getElementById('paFontPreview');if(pv){pv.style.fontSize=(20*s)+'px';pv.textContent=(typeof paIsEn==='function'&&paIsEn())?'Font size':'حجم الخط';}}
function paFontStepLate(d){var s=1;try{s=parseFloat(localStorage.getItem('pa_fontscale')||'1')||1;}catch(e){}window.paSetFontScale(Math.round((s+d)*100)/100);}
function paSyncSettingsPanel(){
  try{var sl=document.getElementById('paFontSlider');
    if(sl){var v=1;try{v=parseFloat(localStorage.getItem('pa_fontscale')||'1')||1;}catch(e){}window.paSetFontScale(v);}}catch(e){}
  try{var sw=document.getElementById('paNotifySwitch');
    if(sw){try{sw.checked=!!(window.AndroidNotify&&AndroidNotify.isEnabled());}catch(e){sw.checked=false;}}}catch(e){}
  try{if(typeof paSyncSettings==='function')paSyncSettings();}catch(e){}}
/* v3.4.1: gear opens the About/settings tab via showTab; no popup. */
function paNotifySwitchChange(sw){
  if(!window.AndroidNotify){sw.checked=false;
    if(window.paToast)paToast('التنبيهات تعمل داخل التطبيق على الموبايل');return;}
  var on=!!sw.checked,sa='',eg='';
  try{if(typeof DATA_DATE!=='undefined')sa=DATA_DATE||'';}catch(e){}
  try{if(typeof PRICE_DATE!=='undefined'&&PRICE_DATE>sa)sa=PRICE_DATE;}catch(e){}
  try{if(typeof EG_DATA_DATE!=='undefined')eg=EG_DATA_DATE||'';}catch(e){}
  AndroidNotify.setEnabled(on,sa,eg);
  if(window.paToast)paToast(on?'🔔 اتفعّلت تنبيهات الأسعار الجديدة':'اتوقفت التنبيهات');}
function paBindSettings(){
  /* Batch 7 fix: paApplyCountryConfig() runs before the settings drawer
     markup exists, so the EG country button never got its active class
     (SA is hard-coded active in markup). Re-applying here is idempotent
     (labels/placeholders set, About only if empty, buttons toggled). */
  try{paApplyCountryConfig();}catch(e){}
  var p=document.getElementById('paSettingsBox');
  if(p&&!p.dataset.paBound){p.dataset.paBound='1';
    p.addEventListener('click',function(e){
      e.stopPropagation();
      var t=e.target;
      var c=t.closest?t.closest('[data-pa-country]'):null;
      if(c){if(typeof paGoCountry==='function')paGoCountry(c.getAttribute('data-pa-country'));return;}
      var l=t.closest?t.closest('[data-pa-lang]'):null;
      if(l){if(typeof paSetLang==='function')paSetLang(l.getAttribute('data-pa-lang'));return;}
      var th=t.closest?t.closest('[data-pa-theme]'):null;
      if(th){if(typeof paSetTheme==='function')paSetTheme(th.getAttribute('data-pa-theme')==='light');return;}
    },false);}
  paSyncSettingsPanel();
  try{var fs=parseFloat(localStorage.getItem('pa_fontscale')||'1')||1;if(fs!==1)window.paSetFontScale(fs);}catch(e){}}
/* v3.4.4: gear opens settings as SIDE DRAWER, identical mechanism to
   openDrawer() filter drawer that works on Mohamed's phone. */
/* v3.4.5: paOpenSettings/paCloseSettings defined early in <head> (see above) */
window.paOpenSupport=function(){window.open('https://mohamedsaad225.github.io/pharmacy-assistant-prices/support.html','_blank');};
function paInitWebVisits(){
/* Web usage counter (v3.6.10): web version only, never the Android app.
   Free Abacus counter, no signup/cookies/personal data; one count per
   browser session. Anyone who knows the namespace could inflate it,
   so it is an approximate visit count, not exact analytics. */
(function(){
  try{
    if(location.protocol!=='https:'||!/\.github\.io$/.test(location.hostname))return;
    var part=(window.PA_COUNTRY_CONFIG&&window.PA_COUNTRY_CONFIG.code==='EG')?'web-eg':'web-sa';
    var NS='mohamedsaad225-pharmacy-assistant';
    var counted=false;
    try{counted=sessionStorage.getItem('pa_web_counted_v1')==='1';}catch(e){}
    function call(action,key){
      return fetch('https://abacus.jasoncameron.dev/'+action+'/'+NS+'/'+key,{cache:'no-store'})
        .then(function(r){return r.ok?r.json():null;}).catch(function(){return null;});}
    var jobs=counted?[call('get','web-total')]
      :[call('hit','web-total'),call('hit',part)];
    if(!counted){try{sessionStorage.setItem('pa_web_counted_v1','1');}catch(e){}}
    Promise.all(jobs).then(function(res){
      var v=res&&res[0]&&typeof res[0].value==='number'?res[0].value:null;
      var row=document.getElementById('paWebVisitsRow'),el=document.getElementById('paWebVisits');
      if(v!=null&&row&&el){el.textContent=v.toLocaleString('ar-EG');row.classList.remove('hidden');}
    });
  }catch(e){}
})();
}

/* Merge stage 4 (2026-12-30): web navigation — popstate + Escape.
   Browser/PWA back follows Mohamed's Android rule exactly: one press
   steps back one layer via window.__paBack() and never leaves the app.
   A sentinel history entry is armed on load and re-armed after every
   popstate, so back can never exit to the chooser or the referring
   page. Escape closes only the top open layer (__paBack(true)).
   Web only: inside the Android WebView (app.local host / native
   bridges) nothing is installed — MainActivity owns back there and
   Android behaviour is unchanged. No data schema, storage key, shape
   or dosing/interaction behaviour change. */
function paInitWebNav(){
  try{
    if(!window.PA_COUNTRY_CONFIG)return;
    if(location.hostname==='app.local')return;
    if(window.AndroidShare||window.AndroidNotify||window.AndroidVoice)return;
    if(!window.history||typeof history.pushState!=='function')return;
    function arm(){try{history.pushState({paNav:1},'',location.href);}catch(e){}}
    arm();
    window.addEventListener('popstate',function(){
      try{if(window.__paBack)window.__paBack();}catch(e){}
      arm();
    });
    document.addEventListener('keydown',function(e){
      if(e.key!=='Escape'&&e.key!=='Esc')return;
      var done=false;
      try{done=!!(window.__paBack&&window.__paBack(true));}catch(_){}
      if(done)e.preventDefault();
    });
  }catch(e){}
}

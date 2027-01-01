'use strict';
const mmWord=(en,ur)=>S.lang==='ur'?ur:en;
const mmPreview=()=>!!(S.env&&S.env.previewOnly);
const mmCurated={repo:'aqbaloch6205/QcloudDualSim_Volte_Petch',name:'LG V60 Dual SIM VoLTE Patch',source:'https://www.lgv60.dev/rom/dual-sim-volte-patch-lg-v60.html'};
const mmError=k=>({
  'rate-limit':mmWord('GitHub public API rate limit or access restriction. Try later; no login/token requested.','GitHub public API limit ya access restriction. Baad mein try karein; token nahi chahiye.'),
  'not-found':mmWord('Public repository, release or source file not found.','Public repository, release ya source file nahi mili.'),
  'source-id':mmWord('Update source did not declare the exact same module ID and numeric versionCode. No update assumed.','Update source mein exact same module ID aur numeric versionCode nahi. Update assume nahi ki.'),
  source:mmWord('Source unknown or unsupported. No safe exact update comparison.','Source unknown ya unsupported. Safe exact update comparison nahi.'),
  query:mmWord('Enter a GitHub search term (1–100 characters). Results are limited to five pages.','GitHub search term dein (1–100 letters). Sirf 5 pages.'),
  size:mmWord('Response exceeded safety limits.','Response safety limit se bari hai.'),
  http:mmWord('GitHub refused the request.','GitHub ne request refuse ki.'),
  network:mmWord('Network connection failed or timed out.','Network fail ya timeout.')
})[k]||mmWord('Could not complete the request.','Request complete nahi hui.');
function moduleManagerTile(){return act('rom',mmWord('Module Manager','Module Manager'),mmWord('Discover · releases · installed · inspect & install','Discover · releases · installed · inspect aur install'),'moduleManagerOpen');}
function moduleManagerOpen(tab='discover'){
  if(typeof featureEnabled==='function'&&!featureEnabled('moduleManager'))return featureOff();
  const o={tab:['discover','installed','downloads'].includes(tab)?tab:'discover',query:'LG V60 Magisk module',repos:null,repoPage:1,release:null,releasePage:1,installed:null,updates:{},downloads:null,busy:false,error:'',offer:null,inspect:null,source:null,hash:'',confirmId:'',props:{}};
  const alive=()=>sheet&&sheet.mm===o;
  const redraw=()=>{if(alive())drawSheet();};
  const txt=(k,id,placeholder,value,max=100)=>'<label style="display:block;margin:8px 0"><span class="soft small">'+h(k)+'</span><input type="text" id="'+id+'" maxlength="'+max+'" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="'+h(placeholder)+'" value="'+h(value)+'"></label>';
  const choose=(label,action,arg,off=false,cls='slim')=>btn(label,action,{arg,off,cls});
  const cap=(title,body)=>'<section class="gl pad" style="margin:12px 0"><h3>'+h(title)+'</h3><p class="soft small" style="margin:8px 0;overflow-wrap:anywhere">'+h(body)+'</p>';
  const pager=(r,action)=>r?'<div class="btns">'+choose(mmWord('Previous','Pichla'),action,String(r.page-1),r.page<=1)+choose(mmWord('Next','Agla'),action,String(r.page+1),!r.more)+'</div>':'';
  const matchProp=(p,fromZip=false)=>{
    if(!p)return '';
    if(!o.installed)return '<p class="soft small">'+mmWord('Read installed modules explicitly to compare exact IDs.','Exact ID comparison ke liye Installed list khud read karein.')+'</p>';
    const i=o.installed.find(x=>x.id===p.id&&x.known);
    return i?'<p class="soft small">'+h((fromZip?mmWord('Exact module ID match in inspected ZIP: installed code ','Inspected ZIP mein exact module ID match: installed code '):mmWord('Tagged source declares matching ID: installed code ','Tagged source matching ID declare karta hai: installed code '))+i.versionCode+(p.versionCode>i.versionCode?(fromZip?mmWord(' — higher inspected ZIP code; independent SHA-256 still required.',' — higher inspected ZIP code; independent SHA-256 chahiye.'):mmWord(' — higher source code; ZIP ID not yet verified.',' — higher source code; ZIP ID abhi verify nahi.')):mmWord(' — not a higher version.',' — higher version nahi.')))+'</p>':'<p class="soft small">'+h(mmWord('No exact installed ID match.','Exact installed ID match nahi.'))+'</p>';
  };
  const discover=()=>{
    if(o.offer){
      const x=o.offer.asset;
      return note('alert',mmWord('Review ZIP asset','ZIP asset review'),h(mmWord('A GitHub ZIP may not be a Magisk module or LG V60 compatible. Save privately first; do not flash it automatically.','GitHub ZIP zaroori nahi Magisk module ya LG V60 compatible ho. Private save karein; auto flash nahi.')),'',true)
        +cap(x.name,o.offer.repo+' / '+o.offer.tag+' · '+(x.size>0?bytes(x.size):mmWord('Size unknown','Size unknown')))
        +'<p class="soft small" style="overflow-wrap:anywhere">'+h(x.url)+'</p>'
        +txt(mmWord('Trusted expected SHA-256 (optional for saving)','Trusted expected SHA-256 (save ke liye optional)'),'mmAssetHash','64 hex characters',o.offer.sha,64)
        +'<p class="soft small">'+h(x.sha256?mmWord('Source reports this digest. Still review publisher, digest provenance and compatibility.','Source ne digest report kiya. Publisher, digest source aur compatibility check karein.'):mmWord('No GitHub SHA-256 provided. Saving without an expected hash is explicitly unverified.','GitHub SHA-256 nahi. Expected hash ke baghair saved file unverified hogi.'))+'</p>'
        +'<div class="btns">'+choose(mmWord('Download ZIP','ZIP download'),'mmSaveAsset','',o.busy,'main')+choose(mmWord('Back','Wapas'),'mmOfferBack','',o.busy)+'</div></section>';
    }
    if(o.release){
      return cap(o.release.repo,mmWord('Public releases, not compatibility-certified. Only uploaded ZIP assets are listed; source archives are not install promises.','Public releases, compatibility certified nahi. Sirf uploaded ZIP assets; source archive install ka wada nahi.'))
        +'<div class="btns">'+choose(mmWord('Back to search','Search wapas'),'mmRepoBack')+choose(mmWord('Copy repository URL','Repository URL copy'),'copy','https://github.com/'+o.release.repo)+'</div></section>'
        +(o.release.data?(o.release.data.items.length?o.release.data.items.map((r,ri)=>cap((r.title||r.tag)+(r.pre?' · Pre-release':''),r.tag+' · '+r.published)
          +choose(mmWord('Read tagged module.prop','Tagged module.prop read'),'mmReleaseProp',String(ri),o.busy)
          +(o.props[r.tag]?o.props[r.tag].error?'<p>'+h(mmError(o.props[r.tag].error))+'</p>':'<p>'+h(o.props[r.tag].prop.id+' · '+o.props[r.tag].prop.version+' ('+o.props[r.tag].prop.versionCode+')')+'</p>'+matchProp(o.props[r.tag].prop):'')
          +(r.assets.length?rows(r.assets.map((x,ai)=>row('download',h(x.name),h(bytes(x.size)+' · '+(x.sha256?'GitHub SHA-256':'No published SHA-256')),'mmAsset',{arg:ri+':'+ai,off:o.busy})).join('')):'<p>'+mmWord('No eligible ZIP asset in this release.','Is release mein eligible ZIP asset nahi.')+'</p>')+'</section>').join(''):'<p>'+mmWord('No published releases found.','Published releases nahi milin.')+'</p>')+pager(o.release.data,'mmReleasePage'):'<p>'+mmWord('Read public releases…','Public releases read karein…')+'</p>');
    }
    return note('notice',mmWord('LG V60 catalog discovery','LG V60 catalog discovery'),mmWord('A public V60 project is listed below. No module is certified safe for your ROM or model. Review owner notes and verify the actual ZIP.','Public V60 project neeche hai. Koi module aapke ROM/model ke liye certified safe nahi. Owner notes aur asli ZIP verify karein.'))
      +cap(mmCurated.name,mmCurated.repo+' · '+mmWord('Linked from LG V60 by Dark public catalog; release assets checked.','LG V60 by Dark public catalog ka link; release assets check kiye.'))
      +'<div class="btns">'+choose(mmWord('View releases','Releases dekhein'),'mmRepo',mmCurated.repo,o.busy,'main')+choose(mmWord('Copy source page','Source page copy'),'copy',mmCurated.source)+'</div></section>'
      +cap(mmWord('GitHub search','GitHub search'),mmWord('Live public repo search, no authentication. GitHub may rate-limit; not exhaustive and search results may not be actual modules.','Live public repository search, login nahi. GitHub limit ho sakti hai; list mukammal nahi aur result module hona zaroori nahi.'))
      +txt(mmWord('Search query','Search query'),'mmQuery','LG V60 Magisk module',o.query,100)
      +'<div class="btns">'+choose(mmWord('Search','Search'),'mmSearch','1',o.busy,'main')+'</div></section>'
      +(o.repos?'<p class="soft small">'+h(mmWord('Public matches: ','Public matches: ')+o.repos.total+(o.repos.incomplete?' · '+mmWord('Incomplete','Incomplete'):''))+'</p>'
        +(o.repos.items.length?o.repos.items.map(r=>cap(r.repo,(r.description||mmWord('No description','Description nahi'))+' · '+r.stars+' stars'+(r.archived?' · archived':''))
        +'<div class="btns">'+choose(mmWord('Releases','Releases'),'mmRepo',r.repo,o.busy)+choose(mmWord('Copy URL','URL copy'),'copy','https://github.com/'+r.repo)+'</div></section>').join(''):'<p>'+mmWord('No repositories on this page.','Is page par repository nahi.')+'</p>')+pager(o.repos,'mmSearch'):'');
  };
  const installed=()=>mmPreview()?note('lock',mmWord('Preview — demo layout only','Preview — demo layout'),mmWord('This preview does not read or modify real root modules. Example below is fictional.','Yeh preview asli root modules read ya modify nahi karta. Neeche fictional example hai.'))
      +cap('DemoModule · example','v1.0 · Code 1 · Enabled · DEMO')+'</section>'
    :note('notice','',mmWord('This read-only list uses root on this phone only. No root operation runs until you tap Read installed. Installed module metadata may be missing or malformed.','Yeh read-only list sirf is phone ka root use karti hai. Read installed tap ke baghair root nahi chalega. Module metadata missing ya malformed ho sakta hai.'))
      +'<div class="btns">'+choose(mmWord('Read installed modules','Installed modules read'),'mmInstalled','',o.busy,'main')+'</div>'
      +(o.installed?(o.installed.length?o.installed.map(x=>cap(x.name||x.id,x.id+' · '+(x.known?x.version+' ('+x.versionCode+')':mmWord('Version unknown','Version unknown'))+' · '+(x.removed?mmWord('Removal pending','Removal pending'):x.disabled?mmWord('Disabled','Disabled'):mmWord('Enabled','Enabled')))
      +'<p class="soft small">'+h(x.sourceKnown?mmWord('Declared canonical GitHub update source. Candidate ZIP ID requires inspection.','Declared canonical GitHub update source. Candidate ZIP ID inspect karna hoga.'):mmWord('Source unknown; no guessed update.','Source unknown; update guess nahi ki.'))+'</p>'
      +(x.sourceKnown?choose(mmWord('Check declared update','Declared update check'),'mmCheckUpdate',x.id,o.busy):'')
      +(o.updates[x.id]?'<p>'+h(o.updates[x.id].error?mmError(o.updates[x.id].error):o.updates[x.id].higher?mmWord('Higher versionCode declared: ','Higher versionCode declared: ')+o.updates[x.id].versionCode+mmWord(' · ZIP ID not yet verified.',' · ZIP ID abhi verify nahi.'):mmWord('No higher versionCode declared.','Higher versionCode nahi.'))+'</p>'+(!o.updates[x.id].error&&o.updates[x.id].higher&&o.updates[x.id].asset?choose(mmWord('Review candidate ZIP','Candidate ZIP review'),'mmUpdateAsset',x.id,o.busy):''):'')+'</section>').join(''):'<p>'+mmWord('No installed module directories read.','Installed module directories nahi milin.')+'</p>'):'');
  const downloads=()=>{
    if(o.inspect){
      const v=o.inspect, p=v.prop;
      return cap(mmWord('Reviewed local ZIP','Local ZIP review'),p.id+' · '+p.name+' · '+p.version+' ('+p.versionCode+') · '+v.entries+' entries')
        +'<p style="overflow-wrap:anywhere">SHA-256: <code>'+h(v.sha256)+'</code></p>'+matchProp(p,true)
        +note('alert',mmWord('Root code risk','Root code risk'),mmWord('ZIP/path/CRC/module.prop validated, but this does not establish safety or V60 compatibility. Magisk can execute arbitrary root scripts; incompatible/malicious modules may damage data or boot. Make recovery backups, review source and trust publisher. No reboot is automatic.','ZIP/path/CRC/module.prop validate hue, lekin safety ya V60 compatibility sabit nahi. Magisk arbitrary root scripts chala sakta hai; data/boot damage mumkin. Recovery backups aur source/publisher verify karein. Auto reboot nahi.'),'',true)
        +txt(mmWord('Independent trusted SHA-256','Independent trusted SHA-256'),'mmTrustedHash','64 hex characters',o.hash,64)
        +txt(mmWord('Type exact module ID to confirm root install','Root install confirm karne ko exact ID type karein'),'mmConfirmId',p.id,o.confirmId,80)
        +'<div class="btns">'+choose(mmWord('Confirm Magisk install','Magisk install confirm'),'mmInstall','',o.busy||mmPreview(),'red')+choose(mmWord('Back','Wapas'),'mmInspectBack')+'</div></section>';
    }
    const z=o.downloads?o.downloads.items.filter(x=>x.name.toLowerCase().endsWith('.zip')):[];
    return note('notice','',mmWord('ZIP assets saved by Smart Downloads appear here. A verified hash is not certification. Choose a local ZIP or a completed private download to inspect it. Mismatches and incomplete downloads cannot install.','Smart Downloads ki ZIPs yahan. Hash certification nahi. Local ZIP ya complete private download inspect karein. Mismatch/incomplete install nahi ho sakti.'))
      +'<div class="btns">'+choose(mmWord('Refresh private downloads','Private downloads refresh'),'mmRefreshDownloads','',o.busy)+choose(mmWord('Open Smart Downloads','Smart Downloads kholein'),'smartDownloadsOpen','',o.busy)+choose(mmWord('Inspect local ZIP','Local ZIP inspect'),'mmPick','',o.busy||mmPreview())+'</div>'
      +(mmPreview()?note('lock','',mmWord('Preview saves privately, but blocks real root installation and file export.','Preview private save karta hai, real root install aur file export blocked.')):'')
      +(z.length?z.map(x=>cap(x.name,x.status+' · '+bytes(x.bytes)+(x.total>=0?' / '+bytes(x.total):''))
        +(x.hash?'<p style="overflow-wrap:anywhere">SHA-256: <code>'+h(x.hash)+'</code></p>':'')
        +choose(mmWord('Inspect saved ZIP','Saved ZIP inspect'),'mmInspectDownload',x.id,mmPreview()||o.busy||!['verified','unverified'].includes(x.status))+'</section>').join(''):'<p>'+mmWord('No private ZIP downloads listed.','Private ZIP downloads nahi.')+'</p>');
  };
  o.redraw=redraw;
  o.run=async(fn)=>{
    if(o.busy)return;
    o.busy=true;o.error='';redraw();
    try{await fn();}
    catch(e){if(alive())o.error=e&&e.code?errText(e):mmError('network');}
    finally{o.busy=false;redraw();}
  };
  o.readDownloads=()=>o.run(async()=>{const r=await call('smartDownloadList');if(r.error)o.error=typeof sdError==='function'?sdError(r.error):mmError('source');else o.downloads=r;});
  openSheet(()=>mmWord('Module Manager','Module Manager'),()=>'<div class="chips" style="margin:4px 0 12px">'+[['discover',mmWord('Discover','Discover')],['installed',mmWord('Installed','Installed')],['downloads',mmWord('ZIPs / Install','ZIPs / Install')]].map(x=>'<button class="chip" data-do="mmTab" data-arg="'+x[0]+'" aria-pressed="'+(o.tab===x[0])+'"'+(o.busy?' disabled':'')+'>'+h(x[1])+'</button>').join('')+'</div>'
    +(o.busy?'<p class="soft small" role="status">'+mmWord('Working…','Kaam ho raha hai…')+'</p>':'')
    +(o.error?'<p class="soft small" role="alert">'+h(o.error)+'</p>':'')
    +({discover,installed,downloads}[o.tab])(),{mm:o});
  if(o.tab==='downloads')o.readDownloads();
}
const mmCurrent=()=>sheet&&sheet.mm;
async function mmLoadRelease(o,repo,page){
  o.release={repo,data:null};await o.run(async()=>{const r=await call('moduleManagerReleases',{repo,page});if(r.error)o.error=mmError(r.error);else o.release.data=r;});
}
async function mmInspect(o,source,expected=''){
  await o.run(async()=>{
    const r=await call('moduleManagerInspect',source);
    if(r&&r.prop&&r.sha256){o.inspect=r;o.source=source;o.hash=expected||'';o.confirmId='';}
    else o.error=mmError('source');
  });
}
Object.assign(DO,{
  moduleManagerOpen,
  mmTab(tab){const o=mmCurrent();if(!o||o.busy||!['discover','installed','downloads'].includes(tab))return;o.tab=tab;o.error='';o.redraw();if(tab==='downloads')o.readDownloads();},
  async mmSearch(arg){const o=mmCurrent();if(!o||o.busy)return;o.query=(document.getElementById('mmQuery')||{value:o.query}).value.trim();await o.run(async()=>{const r=await call('moduleManagerSearch',{query:o.query,page:+arg||1});if(r.error)o.error=mmError(r.error);else o.repos=r;});},
  mmRepo(repo){const o=mmCurrent();if(o&&!o.busy)mmLoadRelease(o,repo,1);},
  mmReleasePage(arg){const o=mmCurrent();if(o&&o.release&&!o.busy)mmLoadRelease(o,o.release.repo,+arg);},
  mmRepoBack(){const o=mmCurrent();if(o&&!o.busy){o.release=null;o.error='';o.redraw();}},
  async mmReleaseProp(arg){const o=mmCurrent();if(!o||o.busy||!(o.release&&o.release.data))return;const r=o.release.data.items[+arg];if(!r)return;await o.run(async()=>{o.props[r.tag]=await call('moduleManagerReleaseProp',{repo:o.release.repo,tag:r.tag});});},
  mmAsset(arg){const o=mmCurrent();if(!o||o.busy||!(o.release&&o.release.data))return;const [ri,ai]=arg.split(':').map(Number),r=o.release.data.items[ri],x=r&&r.assets[ai];if(x){o.offer={repo:o.release.repo,tag:r.tag,asset:x,sha:x.sha256||''};o.redraw();}},
  mmOfferBack(){const o=mmCurrent();if(o&&!o.busy){o.offer=null;o.redraw();}},
  async mmSaveAsset(){const o=mmCurrent();if(!o||o.busy||!o.offer)return;const x=o.offer.asset,sha=(document.getElementById('mmAssetHash')||{value:''}).value.trim();o.offer.sha=sha;if(sha&&!/^[0-9a-f]{64}$/i.test(sha)){o.error=mmWord('Enter exactly 64 hex characters.','64 hex characters dein.');o.redraw();return;}await o.run(async()=>{const r=await call('smartDownloadStart',{url:x.url,name:x.name,sha256:sha});if(r.error)o.error=typeof sdError==='function'?sdError(r.error):mmError('source');else{o.downloads=r;o.offer=null;o.tab='downloads';}});},
  async mmInstalled(){const o=mmCurrent();if(!o||mmPreview()||o.busy)return;if(!canRead())return need(['root'],()=>moduleManagerOpen('installed'));await o.run(async()=>{const r=await call('moduleManagerInstalled');if(Array.isArray(r))o.installed=r;else o.error=mmError('source');});},
  async mmCheckUpdate(id){const o=mmCurrent();if(!o||mmPreview()||o.busy||!(o.installed&&o.installed.some(x=>x.id===id&&x.sourceKnown)))return;await o.run(async()=>{o.updates[id]=await call('moduleManagerCheckUpdate',{id});});},
  mmUpdateAsset(id){const o=mmCurrent();if(!o||mmPreview()||o.busy)return;const u=o.updates[id];if(u&&u.higher&&u.asset){o.offer={repo:u.repo,tag:'Declared update source · ZIP ID not verified',asset:u.asset,sha:u.asset.sha256||''};o.tab='discover';o.redraw();}},
  mmRefreshDownloads(){const o=mmCurrent();if(o&&!o.busy)o.readDownloads();},
  async mmPick(){const o=mmCurrent();if(!o||mmPreview()||o.busy)return;try{const f=await pick();if(f&&mmCurrent()===o)await mmInspect(o,{token:f.token});}catch(e){oops(e);}},
  async mmInspectDownload(id){const o=mmCurrent();if(!o||mmPreview()||o.busy)return;const x=o.downloads&&o.downloads.items.find(x=>x.id===id&&['verified','unverified'].includes(x.status));if(x)await mmInspect(o,{downloadId:id},x.expected||'');},
  mmInspectBack(){const o=mmCurrent();if(o&&!o.busy){o.inspect=null;o.source=null;o.redraw();}},
  mmInstall(){const o=mmCurrent();if(!o||mmPreview()||o.busy||!o.inspect||!o.source||W)return;
    const p=o.inspect.prop; o.hash=(document.getElementById('mmTrustedHash')||{value:''}).value.trim().toLowerCase();o.confirmId=(document.getElementById('mmConfirmId')||{value:''}).value.trim();
    if(o.hash!==o.inspect.sha256||!/^[0-9a-f]{64}$/.test(o.hash)||o.confirmId!==p.id){o.error=mmWord('Trusted hash must match the inspected ZIP, and exact module ID is required.','Trusted hash inspected ZIP se match aur exact module ID zaroori.');o.redraw();return;}
    const args={...o.source,id:p.id,sha256:o.hash,confirmId:o.confirmId,confirmed:true};
    need(['root','notify'],()=>start('moduleManagerInstall',args,'moduleManagerInstall'));
  }
});
JOB.moduleManagerInstall='j_moduleManagerInstall';
TEXT.en.j_moduleManagerInstall='Magisk module install';
TEXT.ur.j_moduleManagerInstall='Magisk module install';
TEXT.en.p_mmCheck='Rechecking {n} ZIP and pinned SHA-256';
TEXT.ur.p_mmCheck='{n} ZIP aur pinned SHA-256 dobara check';
TEXT.en.p_mmStage='Staging validated {n} securely';
TEXT.ur.p_mmStage='Validated {n} secure staging';
TEXT.en.p_mmInstall='Magisk is executing module {n}. Do not interrupt.';
TEXT.ur.p_mmInstall='Magisk module {n} execute kar raha hai. Interrupt na karein.';
JOB_END.moduleManagerInstall=x=>[mmWord('Magisk installer completed','Magisk installer complete'),[h(x.id||'')+' · '+h(x.version||''),mmWord('No reboot was initiated. Check Magisk and device behavior before restarting. Compatibility is not guaranteed.','Auto reboot nahi hua. Restart se pehle Magisk aur device behavior check karein. Compatibility guaranteed nahi.')]];

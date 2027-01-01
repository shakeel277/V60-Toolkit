'use strict';
// Read-only guide modules, bounded private local journals/snapshots and a redacted
// diagnostic PNG composer. Never calls root, flash, reboot, restore or publish.
const pgW=(en,ur)=>S.lang==='ur'?ur:en;
const pgUnknown=()=>pgW('Not available','Maloom nahi');
const pgEnabled=k=>typeof featureEnabled!=='function'||featureEnabled(k);
const pgGuard=k=>{if(pgEnabled(k))return true;toast(h(pgW('Disabled by the owner','Owner ne band kiya hai')));return false;};
const pgPreview=()=>!!(S.env&&S.env.previewOnly);
const pgTime=n=>Number.isSafeInteger(n)&&n>0&&n<=8640000000000000;
const pgDraw=(key,o)=>{if(sheet&&sheet[key]===o)drawSheet();};
const pgChip=(text,method,arg,on)=>`<button class="chip" data-do="${method}" data-arg="${h(arg)}" aria-pressed="${!!on}">${h(text)}</button>`;
const pgSettings=()=>S.env&&S.env.set||{};
function pgStored(key,max=12000){
  const raw=pgSettings()[key];
  if(typeof raw!=='string'||raw.length>max)return null;
  try{return JSON.parse(raw);}catch(_){return null;}
}
const PG_LOCAL_BUSY=new Set();
async function pgSave(key,data){
  if(PG_LOCAL_BUSY.has(key))throw new Error('Local record busy');
  const value=JSON.stringify(data);
  if(value.length>12000)throw new Error('Local record limit');
  PG_LOCAL_BUSY.add(key);
  try{await call('set',{key,value});if(S.env&&S.env.set)S.env.set[key]=value;}
  finally{PG_LOCAL_BUSY.delete(key);}
}
const pgError=()=>h(pgW('Could not complete the requested local operation. Existing records were kept.','Local kaam mukammal nahi hua. Purane records mehfooz hain.'));

const PG_RESCUE = [
  {id:'boot',icon:'restart',en:'Phone will not start / bootloop',ur:'Phone start nahi ho raha / bootloop',steps:[
    ['Stop repeated flash attempts. Allow a recently changed phone time to finish its first boot if it is safe to wait.','Bar bar flash ki koshish rokein. Agar safe ho to naye system ki pehli boot ko waqt dein.'],
    ['Record the exact original model, previous ROM version and the last change. Do not select a new image based only on the reported codename.','Asal model, pichla ROM version aur aakhri tabdeeli note karein. Sirf reported codename se nayi image select na karein.'],
    ['Check whether you can identify the current mode without forcing another reboot. If uncertain, stop and seek qualified help.','Baghair dobara reboot kiye current mode pehchanne ki koshish karein. Yaqeen na ho to ruk kar qualified help lein.'],
    ['Locate a verified, private backup for this exact device before considering recovery. Do not erase data to test a theory.','Recovery se pehle isi exact phone ka verified private backup dhoondein. Andazay se data erase na karein.']]},
  {id:'network',icon:'network',en:'Network stopped after a change',ur:'Tabdeeli ke baad network band',steps:[
    ['Check normal settings and the SIM status if Android starts; note the model and ROM version.','Agar Android start hota hai to normal settings aur SIM status check karein; model aur ROM version note karein.'],
    ['Read the current owner catalog notes for that variant; a general ROM listing does not verify your exact hardware.','Is variant ke current owner catalog notes parhein; general listing exact hardware verify nahi karti.'],
    ['Never write another phone’s modem/identity backup. Keep your own backup private.','Doosre phone ka modem/identity backup kabhi na likhein. Apna backup private rakhein.'],
    ['Collect a redacted device passport to discuss the symptoms with support; avoid posting identity numbers or raw backups.','Support ke liye redacted device passport banayein; identity numbers ya raw backup post na karein.']]},
  {id:'cable',icon:'usb',en:'Cable phone or recovery mode',ur:'Cable wala phone ya recovery mode',steps:[
    ['Identify which physical phone is the target; do not assume the host or cable phone is selected.','Pehchanein ke physical target kaunsa phone hai; host ya cable phone selected hone ka andaza na lagayein.'],
    ['Use a known-good cable, check stable power and avoid moving the cable during an active operation.','Achhi cable aur stable power check karein; active operation mein cable na hilayein.'],
    ['Review the currently reported mode in the existing tools. In this toolkit EDL is a read/backup path, not an EDL writer.','Maujooda tools mein current reported mode dekhein. Is toolkit mein EDL read/backup ka raasta hai, writer nahi.'],
    ['If the connection or mode is uncertain, do not try a write or erase. Seek a device-specific diagnosis.','Connection ya mode unclear ho to write ya erase na karein. Device-specific diagnosis lein.']]},
  {id:'failed',icon:'alert',en:'A write, update or restore failed',ur:'Write, update ya restore fail',steps:[
    ['Read the existing result screen and note what was attempted and when. Do not repeat a failed procedure blindly.','Maujooda result screen parhein aur attempt aur waqt note karein. Failed procedure andha dhund repeat na karein.'],
    ['If work is still in progress, use only its existing controls and warnings. Do not interrupt power during a locked write.','Kaam abhi chal raha ho to sirf us ke maujooda controls aur warnings follow karein. Locked write mein power na kaatein.'],
    ['Check the original source, file format and verified backup. Missing information means the recovery route is unknown.','Asal source, file format aur verified backup check karein. Missing maloomat ka matlab recovery route unknown hai.'],
    ['Use a private journal of the steps and a redacted passport if asking for help. Do not expose raw logs or backups.','Help ke liye private journal aur redacted passport use karein. Raw logs ya backups share na karein.']]}
];
function rescueCenterOpen(){
  if(!pgGuard('rescueCenter'))return;
  const o={topic:'',done:new Set()};
  const body=()=>{
    const topic=PG_RESCUE.find(x=>x.id===o.topic);
    if(!topic)return note('alert',pgW('Read-only recovery checklist','Sirf recovery checklist'),pgW('This page never changes the phone. Choose the symptom, review the steps and stop when a fact is uncertain.','Yeh page phone ko kabhi nahi badalta. Masla chunein, steps parhein aur maloomat unclear ho to ruk jayein.'),'',true)+rows(PG_RESCUE.map(x=>row(x.icon,pgW(x.en,x.ur),pgW('Open checklist','Checklist kholein'),'pgRescuePick',{arg:x.id})).join(''));
    const e=S.env||{},history=e.storage&&Array.isArray(S.history)&&!pgPreview()?S.history:null;
    const matched=history?history.filter(b=>b&&b.mine===true&&['backup','auto'].includes(b.kind)).length:null;
    return btn(pgW('Back to symptoms','Maslon par wapas'),'pgRescueBack',{icon:'parent',cls:'slim'})+
      `<section class="gl pad" style="margin-top:12px"><h3>${h(pgW(topic.en,topic.ur))}</h3><p class="soft small">${h(pgW('Checklist items are your own review, not automatic readouts or readiness certification.','Checks aap ki apni review hain, automated readings ya readiness certification nahi.'))}</p>${topic.steps.map((s,i)=>toggle(o.done.has(i),'check',pgW('Review step ','Qadam review ')+(i+1),h(pgW(s[0],s[1])),'pgRescueToggle',String(i))).join('')}<p class="soft small">${o.done.size} / ${topic.steps.length} ${pgW('reviewed','review')}</p></section>`+
      note('alert',pgW('Do not infer safety','Safety ka andaza na lagayein'),pgW('Even a complete checklist does not verify hardware, firmware or backup integrity. No recovery command has been sent.','Checklist complete hone se hardware, firmware ya backup integrity verify nahi hoti. Koi recovery command nahi bheji gayi.'),'',true)+
      rows(row('phone',pgW('Host model reported by Android','Host model Android report'),h(pgModel(e.model)||pgUnknown()),'')+
      row('backup',pgW('Existing host backup records','Host backup records'),matched===null?pgUnknown():h(String(matched))+pgW(' matched-device records; not verified now',' matched-device records; abhi verify nahi'),''))+
      `<div class="btns">${pgEnabled('deviceJournal')?btn(pgW('Open Device Journal','Device Journal kholein'),'deviceJournalOpen',{icon:'history'}):''}${pgEnabled('devicePassport')?btn(pgW('Open Device Passport','Device Passport kholein'),'devicePassportOpen',{icon:'phone'}):''}${pgEnabled('offlineGuides')&&typeof DO.setupGuidesOpen==='function'?btn(pgW('Read offline guides','Offline guides parhein'),'setupGuidesOpen',{icon:'library'}):''}</div>`;
  };
  openSheet(()=>pgW('Rescue Center','Rescue Center'),body,{pgRescue:o});
}
Object.assign(DO,{
  rescueCenterOpen,
  pgRescuePick(id){if(!pgGuard('rescueCenter')||!sheet||!sheet.pgRescue||!PG_RESCUE.some(x=>x.id===id))return;sheet.pgRescue.topic=id;sheet.pgRescue.done.clear();drawSheet(true);},
  pgRescueBack(){if(sheet&&sheet.pgRescue){sheet.pgRescue.topic='';sheet.pgRescue.done.clear();drawSheet(true);}},
  pgRescueToggle(i){if(!pgGuard('rescueCenter')||!sheet||!sheet.pgRescue)return;const o=sheet.pgRescue,t=PG_RESCUE.find(x=>x.id===o.topic);i=Number(i);if(!t||!Number.isInteger(i)||i<0||i>=t.steps.length)return;o.done.has(i)?o.done.delete(i):o.done.add(i);drawSheet();}
});

// --- Device Journal: safe summaries of existing activity + private manual notes ---
const PG_JOURNAL_KEY='premiumGuidesJournalV1';
const PG_JOURNAL_LIMIT=30;
const PG_JOURNAL_TYPES=[
  ['rom','rom','ROM or firmware change','ROM ya firmware tabdeeli'],
  ['backup','backup','Backup note','Backup note'],
  ['maintenance','settings','Maintenance','Maintenance'],
  ['repair','guide','Repair note','Repair note'],
  ['test','verify','Test or observation','Test ya observation']
];
const PG_JOB_LABELS={
  backup:['Backup','Backup'],auto:['Automatic backup','Automatic backup'],verify:['Backup or file verification','Backup ya file verification'],zip:['Backup archive','Backup archive'],
  restore:['Restore','Restore'],flash:['Flash operation','Flash operation'],kernel:['Kernel operation','Kernel operation'],sideload:['Sideload','Sideload'],romFlash:['ROM flash','ROM flash'],
  load:['Partition load','Partition load'],slotDiff:['Slot comparison','Slot compare'],extract:['ROM image extraction','ROM image extraction'],
  apps:['App backup','App backup'],appRestore:['App restore','App restore'],appsRestore:['App restore','App restore'],dataRestore:['Data restore','Data restore'],
  romLabHash:['ROM file integrity check','ROM file integrity check'],inspect:['File check','File check'],health:['Health check','Health check'],factoryReset:['Factory reset','Factory reset'],wipeData:['Data wipe','Data wipe'],eraseParts:['Partition erase','Partition erase']
};
const pgManualNote=v=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,120):'';
function pgJournalRecords(raw){
  if(!raw||raw.v!==1||!Array.isArray(raw.entries))return [];
  const ids=new Set();
  return raw.entries.filter(x=>x&&pgTime(x.time)&&typeof x.id==='string'&&/^j[0-9a-z-]{1,36}$/.test(x.id)&&PG_JOURNAL_TYPES.some(t=>t[0]===x.kind)&&!ids.has(x.id)&&ids.add(x.id))
    .slice(0,PG_JOURNAL_LIMIT).map(x=>({id:x.id,time:x.time,kind:x.kind,note:pgManualNote(x.note)}));
}
function pgActivityRecords(raw){
  return Array.isArray(raw)?raw.filter(a=>a&&pgTime(a.time)&&Object.prototype.hasOwnProperty.call(PG_JOB_LABELS,a.kind)&&typeof a.ok==='boolean')
    .slice(0,60).map(a=>({kind:a.kind,time:a.time,ok:a.ok,cancelled:!a.ok&&a.code==='E_CANCELLED'})):[];
}
function pgActivityLabel(kind){const x=PG_JOB_LABELS[kind];return x?pgW(x[0],x[1]):pgUnknown();}
function deviceJournalOpen(){
  if(!pgGuard('deviceJournal'))return;
  if(PG_LOCAL_BUSY.has(PG_JOURNAL_KEY))return toast(pgW('Wait for the current journal write','Journal ka current write mukammal hone dein'));
  const o={entries:pgJournalRecords(pgStored(PG_JOURNAL_KEY)),activity:null,kind:'maintenance',note:'',busy:false,refreshing:false,confirm:'',error:''};
  const render=()=>{
    const manual=o.entries.map(x=>{const k=PG_JOURNAL_TYPES.find(t=>t[0]===x.kind);return `<section class="gl pad" style="margin-top:8px"><h3>${h(pgW(k[2],k[3]))}</h3><p class="soft small">${h(when(x.time))} · ${pgW('Manual entry, unverified','Manual entry, verify nahi')}</p>${x.note?`<p style="overflow-wrap:anywhere">${h(x.note)}</p>`:''}${btn(pgW('Delete entry','Entry hata dein'),'pgJournalDeleteAsk',{arg:x.id,icon:'trash',cls:'slim',off:o.busy})}${o.confirm===x.id?note('alert','',pgW('Delete this manual entry?','Yeh manual entry hata dein?'),`<div class="btns two">${btn(pgW('Cancel','Cancel'),'pgJournalDeleteCancel')}${btn(pgW('Confirm delete','Confirm delete'),'pgJournalDelete',{arg:x.id,cls:'red',off:o.busy})}</div>`,true):''}</section>`;}).join('');
    const activity=o.activity===null?pgW('App activity unavailable or not read yet.','App activity abhi read nahi hui.'):!o.activity.length?pgW('No supported past operations found.','Supported purane operations nahi mile.'):'';
    return note('history',pgW('Private local journal','Private local journal'),pgW('Existing app activity is displayed as a limited summary. Manual entries record your own observations; they are not proof a change succeeded. Notes stay in this app and are never included in a shared card. Avoid entering identifiers or passwords.','Existing app activity mukhtasar dikhai jati hai. Manual entry aap ka observation hai, success ka saboot nahi. Notes is app mein rehte hain, shared card mein nahi. Identifiers ya password na likhein.'))+
      (pgPreview()?note('alert','',pgW('Side-by-side preview has isolated local records. Production activity is not imported.','Side-by-side preview ke local records alag hain. Production activity import nahi hoti.'),'',true):'')+
      (o.error?note('alert','',o.error,'',true):'')+
      `<section class="gl pad" style="margin-top:12px"><h3>${pgW('Add a manual entry','Manual entry add karein')}</h3><div class="chips" style="margin:8px 0">${PG_JOURNAL_TYPES.map(x=>pgChip(pgW(x[2],x[3]),'pgJournalKind',x[0],o.kind===x[0])).join('')}</div><label class="field"><span>${pgW('Optional private note (120 characters)','Optional private note (120 characters)')}</span><textarea id="pg-journal-note" data-in="pgJournalNote" maxlength="120" rows="3" autocomplete="off" spellcheck="false">${h(o.note)}</textarea></label><div class="btns">${btn(pgW('Save local entry','Local entry save karein'),'pgJournalSave',{icon:'save',cls:'main',off:o.busy||o.entries.length>=PG_JOURNAL_LIMIT})}</div><p class="soft small">${o.entries.length} / ${PG_JOURNAL_LIMIT} ${pgW('manual entries','manual entries')}. ${o.entries.length>=PG_JOURNAL_LIMIT?pgW('Delete an older entry to add another.','Nayi entry ke liye purani entry delete karein.'):''}</p></section><h3 style="margin-top:14px">${pgW('Manual entries','Manual entries')}</h3>${manual||`<p class="soft small">${pgW('Nothing recorded yet.','Abhi koi entry nahi.')}</p>`}<h3 style="margin-top:14px">${pgW('Existing app activity','Existing app activity')}</h3><p class="soft small">${pgW('Read-only summaries; raw log text, results, filenames and device identifiers are not shown.','Sirf read-only summary; raw logs, results, filenames aur device identifiers nahi dikhaye.')}</p><div class="btns">${btn(pgW(o.refreshing?'Reading activity…':'Refresh app activity',o.refreshing?'Activity read ho rahi…':'App activity refresh karein'),'pgJournalRefresh',{icon:'update',off:o.refreshing})}</div>${activity?`<p class="soft small">${activity}</p>`:rows(o.activity.map(a=>row('history',h(pgActivityLabel(a.kind)),h(when(a.time))+' · '+pgW(a.ok?'Recorded completed':a.cancelled?'Recorded cancelled':'Recorded failed',a.ok?'Recorded completed':a.cancelled?'Recorded cancelled':'Recorded failed'),'')).join(''))}`;
  };
  o.redraw=()=>pgDraw('pgJournal',o);
  openSheet(()=>pgW('Device Journal','Device Journal'),render,{pgJournal:o,still:true});DO.pgJournalRefresh();
}
Object.assign(TYPED,{pgJournalNote(v){if(sheet&&sheet.pgJournal)sheet.pgJournal.note=String(v).slice(0,120);}});
Object.assign(DO,{
  deviceJournalOpen,
  async pgJournalRefresh(){const o=sheet&&sheet.pgJournal;if(!o||o.refreshing||!pgGuard('deviceJournal'))return;o.refreshing=true;o.redraw();try{o.activity=pgActivityRecords(await call('activity',{}));}catch(_){o.activity=null;}finally{o.refreshing=false;o.redraw();}},
  pgJournalKind(k){const o=sheet&&sheet.pgJournal;if(o&&!o.busy&&PG_JOURNAL_TYPES.some(x=>x[0]===k)){o.kind=k;o.redraw();}},
  async pgJournalSave(){const o=sheet&&sheet.pgJournal;if(!o||o.busy||o.entries.length>=PG_JOURNAL_LIMIT||!pgGuard('deviceJournal'))return;
    const time=Date.now(),id='j'+time.toString(36)+'-'+Math.random().toString(36).slice(2,9),next=[{id,time,kind:o.kind,note:pgManualNote(o.note)},...o.entries];o.busy=true;o.error='';o.redraw();
    try{await pgSave(PG_JOURNAL_KEY,{v:1,entries:next});o.entries=next;o.note='';toast(pgW('Saved locally','Local save ho gaya'));}catch(_){o.error=pgError();}finally{o.busy=false;o.redraw();}},
  pgJournalDeleteAsk(id){const o=sheet&&sheet.pgJournal;if(o&&!o.busy&&o.entries.some(x=>x.id===id)){o.confirm=id;o.redraw();}},
  pgJournalDeleteCancel(){const o=sheet&&sheet.pgJournal;if(o){o.confirm='';o.redraw();}},
  async pgJournalDelete(id){const o=sheet&&sheet.pgJournal;if(!o||o.busy||o.confirm!==id||!pgGuard('deviceJournal'))return;const next=o.entries.filter(x=>x.id!==id);o.confirm='';o.busy=true;o.error='';o.redraw();try{await pgSave(PG_JOURNAL_KEY,{v:1,entries:next});o.entries=next;}catch(_){o.error=pgError();}finally{o.busy=false;o.redraw();}}
});

// --- Safe reported firmware and redacted device card fields ---
function pgModel(v){
  if(typeof v!=='string'||v.length>64)return null;
  return /^(?:LM[- ]?V600(?:AM|EA|TM|VM)?|V600(?:AM|EA|TM|VM)?|LG[- ]?V60(?: THINQ(?: 5G)?)?|L-51A|A001LG)$/i.test(v)?v:null;
}
const pgMatch=(v,re)=>typeof v==='string'&&v.length<=64&&re.test(v)?v:null;
const pgInt=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max?v:null;
function pgBuild(v){return typeof snapshotBuild==='function'?snapshotBuild(v):pgMatch(v,/^[A-Z0-9]{3,6}\.\d{6}\.\d{3}(?:\.[A-Z0-9]{1,5}){0,2}$/i);}
function pgKernel(v){return typeof v==='string'?((/^\d{1,3}(?:\.\d{1,6}){1,3}/.exec(v)||[])[0]||null):null;}
const PG_FW_FIELDS=[
  ['model','Reported model','Reported model',pgModel],
  ['device','Reported codename','Reported codename',v=>pgMatch(v,/^(?:timelm|kona|sm8250)$/i)],
  ['android','Android version','Android version',v=>pgMatch(v,/^\d{1,3}(?:\.\d{1,3}){0,2}$/)],
  ['build','Recognized build / ROM label','Pehchana gaya build / ROM label',pgBuild],
  ['patch','Security patch','Security patch',v=>pgMatch(v,/^\d{4}-\d{2}-\d{2}$/)],
  ['kernel','Kernel numeric version','Kernel numeric version',pgKernel]
];
function pgFirmwareFields(d){
  const out={};d=d&&typeof d==='object'?d:{};
  for(const f of PG_FW_FIELDS){const v=f[3](d[f[0]]);if(v!==null)out[f[0]]=v;}
  return out;
}
function pgCardData(d,flat=false){
  d=d&&typeof d==='object'?d:{};
  const out=pgFirmwareFields(d);
  const battery=pgInt(flat?d.battery:(d.battery||{}).percent,0,100);
  const ram=pgInt(flat?d.ram:(d.performance||{}).ramSize,1,2**40);
  const storage=pgInt(flat?d.storage:(d.performance||{}).diskSize,1,2**50);
  if(battery!==null)out.battery=battery;if(ram!==null)out.ram=ram;if(storage!==null)out.storage=storage;
  return out;
}
const pgGiB=n=>(n/1073741824).toFixed(1)+' GiB';
function pgCardRows(data){
  const d=pgCardData(data,true);
  return [...PG_FW_FIELDS.map(f=>({label:pgW(f[1],f[2]),value:d[f[0]]||pgUnknown()})),
    {label:pgW('Battery level','Battery level'),value:typeof d.battery==='number'?d.battery+'%':pgUnknown()},
    {label:pgW('Total RAM','Total RAM'),value:d.ram?pgGiB(d.ram):pgUnknown()},
    {label:pgW('Total storage','Total storage'),value:d.storage?pgGiB(d.storage):pgUnknown()}];
}
function pgPassportText(data,sample=false){
  const rows=pgCardRows(data);
  return 'V60 Toolkit · '+pgW('Device Passport','Device Passport')+(sample?' · SAMPLE / EXAMPLE':'')+'\n'+
    rows.map(x=>x.label+': '+x.value).join('\n')+'\n'+pgW('Reported device readings only; not hardware or ROM compatibility verification.','Sirf reported device readings; hardware ya ROM compatibility verification nahi.');
}
const PG_FW_KEY='premiumGuidesFirmwareV1', PG_FW_LIMIT=12;
let pgFirmwareReading=false;
function pgFirmwareRecords(raw){
  if(!raw||raw.v!==1||!Array.isArray(raw.entries))return [];
  const ids=new Set(),out=[];
  for(const x of raw.entries){if(!x||!pgTime(x.time)||typeof x.id!=='string'||!/^f[0-9a-z-]{1,36}$/.test(x.id)||ids.has(x.id))continue;const values=pgFirmwareFields(x.values);if(!Object.keys(values).length)continue;ids.add(x.id);out.push({id:x.id,time:x.time,values});if(out.length>=PG_FW_LIMIT)break;}
  return out.sort((a,b)=>b.time-a.time);
}
function pgFirmwareCompare(a,b){
  return PG_FW_FIELDS.map(f=>{
    const x=a&&a[f[0]],y=b&&b[f[0]];
    return {label:pgW(f[1],f[2]),before:x||pgUnknown(),after:y||pgUnknown(),state:!x||!y?'unknown':x===y?'same':'changed'};
  });
}
function firmwareTrackerOpen(){
  if(!pgGuard('firmwareTracker'))return;
  if(pgFirmwareReading||PG_LOCAL_BUSY.has(PG_FW_KEY))return toast(pgW('Wait for the current reading write','Current reading write mukammal hone dein'));
  const records=pgFirmwareRecords(pgStored(PG_FW_KEY));
  const o={records,before:records[1]&&records[1].id||'',after:records[0]&&records[0].id||'',busy:false,confirm:'',error:''};
  const render=()=>{
    const a=o.records.find(x=>x.id===o.before),b=o.records.find(x=>x.id===o.after);
    const states={unknown:pgW('Cannot compare','Compare nahi ho sakta'),same:pgW('Same reported value','Reported value same'),changed:pgW('Reported value changed','Reported value badli')};
    return note('compare',pgW('Explicit firmware snapshots','Explicit firmware snapshots'),pgW('Capture when you choose. These are recognized Android-reported model, build, security patch and kernel fields only. No firmware partitions, private build fingerprint or identifiers are read. Clean install or clearing app data can remove these records.','Capture khud karein. Sirf Android-reported model, pehchana build, security patch aur kernel fields. Firmware partitions, private build fingerprint ya identifiers nahi parhe jatay. Clean install ya app data clear se records hat sakte hain.'))+
      (o.error?note('alert','',o.error,'',true):'')+
      `<div class="btns">${btn(pgW(o.busy?'Capturing…':'Capture current firmware reading',o.busy?'Capture ho raha…':'Current firmware reading capture karein'),'pgFirmwareCapture',{icon:'save',cls:'main',off:o.busy||o.records.length>=PG_FW_LIMIT})}</div><p class="soft small">${o.records.length} / ${PG_FW_LIMIT} ${pgW('saved readings','saved readings')}. ${o.records.length>=PG_FW_LIMIT?pgW('Delete an older reading before capturing again.','Nayi reading se pehle purani reading hata dein.'):''}</p>`+
      (a&&b&&a.id!==b.id?`<section class="gl pad" style="margin-top:12px"><h3>${pgW('Selected comparison','Selected comparison')}</h3><p class="soft small">${h(when(a.time))} → ${h(when(b.time))}</p>${b.time<a.time?note('alert','',pgW('After time is earlier than Before. Review the selection.','After ka waqt Before se pehle hai. Selection check karein.'),'',true):''}${pgFirmwareCompare(a.values,b.values).map(r=>`<div style="padding:9px 0"><b>${h(r.label)}</b><dl class="facts"><dt>${pgW('Before','Pehle')}</dt><dd>${h(r.before)}</dd><dt>${pgW('After','Baad')}</dt><dd>${h(r.after)}</dd><dt>${pgW('Status','Status')}</dt><dd>${h(states[r.state])}</dd></dl></div>`).join('<hr>')}<p class="soft small">${pgW('No change, change or unknown is about the captured fields only, never proof of successful flashing or compatible firmware.','Same, change ya unknown sirf captured fields ke liye hai, successful flash ya compatible firmware ka saboot nahi.')}</p></section>`:`<p class="soft small">${pgW('Select two distinct saved readings to compare.','Compare ke liye do alag saved readings chunein.')}</p>`)+
      o.records.map(x=>`<section class="gl pad" style="margin-top:10px"><h3>${h(when(x.time))}</h3><p class="soft small">${h(x.values.model||pgUnknown())} · ${h(x.values.android||pgUnknown())} · ${h(x.values.build||pgUnknown())}</p><div class="chips" style="margin:8px 0">${pgChip(pgW('Before','Pehle'),'pgFirmwarePick','before:'+x.id,o.before===x.id)}${pgChip(pgW('After','Baad'),'pgFirmwarePick','after:'+x.id,o.after===x.id)}</div>${btn(pgW('Delete reading','Reading hata dein'),'pgFirmwareDeleteAsk',{arg:x.id,icon:'trash',cls:'slim',off:o.busy})}${o.confirm===x.id?note('alert','',pgW('Delete this saved reading?','Saved reading hata dein?'),`<div class="btns two">${btn(pgW('Cancel','Cancel'),'pgFirmwareDeleteCancel')}${btn(pgW('Confirm delete','Confirm delete'),'pgFirmwareDelete',{arg:x.id,cls:'red',off:o.busy})}</div>`,true):''}</section>`).join('');
  };
  o.redraw=()=>pgDraw('pgFirmware',o);
  openSheet(()=>pgW('Firmware Change Tracker','Firmware Change Tracker'),render,{pgFirmware:o,still:true});
}
Object.assign(DO,{
  firmwareTrackerOpen,
  async pgFirmwareCapture(){const o=sheet&&sheet.pgFirmware;if(!o||o.busy||pgFirmwareReading||o.records.length>=PG_FW_LIMIT||!pgGuard('firmwareTracker'))return;pgFirmwareReading=true;o.busy=true;o.error='';o.redraw();
    try{const values=pgFirmwareFields(await call('deviceLab'));if(!Object.keys(values).length)throw new Error('No supported firmware data');const time=Date.now(),id='f'+time.toString(36)+'-'+Math.random().toString(36).slice(2,9),next=[{id,time,values},...o.records];await pgSave(PG_FW_KEY,{v:1,entries:next});o.records=next;o.before=next[1]&&next[1].id||'';o.after=id;toast(pgW('Reading saved locally','Reading local save ho gayi'));}catch(_){o.error=pgError();}finally{o.busy=false;pgFirmwareReading=false;o.redraw();}},
  pgFirmwarePick(arg){const o=sheet&&sheet.pgFirmware;if(!o||o.busy||!pgGuard('firmwareTracker'))return;const [slot,id]=String(arg).split(':');if(['before','after'].includes(slot)&&o.records.some(x=>x.id===id)){o[slot]=id;o.redraw();}},
  pgFirmwareDeleteAsk(id){const o=sheet&&sheet.pgFirmware;if(o&&!o.busy&&o.records.some(x=>x.id===id)){o.confirm=id;o.redraw();}},
  pgFirmwareDeleteCancel(){const o=sheet&&sheet.pgFirmware;if(o){o.confirm='';o.redraw();}},
  async pgFirmwareDelete(id){const o=sheet&&sheet.pgFirmware;if(!o||o.busy||o.confirm!==id||!pgGuard('firmwareTracker'))return;o.busy=true;o.confirm='';o.error='';o.redraw();
    try{const next=o.records.filter(x=>x.id!==id);await pgSave(PG_FW_KEY,{v:1,entries:next});o.records=next;if(o.before===id||o.after===id){o.before=next[1]&&next[1].id||'';o.after=next[0]&&next[0].id||'';}}catch(_){o.error=pgError();}finally{o.busy=false;o.redraw();}}
});

// --- Device Passport and branded image composer ---
function devicePassportOpen(){
  if(!pgGuard('devicePassport'))return;
  const o={busy:false,data:null,error:''};
  const render=()=>note('phone',pgW('Local redacted card','Local redacted card'),pgW('Capture a shareable card from allowlisted device readings. Serial, IMEI, accounts, network IDs, raw build fingerprints, private build tails, logs and journal notes are never included. Review the card before copying or exporting.','Allowlisted device readings ka shareable card capture karein. Serial, IMEI, accounts, network IDs, raw build fingerprints, private build tails, logs aur journal notes shamil nahi. Copy/export se pehle card check karein.'))+
    (o.error?note('alert','',o.error,'',true):'')+
    `<div class="btns">${btn(pgW(o.busy?'Reading…':'Read this phone',o.busy?'Read ho raha…':'Yeh phone read karein'),'pgPassportRead',{icon:'update',cls:'main',off:o.busy})}</div>`+
    (o.data?`<section class="gl pad" style="margin-top:12px"><h3>V60 Toolkit · Device Passport</h3><p class="soft small">${pgW('Reported device facts; compatibility not verified','Reported phone facts; compatibility verify nahi')}</p><dl class="facts">${pgCardRows(o.data).map(x=>`<dt>${h(x.label)}</dt><dd>${h(x.value)}</dd>`).join('')}</dl></section><div class="btns">${btn(pgW('Copy redacted text','Redacted text copy karein'),'pgPassportCopy',{icon:'copy',off:o.busy})}${pgEnabled('screenshotStudio')?btn(pgW('Make a passport image','Passport image banayein'),'pgPassportStudio',{icon:'about',off:o.busy}):''}</div><p class="soft small">${pgW('Copying places this text on your clipboard. You choose where to share it.','Copy se text clipboard par jata hai. Share kahan karna hai aap chunte hain.')}</p>`:`<p class="soft small">${pgW('No card has been captured.','Abhi card capture nahi hua.')}</p>`);
  o.redraw=()=>pgDraw('pgPassport',o);
  openSheet(()=>pgW('Device Passport','Device Passport'),render,{pgPassport:o,still:true});
}
const PG_STUDIO_SAMPLE=Object.freeze({model:'LM-V600TM',device:'timelm',android:'13',build:'V40A',patch:'2025-01-01',kernel:'4.19.325',battery:78,ram:8*1073741824,storage:128*1073741824});
const PG_STUDIO_THEMES={
  dark:{title:'AMOLED',bg:'#0b0f16',panel:'#151e2c',acc:'#8ee4ff',text:'#f1f7fd',soft:'#a0b2c5'},
  blue:{title:'Command Blue',bg:'#10243e',panel:'#1b3554',acc:'#8acbff',text:'#ffffff',soft:'#c8d9ee'},
  light:{title:'Light',bg:'#f0f5fa',panel:'#ffffff',acc:'#075a96',text:'#102438',soft:'#40566e'}
};
function pgRenderCardImage(data,sample,theme,kind){
  const p=PG_STUDIO_THEMES[theme]||PG_STUDIO_THEMES.dark;
  const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=1350;
  const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Canvas unavailable');
  const text=(value,x,y,size,color,max,bold=false)=>{
    ctx.fillStyle=color;ctx.font=(bold?'bold ':'')+size+'px sans-serif';
    let s=String(value);while(s.length>1&&ctx.measureText(s).width>max)s=s.slice(0,-1);
    if(s!==String(value)){while(s.length>1&&ctx.measureText(s+'…').width>max)s=s.slice(0,-1);s+='…';}
    ctx.fillText(s,x,y);
  };
  ctx.fillStyle=p.bg;ctx.fillRect(0,0,1080,1350);
  ctx.fillStyle=p.acc;ctx.fillRect(55,54,12,130);
  text('V60 TOOLKIT',90,112,53,p.acc,900,true);
  text(kind==='passport'?'DEVICE PASSPORT':'DEVICE REPORT',90,177,39,p.text,900,true);
  text(sample?'SAMPLE — NOT A REAL PHONE REPORT': 'REDACTED • ANDROID-REPORTED VALUES',90,232,27,p.soft,900,true);
  ctx.fillStyle=p.panel;ctx.fillRect(48,274,984,900);
  pgCardRows(data).forEach((r,i)=>{
    const y=320+i*95;
    text(r.label.toUpperCase(),84,y,24,p.soft,910,true);
    text(r.value,84,y+45,36,p.text,910,true);
    if(i<8){ctx.fillStyle=p.bg;ctx.fillRect(84,y+67,910,2);}
  });
  text(sample?'Example values only.':'No device identifiers or raw logs included.',58,1240,27,p.soft,950);
  text('Not proof of hardware or ROM compatibility.',58,1288,27,p.soft,950);
  const png=canvas.toDataURL('image/png');
  if(typeof png!=='string'||!png.startsWith('data:image/png;base64,')||png.length>2800000)throw new Error('PNG output unavailable');
  return png;
}
function screenshotStudioOpen(initial){
  if(!pgGuard('screenshotStudio'))return;
  const o={theme:'dark',kind:initial?'passport':'report',sample:false,data:initial?pgCardData(initial,true):null,png:'',busy:false,confirm:false,error:''};
  const render=()=>note('about',pgW('Branded report image, not a screen recording','Branded report image, screen recording nahi'),pgW('Compose a redacted image from real allowlisted readings or a clearly marked sample. Nothing is uploaded. Only a new document selected by you can receive the PNG.','Real allowlisted readings ya waziha sample se redacted image banayein. Kuch upload nahi hota. Sirf aap ke chune hue new document mein PNG save ho sakti hai.'))+
    (pgPreview()?note('alert','',pgW('Side-by-side preview shows the image only. SAF export is disabled.','Side-by-side preview sirf image dikhata hai. SAF export band hai.'),'',true):'')+
    (o.error?note('alert','',o.error,'',true):'')+
    `<h3 style="margin-top:12px">${pgW('Report type','Report type')}</h3><div class="chips">${pgChip(pgW('Device report','Device report'),'pgStudioKind','report',o.kind==='report')}${pgChip(pgW('Device passport','Device passport'),'pgStudioKind','passport',o.kind==='passport')}</div><h3 style="margin-top:12px">${pgW('Theme','Theme')}</h3><div class="chips">${Object.keys(PG_STUDIO_THEMES).map(k=>pgChip(PG_STUDIO_THEMES[k].title,'pgStudioTheme',k,o.theme===k)).join('')}</div><div class="btns">${btn(pgW(o.busy?'Working…':'Capture and preview real data',o.busy?'Kaam ho raha…':'Real data capture aur preview'),'pgStudioReal',{icon:'phone',cls:'main',off:o.busy})}${btn(pgW('Preview marked sample','Marked sample preview'),'pgStudioSample',{icon:'about',off:o.busy})}</div>`+
    (o.png?`<section class="gl pad" style="margin-top:12px"><h3>${o.sample?pgW('SAMPLE — example values','SAMPLE — example values'):pgW('Redacted PNG preview','Redacted PNG preview')}</h3><img src="${h(o.png)}" alt="${h(o.sample?pgW('Clearly labeled sample device report','Sample device report'):pgW('Redacted device report PNG','Redacted device report PNG'))}" style="display:block;width:100%;height:auto;border-radius:12px;margin-top:8px"><div class="btns">${btn(pgW('Export PNG…','PNG export karein…'),'pgStudioExportAsk',{icon:'send',cls:'main',off:o.busy||pgPreview()})}</div></section>`:`<p class="soft small">${pgW('Generate a preview first.','Pehle preview banayein.')}</p>`)+
    (o.confirm?note('alert',pgW('Save this preview as a PNG?','Yeh preview PNG mein save karein?'),pgW('Choose a new file using Android’s picker. Choose local phone storage if you do not want a cloud provider to receive the file. This app does not upload anything.','Android picker se nayi file chunein. Cloud provider ko file nahi deni to local phone storage chunein. Yeh app khud kuch upload nahi karti.'),`<div class="btns two">${btn(pgW('Cancel','Cancel'),'pgStudioCancel')}${btn(pgW('Choose file','File chunein'),'pgStudioExport',{icon:'save',cls:'main',off:o.busy||pgPreview()})}</div>`,true):'');
  o.redraw=()=>pgDraw('pgStudio',o);
  o.make=()=>{try{o.png=o.data?pgRenderCardImage(o.data,o.sample,o.theme,o.kind):'';o.confirm=false;}catch(_){o.png='';o.error=pgW('Image rendering is unavailable in this environment.','Is environment mein image render dastiyab nahi.');}o.redraw();};
  openSheet(()=>pgW('Screenshot Studio','Screenshot Studio'),render,{pgStudio:o,still:true});
  if(o.data)o.make();
}
Object.assign(DO,{
  devicePassportOpen,
  async pgPassportRead(){const o=sheet&&sheet.pgPassport;if(!o||o.busy||!pgGuard('devicePassport'))return;o.busy=true;o.error='';o.redraw();try{const d=pgCardData(await call('deviceLab'));if(!Object.keys(d).length)throw new Error('No supported data');o.data=d;}catch(_){o.error=pgError();}finally{o.busy=false;o.redraw();}},
  pgPassportCopy(){const o=sheet&&sheet.pgPassport;if(o&&o.data&&pgGuard('devicePassport')){Native.copy(pgPassportText(o.data));toast(pgW('Redacted text copied','Redacted text copy ho gaya'));}},
  pgPassportStudio(){const o=sheet&&sheet.pgPassport;if(o&&o.data&&pgGuard('devicePassport'))screenshotStudioOpen(o.data);},
  screenshotStudioOpen(){screenshotStudioOpen();},
  pgStudioTheme(k){const o=sheet&&sheet.pgStudio;if(o&&!o.busy&&pgGuard('screenshotStudio')&&Object.prototype.hasOwnProperty.call(PG_STUDIO_THEMES,k)){o.theme=k;o.error='';o.make();}},
  pgStudioKind(k){const o=sheet&&sheet.pgStudio;if(o&&!o.busy&&pgGuard('screenshotStudio')&&['report','passport'].includes(k)){o.kind=k;o.error='';o.make();}},
  async pgStudioReal(){const o=sheet&&sheet.pgStudio;if(!o||o.busy||!pgGuard('screenshotStudio'))return;o.busy=true;o.confirm=false;o.error='';o.redraw();try{const d=pgCardData(await call('deviceLab'));if(!Object.keys(d).length)throw new Error('No supported data');o.data=d;o.sample=false;o.make();}catch(_){o.data=null;o.png='';o.error=pgError();}finally{o.busy=false;o.redraw();}},
  pgStudioSample(){const o=sheet&&sheet.pgStudio;if(!o||o.busy||!pgGuard('screenshotStudio'))return;o.error='';o.data=pgCardData(PG_STUDIO_SAMPLE,true);o.sample=true;o.make();},
  pgStudioExportAsk(){const o=sheet&&sheet.pgStudio;if(o&&o.png&&!o.busy&&!pgPreview()&&pgGuard('screenshotStudio')){o.confirm=true;o.redraw();}},
  pgStudioCancel(){const o=sheet&&sheet.pgStudio;if(o&&!o.busy){o.confirm=false;o.redraw();}},
  async pgStudioExport(){const o=sheet&&sheet.pgStudio;if(!o||!o.confirm||!o.png||o.busy||pgPreview()||!pgGuard('screenshotStudio'))return;
    o.busy=true;o.confirm=false;o.error='';const png=o.png;o.redraw();
    try{const name='V60-'+(o.sample?'SAMPLE-':'')+(o.kind==='passport'?'Passport-':'Report-')+Date.now()+'.png';
      const place=await ask3(typeof Native.createPng==='function'?'createPng':'create',name);
      if(place&&sheet&&sheet.pgStudio===o){if(!pgEnabled('screenshotStudio')||pgPreview())return;const r=await call('premiumGuidesExport',{token:place.token,png});if(!r||r.saved!==true)throw new Error('Export not confirmed');toast(pgW('PNG saved to selected document','PNG selected document mein save ho gayi'));}
    }catch(_){o.error=pgW('Could not export the PNG. Try a new document destination.','PNG export nahi hui. Naya document destination try karein.');}finally{o.busy=false;o.redraw();}}
});

// --- Community Hub, from cached public owner data + README-derived FAQ ---
const PG_FAQ=[
  {en:'Where are partition backups stored?',ur:'Partition backups kahan rehte hain?',answer:['The toolkit README describes backups under Internal storage/V60-Backup. Keep them private, keep another safe copy and verify before considering a restore.','Toolkit README ke mutabiq backups Internal storage/V60-Backup mein hotay hain. Private rakhein, alag safe copy rakhein aur restore se pehle verify karein.']},
  {en:'What needs root?',ur:'Root kis cheez ko chahiye?',answer:['The README explains that partition backup/restore uses root or Shizuku started with root. Shizuku via ADB cannot read all private data or protected partitions. Read-only guides do not need root.','README ke mutabiq partition backup/restore ko root ya Shizuku root mode chahiye. ADB Shizuku tamam private data ya protected partitions nahi parh sakta. Read-only guides ko root nahi chahiye.']},
  {en:'Does EDL write partitions?',ur:'Kya EDL partitions write karta hai?',answer:['The README describes the toolkit’s EDL path as reading partitions for backup; it has no EDL write or erase command.','README toolkit EDL ko backup ke liye partition read path batata hai; EDL write ya erase command nahi.']},
  {en:'Is catalog status proof of compatibility?',ur:'Kya catalog status compatibility ka saboot hai?',answer:['No. The owner’s catalog lists ROM notes and reported status, but exact hardware, firmware and backup prerequisites must be reviewed independently.','Nahi. Owner catalog ROM notes aur reported status dikhata hai, magar exact hardware, firmware aur backup prerequisites alag verify karein.']}
];
function pgCommunityLink(u){
  return typeof u==='string'&&/^https:\/\/www\.lgv60\.dev(?:\/[a-zA-Z0-9/_#?.=&%+~-]*)?$/.test(u)?u:'';
}
function pgCommunityData(){
  // Never expose Admin's unpublished S.preview draft. Read existing cached public content.
  const d=S.cloud&&typeof S.cloud==='object'?S.cloud:null;
  if(!d)return {notice:null,posts:[],time:null};
  const n=d.notice&&d.notice.on===true?d.notice:null;
  return {notice:n,posts:d.switches&&d.switches.posts===false?[]:(Array.isArray(d.posts)?d.posts.filter(x=>x&&x.on!==false).slice(0,20):[]),time:pgTime(d.time)?d.time:null};
}
function communityHubOpen(){
  if(!pgGuard('communityHub'))return;
  const body=()=>{
    const d=pgCommunityData();
    const link=u=>{const safe=pgCommunityLink(u);return safe?btn(pgW('Open owner page','Owner page kholein'),'pgCommunityLink',{arg:safe,icon:'website',cls:'slim'}):'';};
    const renderPost=(p,i)=>`<section class="gl pad" style="margin-top:10px"><h3>${h(String(two(p.title)||pgW('Announcement','Announcement')).slice(0,160))}</h3><p style="white-space:pre-wrap;overflow-wrap:anywhere">${h(String(two(p.text)||'').slice(0,2400))}</p>${link(p.url)}</section>`;
    return note('library',pgW('Community noticeboard','Community noticeboard'),pgW('Read cached public announcements and offline FAQ. This page cannot post, comment, message anyone or send your device information.','Cached public announcements aur offline FAQ parhein. Yeh page post, comment, message ya device information send nahi kar sakta.'))+
      (d.time?`<p class="soft small">${pgW('Published content timestamp','Published content timestamp')}: ${h(when(d.time))}</p>`:'')+
      `<h3 style="margin-top:12px">${pgW('Public announcements','Public announcements')}</h3>`+
      (d.notice&&two(d.notice.text)?renderPost({title:pgW('Owner notice','Owner notice'),text:d.notice.text,url:d.notice.url},0):'')+
      (d.posts.length?d.posts.map(renderPost).join(''):(!d.notice||!two(d.notice.text)?`<p class="soft small">${pgW('No public announcements in the current local cache. Check the owner website when online.','Current local cache mein public announcement nahi. Online owner website check karein.')}</p>`:''))+
      `<h3 style="margin-top:14px">${pgW('FAQ from the toolkit README','Toolkit README ka FAQ')}</h3>${PG_FAQ.map(x=>`<section class="gl pad" style="margin-top:8px"><h3>${h(pgW(x.en,x.ur))}</h3><p class="soft small">${h(pgW(x.answer[0],x.answer[1]))}</p></section>`).join('')}`+
      `<h3 style="margin-top:14px">${pgW('Read more','Aur parhein')}</h3><div class="btns">${btn(pgW('Owner website','Owner website'),'pgCommunitySource',{arg:'owner',icon:'website'})}${btn(pgW('Toolkit README','Toolkit README'),'pgCommunitySource',{arg:'readme',icon:'website'})}${pgEnabled('offlineGuides')&&typeof DO.setupGuidesOpen==='function'?btn(pgW('Offline guides','Offline guides'),'setupGuidesOpen',{icon:'library'}):''}${pgEnabled('smartRom')&&typeof DO.smartRomOpen==='function'?btn(pgW('ROM catalog','ROM catalog'),'smartRomOpen',{icon:'rom'}):''}</div>`;
  };
  openSheet(()=>pgW('Community Hub','Community Hub'),body,{pgCommunity:true});
}
Object.assign(DO,{
  communityHubOpen,
  pgCommunityLink(u){const safe=pgCommunityLink(u);if(safe&&pgGuard('communityHub'))openSite(safe);},
  pgCommunitySource(k){if(!pgGuard('communityHub'))return;if(k==='owner')openSite('https://www.lgv60.dev/');else if(k==='readme')openSite('https://github.com/shakeel277/V60-Toolkit#readme');}
});

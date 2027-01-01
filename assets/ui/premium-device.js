'use strict';
// Foreground, manual sampling of real Android metrics; no sensor or backup writes.
const pdWords = (en, ur) => S.lang === 'ur' ? ur : en;
const pdAllowed = key => typeof featureEnabled !== 'function' || featureEnabled(key);
const pdOff = () => typeof featureOff === 'function' ? featureOff() : toast(pdWords('Disabled by owner','Owner ne band kiya hai'));
const pdNum = v => typeof v === 'number' && Number.isFinite(v);
const pdBetween = (v,a,b) => pdNum(v) && v >= a && v <= b;
const pdNA = () => pdWords('Not available','Dastiyab nahi');
const pdVal = (v,f) => pdNum(v) ? f(v) : pdNA();
const pdTemp = b => b && pdBetween(b.tempDeciC,-500,1500) ? b.tempDeciC / 10 : null;
const pdCurrent = b => b && pdBetween(b.currentUa,-20000000,20000000) ? b.currentUa / 1000 : null;
const pdPct = b => b && pdBetween(b.percent,0,100) ? b.percent : null;
const pdPower = b => b && pdNum(pdCurrent(b)) && pdBetween(b.voltageMv,1000,10000) ? b.currentUa*b.voltageMv/1e9 : null;
const pdDate = ms => pdNum(ms) && ms > 0 ? new Date(ms).toLocaleString() : pdNA();
const pdMB = n => pdNum(n) && n >= 0 ? Math.round(n / 1048576) : null;
const pdStatus = n => ({1:pdWords('Unknown','Maloom nahi'),2:pdWords('Charging','Charging'),3:pdWords('Discharging','Discharging'),4:pdWords('Not charging','Charge nahi'),5:pdWords('Full','Full')})[n] || pdNA();
const pdThermal = n => ({0:pdWords('None','Koi warning nahi'),1:pdWords('Light','Halki'),2:pdWords('Moderate','Darmiyani'),3:pdWords('Severe','Zyada'),4:pdWords('Critical','Critical'),5:pdWords('Emergency','Emergency'),6:pdWords('Shutdown','Shutdown')})[n] || pdNA();
const pdRow = (ic,label,value) => row(ic,label,h(String(value)),'',{end:' '});
const pdSection = (title,html) => '<h3 style="margin:14px 0 6px">'+h(title)+'</h3>'+rows(html);
const pdFeature = {battery:'batteryTimeline',performance:'performanceRecorder',audio:'audioLab',alerts:'smartAlerts'};
let pdActive = null, pdLastPerformance = [];

function pdAlive(o) { return !!(sheet && sheet.premiumDevice === o && pdAllowed(pdFeature[o.kind])); }
function pdVisible(o) { return pdAlive(o) && !document.hidden; }
function pdRedraw(o) { if (pdAlive(o)) drawSheet(); }
function pdStop(o, redraw=true) {
  if (!o) return;
  clearTimeout(o.timer); o.timer=null; o.recording=false;
  if (pdActive===o) pdActive=null;
  if (redraw) pdRedraw(o);
}
function pdStopPrior() { if (pdActive) pdStop(pdActive,false); }
function pdChart(title, samples, measure, fmt, gap=15000) {
  const vals = samples.map(s=>measure(s)), good=vals.filter(pdNum);
  if (good.length < 2) return '<div class="gl pad" style="margin:8px 0"><b>'+h(title)+'</b><p class="soft small">'+h(good.length ? pdWords('One reading; more samples needed for a chart.','Aik reading; chart ke liye mazeed readings chahiye.') : pdNA())+'</p></div>';
  const lo = Math.min(...good), hi = Math.max(...good), min = hi===lo ? lo-1 : lo, max = hi===lo ? hi+1 : hi;
  const segments=[]; let segment=[];
  vals.forEach((v,i)=>{
    const previous = i > 0 ? samples[i-1] : null, now=samples[i];
    const discontinuity = previous && pdNum(previous.wallTime) && pdNum(now.wallTime) && (now.wallTime < previous.wallTime || now.wallTime-previous.wallTime > gap);
    if ((!pdNum(v)||discontinuity)&&segment.length){segments.push(segment);segment=[];}
    if (pdNum(v)) segment.push([5+290*i/Math.max(1,vals.length-1),5+80*(max-v)/(max-min)]);
  });
  if(segment.length)segments.push(segment);
  const points=segments.map(s=>s.length>1?'<polyline fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" points="'+s.map(p=>p.map(n=>n.toFixed(2)).join(',')).join(' ')+'"/>':'<circle fill="currentColor" cx="'+s[0][0].toFixed(2)+'" cy="'+s[0][1].toFixed(2)+'" r="2.3"/>').join('');
  return '<div class="gl pad" style="margin:8px 0"><b>'+h(title)+'</b><span class="soft small" style="float:right">'+h(fmt(good[good.length-1]))+'</span>'+
    '<svg role="img" aria-label="'+h(title)+'" viewBox="0 0 300 90" style="display:block;width:100%;height:auto;color:var(--acc);margin:8px 0">'+
    '<path d="M5 85H295 M5 45H295 M5 5H295" stroke="currentColor" stroke-opacity=".2" fill="none"/>'+points+'</svg><div class="soft small">'+h(fmt(lo))+' – '+h(fmt(hi))+' · '+good.length+' '+pdWords('readings','readings')+'</div></div>';
}

function pdBatteryFields(b) {
  b=b||{};
  return pdRow('battery',pdWords('Battery level','Battery level'),pdVal(pdPct(b),n=>n+'%'))+
    pdRow('power',pdWords('Charge status','Charge status'),pdStatus(b.status))+
    pdRow('waves',pdWords('Instant battery current','Battery current'),pdVal(pdCurrent(b),n=>n.toFixed(0)+' mA'))+
    pdRow('waves',pdWords('Android average current','Android average current'),pdVal(pdBetween(b.currentAvgUa,-20000000,20000000)?b.currentAvgUa/1000:null,n=>n.toFixed(0)+' mA'))+
    pdRow('power',pdWords('Estimated net battery power','Andaza battery power'),pdVal(pdPower(b),n=>n.toFixed(2)+' W'))+
    pdRow('heat',pdWords('Battery temperature','Battery temperature'),pdVal(pdTemp(b),n=>n.toFixed(1)+' °C'))+
    pdRow('battery',pdWords('Battery voltage','Battery voltage'),pdVal(pdBetween(b.voltageMv,1000,10000)?b.voltageMv:null,n=>(n/1000).toFixed(2)+' V'));
}
function pdBatteryObservedRate(samples) {
  // Only a contiguous observation of at least two minutes. Never infer a full-charge ETA.
  const valid = samples.filter(s=>s&&pdNum(s.elapsedMs)&&pdNum(s.wallTime)&&pdNum(pdPct(s.battery)));
  if(valid.length < 2)return null;
  const last=valid[valid.length-1]; if(!pdBetween(last.battery.plugged,0,15))return null; let first=last;
  for(let i=valid.length-2;i>=0;i--){
    const s=valid[i],dt=first.elapsedMs-s.elapsedMs, wall=first.wallTime-s.wallTime;
    if(dt<=0||dt>15000||wall<0||wall>20000||s.battery.plugged!==last.battery.plugged)break;
    first=s;
  }
  const duration=last.elapsedMs-first.elapsedMs;
  if(duration<120000)return null;
  return (pdPct(last.battery)-pdPct(first.battery))*3600000/duration;
}
function pdHistoryValid(list) {
  return (Array.isArray(list)?list:[]).filter(s=>s&&pdNum(s.wallTime)&&s.wallTime>0&&s.battery&&typeof s.battery==='object').slice(-240);
}
function pdBatteryBody(o) {
  const b=o.latest&&o.latest.battery||{}, history=o.history;
  const recorded=history.length;
  return note('battery',pdWords('Manual battery timeline','Manual battery timeline'),
    pdWords('Record while this screen is open, roughly every 5 seconds. Actual readings are stored privately on this phone (up to the latest 240 samples). No background tracking. Positive current normally means net charging; OEM readings may vary. Estimated watts are on the battery side, not charger input watts.',
      'Is screen ke khulay honay par taqreeban har 5 seconds reading record karein. Is phone par private latest 240 readings save hongi. Background tracking nahi. Positive current aam tor par net charging hai; OEM readings badal sakti hain. Watts battery side ka andaza hain, charger input nahi.'))+
    pdErrors(o)+pdSection(pdWords('Latest live reading','Latest reading'),pdBatteryFields(b))+
    pdRow('clock',pdWords('Measured charge change (per hour)','Measured charge change (per hour)'),pdVal(pdBatteryObservedRate(history),v=>v.toFixed(1)+' percentage points/h'))+
    '<p class="soft small">'+pdWords('Rate needs at least two continuous minutes at the same plugged state; not an ETA. Charts are auto-scaled by sample order and gaps are left blank.','Rate ko kam az kam do minute continuous same plug state chahiye; ETA nahi. Charts sample order par hain aur gaps khaali rehtay hain.')+'</p>'+
    `<div class="btns two">${btn(o.recording?pdWords('Stop recording','Recording band'):pdWords('Start recording','Recording shuru'),'premiumDeviceRecord',{cls:'main',icon:o.recording?'stop':'clock',off:!o.recording&&(o.busy||o.loading)})}${btn(pdWords('Refresh now','Dobara check'),'premiumDeviceRefresh',{icon:'update',off:o.busy||o.recording||o.loading})}</div>`+
    '<h3 style="margin:14px 0 6px">'+pdWords('Saved readings','Saved readings')+' · '+recorded+'/240</h3>'+
    pdChart(pdWords('Battery current (mA)','Battery current (mA)'),history,s=>pdCurrent(s.battery),v=>v.toFixed(0)+' mA')+
    pdChart(pdWords('Battery temperature','Battery temperature'),history,s=>pdTemp(s.battery),v=>v.toFixed(1)+' °C')+
    pdChart(pdWords('Battery level','Battery level'),history,s=>pdPct(s.battery),v=>v.toFixed(0)+'%')+
    (recorded ? '<details><summary>'+pdWords('Recent samples','Haal ki readings')+'</summary>'+rows(history.slice(-12).reverse().map(s=>pdRow('clock',h(pdDate(s.wallTime)),[pdVal(pdPct(s.battery),v=>v+'%'),pdVal(pdCurrent(s.battery),v=>v.toFixed(0)+' mA'),pdVal(pdTemp(s.battery),v=>v.toFixed(1)+' °C')].join(' · '))).join(''))+'</details>' : '')+
    (o.confirmClear?note('alert',pdWords('Clear local timeline?','Local timeline clear karein?'),pdWords('Only the readings saved by this feature will be removed.','Sirf is feature ki saved readings remove hongi.'),'',true)+'<div class="btns two">'+btn(pdWords('Clear saved readings','Saved readings clear'),'premiumDeviceBatteryClear',{cls:'red',off:o.busy||o.recording})+btn(pdWords('Cancel','Cancel'),'premiumDeviceClearCancel')+'</div>':'<div class="btns">'+btn(pdWords('Clear timeline','Timeline clear'),'premiumDeviceAskClear',{icon:'trash',off:!recorded||o.busy||o.recording})+'</div>');
}

function pdCpuDelta(a,b) {
  const prev=a&&a.performance||{}, now=b&&b.performance||{};
  let device=null, app=null;
  if([prev.cpuTotalTicks,now.cpuTotalTicks,prev.cpuIdleTicks,now.cpuIdleTicks].every(Number.isSafeInteger)){
    const dt=now.cpuTotalTicks-prev.cpuTotalTicks, idle=now.cpuIdleTicks-prev.cpuIdleTicks;
    if(dt>0&&idle>=0&&idle<=dt)device=(dt-idle)*100/dt;
  }
  if(a&&b&&pdNum(a.elapsedMs)&&pdNum(b.elapsedMs)&&pdNum(prev.appCpuMs)&&pdNum(now.appCpuMs)){
    const elapsed=b.elapsedMs-a.elapsedMs,cpu=now.appCpuMs-prev.appCpuMs;
    if(elapsed>0&&cpu>=0&&cpu/elapsed<=Math.max(256,now.cpuCores||0))app=cpu*100/elapsed;
  }
  return {device,app};
}
function pdRam(p) { return p&&pdNum(p.ramSize)&&p.ramSize>0&&pdBetween(p.ramFree,0,p.ramSize) ? p.ramSize-p.ramFree : null; }
function pdPerformancePoints(samples) {
  return samples.map((s,i)=>({wallTime:s.wallTime,elapsedMs:s.elapsedMs,ramUsed:pdMB(pdRam(s.performance)),thermal:pdBetween(s.performance&&s.performance.thermalStatus,0,6)?s.performance.thermalStatus:null,temp:pdTemp(s.battery),...pdCpuDelta(samples[i-1],s)}));
}
function pdPerformanceBody(o) {
  const p=o.latest&&o.latest.performance||{}, b=o.latest&&o.latest.battery||{}, pts=pdPerformancePoints(o.samples), last=pts[pts.length-1]||{};
  const elapsed=pts.length>1&&pdNum(pts[0].elapsedMs)&&pdNum(last.elapsedMs)?Math.max(0,Math.round((last.elapsedMs-pts[0].elapsedMs)/1000)):0;
  return note('cockpit',pdWords('Manual foreground performance session','Manual foreground performance session'),
    pdWords('Records while this screen is visible, roughly every 2 seconds, up to 240 readings. The last session is kept in app memory and can be copied before closing the app. Global CPU counters are often blocked by Android. App CPU is only this process, expressed as one-core equivalent (may exceed 100%). No game FPS, GPU, cross-app overlay or background monitoring.',
      'Is screen ke visible honay tak taqreeban har 2 seconds, maximum 240 readings. Last session app memory mein hai aur app band karne se pehle copy ho sakta hai. Android global CPU counters block kar sakta hai. App CPU sirf is app process ka one-core equivalent hai (100% se zyada bhi). Game FPS, GPU, overlay ya background monitor nahi.'))+
    pdErrors(o)+pdSection(pdWords('Latest metrics','Latest metrics'),
      pdRow('chip',pdWords('CPU cores available','CPU cores available'),pdVal(pdBetween(p.cpuCores,1,256)?p.cpuCores:null,String))+
      pdRow('chip',pdWords('Whole-device CPU (last recorded interval)','Device CPU (aakhri recorded interval)'),pdVal(last.device,v=>v.toFixed(1)+'%'))+
      pdRow('chip',pdWords('Toolkit process CPU (last interval, one core)','Toolkit process CPU (aakhri interval, one core)'),pdVal(last.app,v=>v.toFixed(1)+'%'))+
      pdRow('memory',pdWords('RAM used','RAM used'),pdVal(pdRam(p),v=>bytes(v)))+
      pdRow('memory',pdWords('RAM available','RAM available'),pdVal(pdRam(p)!==null?p.ramFree:null,v=>bytes(v)))+
      pdRow('heat',pdWords('Android thermal status','Android thermal status'),pdThermal(p.thermalStatus))+
      pdRow('heat',pdWords('Battery temperature','Battery temperature'),pdVal(pdTemp(b),v=>v.toFixed(1)+' °C')))+
    `<div class="btns two">${btn(o.recording?pdWords('Stop session','Session band'):pdWords('Start new session','Naya session shuru'),'premiumDeviceRecord',{cls:'main',icon:o.recording?'stop':'cockpit',off:!o.recording&&o.busy})}${btn(pdWords('Refresh now','Dobara check'),'premiumDeviceRefresh',{icon:'update',off:o.busy||o.recording})}</div>`+
    '<h3 style="margin:14px 0 6px">'+pdWords('Session chart','Session chart')+' · '+pts.length+'/240 · '+elapsed+' s</h3>'+
    '<p class="soft small">'+pdWords('Auto-scaled sample-order charts. Invalid/missing readings remain gaps.','Auto-scaled sample order charts; missing readings gaps hain.')+'</p>'+
    pdChart(pdWords('Whole-device CPU','Device CPU'),pts,p=>p.device,v=>v.toFixed(1)+'%',10000)+
    pdChart(pdWords('Toolkit process CPU','Toolkit process CPU'),pts,p=>p.app,v=>v.toFixed(1)+'%',10000)+
    pdChart(pdWords('RAM used (MiB)','RAM used (MiB)'),pts,p=>p.ramUsed,v=>v.toFixed(0)+' MiB',10000)+
    pdChart(pdWords('Android thermal status (0–6)','Android thermal status (0–6)'),pts,p=>p.thermal,v=>String(v),10000)+
    pdChart(pdWords('Battery temperature','Battery temperature'),pts,p=>p.temp,v=>v.toFixed(1)+' °C',10000)+
    '<div class="btns">'+btn(pdWords('Copy session readings','Session readings copy karein'),'premiumDeviceCopyPerformance',{icon:'copy',off:!pts.length})+'</div>';
}

function pdErrors(o) {
  return (o.loading||o.busy ? '<p class="soft small" role="status">'+pdWords('Reading device…','Device check ho raha hai…')+'</p>' : '')+
    (o.error?note('alert','',h(o.error),'',true):'')+
    (o.recording?'<p class="soft small" role="status">'+pdWords('Recording in foreground','Foreground recording')+'</p>':'');
}
function pdMakeState(kind) { return {kind,latest:null,history:[],samples:kind==='performance'?pdLastPerformance.slice():[],recording:false,timer:null,busy:false,loading:false,error:'',count:0,failures:0,confirmClear:false}; }
async function pdTake(o,record=false) {
  if(o.busy||!pdVisible(o))return;
  o.busy=true;o.error='';pdRedraw(o);
  try{
    const r=await call('premiumDeviceSample',{recordBattery:record&&o.kind==='battery'});
    if(!r||typeof r!=='object')throw new Error('No reading returned');
    if(!pdAlive(o))return;
    o.latest=r;o.failures=0;
    if(record&&o.kind==='battery'&&r.batteryRecorded===true&&r.battery&&pdNum(r.wallTime)){
      o.history=pdHistoryValid(o.history.concat([{wallTime:r.wallTime,elapsedMs:r.elapsedMs,battery:r.battery}]));
    }
    if(record&&o.kind==='performance'&&o.recording){
      o.samples=o.samples.concat([r]).slice(-240);pdLastPerformance=o.samples.slice();
    }
    if(record)o.count++;
  }catch(_){if(pdAlive(o)){o.failures=(o.failures||0)+1;o.error=pdWords('A reading could not be obtained from Android.','Android se reading nahi mili.');}}
  finally{o.busy=false;pdRedraw(o);}
}
async function pdTick(o) {
  if(!o.recording||!pdVisible(o)){pdStop(o);return;}
  await pdTake(o,true);
  if(!o.recording||!pdVisible(o)||o.count>=240||o.failures>=3){pdStop(o);return;}
  o.timer=setTimeout(()=>pdTick(o),o.kind==='battery'?5000:2000);
}
function pdToggleRecording() {
  const o=sheet&&sheet.premiumDevice;
  if(!o||!['battery','performance'].includes(o.kind)||!pdAlive(o))return;
  if(o.recording){pdStop(o);return;}
  if(o.busy||o.loading||!pdVisible(o))return;
  pdStopPrior();
  if(o.kind==='performance'){o.samples=[];pdLastPerformance=[];}
  o.count=0;o.failures=0;o.recording=true;o.confirmClear=false;pdActive=o;pdTick(o);
}
function pdShow(kind) {
  if(!pdAllowed(pdFeature[kind]))return pdOff();
  pdStopPrior();
  if(typeof stopHardwareTone==='function')stopHardwareTone();
  const o=pdMakeState(kind);
  openSheet(()=>kind==='battery'?pdWords('Battery Timeline','Battery Timeline'):kind==='performance'?pdWords('Performance Recorder','Performance Recorder'):pdWords('Smart Alerts','Smart Alerts'),
    ()=>!pdAllowed(pdFeature[kind])?note('alert','',pdWords('Disabled by owner','Owner ne band kiya hai')):kind==='battery'?pdBatteryBody(o):kind==='performance'?pdPerformanceBody(o):pdAlertsBody(o),{premiumDevice:o});
  if(kind==='battery'){
    o.loading=true;pdRedraw(o);
    call('premiumDeviceBatteryHistory').then(r=>{if(pdAlive(o))o.history=pdHistoryValid(r);},()=>{if(pdAlive(o))o.error=pdWords('Saved readings unavailable.','Saved readings dastiyab nahi.');})
      .then(()=>{o.loading=false;pdRedraw(o);if(pdVisible(o))pdTake(o);});
  }else pdTake(o);
}
function batteryTimelineOpen(){return pdShow('battery');}
function performanceRecorderOpen(){return pdShow('performance');}

const PD_ALERT_DEFAULT={disk:10,temp:45,days:30},PD_ALERT_LEVELS={disk:[5,10,15,20],temp:[40,45,50],days:[7,14,30,60]};
function pdPrefs(){
  let saved={};try{saved=JSON.parse(S.env&&S.env.set&&S.env.set.premiumAlertConfig||'{}')||{}}catch(_){}
  const r={...PD_ALERT_DEFAULT};for(const k of Object.keys(r))if(PD_ALERT_LEVELS[k].includes(saved[k]))r[k]=saved[k];
  return r;
}
function pdAlertResults(r,prefs,now=Date.now()){
  const p=r&&r.performance||{},b=r&&r.battery||{},results=[];
  const free=pdNum(p.diskSize)&&p.diskSize>0&&pdBetween(p.diskFree,0,p.diskSize)?100*p.diskFree/p.diskSize:null;
  const temp=pdTemp(b);
  const within=pdWords('Within configured threshold','Configured threshold ke andar');
  results.push({ic:'disk',name:pdWords('Internal storage','Internal storage'),level:!pdNum(free)?'unknown':free<=prefs.disk?'warn':'ok',
    detail:pdNum(free)?free.toFixed(1)+'% '+pdWords('available','khaali')+' · '+bytes(p.diskFree)+' ('+pdWords('alert at ≤','alert at ≤')+' '+prefs.disk+'%)':pdNA()});
  results.push({ic:'heat',name:pdWords('Battery temperature','Battery temperature'),level:!pdNum(temp)?'unknown':temp>=prefs.temp?'warn':'ok',
    detail:pdNum(temp)?temp.toFixed(1)+' °C ('+pdWords('alert at ≥','alert at ≥')+' '+prefs.temp+' °C)':pdNA()});
  // Do not touch backup history in preview; in production use only records already
  // loaded by the ordinary app, no file access or claim that the backup was verified.
  let backup={ic:'backup',name:pdWords('Local backup age','Local backup age'),level:'unknown',detail:pdNA()};
  if(S.env&&S.env.previewOnly)backup.detail=pdWords('Backup history unavailable in side-by-side preview','Side-by-side preview mein backup history dastiyab nahi');
  else if(S.env&&S.env.storage&&Array.isArray(S.history)){
    const times=S.history.filter(x=>x&&x.mine===true&&['backup','auto'].includes(x.kind)&&Array.isArray(x.parts)&&x.parts.length&&!(Array.isArray(x.failed)&&x.failed.length)&&pdNum(x.time)&&x.time>0&&x.time<=now).map(x=>x.time);
    if(!times.length){backup.level='warn';backup.detail=pdWords('No recent known-owner backup record available. Other backups may exist.','Known-owner backup record dastiyab nahi. Doosray backups ho sakte hain.');}
    else{const age=Math.floor((now-times.reduce((a,b)=>Math.max(a,b),0))/86400000);backup.level=age>=prefs.days?'warn':'ok';backup.detail=age+' '+pdWords('days since latest recorded own backup (not verified)','din latest recorded own backup se (verify nahi hua)')+' · '+prefs.days+' '+pdWords('day threshold','din threshold');}
  }
  results.push(backup);
  return results.map(x=>({...x,status:x.level==='warn'?pdWords('Threshold alert','Threshold alert'):x.level==='ok'?within:pdNA()}));
}
function pdAlertsBody(o){
  const prefs=pdPrefs(),results=pdAlertResults(o.latest,prefs);
  const config=(key,labels,suffix)=>'<h3 style="margin:14px 0 6px">'+pdWords(...labels)+'</h3><div class="chips">'+PD_ALERT_LEVELS[key].map(n=>`<button class="chip" data-do="premiumDeviceThreshold" data-arg="${key}:${n}" aria-pressed="${prefs[key]===n}">${n}${suffix}</button>`).join('')+'</div>';
  return note('alert',pdWords('In-app threshold reminders','In-app threshold reminders'),
    pdWords('Checks current readings and known local backup records, not background notifications or a full safety assessment. Thresholds are your private preferences. Unknown readings never count as safe.',
      'Maujooda readings aur known local backups check hotay hain, background notifications ya full safety assessment nahi. Thresholds private preference hain. Unknown readings ko safe nahi kehte.'))+pdErrors(o)+
    results.map(x=>note(x.level==='warn'?'alert':x.ic,x.name+' · '+x.status,h(x.detail),'',x.level==='warn')).join('')+
    config('disk',['Low available storage','Kam khaali storage'],'%')+
    config('temp',['High battery temperature','High battery temperature'],' °C')+
    config('days',['Reminder after a recorded backup','Recorded backup ke baad reminder'], ' d')+
    '<div class="btns">'+btn(pdWords('Refresh readings','Readings dobara check'),'premiumDeviceRefresh',{icon:'update',cls:'main',off:o.busy})+'</div>';
}
function smartAlertsOpen(){return pdShow('alerts');}
function premiumDeviceAlertCard(){
  if(!pdAllowed('smartAlerts')||!S.env)return '';
  const e=S.env,r={performance:{diskSize:e.diskSize,diskFree:e.diskFree},battery:{tempDeciC:e.heat===-1?null:e.heat}};
  const alerts=pdAlertResults(r,pdPrefs()).filter(x=>x.level==='warn');
  if(!alerts.length)return '';
  return note('alert',pdWords('Smart Alerts','Smart Alerts'),alerts.map(x=>h(x.name)).join(' · '),
    btn(pdWords('Review reminders','Reminders dekhein'),'smartAlertsOpen',{icon:'alert',cls:'slim'}),true);
}

function audioLabOpen(){
  if(!pdAllowed('audioLab'))return pdOff();
  pdStopPrior();if(typeof stopHardwareTone==='function')stopHardwareTone();
  const o={kind:'audio',which:'dac',busy:true,result:null,error:'',tone:''};
  openSheet(()=>pdWords('Audio Lab','Audio Lab'),()=>{
    if(!pdAllowed('audioLab'))return note('alert','',pdWords('Disabled by owner','Owner ne band kiya hai'));
    const r=o.result||{};
    return note('waves',pdWords('LG Hi-Fi Quad DAC state: unavailable via public Android API','LG Hi-Fi Quad DAC state: public Android API se dastiyab nahi'),
      pdWords('Connected wired headphones and reported system output properties are not evidence that the Quad DAC is active. Check the LG Hi-Fi Quad DAC system setting on supported ROMs. No audio setting is changed.',
        'Wired headphones aur system output properties se Quad DAC active hona confirm nahi. Supported ROM par LG Hi-Fi Quad DAC setting check karein. Koi audio setting change nahi hoti.'))+
      pdErrors(o)+pdSection(pdWords('Reported system output defaults','System output defaults'),
        pdRow('waves',pdWords('Sample rate (system property)','Sample rate (system property)'),pdVal(pdBetween(r.outputSampleRateHz,4000,768000)?r.outputSampleRateHz:null,v=>v+' Hz'))+
        pdRow('waves',pdWords('Frames per output buffer','Frames per output buffer'),pdVal(pdBetween(r.outputFramesPerBuffer,1,65536)?r.outputFramesPerBuffer:null,String)))+
      hardwareDacBody(o.result,o.tone)+'<div class="btns">'+btn(pdWords('Refresh output inventory','Output inventory dobara check'),'audioLabOpen',{icon:'update',off:o.busy})+'</div>';
  },{premiumDevice:o,hardwareState:o,hardwareLab:'dac'});
  call('premiumDeviceAudio').then(r=>{o.result=r;},()=>{o.error=pdWords('Audio inventory unavailable.','Audio inventory dastiyab nahi.');}).then(()=>{o.busy=false;pdRedraw(o);});
}
function premiumDeviceRows(){
  return [
    ['batteryTimeline','battery',pdWords('Battery Timeline','Battery Timeline'),pdWords('Sample charging current and heat','Charging current aur heat sample'),'batteryTimelineOpen'],
    ['performanceRecorder','cockpit',pdWords('Performance Recorder','Performance Recorder'),pdWords('Manual CPU, RAM and thermal sessions','Manual CPU, RAM aur thermal sessions'),'performanceRecorderOpen'],
    ['audioLab','waves',pdWords('Audio Lab','Audio Lab'),pdWords('Output fields and stereo channel tests','Output fields aur stereo channel tests'),'audioLabOpen'],
    ['smartAlerts','alert',pdWords('Smart Alerts','Smart Alerts'),pdWords('Storage, heat and backup age reminders','Storage, heat aur backup age reminders'),'smartAlertsOpen']
  ].filter(x=>pdAllowed(x[0])).map(x=>row(x[1],x[2],x[3],x[4])).join('');
}
Object.assign(DO,{
  batteryTimelineOpen,performanceRecorderOpen,audioLabOpen,smartAlertsOpen,
  premiumDeviceRecord:pdToggleRecording,
  premiumDeviceRefresh(){const o=sheet&&sheet.premiumDevice;if(o&&['battery','performance','alerts'].includes(o.kind)&&!o.recording&&!o.loading&&pdVisible(o))return pdTake(o);},
  premiumDeviceAskClear(){const o=sheet&&sheet.premiumDevice;if(o&&o.kind==='battery'&&pdAlive(o)&&!o.recording&&!o.busy){o.confirmClear=true;pdRedraw(o);}},
  premiumDeviceClearCancel(){const o=sheet&&sheet.premiumDevice;if(o&&o.kind==='battery'&&pdAlive(o)){o.confirmClear=false;pdRedraw(o);}},
  async premiumDeviceBatteryClear(){
    const o=sheet&&sheet.premiumDevice;if(!o||o.kind!=='battery'||!pdAlive(o)||o.recording||o.busy||!o.confirmClear)return;
    o.busy=true;pdRedraw(o);
    try{await call('premiumDeviceBatteryClear');o.history=[];o.confirmClear=false;}catch(_){o.error=pdWords('Could not clear saved timeline.','Saved timeline clear nahi hui.');}
    finally{o.busy=false;pdRedraw(o);}
  },
  premiumDeviceCopyPerformance(){
    const o=sheet&&sheet.premiumDevice;if(!o||o.kind!=='performance'||!pdAlive(o)||!o.samples.length)return;
    const pts=pdPerformancePoints(o.samples),fmt=v=>pdNum(v)?v.toFixed(2):'NA';
    Native.copy('V60 Toolkit foreground performance session — actual accessible samples only\nTime,whole_device_cpu_percent,app_cpu_one_core_percent,RAM_used_MiB,thermal_status_code,battery_temp_C\n'+
      pts.map(p=>[pdNum(p.wallTime)&&p.wallTime>0?new Date(p.wallTime).toISOString():'NA',fmt(p.device),fmt(p.app),fmt(p.ramUsed),fmt(p.thermal),fmt(p.temp)].join(',')).join('\n'));
    toast(pdWords('Copied session readings','Session readings copy ho gayi'));
  },
  premiumDeviceThreshold(arg){
    const o=sheet&&sheet.premiumDevice;
    if(!o||o.kind!=='alerts'||!pdAlive(o)||typeof arg!=='string'||!S.env||!S.env.set)return;
    const [k,v]=arg.split(':'),n=Number(v);
    if(!Object.prototype.hasOwnProperty.call(PD_ALERT_LEVELS,k)||!PD_ALERT_LEVELS[k].includes(n))return;
    const r=pdPrefs();r[k]=n;set('premiumAlertConfig',JSON.stringify(r));draw();
  }
});
// No recording beyond the manual foreground sheet, including back, close or app hidden.
document.addEventListener('visibilitychange',()=>{if(document.hidden&&pdActive)pdStop(pdActive);});
new MutationObserver(()=>{if(pdActive&&!pdVisible(pdActive))pdStop(pdActive,false);}).observe($('sheet'),{attributes:true,attributeFilter:['hidden'],childList:true});

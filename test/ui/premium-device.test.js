const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const ui=path.resolve(__dirname,'../../assets/ui');
let timerId=0;
const timers=new Map(), events={};
const ctx={console, MutationObserver:class{observe(){}}, document:{hidden:false,visibilityState:'visible',documentElement:{dataset:{}},
  addEventListener(k,f){(events[k]||(events[k]=[])).push(f)},getElementById(){return null;}},
  addEventListener(){},setTimeout(f){const id=++timerId;timers.set(id,f);return id},clearTimeout(id){timers.delete(id)},requestAnimationFrame(){}};
ctx.window=ctx;
vm.createContext(ctx);
const scripts=[...fs.readFileSync(path.join(ui,'index.html'),'utf8').matchAll(/<script src="([^"]+\.js)"/g)].map(a=>a[1]);
for(const script of scripts)if(script!=='start.js')vm.runInContext(fs.readFileSync(path.join(ui,script),'utf8'),ctx,{filename:script});
if(!scripts.includes('premium-device.js'))vm.runInContext(fs.readFileSync(path.join(ui,'premium-device.js'),'utf8'),ctx,{filename:'premium-device.js'});
const run=s=>vm.runInContext(s,ctx);
run(`
globalThis.current=null;globalThis.calls=[];globalThis.copied='';globalThis.saved=[];globalThis.counter=0;
globalThis.Native={copy(s){copied=s},call(id,m,args){const a=JSON.parse(args);calls.push([m,a]);
 let r=null;
 if(m==='premiumDeviceBatteryHistory')r=saved;
 else if(m==='premiumDeviceBatteryClear'){saved=[];r=[];}
 else if(m==='premiumDeviceSample'){
   const n=++counter, wallTime=1700000000000+n*5000, elapsedMs=n*5000;
   r={wallTime,elapsedMs,battery:{percent:60,status:2,plugged:2,tempDeciC:460,currentUa:1250000,currentAvgUa:1000000,voltageMv:4000},
     performance:{ramSize:8000000000,ramFree:3000000000,diskSize:100000000000,diskFree:4000000000,thermalStatus:2,cpuCores:8,cpuTotalTicks:1000+n*100,cpuIdleTicks:600+n*40,appCpuMs:200+n*100}};
   if(a.recordBattery===true){saved=saved.concat([{wallTime,elapsedMs,battery:r.battery}]);r.batteryRecorded=true;}
 }else if(m==='premiumDeviceAudio')r={audioAvailable:true,audioOutputs:[{type:'wiredHeadphones',wired:true,label:'Test headset'}],volume:2,maxVolume:15,outputSampleRateHz:48000,outputFramesPerBuffer:192};
 else if(m==='set'){S.env.set[a.key]=a.value;r=null;}
 else throw new Error('Unexpected native method: '+m);
 queueMicrotask(()=>V60.reply(id,{ok:r}));
}};
openSheet=(title,body,o)=>{sheet={title,body,...o};drawSheet()};
drawSheet=()=>{if(sheet)current={title:sheet.title(),html:sheet.body()}};
closeSheet=()=>{sheet=null;current=null};draw=()=>drawSheet();toast=()=>{};
S.lang='en';S.env={previewOnly:false,storage:true,heat:460,diskSize:100000000000,diskFree:4000000000,set:{}};
S.history=[{mine:true,kind:'backup',time:Date.now()-40*86400000,parts:[{name:'boot_a'}]}];S.cloud=merge(null);
`);
ctx.queueMicrotask=queueMicrotask;
ctx.AudioContext=class{
 constructor(){this.state='running';this.currentTime=0;this.destination={}}
 createOscillator(){return{frequency:{},connect(){},start(){},stop(){}}}
 createGain(){return{gain:{setValueAtTime(){},linearRampToValueAtTime(){}},connect(){}}}
 createStereoPanner(){return{pan:{},connect(){}}}
 close(){return Promise.resolve()}
};
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const tick=async()=>{const next=timers.entries().next().value;assert(next);timers.delete(next[0]);next[1]();await flush();};
(async()=>{
 run('DO.batteryTimelineOpen()');await flush();
 assert.match(ctx.current.html,/1250 mA/);assert.match(ctx.current.html,/5\.00 W/);assert.match(ctx.current.html,/46\.0 °C/);
 assert.equal(ctx.calls[0][0],'premiumDeviceBatteryHistory');assert.equal(ctx.calls[1][1].recordBattery,false);
 run('DO.premiumDeviceRecord()');await flush();assert.equal(ctx.calls.at(-1)[1].recordBattery,true);
 await tick();assert.match(ctx.current.html,/2\/240/);assert.match(ctx.current.html,/<polyline/);
 run('DO.premiumDeviceRecord()');assert.equal(run('sheet.premiumDevice.recording'),false);assert.equal(timers.size,0);
 run('DO.batteryTimelineOpen()');await flush();assert.match(ctx.current.html,/2\/240/);
 const before=ctx.calls.length;await run('DO.premiumDeviceBatteryClear()');assert.equal(ctx.calls.length,before);
 run('DO.premiumDeviceAskClear()');assert.match(ctx.current.html,/Clear local timeline/);
 await run('DO.premiumDeviceBatteryClear()');assert.match(ctx.current.html,/0\/240/);assert.equal(ctx.calls.at(-1)[0],'premiumDeviceBatteryClear');
 assert.equal(run('pdBatteryObservedRate([{elapsedMs:0,wallTime:1,battery:{percent:50,plugged:1}},{elapsedMs:10000,wallTime:10001,battery:{percent:51,plugged:1}}])'),null);
 assert.equal(run('pdBatteryObservedRate(Array.from({length:25},(_,i)=>({elapsedMs:5000*i,wallTime:1+5000*i,battery:{percent:i===24?51:50,plugged:1}})))'),30);
 assert.match(run("pdChart('Test',[{},{}],()=>null,String)"),/Not available/);

 run('DO.performanceRecorderOpen()');await flush();
 run('DO.premiumDeviceRecord()');await flush();await tick();
 assert.match(ctx.current.html,/60\.0%/);assert.match(ctx.current.html,/2\.0%/);
 assert.match(ctx.current.html,/2\/240/);
 assert.equal(ctx.calls.at(-1)[1].recordBattery,false);
 run('DO.premiumDeviceCopyPerformance()');assert.match(ctx.copied,/whole_device_cpu_percent/);
 assert.match(ctx.copied,/60\.00,2\.00/);
 // Missing/invalid counters never become a zero usage result.
 assert.equal(run('pdCpuDelta({performance:{}},{performance:{}}).device'),null);
 assert.equal(run('pdCpuDelta({performance:{cpuTotalTicks:100,cpuIdleTicks:50}},{performance:{cpuTotalTicks:90,cpuIdleTicks:51}}).device'),null);
 ctx.document.hidden=true;for(const f of events.visibilitychange||[])f();
 assert.equal(run('sheet.premiumDevice.recording'),false);assert.equal(timers.size,0);ctx.document.hidden=false;

 run('DO.audioLabOpen()');await flush();
 assert.match(ctx.current.html,/Quad DAC state: unavailable/);assert.match(ctx.current.html,/48000 Hz/);assert.match(ctx.current.html,/192/);
 assert.match(ctx.current.html,/Wired headphones detected/);assert.match(ctx.current.html,/Start with a low volume/);
 await run('playHardwareTone("left")');assert.match(ctx.current.html,/Played left channel/);
 await run('playHardwareTone("right")');assert.match(ctx.current.html,/Played right channel/);run('DO.hardwareToneStop()');

 run('DO.smartAlertsOpen()');await flush();assert.match(ctx.current.html,/4\.0% available/);assert.match(ctx.current.html,/46\.0 °C/);assert.match(ctx.current.html,/40 days since latest recorded own backup/);
 assert.match(run('premiumDeviceAlertCard()'),/Smart Alerts/);
 run("DO.premiumDeviceThreshold('disk:5')");assert.equal(run('pdPrefs().disk'),5);assert.match(ctx.current.html,/alert at ≤ 5%/);
 run("DO.premiumDeviceThreshold('disk:99')");assert.equal(run('pdPrefs().disk'),5);
 // Preview: backup history must be short-circuited before field access.
 run("S.env.previewOnly=true;const oldHistory=S.history;Object.defineProperty(S,'history',{get(){throw Error('Preview accessed backup history')},configurable:true})");
 assert.match(run("pdAlertResults(null,pdPrefs()).find(x=>x.ic==='backup').detail"),/unavailable in side-by-side preview/);
 assert.equal(run("pdAlertResults(null,pdPrefs()).find(x=>x.ic==='disk').level"),'unknown');
 run("Object.defineProperty(S,'history',{value:oldHistory,writable:true,configurable:true})");
 run("S.lang='ur';DO.smartAlertsOpen()");await flush();assert.match(ctx.current.html,/Unknown readings ko safe nahi kehte/);
 // Owner controls hide rows and prevent direct opens.
 run("for(const k of ['batteryTimeline','performanceRecorder','audioLab','smartAlerts'])D().switches[k]=false");
 assert.equal(run('premiumDeviceRows()'),'');assert.equal(run('premiumDeviceAlertCard()'),'');
 const previous=ctx.current;run('DO.batteryTimelineOpen();DO.performanceRecorderOpen();DO.audioLabOpen();DO.smartAlertsOpen()');
 assert.equal(ctx.current,previous);
 assert(ctx.calls.every(c=>['premiumDeviceSample','premiumDeviceBatteryHistory','premiumDeviceBatteryClear','premiumDeviceAudio','set'].includes(c[0])));
 console.log('Premium battery timeline/history/capability fields, actual CPU deltas, chart and foreground stop, audio inventory/stereo test, threshold alerts/preview isolation, Roman Urdu and owner controls: PASS');
})().catch(e=>{console.error(e);process.exit(1)});

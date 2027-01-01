// Read-only Device Lab route and report tests; no Android permissions or network traffic.
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const wait = () => new Promise(r => setTimeout(r, 10));
const ctx = {
  S:{lang:'en', env:{version:'5.7'}, did:[{ok:false,code:'E_OTHER',detail:'IMEI 123456789012345',log:'super_secret'}, {ok:false,code:'user@example.com'}]},
  DO:{}, document:{visibilityState:'visible'}, setTimeout, clearTimeout,
  icon:(x)=>'<i>'+x+'</i>', t:(x)=>x, bytes:n=>n+' bytes',
  h:x=>String(x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'),
  act:(i,t,s,a)=>a+' '+t, btn:(l,d)=>l+' '+d, note:(i,t,b)=>t+' '+b,
  openSheet:(title,body,o)=>ctx.sheet={title,body,...o}, drawSheet:()=>{}, sheet:null,
  errText:()=> 'error', Native:{copy:s=>ctx.copied=s}, toast:()=>{},
  call:(m)=>Promise.resolve(m==='deviceLabProbe'?{httpStatus:200,responseMs:95,sampleBytes:10000}:{sample:100000,battery:{percent:70,currentUa:-300000,health:2},performance:{ramFree:3000000,thermalStatus:2},network:{connected:true,transport:'Cellular',cellBars:3},model:'LM-V600TM',device:'timelm',android:'14',patch:'2025-01-01',build:'SECRET',kernel:'4.19.38-PRIVATE',v60:true})
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.resolve(__dirname, '../../assets/ui/device-lab.js'),'utf8'),ctx);
(async()=>{
  ctx.DO.deviceLabOpen();
  await wait();
  assert(ctx.sheet.body().includes('70%'));
  assert(ctx.sheet.body().includes('-300 mA'));
  assert(ctx.sheet.body().includes('Not available'));
  ctx.DO.deviceLabTab('network');
  assert(ctx.sheet.body().includes('Cellular'));
  assert(ctx.sheet.body().includes('3 / 4'));
  await ctx.sheet.deviceLab.runProbe();
  assert(ctx.sheet.body().includes('95 ms'));
  ctx.DO.deviceLabTab('variant');
  assert(ctx.sheet.body().includes('Compatibility not verified'));
  assert(ctx.sheet.body().includes('LM-V600TM'));
  ctx.DO.deviceLabTab('gaming');
  assert(ctx.sheet.body().includes('No overlay'));
  ctx.DO.deviceLabLive();
  await wait();
  ctx.DO.deviceLabLive();
  assert(!ctx.sheet.deviceLab.live);
  ctx.DO.deviceLabTab('support');
  ctx.DO.deviceLabCopy();
  assert(ctx.copied.includes('E_OTHER'));
  assert(ctx.copied.includes('LM-V600TM'));
  assert(ctx.copied.includes('Toolkit version: 5.7'));
  for (const hidden of ['super_secret','123456789012345','SECRET','PRIVATE','user@example.com']) assert(!ctx.copied.includes(hidden),hidden);
  ctx.S.lang='ur'; assert(ctx.sheet.body().includes('Report copy karein'));
  console.log('Device Lab UI routes, missing values, network probe, live controls, and redaction: PASS');
})().catch(e=>{console.error(e);process.exit(1)});

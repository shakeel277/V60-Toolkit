// Premium UI routes: local samples, explicit SAF and Android confirmation, privacy counts and storage review.
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const wait = () => new Promise(r => setTimeout(r, 15));
const calls = [], starts = [], picks = [], disabled = new Set();
const perm = (name,category,granted,special=false) => ({name,category,granted,special});
const app = (pkg,label,system,split,permissions) => ({pkg,label,system,split,size:12345,version:'1.0',updated:123,enabled:true,canExport:true,canUninstall:!system,permissions,permissionCount:permissions.length});
const camera = app('example.camera','Sample Camera',false,false,[perm('android.permission.CAMERA','camera',true),perm('android.permission.RECORD_AUDIO','microphone',false)]);
const maps = app('example.maps','Sample Maps',false,true,[perm('android.permission.ACCESS_FINE_LOCATION','location',true),perm('android.permission.ACCESS_BACKGROUND_LOCATION','location',null)]);
const system = app('android','Sample System',true,false,[perm('android.permission.MANAGE_EXTERNAL_STORAGE','storage',true,true)]);
let result = {sample:false,apps:[camera,maps,system],shown:3,totalVisible:3,partial:false}, testQuery = '';
const storage = {sample:false,scope:'downloads',accessible:true,scanned:4,bytes:800,hashBytes:300,partial:false,hashPartial:true,largeCount:1,large:[{path:'<big>.zip',size:200,time:0}],duplicateCount:1,duplicates:[{size:100,count:2,paths:['one','two']}],candidateCount:1,candidates:[{size:300,count:2,paths:['x','y']}],oldCount:1,oldBackups:[{path:'backup-old',kind:'folder',time:1}]};
const icons = new Set(), ctx = {
  S:{lang:'en',env:{previewOnly:false,storage:true}}, DO:{}, JOB:{}, JOB_END:{}, TEXT:{en:{},ur:{}}, W:null,
  document:{getElementById:id=>id==='premium-app-search'?{value:testQuery}:null},
  featureEnabled:k=>!disabled.has(k),featureOff:()=>ctx.featureOffCalled=true,
  t:x=>x, when:x=>String(x),bytes:x=>x+' bytes',
  h:x=>String(x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'),
  openSheet:(title,body,o)=>ctx.sheet={title,body,...o},drawSheet:()=>{},sheet:null,
  act:(i,t,s,m)=>m+' '+t,icon:i=>{icons.add(i);return '<i>'+i+'</i>';},
  note:(i,t,b,x)=>{icons.add(i);return t+' '+b+' '+(x||'');},
  btn:(l,d,o={})=>{if(o.icon)icons.add(o.icon);return l+' ['+d+' '+(o.arg||'')+(o.off?' disabled':'')+']';},
  call:async(m,a)=>{calls.push([m,a]);if(m==='premiumAppsInventory')return result;if(m==='premiumAppsStorage')return {...storage,scope:a.scope,sample:ctx.S.env.previewOnly};if(m==='premiumAppsUninstall') return null;throw new Error('unexpected native call '+m);},
  ask3:async(...a)=>{picks.push(a);return {token:'new-saf-token'};},
  need:(p,next)=>next(), start:(...a)=>starts.push(a)
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../../assets/ui/premium-apps.js'),'utf8'),ctx);
(async()=>{
  ctx.DO.appManagerOpen(); await wait();
  assert.equal(calls[0][0],'premiumAppsInventory'); assert(ctx.sheet.body().includes('Sample Camera'));
  assert(ctx.sheet.body().includes('APK code only'));
  testQuery='Maps'; ctx.DO.premiumAppSearch(); assert(ctx.sheet.body().includes('Sample Maps')); assert(!ctx.sheet.body().includes('Sample Camera'));
  testQuery=''; ctx.DO.premiumAppSearch(); ctx.DO.premiumAppDetail('example.maps');
  assert(ctx.sheet.body().includes('Split APK export')); assert(ctx.sheet.body().includes('Requested; grant status unavailable'));
  ctx.DO.premiumAppAsk('export'); assert(ctx.sheet.body().includes('Choose an export location?')); assert.equal(picks.length,0);
  ctx.DO.premiumAppCancel(); assert.equal(picks.length,0); ctx.DO.premiumAppAsk('export'); ctx.DO.premiumAppConfirm(); await wait();
  assert.equal(picks.length,1); assert.equal(picks[0][0],'create'); assert(picks[0][1].endsWith('-apks.zip'));
  assert.equal(starts[0][0],'premiumAppsExport'); assert.equal(starts[0][1].token,'new-saf-token'); assert.equal(starts[0][1].split,true);
  ctx.DO.premiumAppBack(); ctx.DO.premiumAppDetail('android'); ctx.DO.premiumAppAsk('uninstall'); assert(!ctx.sheet.premiumApps.confirm);
  ctx.DO.premiumAppBack(); ctx.DO.premiumAppDetail('example.camera'); ctx.DO.premiumAppAsk('uninstall');
  assert(ctx.sheet.body().includes('Android uninstall confirmation')); assert(!calls.some(x=>x[0]==='premiumAppsUninstall'));
  ctx.DO.premiumAppConfirm(); await wait(); assert.equal(calls.filter(x=>x[0]==='premiumAppsUninstall').length,1);
  assert(ctx.sheet.body().includes('No removal is assumed'));
  ctx.DO.privacyDashboardOpen(); await wait(); assert(ctx.sheet.body().includes('Sensitive permission categories'));
  assert(ctx.sheet.body().includes('Unknown/special: 1')); ctx.DO.premiumAppFilter('camera'); assert(ctx.sheet.body().includes('Sample Camera')); assert(!ctx.sheet.body().includes('Sample Maps'));
  ctx.DO.premiumAppDetail('example.camera'); assert(!ctx.sheet.body().includes('Uninstall…')); assert(ctx.sheet.body().includes('Requested, not granted'));
  const before = calls.length; ctx.DO.storageAnalyzerOpen(); assert.equal(calls.length,before);
  ctx.DO.premiumStorageScan('backups'); await wait();
  assert.equal(calls[calls.length-1][0],'premiumAppsStorage'); assert.equal(calls[calls.length-1][1].scope,'backups');
  assert(ctx.sheet.body().includes('Confirmed identical content (SHA-256)')); assert(ctx.sheet.body().includes('Same-size candidates — unverified'));
  assert(ctx.sheet.body().includes('Backup items older than 30 days')); assert(ctx.sheet.body().includes('&lt;big&gt;.zip'));
  assert(!ctx.sheet.body().includes('deleteFile'));
  ctx.S.env.previewOnly = true; result = {...result,sample:true}; ctx.DO.appManagerOpen(); await wait(); assert(ctx.sheet.body().includes('Preview — sample data'));
  ctx.DO.premiumAppDetail('example.camera'); const p0=picks.length, c0=calls.filter(x=>x[0]==='premiumAppsUninstall').length;
  ctx.DO.premiumAppAsk('export'); ctx.DO.premiumAppConfirm(); ctx.DO.premiumAppAsk('uninstall'); ctx.DO.premiumAppConfirm(); await wait();
  assert.equal(picks.length,p0); assert.equal(calls.filter(x=>x[0]==='premiumAppsUninstall').length,c0);
  ctx.DO.storageAnalyzerOpen(); ctx.DO.premiumStorageScan('downloads'); await wait(); assert(ctx.sheet.body().includes('Preview — sample data'));
  ctx.S.lang='ur'; assert(ctx.sheet.body().includes('Downloads scan'));
  ctx.sheet=null; disabled.add('appManager');ctx.DO.appManagerOpen();assert(ctx.featureOffCalled);assert.equal(ctx.sheet,null);
  const iconCtx={}; vm.createContext(iconCtx);vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../../assets/ui/icons.js'),'utf8'),iconCtx);
  for (const ic of icons) vm.runInContext('icon('+JSON.stringify(ic)+')',iconCtx);
  console.log('Premium apps UI: SAF confirmation, protected uninstall, privacy, storage, Preview, Urdu, icons PASS');
})().catch(e=>{console.error(e);process.exitCode=1});

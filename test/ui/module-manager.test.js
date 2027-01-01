'use strict';
// Offline bridge simulation; no network or real root operations.
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const script=fs.readFileSync(require('path').join(__dirname,'../../assets/ui/module-manager.js'),'utf8');
const hash='a'.repeat(64),repo='aqbaloch6205/QcloudDualSim_Volte_Petch';
function fixture(preview){
 const calls=[],jobs=[],elements={mmQuery:{value:'LG V60 Magisk'},mmAssetHash:{value:hash},mmTrustedHash:{value:hash},mmConfirmId:{value:'demo.mod'}};
 const item={id:'z',name:'module.zip',expected:hash,hash,status:'verified',bytes:100,total:100};
 const p={id:'demo.mod',name:'Demo',version:'2',versionCode:2};
 const h=x=>String(x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
 const c={S:{lang:'en',env:{previewOnly:preview}},DO:{},JOB:{},JOB_END:{},TEXT:{en:{},ur:{}},W:null,sheet:null,
 document:{getElementById:id=>elements[id]},featureEnabled:()=>true,featureOff:()=>{},h,bytes:String,
 btn:(l,a,o={})=>'<button data-do="'+a+'"'+(o.off?' disabled':'')+'>'+l+'</button>',act:()=>'',row:(ic,title,sub,act)=>'<p>'+title+sub+act+'</p>',rows:x=>x,note:(ic,title,body)=>title+body,
 openSheet:(title,body,attrs)=>{c.sheet={title,body,...attrs};c.output=body();},drawSheet:()=>{c.output=c.sheet.body();},
 errText:e=>e.code,canRead:()=>true,need:(p,go)=>go(),pick:async()=>({token:'picked'}),
 start:(...args)=>jobs.push(args),
 call:async(m,a)=>{calls.push([m,a]);if(m==='moduleManagerSearch')return {items:[{repo,description:'A module',stars:1}],total:1,page:1,more:false};if(m==='moduleManagerReleases')return {items:[{tag:'main',title:'Release',published:'',assets:[{name:'module.zip',url:'https://github.com/'+repo+'/releases/download/main/module.zip',sha256:hash,size:100}]}],page:1,more:false};if(m==='smartDownloadStart'||m==='smartDownloadList')return {items:[item],busy:false};if(m==='moduleManagerInstalled')return [{id:p.id,name:p.name,version:'1',versionCode:1,known:true,sourceKnown:true}];if(m==='moduleManagerInspect')return {prop:p,sha256:hash,entries:3,scripts:true};if(m==='moduleManagerCheckUpdate')return {higher:true,versionCode:2};return {error:'source'};}
 };
 vm.createContext(c);vm.runInContext(script,c);return {c,calls,jobs,elements};
}
const sleep=()=>new Promise(setImmediate);
(async()=>{
 const a=fixture(true);a.c.DO.moduleManagerOpen();
 assert(a.c.output.includes('LG V60 Dual SIM VoLTE Patch'));
 await a.c.DO.mmSearch('1');
 assert.equal(a.calls.at(-1)[0],'moduleManagerSearch');
 a.c.DO.mmRepo(repo);await sleep();assert(a.c.output.includes('module.zip'));
 a.c.DO.mmAsset('0:0');await a.c.DO.mmSaveAsset();
 assert.equal(a.calls.at(-1)[0],'smartDownloadStart');assert(a.c.output.includes('module.zip'));
 await a.c.DO.mmInspectDownload('z');assert(!a.calls.some(x=>x[0]==='moduleManagerInspect'));
 a.c.DO.mmTab('installed');await a.c.DO.mmInstalled();assert(a.c.output.includes('fictional'));assert(!a.calls.some(x=>x[0]==='moduleManagerInstalled'));
 a.c.DO.mmInstall();assert.equal(a.jobs.length,0);
 const b=fixture(false);b.c.DO.moduleManagerOpen('installed');await b.c.DO.mmInstalled();
 assert(b.c.output.includes('demo.mod'));await b.c.DO.mmCheckUpdate('demo.mod');assert(b.c.output.includes('ZIP ID not yet verified'));
 b.c.DO.mmTab('downloads');await sleep();await b.c.DO.mmInspectDownload('z');assert(b.c.output.includes('Exact module ID match'));
 b.elements.mmConfirmId.value='wrong';b.c.DO.mmInstall();assert.equal(b.jobs.length,0);
 b.elements.mmConfirmId.value='demo.mod';b.elements.mmTrustedHash.value='b'.repeat(64);b.c.DO.mmInstall();assert.equal(b.jobs.length,0);
 b.elements.mmTrustedHash.value=hash;b.c.DO.mmInstall();assert.equal(b.jobs[0][0],'moduleManagerInstall');assert.equal(b.jobs[0][1].downloadId,'z');assert(b.jobs[0][1].confirmed);
 console.log('Module Manager bridge, preview guards, release/download flow and confirmation tests passed');
})().catch(e=>{console.error(e);process.exitCode=1;});

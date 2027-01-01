'use strict';
const vm=require('vm'),fs=require('fs'),assert=require('assert');
(async()=>{
const calls=[], inputs={vaultPassword:{value:'eightchars'},vaultAgain:{value:'eightchars'},vaultError:{}};
const fake={S:{lang:'en',env:{previewOnly:true,version:'5.7',code:19,set:{}},preview:null},DO:{},sheet:null,W:null,featureEnabled:()=>true,
h:String,bytes:String,when:String,t:String,note:(...a)=>a.join(' '),rows:String,row:(...a)=>a.join(' '),btn:(...a)=>a.join(' '),pwField:(...a)=>a.join(' '),toast:()=>{},draw:()=>{},drawSheet:()=>{},errText:e=>e.code||'error',$:k=>inputs[k],
openSheet(title,body,o){fake.sheet={...o,title,body}},need:(r,f)=>f(),start:(m,a,k)=>{calls.push([m,{...a},k]);fake.W={args:a}},D:()=>({}),newer:()=>fake.offer,updateChoice:()=>null,two:o=>o||'',sameUpdateOffer:(a,b)=>a===b,merge:v=>v,
call:async(m,a)=>{calls.push([m,a]);if(m==='history')return[{name:'Original'}];if(m==='appFiles')return[];if(m==='vaultList')return[];if(m==='updateVerify')return{verified:true,code:20,sha256:'a'.repeat(64),signerSha256:['cert'],packageName:'dev.lgv60.toolkit'};throw Error(m)},
featureOff:()=>{}};
vm.createContext(fake);
for(const f of ['backup-vault.js','update-center.js'])vm.runInContext(fs.readFileSync('assets/ui/'+f,'utf8'),fake);
fake.DO.vaultOpen();assert(fake.sheet.body().includes('PREVIEW'));fake.DO.vaultSelect(0);fake.DO.vaultGo();assert(fake.sheet.body().includes('Sample encrypted archive'));fake.DO.vaultChoose('restore:0');fake.DO.vaultGo();assert.equal(calls.length,0);
fake.S.env.previewOnly=false;fake.DO.vaultOpen();await new Promise(r=>setImmediate(r));fake.DO.vaultSelect(0);fake.DO.vaultGo();assert(calls.some(x=>x[0]==='vaultSeal'&&x[1].password==='eightchars'));assert(!('password'in fake.W.args));assert.equal(inputs.vaultPassword.value,'');
fake.offer={version:'5.8',channel:'stable',code:20,file:'release.apk',sha256:'a'.repeat(64),size:20,text:'New fixes'};
fake.S.env.previewOnly=true;fake.DO.updateCenterOpen();assert(fake.sheet.body().includes('Preview mode'));await fake.DO.updateCenterVerify();assert(!calls.some(x=>x[0]==='updateVerify'));
fake.S.env.previewOnly=false;fake.DO.updateCenterOpen();await fake.DO.updateCenterVerify();assert.equal(calls.at(-1)[0],'updateVerify');assert(fake.sheet.body().includes('exact installed signer'));assert(fake.sheet.body().includes('New fixes'));
console.log('Vault & Update Center: isolated demo, password scrub, selected archive and pinned read-only verification passed');
})().catch(e=>{console.error(e);process.exit(1)});

// node test/ui/rom-lab-unit.js
// Uses the actual ROM Lab code and mocks bridge reads. No device writes are used.
const assert=require('assert'), vm=require('vm'), fs=require('fs'),path=require('path');
const calls=[], picked=[], mock={
  env:{device:'timelm',model:'LM-V600',mode:'none',battery:12,diskFree:8e9,storage:false},
  preflight:{unlocked:false,slot:'_b'},
  usb:{connected:false,cable:'none'},
  parts:{slot:'_b',flash:[{name:'boot_b',size:1024}]},
  history:[{mine:true,kind:'backup',time:1,parts:[{name:'boot_b'}]}],
};
const html=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let body='';
const ctx={S:{lang:'en'},W:null,sheet:null,DO:{},JOB:{},JOB_END:{},
  h:html,t:s=>s,bytes:n=>n+'B',when:n=>'time:'+n,
  sw3:{ok:()=>'<ok>',warn:()=>'<warn>',bad:()=>'<bad>'},
  row:(ic,title,detail,action,o={})=>[ic,title,detail,action,o.end].join('|'),
  rows:s=>s,note:(ic,title,detail)=>title+'|'+detail,btn:(l,a,o={})=>l+'|'+a+'|'+o.arg,
  openSheet:(title,render,o)=>{ctx.sheet={...o};body=render();ctx.sheet.render=render;},
  drawSheet:()=>{if(ctx.sheet)body=ctx.sheet.render();},
  async call(m,a){calls.push([m,a]);if(m==='romInfo')return {images:[{name:'boot',size:2048,group:'start'}]};return mock[m];},
  async pick(){return picked.shift()||null;},oops:e=>{throw e;},
  start:(...args)=>calls.push(args),closeWork:()=>{ctx.W=null;},console};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname,'../../assets/ui/rom-lab.js'),'utf8'),ctx);
const expr=s=>vm.runInContext(s,ctx);
(async()=>{
  assert.equal(expr('rlMatch({devices:"timelm,other"},"timelm")'),'match');
  assert.equal(expr('rlMatch({devices:"timelm"},"kona")'),'unknown');
  assert.equal(expr('rlMatch({devices:"timelm"},"other")'),'mismatch');
  assert.equal(expr('rlMatch({},"timelm")'),'unknown');
  assert.equal(expr('rlCompareLists(null,[])'),null);
  const combined=expr('rlCompareLists([{name:"boot",size:1,group:"start"},{name:"system",size:2,group:"system"}],[{name:"boot",size:1,group:"start"},{name:"vendor",size:4,group:"system"}])');
  assert.deepEqual(JSON.parse(JSON.stringify(combined.map(x=>[x.name,x.state]))),[['boot','same-size'],['system','removed'],['vendor','added']]);
  await ctx.DO.romLabOpen();
  await ctx.DO.romLabRefresh();
  assert(body.includes('12%')&&body.includes('Charge first')&&body.includes('Reported locked'));
  assert(body.includes('No confirmed backup')&&body.includes('Free super-space'));
  assert(!calls.some(x=>['parts','history','usbConnect','askRoot'].includes(x[0])));
  picked.push({name:'romA<em>.zip',token:'a',kind:'rom',pieces:true,devices:'timelm',size:2048});
  await ctx.DO.romLabPick('p');
  assert(body.includes('romA&lt;em&gt;.zip')&&body.includes('Declared device matches; variant and firmware are not verified.'));
  assert(!body.includes('romA<em>.zip'));
  assert(body.includes('Partition capacity is not available'));
  mock.env={...mock.env,mode:'root',storage:true,battery:60};
  await ctx.DO.romLabRefresh();
  assert(body.includes('Image larger than reported partition'));
  assert(body.includes('contents not re-verified'));
  ctx.DO.romLabTarget('usb');await ctx.DO.romLabRefresh();
  assert(body.includes('Not connected')&&body.includes('Host backup history cannot prove'));
  mock.usb={connected:true,info:{model:'LG V60',device:'timelm',state:'edl'}};
  await ctx.DO.romLabRefresh();assert(body.includes('ROM flashing')&&body.includes('read operations'));
  ctx.DO.romLabPane('compare');
  picked.push({name:'A.zip',token:'a',kind:'rom',pieces:true,devices:'timelm',size:2048},
              {name:'B.zip',token:'b',kind:'rom',pieces:true,devices:'timelm',size:2048});
  await ctx.DO.romLabPick('a');await ctx.DO.romLabPick('b');
  assert(body.includes('content unknown'));
  ctx.DO.romLabHash('a');assert.equal(calls.at(-1)[0],'romLabHash');
  ctx.JOB_END.romLabHash({sha256:'ab'.repeat(32),bad:[],zip:true},{rlKey:'a',token:'a'});
  ctx.DO.romLabHash('b');
  ctx.JOB_END.romLabHash({sha256:'cd'.repeat(32),bad:[],zip:true},{rlKey:'b',token:'b'});
  ctx.drawSheet();assert(body.includes('SHA-256 differs'));
  ctx.JOB_END.romLabHash({sha256:'ab'.repeat(32),bad:[],zip:true},{rlKey:'b',token:'b'});
  ctx.drawSheet();assert(body.includes('SHA-256 matches'));
  ctx.JOB_END.romLabHash({sha256:'ab'.repeat(32),bad:['bad'],zip:true},{rlKey:'b',token:'b'});
  ctx.drawSheet();assert(body.includes('ZIP entries failed integrity checks'));
  ctx.S.lang='ur';ctx.drawSheet();assert(body.includes('ROM compare')&&body.includes('content unknown'));
  assert(!calls.some(x=>/^(flash|romFlash|wipeData|eraseParts|reboot|setSlot|usbConnect|askRoot|factoryReset)$/.test(x[0])));
  console.log('ROM Lab checks passed: safety, unknowns, escaping, local/cable target, comparison, digest and bilingual rendering');
})().catch(e=>{console.error(e);process.exit(1);});

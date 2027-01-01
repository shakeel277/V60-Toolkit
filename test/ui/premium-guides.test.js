// node test/ui/premium-guides.test.js
// Uses actual UI functions and a mocked Android bridge/canvas. No real phone I/O.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const ui=path.resolve(__dirname,'../../assets/ui');
const c={console,MutationObserver:class{observe(){}},document:{documentElement:{dataset:{}},addEventListener(){},getElementById(){return null;},createElement(kind){assert.equal(kind,'canvas');const text=[];c.canvasText=text;return{width:0,height:0,getContext(){return{fillRect(){},measureText(t){return{width:t.length*15}},fillText(t){text.push(t)}}},toDataURL(){return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA';}};}},addEventListener(){},setTimeout(){return 0},clearTimeout(){},requestAnimationFrame(){},getComputedStyle(){return{getPropertyValue(){return'#000000';}}}};
c.window=c;vm.createContext(c);
const files=[...fs.readFileSync(path.join(ui,'index.html'),'utf8').matchAll(/<script src="([^"]+\.js)"/g)].map(m=>m[1]).filter(x=>x!=='start.js');if(!files.includes('premium-guides.js'))files.push('premium-guides.js');
for(const f of files)vm.runInContext(fs.readFileSync(path.join(ui,f),'utf8'),c,{filename:f});
const run=s=>vm.runInContext(s,c);
const pure=v=>JSON.parse(JSON.stringify(v));
(async()=>{
  run(`globalThis.rendered='';globalThis.calls=[];globalThis.jumps=[];globalThis.copied='';globalThis.toastMsg='';
    globalThis.sample={model:'LM-V600TM',device:'timelm',android:'14',build:'UP1A.231005.007',patch:'2025-01-01',kernel:'4.19.325-secret@example.com',serial:'SENSITIVE-SERIAL',imei:'123456789012345',network:{ssid:'PRIVATE-WIFI',ip:'192.168.0.1'},battery:{percent:77},performance:{ramSize:8589934592,diskSize:137438953472}};
    globalThis.activity=[{kind:'romFlash',time:1000,ok:true,detail:'PRIVATE-ROM-NAME',log:'PRIVATE-LOG',result:{imei:'123456789012345'}},{kind:'backup',time:900,ok:false,code:'E_CANCELLED',log:'SECRET'},{kind:'some-unknown',time:800,ok:true}];
    globalThis.saveFails=false;globalThis.place={token:'new-1'};globalThis.exportOK=true;
    S.env={model:'LM-V600TM',android:'14',storage:true,set:{}};S.history=[{kind:'backup',mine:true,parts:[]},{kind:'backup',mine:null,parts:[]}];
    globalThis.Native={call(id,m,text){const a=JSON.parse(text);calls.push([m,a]);if(m==='deviceLab')V60.reply(id,{ok:sample});else if(m==='activity')V60.reply(id,{ok:activity});else if(m==='set'){if(saveFails)V60.reply(id,{code:'E_WRITE'});else V60.reply(id,{ok:null});}else if(m==='premiumGuidesExport')V60.reply(id,{ok:{saved:exportOK}});else throw Error('Unexpected native call '+m);},copy(s){copied=s;},site(u){jumps.push(u);},createPng(id,name){calls.push(['createPng',name]);V60.reply(id,{ok:place});}};
    toast=s=>toastMsg=s;openSheet=(title,body,o)=>{sheet={title,body,...o};rendered=body()};drawSheet=()=>{rendered=sheet.body();};`);
  run('DO.rescueCenterOpen()');assert.match(c.rendered,/Read-only recovery checklist/);
  for(const topic of ['boot','network','cable','failed']){
    run(`DO.pgRescuePick('${topic}')`);
    assert.match(c.rendered,/No recovery command has been sent/);
    run("DO.pgRescueToggle('0')");
    assert.match(c.rendered,/1 \/ 4 reviewed/);
    run('DO.pgRescueBack()');
  }
  assert.equal(c.calls.length,0);
  assert.equal(run("pgModel('LM-V600SERIALSECRET')"),null);
  assert.equal(run("pgModel('L-51A')"),'L-51A');
  assert.equal(run("pgModel('A001LG')"),'A001LG');

  run('DO.deviceJournalOpen()');await run('DO.pgJournalRefresh()'); // initial read, may still be in progress
  await Promise.resolve();await Promise.resolve();
  assert.match(c.rendered,/ROM flash/);assert.match(c.rendered,/Recorded cancelled/);
  for(const secret of ['PRIVATE-ROM-NAME','PRIVATE-LOG','SENSITIVE-SERIAL','123456789012345','some-unknown'])assert.doesNotMatch(c.rendered,new RegExp(secret));
  run("DO.pgJournalKind('rom');TYPED.pgJournalNote('<b>ROM changed</b>')");
  await run('DO.pgJournalSave()');
  assert.match(c.rendered,/&lt;b&gt;ROM changed&lt;\/b&gt;/);
  assert.doesNotMatch(c.rendered,/<b>ROM changed<\/b>/);
  const journal=pure(run("JSON.parse(S.env.set[PG_JOURNAL_KEY])"));
  assert.equal(journal.entries[0].kind,'rom');
  run('DO.deviceJournalOpen()');await Promise.resolve();
  assert.match(c.rendered,/Manual entry, unverified/);
  run(`DO.pgJournalDeleteAsk('${journal.entries[0].id}');DO.pgJournalDeleteCancel()`);assert.equal(run("JSON.parse(S.env.set[PG_JOURNAL_KEY]).entries.length"),1);
  run(`DO.pgJournalDeleteAsk('${journal.entries[0].id}')`);await run(`DO.pgJournalDelete('${journal.entries[0].id}')`);assert.equal(run("JSON.parse(S.env.set[PG_JOURNAL_KEY]).entries.length"),0);
  assert(!pure(c.calls).some(x=>x[0]==='activity'&&x[1].clear));

  run('DO.firmwareTrackerOpen()');assert.match(c.rendered,/Select two distinct saved readings/);
  await run('DO.pgFirmwareCapture()');
  run("sample={...sample,android:'15',build:'PRIVATE-BUILD@PERSON',kernel:'6.1.2-secret@example.com'}");
  await run('DO.pgFirmwareCapture()');
  const fw=pure(run("JSON.parse(S.env.set[PG_FW_KEY])"));
  assert.equal(fw.entries.length,2);assert.equal(fw.entries[0].values.kernel,'6.1.2');assert.equal(fw.entries[0].values.build,undefined);
  assert.match(c.rendered,/Selected comparison/);assert.match(c.rendered,/Reported value changed/);assert.match(c.rendered,/Cannot compare/);
  assert(!JSON.stringify(fw).includes('SECRET')&&!JSON.stringify(fw).includes('example.com')&&!JSON.stringify(fw).includes('123456789012345'));
  const old=run('S.env.set[PG_FW_KEY]');run('saveFails=true');await run('DO.pgFirmwareCapture()');assert.equal(run('S.env.set[PG_FW_KEY]'),old);run('saveFails=false');

  run('DO.devicePassportOpen()');await run('DO.pgPassportRead()');run('DO.pgPassportCopy()');
  assert.match(c.copied,/Device Passport/);assert.match(c.copied,/77%/);assert.match(c.copied,/8\.0 GiB/);
  for(const secret of ['SENSITIVE-SERIAL','123456789012345','PRIVATE-WIFI','192.168.0.1','PRIVATE-BUILD','secret@example.com'])assert.doesNotMatch(c.copied,new RegExp(secret));
  run('DO.pgPassportStudio()');assert.match(c.rendered,/Redacted PNG preview/);assert(c.canvasText.includes('DEVICE PASSPORT'));
  assert(!c.canvasText.join(' ').includes('SECRET')&&!c.canvasText.join(' ').includes('123456789012345'));
  run('DO.pgStudioSample()');assert.match(c.rendered,/SAMPLE — example values/);assert(c.canvasText.includes('SAMPLE — NOT A REAL PHONE REPORT'));
  run("DO.pgStudioTheme('light');DO.pgStudioKind('report')");assert(c.canvasText.includes('DEVICE REPORT'));
  const n=c.calls.length;await run('DO.pgStudioExport()');assert.equal(c.calls.length,n,'export requires confirmation');
  run('place=null;DO.pgStudioExportAsk()');await run('DO.pgStudioExport()');assert(!pure(c.calls).some(x=>x[0]==='premiumGuidesExport'));
  run("place={token:'new-2'};DO.pgStudioExportAsk()");await run('DO.pgStudioExport()');
  const exports=pure(c.calls).filter(x=>x[0]==='premiumGuidesExport');
  assert.equal(exports.length,1);assert.equal(exports[0][1].token,'new-2');assert.match(exports[0][1].png,/^data:image\/png;base64,/);
  run('S.env.previewOnly=true;DO.pgStudioExportAsk()');await run('DO.pgStudioExport()');assert.equal(pure(c.calls).filter(x=>x[0]==='premiumGuidesExport').length,1);
  assert.match(c.rendered,/SAF export is disabled|Side-by-side preview|SAMPLE/);run('S.env.previewOnly=false');

  run(`S.cloud={...D(),notice:{on:true,text:{en:'Public notice only',ur:'Public notice Urdu'},url:'https://www.lgv60.dev/rom/'},posts:[{on:true,title:{en:'Public post <b>title</b>'},text:{en:'<script>private?</script>'},url:'https://evil.example/'},{on:false,title:'HIDDEN-POST',text:'Hidden'}],time:2000};S.preview={...S.cloud,notice:{on:true,text:'DRAFT-ONLY'},posts:[{title:'DRAFT-POST',text:'draft'}]};DO.communityHubOpen()`);
  assert.match(c.rendered,/Public notice only/);assert.match(c.rendered,/Public post &lt;b&gt;title&lt;\/b&gt;/);assert.match(c.rendered,/&lt;script&gt;private\?&lt;\/script&gt;/);
  assert.doesNotMatch(c.rendered,/DRAFT-ONLY|DRAFT-POST|HIDDEN-POST|evil\.example/);
  run("DO.pgCommunityLink('https://evil.example/');DO.pgCommunityLink('https://www.lgv60.dev/rom/');DO.pgCommunitySource('owner')");
  assert.deepEqual(pure(c.jumps),['https://www.lgv60.dev/rom/','https://www.lgv60.dev/']);
  run("S.lang='ur';DO.communityHubOpen()");assert.match(c.rendered,/Toolkit README ka FAQ/);

  const allowed=['activity','deviceLab','set','createPng','premiumGuidesExport'];
  assert(pure(c.calls).every(x=>allowed.includes(x[0])));
  for(const k of ['rescueCenter','deviceJournal','firmwareTracker','devicePassport','screenshotStudio','communityHub']){
    run(`S.preview={...S.cloud,switches:{...S.cloud.switches,${k}:false}};sheet=null;DO.${k}Open()`);
    assert.equal(run('sheet'),null);
  }
  console.log('Premium guides: rescue read-only, private journal, firmware comparison, redacted passport, studio confirm/cancel/export/preview, public-only Community Hub and all feature guards PASS');
})().catch(e=>{console.error(e);process.exitCode=1});

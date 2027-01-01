// Actual About markup regression, using the real application script order.
const vm=require('node:vm'), fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const ui=path.resolve(__dirname,'../../assets/ui');
const context={console,MutationObserver:class{observe(){}},document:{documentElement:{dataset:{}},getElementById(){return null},addEventListener(){}},addEventListener(){},setTimeout(){return 0},clearTimeout(){},requestAnimationFrame(){}};
context.window=context;vm.createContext(context);
for(const [,file] of fs.readFileSync(path.join(ui,'index.html'),'utf8').matchAll(/<script src="([^"]+\.js)"/g)) {
  if(file!=='start.js')vm.runInContext(fs.readFileSync(path.join(ui,file),'utf8'),context,{filename:file});
}
const run=s=>vm.runInContext(s,context);
run("S.page='about';S.env={version:'5.7',code:17,mode:'none',storage:true,notify:true,set:{}};S.cloud=merge(null)");
const render=()=>run('PAGES.about()'), count=(html,action)=>(html.match(new RegExp('data-do="'+action+'"','g'))||[]).length;
let html=render();
assert.match(html,/about-app/);assert.match(html,/V60 Toolkit/);assert.match(html,/Build 17/);assert.match(html,/Independent toolkit/);
assert.match(html,/about-person/);assert.match(html,/About this app/i);
assert.equal(count(html,'openPolicy'),4,'all official policies remain visible offline');
assert.equal(count(html,'adminOpen'),0,'normal users must not see a direct owner-admin button');
assert.equal(count(html,'version'),1,'legacy owner entry remains exactly one footer button');
assert.equal(count(html,'checkUpdate'),1);assert.equal(count(html,'updateChannelOpen'),1);
run("S.env.set.admin='1'");
html=render();assert.equal(count(html,'adminOpen'),1);assert.match(html,/Owner-only settings/);
run("S.env.set.admin='';S.env.previewOnly=true");
html=render();assert.equal(count(html,'adminOpen'),1);assert.match(html,/Open Admin demo/);assert.match(html,/No credentials, live publishing or public changes/);
run("S.env.previewOnly=false");
run(`
S.cloud=merge({
 owner:{name:'<script>owner</script>',tagline:{en:'Hello',ur:'Salam'},bio:{en:'A & B',ur:''},dp:'data:image/png;base64,AAAA'},
 links:[{icon:'website',title:{en:'Website',ur:'Website'},url:'https://example.com/'},
 {icon:'unknown-icon',title:{en:'<b>contact</b>',ur:''},url:'https://example.com/contact'},
 {icon:'website',title:{en:'Invalid link'},url:'javascript:alert(1)'},
 {icon:'website',title:{en:'Hidden detail'},url:'https://hidden.example.com/',on:false}],
 places:{library:'https://example.com/roms',guide:'',tools:'http://example.com/unsafe'},
 switches:{other:false,library:false,tools:false,pc:false,online:true},
 policies:[{on:false,title:{en:'Hidden policy'},text:{en:'hidden'}},{title:{en:'Visible policy'},text:{en:'visible'}}],
 update:{version:'5.8',code:18,sha256:'a'.repeat(64),file:'V60-Toolkit-18.apk',size:2e6,text:{en:'Changelog'}}
}); S.online={now:10,today:null,all:100};
`);
html=render();
assert.match(html,/&lt;script&gt;owner&lt;\/script&gt;/);assert.doesNotMatch(html,/<script>owner/);assert.match(html,/A &amp; B/);assert.match(html,/data:image\/png;base64,AAAA/);
assert.match(html,/https:\/\/example.com\/contact/);assert.match(html,/&lt;b&gt;contact&lt;\/b&gt;/);assert.doesNotMatch(html,/Invalid link|Hidden detail|Hidden policy|Unsafe|NaN|javascript:/i);
assert.doesNotMatch(html,/data-arg="https:\/\/example.com\/roms"/,'disabled library should remain hidden');
assert.equal(count(html,'openPolicy'),1);assert.match(html,/data-do="openPolicy" data-arg="1"/,'the original policy index is preserved');
assert.equal(count(html,'install'),1);assert.equal(count(html,'checkUpdate'),0);assert.match(html,/Update available/);assert.match(html,/5\.8/);
assert.match(html,/about-community-count/);assert.match(html,/>—</);
run("S.lang='ur'");
html=render();assert.match(html,/Salam/);assert.match(html,/A &amp; B/);assert.match(html,/Community aur rabta/);
run("S.env.previewOnly=true");
assert.equal(count(render(),'adminOpen'),1);assert.match(render(),/Admin demo kholein/);
console.log('About: owner content escaping, published link/policy filtering, update offer, resources, demo/owner access, Urdu — PASS');

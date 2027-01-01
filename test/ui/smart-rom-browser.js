// CHROMIUM_PATH=/path/to/chromium node test/ui/smart-rom-browser.js
// Drives the real toolkit WebView entry point with its existing mock Android bridge.
const assert=require('node:assert/strict'),path=require('node:path'),http=require('node:http'),fs=require('node:fs');
const {chromium}=require('playwright');
const ui=path.resolve(__dirname,'../../assets/ui');
(async()=>{
  const mime={'.html':'text/html','.css':'text/css','.js':'application/javascript','.woff2':'font/woff2'};
  const srv=http.createServer((q,r)=>{
    if(/^\/(saved|icon)\//.test(q.url)){r.setHeader('Content-Type','image/svg+xml');return r.end('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"/>');}
    try{
      const file=path.join(ui,q.url==='/'?'index.html':q.url.split('?')[0]);
      r.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');r.end(fs.readFileSync(file));
    }catch(e){r.writeHead(404);r.end();}
  });
  await new Promise(ok=>srv.listen(0,'127.0.0.1',ok));
  let b;
  try{
    b=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:undefined);
    for(const [lang,width] of [['en',320],['ur',360]]){
      const p=await b.newPage({viewport:{width,height:800},hasTouch:true,isMobile:true});
      const errors=[];p.on('pageerror',e=>errors.push(String(e)));
      await p.addInitScript(data=>window.MOCK=data,{lang,mode:'none',fingerCan:false});
      await p.addInitScript({path:path.join(__dirname,'mock.js')});
      await p.goto('http://127.0.0.1:'+srv.address().port+'/');
      await p.waitForSelector('#dock button');
      await p.waitForSelector('#splash',{state:'detached'});
      await p.evaluate(()=>{S.env.model='L-51A';S.env.device='timelm';});
      await p.locator('[data-do=smartRomOpen]').first().click();
      await p.waitForSelector('[data-do=smartRomDetail]');
      assert.match(await p.locator('#sheet').innerText(),/Docomo · L-51A/);
      const fit=async()=>{
        const bad=await p.evaluate(()=>{
          const w=innerWidth,root=document.querySelector('#sheet .sheet'),bad=[];
          if(document.documentElement.scrollWidth>w+1)bad.push('page width');
          for(const e of root.querySelectorAll('button,h2,h3,p,input,dd')){
            const r=e.getBoundingClientRect();if(!r.width)continue;
            if(r.left<-1||r.right>w+1)bad.push(e.textContent.slice(0,40));
            if(e.matches('button')&&e.scrollWidth>e.clientWidth+2)bad.push('clipped '+e.textContent.slice(0,40));
          }return bad;
        });
        assert.deepEqual(bad,[]);
      };
      await fit();
      await p.locator('[data-do=smartRomFilter][data-arg=model]').click();
      assert.equal(await p.locator('[data-do=smartRomDetail]').count(),2);
      await p.locator('[data-do=smartRomDetail][data-arg=thx15]').click();
      assert.match(await p.locator('#sheet').innerText(),/Docomo/);
      assert.match(await p.locator('#sheet').innerText(),lang==='en'?/networking problem/:/network ka masla/);
      await fit();
      await p.locator('[data-do=smartRomSource][data-arg=thx15]').click();
      assert.equal(await p.evaluate(()=>calls.filter(x=>x[0]==='site').at(-1)[1]),'https://www.lgv60.dev/rom/thunder-os-1-5-lg-v60.html');
      await p.locator('[data-do=smartRomBack]').click();
      await p.locator('[data-do=smartRomModelMenu]').click();
      await p.locator('[data-do=smartRomModel][data-arg=v600tm]').click();
      assert.equal(await p.locator('[data-do=smartRomDetail]').count(),0);
      await p.locator('[data-do=smartRomFilter][data-arg=all]').click();
      await p.locator('#find').fill('Lunaris');
      assert.equal(await p.locator('[data-do=smartRomDetail]').count(),2);
      assert.equal(await p.evaluate(()=>calls.some(x=>/^(flash|romFlash|usbConnect|reboot|wipeData|eraseParts|factoryReset|downloadStart)$/.test(x[0]))),false);
      assert.deepEqual(errors,[]);
      await p.close();
      console.log('Smart ROM Match '+lang+' '+width+'px entry, filters, notes, safe links and layout PASS');
    }
  }finally{if(b)await b.close();srv.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

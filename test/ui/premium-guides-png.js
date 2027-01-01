// Optional renderer smoke test: requires @napi-rs/canvas.
// node test/ui/premium-guides-png.js [output path for the sample]
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas');
const ui=path.resolve(__dirname,'../../assets/ui'),labels=[];
const ctx={S:{lang:'en'},DO:{},TYPED:{},document:{createElement(tag){assert.equal(tag,'canvas');const c=createCanvas(1080,1350),old=c.getContext.bind(c);c.getContext=(mode)=>{const g=old(mode),draw=g.fillText.bind(g);g.fillText=(s,...args)=>{labels.push(s);return draw(s,...args)};return g;};return c;}}};
vm.createContext(ctx);
for(const f of ['snapshot-lab.js','premium-guides.js'])vm.runInContext(fs.readFileSync(path.join(ui,f),'utf8'),ctx,{filename:f});
const run=s=>vm.runInContext(s,ctx);
function png(data){
  const b=Buffer.from(data.slice('data:image/png;base64,'.length),'base64');
  assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(b.readUInt32BE(16),1080);assert.equal(b.readUInt32BE(20),1350);
  assert(data.length<2800000);
  return b;
}
const sample=png(run("pgRenderCardImage(PG_STUDIO_SAMPLE,true,'dark','report')"));
assert(labels.some(s=>s.startsWith('SAMPLE — NOT A REAL PHONE REPORT')));
if(process.argv[2])fs.writeFileSync(process.argv[2],sample);
for(const theme of ['dark','blue','light']){
  labels.length=0;
  png(run(`pgRenderCardImage({model:'LM-V600TM',android:'13',build:'V40A',kernel:'4.19.325-PRIVATE@example.com',serial:'SERIAL-SECRET',imei:'123456789012345',battery:88},false,'${theme}','passport')`));
  assert(labels.includes('DEVICE PASSPORT'));assert(labels.includes('LM-V600TM'));assert(labels.includes('88%'));
  assert(!labels.join(' ').includes('SECRET')&&!labels.join(' ').includes('example.com')&&!labels.join(' ').includes('123456789012345'));
}
console.log('Actual Canvas PNG encoding: three palettes, dimensions, sample watermark and redaction PASS');

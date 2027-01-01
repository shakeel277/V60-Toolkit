'use strict';
const updateCenterWord = (en, ur) => S.lang === 'ur' ? ur : en;
function updateCenterOpen() {
  if(typeof featureEnabled==='function'&&!featureEnabled('updateCenter'))return featureOff();
  const o={busy:false,step:'',verified:null,error:'',offer:newer(),checked:false};
  const demo=()=>!!(S.preview||S.env&&S.env.previewOnly);
  const render=()=>{
    const u=o.offer, d=D(), en=S.env||{}, selected=updateChoice(d,en.set), report=o.verified;
    const stage=({download:updateCenterWord('Downloading published APK…','Published APK download ho raha hai…'),verify:updateCenterWord('Checking SHA-256 and installed signer…','SHA-256 aur installed signer check ho raha hai…'),install:updateCenterWord('Opening Android installer…','Android installer khul raha hai…'),submitted:updateCenterWord('Installation requested. Follow Android prompts; check installed version afterward.','Installation request hui. Android prompts follow karein; baad mein installed version check karein.')})[o.step]||'';
    return '<section class="gl pad update-center-panel"><h3>'+updateCenterWord('Installed version','Installed version')+'</h3><div class="update-center-version">'+h(en.version||'Unknown')+'</div><p class="soft">'+updateCenterWord('Build','Build')+' '+h(String(en.code||'—'))+' · '+h(selected&&selected.channel==='beta'?'Beta':'Stable')+'</p>'
      + (demo()?note('alert','',updateCenterWord('Preview mode: real APK verification and installation are disabled.','Preview mode: real APK verify/install band hain.')):'')
      + '<div class="btns">'+btn(o.busy?updateCenterWord('Working…','Kaam ho raha hai…'):updateCenterWord('Refresh releases','Releases refresh karein'),'updateCenterRefresh',{cls:'main',off:o.busy||demo()})+btn(updateCenterWord('Update channel','Update channel'),'updateChannelOpen',{off:o.busy})+'</div></section>'
      + '<section class="gl pad update-center-panel"><h3>'+updateCenterWord('Release changelog','Release changelog')+'</h3>'
      + (u?'<b>'+h(u.version)+'</b><p class="soft">Build '+h(String(u.code))+' · '+h(bytes(u.size))+'</p><p class="soft" style="white-space:pre-wrap">'+h(two(u.text)||updateCenterWord('No changelog was published.','Changelog publish nahi hua.'))+'</p><p class="soft small update-center-hash">SHA-256: '+h(u.sha256)+'</p>': '<p class="soft">'+h(o.checked?updateCenterWord('No newer valid release in this channel.','Is channel mein nayi valid release nahi.'):updateCenterWord('No newer release currently shown. Refresh to check.','Abhi nayi release nahi dikhi. Refresh karein.'))+'</p>')
      + (report?note('verify','',updateCenterWord('APK bytes, package, exact installed signer, version and hash match. Android remains the final installation authority.','APK bytes, package, exact installed signer, version aur hash match. Android final installation authority hai.'))+'<p class="soft small update-center-hash">'+h(report.packageName)+'<br>'+h((report.signerSha256||[]).join('\n'))+'</p>':'')
      + (stage?'<p aria-live="polite" class="soft">'+h(stage)+'</p>':'')+(o.busy?'<progress aria-label="Update progress" style="width:100%"></progress>':'')
      + (o.error?'<p role="alert" class="soft">'+h(o.error)+'</p>':'')
      + (u?'<div class="btns">'+btn(updateCenterWord('Verify APK only','Sirf APK verify'),'updateCenterVerify',{off:o.busy||demo(),icon:'verify'})+btn(updateCenterWord('Download & install','Download aur install'),'updateCenterInstall',{cls:'main',off:o.busy||demo(),icon:'download'})+'</div>':'')+'</section>'
      + (typeof WHATSNEW!=='undefined'&&en.code===WHATSNEW.code?'<section class="gl pad update-center-panel"><h3>'+updateCenterWord('What’s new in this build','Is build mein naya kya hai')+'</h3><p class="soft">'+h(two(WHATSNEW.text))+'</p></section>':'')
      + '<section class="gl pad update-center-panel"><h3>'+updateCenterWord('Installation guide','Installation guide')+'</h3><ol class="update-center-guide"><li>'+updateCenterWord('Back up important data before updating.','Update se pehle important data backup karein.')+'</li><li>'+updateCenterWord('Refresh releases and verify the APK. Only a newer build with the same application package and signer is accepted.','Releases refresh aur APK verify karein. Sirf naya build, same package aur signer accept hoga.')+'</li><li>'+updateCenterWord('Tap Download & install, then approve Android’s own installation dialog. If Android blocks it, allow installation from this app in system settings, then retry.','Download aur install karein, phir Android dialog approve karein. Block ho to system settings mein is app ki install permission allow karke retry karein.')+'</li><li>'+updateCenterWord('Reopen V60 Toolkit and confirm the installed build. Stable never downgrades a newer Beta.','V60 Toolkit dobara khol kar build confirm karein. Stable naye Beta ko downgrade nahi karta.')+'</li></ol></section>';
  };
  o.render=()=>{if(sheet&&sheet.updateCenter===o){sheet.updateOffer=o.offer;drawSheet(true);}};
  openSheet(()=>updateCenterWord('Update Center','Update Center'),render,{updateCenter:o,updateOffer:o.offer,still:true});
}
function updateCenterEvent(d) {
  const o=sheet&&sheet.updateCenter;
  if(o&&o.busy&&d&&['download','verify','install','submitted'].includes(d.step)){o.step=d.step;o.render();}
}
Object.assign(DO,{
  updateCenterOpen,
  async updateCenterRefresh(){
    const o=sheet&&sheet.updateCenter;if(!o||o.busy||S.preview||S.env.previewOnly)return;
    o.busy=true;o.error='';o.verified=null;o.step='';o.render();
    try{const r=await call('cloud',{fresh:true});S.cloud=merge(r.data);o.offer=newer();o.checked=true;draw();}
    catch(e){o.error=errText(e);}
    finally{o.busy=false;o.render();}
  },
  async updateCenterVerify(){
    const o=sheet&&sheet.updateCenter,u=o&&o.offer;if(!u||o.busy||S.preview||S.env.previewOnly)return;
    if(!sameUpdateOffer(u,newer())){o.error=updateCenterWord('Release changed. Refresh releases.','Release badal gayi. Refresh karein.');o.render();return;}
    o.busy=true;o.error='';o.verified=null;o.step='download';o.render();
    try{const r=await call('updateVerify',{code:u.code,file:u.file,sha256:u.sha256,channel:u.channel});if(r&&r.verified===true&&r.code===u.code&&r.sha256===u.sha256.toLowerCase()&&Array.isArray(r.signerSha256)&&r.signerSha256.length)o.verified=r;else throw {code:'E_BAD_UPDATE'};o.step='';}
    catch(e){o.error=errText(e);o.step='';}
    finally{o.busy=false;o.render();}
  },
  async updateCenterInstall(){
    const o=sheet&&sheet.updateCenter,u=o&&o.offer;if(!u||o.busy||S.preview||S.env.previewOnly)return;
    if(!sameUpdateOffer(u,newer())){o.error=updateCenterWord('Release changed. Refresh releases.','Release badal gayi. Refresh karein.');o.render();return;}
    o.busy=true;o.error='';o.verified=null;o.step='download';o.render();
    try{await DO.install();}finally{o.busy=false;if(o.step!=='submitted')o.step='';o.render();}
  }
});

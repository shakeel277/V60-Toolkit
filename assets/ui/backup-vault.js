'use strict';
// The password is used once for a selected archive and never saved to settings.
const vaultWord = (en, ur) => S.lang === 'ur' ? ur : en;
const vaultDemo = () => !!(S.preview || S.env && S.env.previewOnly);
const vaultLabel = (x) => x.kind === 'app' ? x.label || x.file : x.name;
let vaultSample = false;
function vaultOpen() {
  if (typeof featureEnabled === 'function' && !featureEnabled('backupVault')) return featureOff();
  const demo = vaultDemo(), o = { demo, busy: false, sources: [], items: [], mode: '', selected: null, error: '' };
  const alive = () => sheet && sheet.vault === o;
  const form = () => {
    if (!o.selected) return '';
    const seal = o.mode === 'seal', restore = o.mode === 'restore';
    return '<section class="gl pad vault-panel"><h3>' + h(seal ? vaultWord('Protect a backup','Backup ko protect karein') : restore ? vaultWord('Restore a separate copy','Alag copy restore karein') : vaultWord('Check encrypted archive','Encrypted archive check karein')) + '</h3><p class="soft">' + h(seal ? vaultLabel(o.selected) : o.selected.id) + '</p>'
      + (restore ? note('alert','',vaultWord('Imports a new normal backup into Backup or Apps. It does not replace an existing backup or write to your phone partitions. Imported files are no longer protected by the Vault password. Use the normal restore screen only after checking compatibility.','Naya normal backup import hoga. Purana backup ya phone partitions replace nahi honge. Import ki hui files Vault password se protected nahi hongi. Compatibility check ke baad normal restore use karein.'),'',true) : '')
      + (demo ? '<p class="soft">' + vaultWord('Sample data only. No password or backup files are accessed.','Sirf sample data. Password ya backup files access nahi hongi.') + '</p>' : pwField('vaultPassword',vaultWord('Archive password','Archive password'),seal ? vaultWord('At least 8 characters. Save it somewhere safe.','Kam az kam 8 characters. Mahfooz jagah likh lein.') : '') + (seal ? pwField('vaultAgain',vaultWord('Confirm password','Password confirm karein')) : ''))
      + '<p id="vaultError" role="alert" class="soft small">' + h(o.error) + '</p><div class="btns">' + btn(seal ? vaultWord('Encrypt copy','Copy encrypt karein') : restore ? vaultWord('Import separate backup','Alag backup import karein') : vaultWord('Verify integrity','Integrity check karein'),'vaultGo',{cls:'main',off:o.busy}) + btn(t('cancel'),'vaultCancel') + '</div></section>';
  };
  const content = () => note('lock', '', demo ? vaultWord('PREVIEW: this is a simulated vault using sample entries. It cannot read real backups or perform real encryption.','PREVIEW: sirf sample vault. Real backups ya encryption access nahi hogi.') : vaultWord('Create private AES-256-GCM encrypted copies of existing backups. Originals stay unchanged. Vault files are stored in app-private storage; clearing app data or uninstalling removes them. Never lose your archive password.','Existing backups ki AES-256-GCM private encrypted copies banayein. Originals nahi badlenge. App data clear ya uninstall se Vault files mit jayengi. Password bhool na jayein.'))
      + (o.busy ? '<p class="soft">'+vaultWord('Loading…','Load ho raha hai…')+'</p>' : '')
      + (!o.selected ? '<h3>'+vaultWord('Choose a saved backup','Saved backup choose karein')+'</h3>' + (o.sources.length ? rows(o.sources.map((x,i)=>row('save',h(vaultLabel(x)),h(x.kind === 'app' ? 'App / data' : 'Partition backup'), 'vaultSelect',{arg:i})).join('')) : '<p class="soft">'+vaultWord('No saved backups available.','Saved backups nahi hain.')+'</p>')
        + '<h3>'+vaultWord('Private encrypted archives','Private encrypted archives')+'</h3>' + (o.items.length ? o.items.map((x,i)=>'<section class="gl pad vault-panel"><b>'+h(x.id)+'</b><p class="soft small">'+h(bytes(x.size))+' · '+h(when(x.time))+'</p><div class="btns">'+btn(vaultWord('Verify','Verify'),'vaultChoose',{arg:'verify:'+i})+btn(vaultWord('Import copy','Copy import'),'vaultChoose',{arg:'restore:'+i})+'</div></section>').join('') : '<p class="soft">'+vaultWord('No encrypted archives yet.','Abhi encrypted archive nahi hai.')+'</p>') : form())
      + (!o.selected && o.error ? '<p role="alert" class="soft">'+h(o.error)+'</p>' : '') + '<div class="btns">'+btn(t('done'),'closeSheet')+'</div>';
  openSheet(() => vaultWord('Backup Vault','Backup Vault'),content,{vault:o,still:true});
  if (demo) { o.sources=[{kind:'partition',name:'Sample recovery backup'}]; o.items=vaultSample?[{id:'Sample encrypted archive',size:4096,time:Date.now()}]:[]; drawSheet(true); return; }
  o.busy=true; drawSheet(true);
  Promise.all([call('history'),call('appFiles'),call('vaultList')]).then(([p,a,v])=>{
    if(!alive())return;
    o.sources=(Array.isArray(p)?p:[]).map(x=>({...x,kind:'partition'})).concat((Array.isArray(a)?a:[]).map(x=>({...x,kind:'app'})));
    o.items=Array.isArray(v)?v:[];
  }).catch(e=>{if(alive())o.error=errText(e);}).finally(()=>{if(alive()){o.busy=false;drawSheet(true);}});
}
Object.assign(DO,{
  vaultOpen,
  vaultSelect(i){const o=sheet&&sheet.vault;if(!o||o.busy||!o.sources[i])return;o.selected=o.sources[i];o.mode='seal';o.error='';drawSheet(true);},
  vaultChoose(a){const o=sheet&&sheet.vault;if(!o||o.busy)return;const [mode,i]=String(a).split(':');if(!['verify','restore'].includes(mode)||!o.items[i])return;o.selected=o.items[i];o.mode=mode;o.error='';drawSheet(true);},
  vaultCancel(){const o=sheet&&sheet.vault;if(!o||o.busy)return;o.selected=null;o.mode='';o.error='';drawSheet(true);},
  vaultGo(){
    const o=sheet&&sheet.vault;if(!o||o.busy||!o.selected)return;
    if(o.demo){if(o.mode==='seal')vaultSample=true;toast(vaultWord('Sample action complete; no real files changed.','Sample action complete; real files nahi badli.'));vaultOpen();return;}
    const field=$('vaultPassword'), password=field&&field.value||'', seal=o.mode==='seal', again=$('vaultAgain');
    if(!password||seal&&(password.length<8||!again||again.value!==password)){const e=$('vaultError');if(e)e.textContent=vaultWord('Enter a matching password (8+ characters for new archives).','Matching password dein (nayi archive ke liye 8+ characters).');return;}
    field.value='';if(again)again.value='';
    const method=seal?'vaultSeal':o.mode==='restore'?'vaultRestore':'vaultVerify', args=seal?{kind:o.selected.kind,source:o.selected.kind==='app'?o.selected.file:o.selected.name,password}:{id:o.selected.id,password};
    const requirements=seal||o.mode==='restore'?['files','notify']:['notify'];
    need(requirements,()=>{start(method,args,method);if(W&&W.args)delete W.args.password;});
  }
});

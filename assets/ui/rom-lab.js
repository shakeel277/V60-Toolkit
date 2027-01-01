'use strict';
// Read-only ROM and target snapshots. This screen never invokes flash, reboot, slot, or erase.
const RL = { pane: 'preview', target: 'here', files: {p: null, a: null, b: null}, snapshot: null, refreshing: false, picking: '', generation: 0 };
const rl = (en, ur) => S.lang === 'ur' ? ur : en;
const rlTitle = () => rl('ROM Lab', 'ROM Lab');
const rlUnknown = () => rl('Not verified', 'Verify nahi hua');
function romLabTile() {
  return row('rom', rlTitle(), rl('Safe flash preview · Compare ROM files', 'Flash se pehle check · ROM files ka muqabla'), 'romLabOpen');
}
function rlDraw() { if (sheet && sheet.romLab) drawSheet(); }
function romLabOpen() {
  if (typeof featureEnabled === 'function' && !featureEnabled('romLab')) return featureOff();
  openSheet(rlTitle, romLabBody, {romLab: true});
  if (RL.pane === 'preview') romLabRefresh();
}
const rlChip = (label, method, arg, selected) => `<button class="chip" data-do="${method}" data-arg="${arg}" aria-pressed="${!!selected}">${label}</button>`;
function romLabBody() {
  return `<div class="chips">${rlChip(rl('Safe flash preview','Flash preview'), 'romLabPane', 'preview', RL.pane === 'preview')}${rlChip(rl('Compare ROMs','ROM compare'), 'romLabPane', 'compare', RL.pane === 'compare')}</div>`
    + (RL.pane === 'preview' ? romLabPreview() : romLabComparison());
}
function rlSize(n) { return Number.isFinite(n) && n > 0 ? bytes(n) : rlUnknown(); }
function rlFileCard(key, title) {
  const f = RL.files[key];
  const facts = f ? `<dl class="facts"><dt>${t('file')}</dt><dd>${h(f.name)}</dd><dt>${t('size')}</dt><dd>${rlSize(f.size)}</dd><dt>${t('type')}</dt><dd>${h(f.kind || rlUnknown())}</dd><dt>${rl('Declared device','Likha hua device')}</dt><dd>${h(f.devices || rlUnknown())}</dd>${f.title ? `<dt>${rl('Declared build','Likhi hui build')}</dt><dd>${h(f.title)}</dd>` : ''}</dl>` : `<p class="soft small">${rl('No file selected','File select nahi ki')}</p>`;
  const digest = f && f.hash ? `<p class="sub">SHA-256 (whole file)</p><button class="code" style="overflow-wrap:anywhere;word-break:break-all" data-do="copy" data-arg="${h(f.hash)}">${h(f.hash)}</button>` : '';
  const integrity = !digest ? '' : !f.zip ? `<p class="soft small">${rl('ZIP integrity was not checked for this file type.','Is file type ka ZIP check nahi hua.')}</p>`
    : f.bad.length ? note('alert','',rl('ZIP entries failed integrity checks: ','ZIP entries check fail: ') + h(f.bad.slice(0,5).join(', ')), '', true)
    : `<p class="soft small">${rl('ZIP CRC check passed; publisher authenticity was not checked.','ZIP CRC check pass; publisher ki tasdeeq nahi hui.')}</p>`;
  return `<section class="gl pad" style="margin-top:10px"><h3>${title}</h3>${facts}<div class="btns">${btn(rl(f ? 'Change file' : 'Choose file', f ? 'File badlein' : 'File chunein'), 'romLabPick', {arg: key, icon: 'files', off: !!RL.picking || !!W})}${f ? btn(rl('Check file SHA-256','File SHA-256 check'), 'romLabHash', {arg: key, icon: 'verify', off: !!RL.picking || !!W}) : ''}</div>${RL.picking === key ? `<p class="soft small">${rl('Reading package information…','Package ki maloomat parh rahe hain…')}</p>` : ''}${f && f.listError ? note('alert','',rl('Partition list could not be read.','Partitions ki list nahi parhi ja saki.'),'',true) : ''}${digest}${integrity}</section>`;
}
function rlCheck(ic, title, detail, status) {
  // A check is about one observed fact only. It is never a global "safe" signal.
  return row(ic, title, detail, '', {end: sw3[status]()});
}
function rlMatch(file, device) {
  const names = String(file && file.devices || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  const d = String(device || '').trim().toLowerCase();
  if (!names.length || !d || /^(kona|sm8250)$/.test(d)) return 'unknown';
  return names.includes(d) ? 'match' : 'mismatch';
}
function rlCompareLists(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b)) return null;
  const x = new Map(a.map(i => [i.name, i])), y = new Map(b.map(i => [i.name, i]));
  return [...new Set([...x.keys(),...y.keys()])].sort().map(name => {
    const i = x.get(name), j = y.get(name);
    const state = !i ? 'added' : !j ? 'removed' : i.size !== j.size || i.group !== j.group ? 'different' : 'same-size';
    return {name, a:i || null, b:j || null, state};
  });
}
function rlCapacity(file, snap) {
  const p = snap && snap.parts, slot = p && /^_[ab]$/.test(p.slot) ? p.slot : '';
  if (!p || !Array.isArray(file && file.images)) return [];
  const list = [...(p.flash || []), ...(p.other || [])];
  return file.images.filter(x => x.group !== 'own').map(i => {
    // Dynamic partitions may be resized; current size does not prove free space in super.
    const match = slot && list.find(x => x.name === i.name + slot) || list.find(x => x.name === i.name);
    const actual = match && Number(match.size);
    return {name: i.name, image: Number(i.size), available: Number.isFinite(actual) && actual > 0 ? actual : null, dynamic: i.group === 'system'};
  });
}
function rlSnapshotChecks(s, f, target) {
  const L = [];
  const add = (ic,title,detail,status) => L.push(rlCheck(ic,title,detail,status));
  if (!s) return note('alert','',rl('No current target snapshot. Refresh to check.','Target ki tazaa maloomat nahi. Refresh karein.'),'',true);
  const here = target === 'here', e = s.env || {}, u = s.usb || {}, i = here ? e : u.connected ? u.info || {} : {};
  const m = here ? rl('This phone','Mera phone') : u.connected ? i.state === 'fastboot' && i.fastbootd ? 'FastbootD' : h(i.state || rlUnknown()) : rl('Not connected','Connect nahi hai');
  add('phone', rl('Target & mode','Target aur mode'), h(i.model || i.device || rlUnknown()) + ' · ' + m, (here && s.env || !here && u.connected) && (i.model || i.device) ? 'ok' : 'warn');
  const match = rlMatch(f,i.device);
  add('verify', rl('Device compatibility','Device compatibility'), !f ? rl('Choose a package first.','Pehle package chunein.') : match === 'match' ? rl('Declared device matches; variant and firmware are not verified.','Likha device match hai; variant aur firmware verify nahi.') : match === 'mismatch' ? rl('Declared device does NOT match the target.','Likha device target se match nahi karta.') : rl('Device metadata is missing or ambiguous.','Device ki maloomat missing ya unclear hai.'), match === 'mismatch' ? 'bad' : 'warn');
  const unlocked = here ? s.sys && s.sys.unlocked : i.unlocked === 'yes' ? true : i.unlocked === 'no' ? false : null;
  add('lock',rl('Bootloader','Bootloader'), unlocked === true ? rl('Reported unlocked','Report: unlocked') : unlocked === false ? rl('Reported locked','Report: locked') : rlUnknown(), unlocked === true ? 'ok' : unlocked === false ? 'bad' : 'warn');
  if (here) {
    const battery = Number.isFinite(e.battery) && e.battery >= 0 ? e.battery : null;
    add('battery',rl('Battery','Battery'), battery !== null ? battery + '%' + (battery < 30 ? ' · ' + rl('Charge first','Pehle charge karein') : '') : rlUnknown(), battery === null ? 'warn' : battery >= 30 ? 'ok' : 'bad');
    const mine = Array.isArray(s.history) ? s.history.find(x=> x.mine === true && ['backup','auto'].includes(x.kind)) : null;
    add('backup',rl('Backup','Backup'), mine ? rl('Latest matched-device backup metadata: ','Matched-device backup ki maloomat: ') + h(when(mine.time)) + ' · ' + h((mine.parts || []).length) + rl(' partition records; contents not re-verified.',' partition records; contents dobara verify nahi.') : rl('No confirmed backup for this target in the current snapshot.','Is target ka confirmed backup nahi mila.'), 'warn');
    add('disk',rl('Local file storage','Local file storage'), e.diskFree > 0 ? rlSize(e.diskFree) + rl(' free (not partition or super space).',' free (partition ya super space nahi).') : rlUnknown(), 'warn');
  } else {
    add('battery',rl('Target battery','Target battery'), rl('Not available over the current connection; check on target.','Current connection par maloom nahi; target par check karein.'),'warn');
    add('backup',rl('Target backup','Target backup'),rl('Host backup history cannot prove a backup for the cable phone.','Host backup history cable wale phone ka backup prove nahi karti.'),'warn');
    if (u.connected && i.state === 'edl') add('usb',rl('Flash route','Flash ka tareeqa'),rl('EDL in this app is for backup/read operations, not ROM flashing.','Is app mein EDL read/backup ke liye hai, ROM flash ke liye nahi.'),'bad');
    else if (u.connected && f && f.whole && !(i.state === 'fastboot' && i.fastbootd)) add('usb',rl('Flash route','Flash ka tareeqa'),rl('Whole-ROM image flashing needs FastbootD; preview will not reboot the target.','ROM images ke liye FastbootD chahiye; preview phone reboot nahi karega.'),'warn');
  }
  const slot = here ? s.sys && s.sys.slot : i.slot || s.parts && s.parts.slot;
  add('slot',rl('Current slot','Current slot'), /^_[ab]$/.test(slot || '') ? h(slot.slice(1).toUpperCase()) : rlUnknown(), /^_[ab]$/.test(slot || '') ? 'ok' : 'warn');
  // File checks deliberately distinguish a read hash/CRC check from verification of the publisher.
  if (f) add('files',rl('File integrity','File integrity'), f.hash ? f.zip && f.bad.length ? rl('Damaged ZIP entries reported.','ZIP entries kharab hain.') : rl('File read completed; publisher digest/signature not verified.','File parhi gayi; publisher digest/signature verify nahi.') : rl('Compute SHA-256 and check ZIP where supported.','SHA-256 aur supported ZIP check karein.'), f.hash && f.zip && f.bad.length ? 'bad' : 'warn');
  add('disk',rl('Dynamic partition space','Dynamic partition space'),rl('Free super-space and pending snapshot merges are not verified by this preview.','Free super-space aur pending snapshot merges is preview ne verify nahi kiye.'),'warn');
  return rows(L.join(''));
}
function romLabPreview() {
  const f = RL.files.p, s = RL.snapshot, cap = rlCapacity(f,s);
  const parts = f && Array.isArray(f.images) ? `<h3 style="margin:14px 0 6px">${rl('Partition records','Partition records')}</h3><p class="soft small">${rl('Package records, not instructions to flash. Displayed sizes are expanded image sizes.','Package records hain, flash instructions nahi. Image sizes unpacked hain.')}</p>${rows(f.images.map(i => row('disk',h(i.name),rlSize(i.size)+(i.group==='own'?' · '+rl('Firmware left alone by ROM flash','ROM flash firmware nahi chherti'):''),'')).join(''))}` : '';
  const sizes = cap.length ? `<h3 style="margin:14px 0 6px">${rl('Reported current partition sizes','Reported current partition sizes')}</h3>${rows(cap.map(x => rlCheck('disk',h(x.name),rlSize(x.image)+' / '+rlSize(x.available)+(x.dynamic?' · '+rl('Dynamic; capacity not proven.','Dynamic; capacity prove nahi.'):!x.available?' · '+rlUnknown():x.image>x.available?' · '+rl('Image larger than reported partition','Image partition se bari hai'):' · '+rl('Current size only','Sirf current size')), !x.dynamic&&x.available&&x.image>x.available?'bad':'warn')).join(''))}` : `<p class="soft small">${rl('Partition capacity is not available for this target.','Is target ki partition capacity maloom nahi.')}</p>`;
  return note('alert',rl('Read-only preview','Sirf read-only preview'),rl('No data is flashed, erased, rebooted or moved. A passing item never means the whole operation is safe.','Kuch flash, erase, reboot ya move nahi hoga. Aik check pass hona poori operation safe nahi banata.'),'',true)
    +`<div class="chips">${rlChip(rl('This phone','Mera phone'),'romLabTarget','here',RL.target==='here')}${rlChip(rl('Cable phone','Cable wala phone'),'romLabTarget','usb',RL.target==='usb')}</div><div class="btns">${btn(rl(RL.refreshing?'Checking target…':'Refresh target',RL.refreshing?'Target check ho raha hai…':'Target refresh karein'),'romLabRefresh',{icon:'update',off:RL.refreshing})}</div>`
    +rlFileCard('p',rl('Selected package','Chuna hua package'))
    +`<h3 style="margin:14px 0 6px">${rl('Checklist','Checklist')}</h3>${s&&s.time?`<p class="soft small">${rl('Observed at','Check ka waqt')} ${h(when(s.time))}</p>`:''}`
    +rlSnapshotChecks(s,f,RL.target)+parts+sizes;
}
function romLabComparison() {
  const a = RL.files.a, b = RL.files.b;
  let out = note('verify',rl('Compare, don’t flash','Compare karein, flash nahi'),rl('Choose two packages. Equal partition sizes do not prove equal content. Whole-file SHA-256 can establish exact file equality.','Do packages chunein. Barabar partition size ka matlab content barabar nahi. Whole-file SHA-256 exact file equality bata sakta hai.'))
    +rlFileCard('a',rl('Package A','Package A'))+rlFileCard('b',rl('Package B','Package B'));
  if (!a || !b) return out;
  const same = a.hash && b.hash ? a.hash === b.hash : null;
  out += `<section class="gl pad" style="margin-top:12px"><h3>${rl('Whole package comparison','Whole package comparison')}</h3><p class="soft small">${same===true?rl('SHA-256 matches: exact whole-file equality.','SHA-256 match: poori file same hai.'):same===false?rl('SHA-256 differs: the packages are not byte-identical.','SHA-256 different: packages byte-identical nahi.'):rl('Compute both SHA-256 digests for exact file comparison.','Exact comparison ke liye dono SHA-256 check karein.')}</p></section>`;
  const changes = rlCompareLists(a.images,b.images);
  if (!changes) return out + note('alert','',rl('Partition comparison unavailable: one or both package formats have no readable partition list.','Partition compare mumkin nahi: aik ya dono files ki partition list readable nahi.'),'',true);
  const names = {added:rl('Only in B','Sirf B'),removed:rl('Only in A','Sirf A'),different:rl('Size or group differs','Size ya group mukhtalif'),'same-size':rl('Size and group match; content unknown','Size aur group match; content unknown')};
  out += `<h3 style="margin:14px 0 6px">${rl('Partition metadata','Partition metadata')}</h3>${rows(changes.map(c=>rlCheck('disk',h(c.name),names[c.state]+' · A: '+(c.a?rlSize(c.a.size):'—')+' · B: '+(c.b?rlSize(c.b.size):'—'),'warn')).join(''))}`;
  return out;
}
async function romLabRefresh() {
  const generation = ++RL.generation, target = RL.target;
  RL.snapshot = null; RL.refreshing = true; rlDraw();
  const read = async (m,a) => { try { return await call(m,a); } catch (e) { return null; } };
  const [env, sys, usb] = await Promise.all([read('env'),target==='here'?read('preflight'):Promise.resolve(null),target==='usb'?read('usb'):Promise.resolve(null)]);
  if (generation !== RL.generation) return;
  const info = usb && usb.connected && usb.info;
  // No permission prompts or automatic USB connect. Read only if existing access grants it.
  const canParts = target==='here' ? env&&['root','shizuku_root'].includes(env.mode) : info&&info.state==='device'&&info.root===true;
  const parts = canParts ? await read('parts',target==='here'?{}:{target:'usb'}) : null;
  const history = target==='here'&&env&&env.storage ? await read('history') : null;
  if (generation !== RL.generation) return;
  RL.snapshot = {env,sys,usb,parts,history,time:Date.now()};
  RL.refreshing = false; rlDraw();
}
Object.assign(DO,{
  romLabOpen,
  romLabPane(k) { if (!['preview','compare'].includes(k)) return; RL.pane=k; rlDraw(); if(k==='preview') romLabRefresh(); },
  romLabTarget(k) { if (!['here','usb'].includes(k)) return; RL.target=k; romLabRefresh(); },
  romLabRefresh,
  async romLabPick(key) {
    if (!Object.prototype.hasOwnProperty.call(RL.files,key) || RL.picking || W) return;
    RL.picking=key; rlDraw();
    try {
      const f=await pick(); if(!f)return;
      const r={...f,images:null,listError:false,hash:null,bad:[],zip:false};
      RL.files[key]=r;
      if(r.pieces) {
        try { const q=await call('romInfo',{token:r.token}); if (!q || !Array.isArray(q.images)) throw new Error('No partition list'); r.images=q.images; }
        catch(e) { r.listError=true; }
      }
    } catch(e) { oops(e); }
    finally { RL.picking=''; rlDraw(); }
  },
  romLabHash(key) {
    const f=RL.files[key]; if(!f||RL.picking||W)return;
    start('romLabHash',{token:f.token,rlKey:key},'romLabHash',[],oops);
  },
  romLabReturn() { closeWork(); romLabOpen(); }
});
JOB.romLabHash='j_inspect';
JOB_END.romLabHash=(x,args)=>{
  const f=RL.files[args.rlKey], valid=typeof x.sha256==='string'&&/^[a-f0-9]{64}$/i.test(x.sha256);
  const bad=Array.isArray(x.bad)?x.bad:[];
  if(f&&f.token===args.token&&valid){f.hash=x.sha256.toLowerCase();f.bad=bad;f.zip=!!x.zip;}
  return [valid?rl('File check complete','File check complete'):rl('No digest returned','Digest nahi mila'),[valid?h(x.sha256):rlUnknown(),bad.length?rl('Damaged ZIP entries: ','Kharab ZIP entries: ')+h(bad.slice(0,5).join(', ')):rl('No flash operation was performed.','Koi flash operation nahi hua.')],valid&&!bad.length,btn(rl('Back to ROM Lab','ROM Lab par wapas'),'romLabReturn',{cls:'main',icon:'rom'})];
};

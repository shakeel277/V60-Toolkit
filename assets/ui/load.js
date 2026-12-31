'use strict';
// A file in the place of a partition, scripts, and the restart menu at the top.
S.partMode = 'save'; S.load = {};
const LOCKED = new Set(['modemst1', 'modemst2', 'fsg', 'fsc', 'mdm1m9kefs1', 'mdm1m9kefs2', 'mdm1m9kefs3', 'frp']), isOwn = n => LOCKED.has(n.toLowerCase());
const everyPart = () => { const p = S.parts.here; return p ? listed(p).concat(p.other).filter(x => !['metadata', 'userdata', 'super'].includes(x.name)) : []; };
const loads = () => everyPart().filter(x => S.load[x.dev]).map(x => ({ ...x, f: S.load[x.dev] }));

/** A partition as a place for a file: empty, filled, or closed because it belongs to this phone alone. */
const slotTile = x => {
  const f = x.dev && S.load[x.dev], own = isOwn(x.name);
  return `<button class="tile drop${own ? ' own' : ''}" aria-pressed="${!!f}" data-do="${own ? 'loadOwn' : f ? 'loadShow' : 'loadPick'}" data-arg="${h(own ? x.name : x.dev || '')}"${x.missing || !x.dev && !own && S.parts.here ? ' disabled' : ''}><b>${nm(x.name)}</b><span>${x.missing ? t('missing') : f ? h(f.name) : [x.size ? bytes(x.size) : '', partHint(x.name)].filter(Boolean).join(' · ') || '&nbsp;'}</span>${icon(own ? 'lock' : f ? 'check' : 'load')}</button>`;
};
function loadPage() {
  const p = S.parts.here, l = loads(), low = S.env.battery >= 0 && S.env.battery < 30 && !S.env.plugged;
  const group = (title, key, names) => `<section class="gl pad group"><div class="head"><h2>${title}</h2></div><div class="tiles">${(p ? p[key] : names.map(name => ({ name }))).map(slotTile).join('')}</div></section>`;
  const extra = p ? loads().filter(x => !listed(p).some(y => y.dev === x.dev)).length : 0;
  return `<p class="soft lead">${t('ld_s')}</p>` + group(t('main_group'), 'main', MAIN) + group(t('net_group'), 'net', NET)
    + rows(row('files', t('ld_many'), t('ld_many_s'), 'loadMany') + row('add', extra ? t('ld_more_n', { n: extra }) : t('ld_more'), t('ld_more_s'), 'loadMore'))
    + (l.length ? `<h2>${t('ld_ready')}</h2>${rows(l.map(x => row('load', `${nm(x.name)}`, `${h(x.f.name)}, ${bytes(x.f.info.size)}${x.f.info.rom ? '. ' + t('ld_from_rom') : ''}${x.f.info.shorter ? '. ' + t('ld_shorter') : ''}${x.f.info.sure ? '' : '. ' + t('ld_unsure')}`, 'loadShow', { arg: x.dev })).join(''))}
      ${l.some(x => /^(abl|xbl|tz|hyp|aop|keymaster|devcfg)/.test(x.name)) ? note('alert', '', t('ld_boot'), '', true) : ''}${low ? note('battery', '', t('low_battery', { n: S.env.battery }), '', true) : ''}
      <div class="btns">${btn(t('sure_next_n', { n: l.length }), 'sure', { cls: 'main', arg: 'loadGo', icon: 'flash', off: low })}</div><p class="soft small" style="margin:12px 4px 0">${t('ld_safe')}</p>` : '');
}
function loadMoreSheet() {
  let q = '';
  openSheet(() => t('ld_more'), () => `<label style="display:block;margin:4px 0 12px"><input type="text" id="find" placeholder="${t('search')}" aria-label="${t('search')}" value="${h(q)}" autocomplete="off" autocapitalize="off" spellcheck="false"></label><div class="tiles">${S.parts.here.other.filter(x => everyPart().includes(x) && x.name.toLowerCase().includes(q.trim().toLowerCase())).map(slotTile).join('')}</div>`, { find: v => { q = v; }, more: true });
}
const loadBad = (name, e) => confirmSheet(() => nm(name), () => errText(e), () => btn(t('done'), 'closeSheet', { cls: 'main' }));
async function attach(x, f) { const info = await call('loadCheck', { dev: x.dev, token: f.token }); S.load[x.dev] = { token: f.token, name: f.name, info }; }

// ---- scripts ----
const kept = () => { try { return JSON.parse(S.env.set.scripts || '[]'); } catch (e) { return []; } };
const scriptName = x => (x.split('\n').map(l => l.replace(/^#!.*/, '').replace(/^#\s*/, '').trim()).find(Boolean) || 'sh').slice(0, 40);
function scriptSheet() {
  const o = { text: S.env.set.script || '' };
  openSheet(() => t('sc_t'), () => { const l = kept(); return `<p class="soft">${t('sc_s')}</p><label class="field"><span>${t('sc_label')}</span><textarea id="script" data-in="script" class="mono" rows="7" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="getprop ro.product.model">${h(o.text)}</textarea></label>
    <div class="btns two">${btn(t('sc_open'), 'scOpen', { icon: 'files' })}${btn(t('sc_keep'), 'scKeep', { icon: 'save' })}</div><div class="btns two">${btn(t('sc_check'), 'scCheck', { icon: 'verify' })}${btn(t('cm_run'), 'scRun', { cls: 'main', icon: 'command' })}</div>
    ${l.length ? `<p class="sub">${t('sc_kept')}</p>${l.map((x, i) => `<div class="cmd"><button class="grow link oneline" data-do="scLoad" data-arg="${i}">${h(x.n)}</button><button class="tool red" data-do="scDrop" data-arg="${i}" aria-label="${t('delete')}">${icon('trash')}</button></div>`).join('')}` : ''}<p class="soft small" style="margin-top:14px">${t('sc_care')}</p>`; }, { sc: o });
}
TYPED.script = v => { if (sheet && sheet.sc) sheet.sc.text = v; };

function powerSheet() {
  const s = D().switches;
  openSheet(() => t('rm_t'), () => `<div class="kit power">${[['', 'restart', 'system'], ['recovery', 'recovery', 'recovery'], ['sideload', 'sideload', 'sideload'], ['bootloader', 'bootloader', 'bootloader'], ['fastboot', 'fastbootd', 'fastboot'], s.edl && ['edl', 'edl', 'edl'], ['off', 'power', 'off']].filter(Boolean).map(r => `<button data-do="powerGo" data-arg="${r[0]}"><span class="orb">${icon(r[1])}</span><b>${t('r_' + r[2])}</b></button>`).join('')}</div>`);
}

Object.assign(JOB, { load: 'j_load', script: 'j_script' });
Object.assign(JOB_END, {
  load: x => { S.load = {}; return [t('d_load', { n: x.count }), [t('d_old', { f: h(x.folder) })]]; },
  script: x => [x.code ? t('cm_code', { n: h(x.code) }) : t('d_script'), [], !x.code, btn(t('copy'), 'scCopy', { icon: 'copy' })]
});
Object.assign(DO, {
  power: powerSheet, powerGo(to) { askRestart(to || '', ''); },
  loadOwn(n) { confirmSheet(() => nm(n), () => t('E_OWN_ONLY', { d: nm(n) }), () => btn(t('ld_own_go'), 'loadSaved', { cls: 'main', icon: 'restore' })); }, loadSaved() { closeSheet(); S.partMode = 'save'; draw(); const e = document.getElementById('saved'); if (e) e.scrollIntoView({ block: 'start' }); },
  loadPick(dev) { const more = sheet && sheet.more; need(['root'], async () => { if (!S.parts.here) await readParts(); const x = everyPart().find(y => y.dev === dev); if (!x) return draw(); let f; try { f = await pick(); } catch (e) { return oops(e); } if (!f) return; try { await attach(x, f); draw(); if (more) loadMoreSheet(); } catch (e) { loadBad(x.name, e); } }); },
  loadShow(dev) { const x = loads().find(y => y.dev === dev), i = x.f.info; confirmSheet(() => nm(x.name), () => `${h(x.f.name)}, ${bytes(i.size)} / ${bytes(x.size)}`, () => btn(t('ld_other'), 'loadPick', { cls: 'main', icon: 'load', arg: dev }) + btn(t('ld_out'), 'loadOut', { icon: 'close', arg: dev })); },
  loadOut(dev) { delete S.load[dev]; closeSheet(); draw(); }, loadMore() { need(['root'], async () => { if (!S.parts.here) await readParts(); if (S.parts.here) loadMoreSheet(); }); },
  loadMany() {
    need(['root'], async () => {
      if (!S.parts.here) await readParts();
      let l; try { l = await new Promise((ok, no) => { const id = String(nextId++); pending[id] = [ok, no]; Native.pickMany(id); }); } catch (e) { return oops(e); }
      if (!l || !l.length) return;
      const slot = S.parts.here.slot, all = everyPart(), bad = []; let n = 0;
      for (const f of l) {
        // The file's name says where it belongs: abl_a.img, modem_b.bin, or boot.img for the slot that is running.
        const k = f.name.toLowerCase().replace(/\.(img|bin|mbn|elf)$/, '').replace(/ ?\(\d+\)$/, ''), x = all.find(y => y.name.toLowerCase() === k) || all.find(y => y.name.toLowerCase() === k + slot);
        if (!x) { bad.push([f.name, t('ld_no_place')]); continue; }
        if (isOwn(x.name)) { bad.push([f.name, errText({ code: 'E_OWN_ONLY', detail: x.name })]); continue; }
        try { await attach(x, f); n++; } catch (e) { bad.push([f.name, errText(e)]); }
      }
      draw(); if (bad.length) openSheet(() => t('ld_some', { a: n, n: l.length }), () => bad.map(b => row('alert', h(b[0]), b[1], '', { end: ' ' })).join('') + `<div class="btns">${btn(t('done'), 'closeSheet', { cls: 'main' })}</div>`); else toast(t('ld_some', { a: n, n: l.length }));
    });
  },
  loadGo() { const l = loads(); need(['root', 'files', 'notify'], () => start('load', { items: l.map(x => ({ dev: x.dev, token: x.f.token })) }, 'load', l.map(x => ({ dev: 'L:' + x.dev, name: x.name, size: x.f.info.size })))); },
  goLoad() { S.partMode = 'load'; S.backupTab = 'parts'; go('backup'); },
  script: scriptSheet, scOpen() { const o = sheet.sc; picked(async f => { o.text = await call('textFile', { token: f.token }); if (sheet && sheet.sc === o) drawSheet(); }); },
  scKeep() { const x = sheet.sc.text.trim(); if (!x) return; const l = kept().filter(y => y.t !== x); l.unshift({ n: scriptName(x), t: x }); set('scripts', JSON.stringify(l.slice(0, 20))); toast(t('sc_saved')); drawSheet(); },
  scLoad(i) { sheet.sc.text = kept()[i].t; drawSheet(); $('sheet').firstChild.scrollTop = 0; }, scDrop(i) { const l = kept(); l.splice(i, 1); set('scripts', JSON.stringify(l)); drawSheet(); },
  scRun() { const text = sheet.sc.text; if (!text.trim()) return; set('script', text.length > 20000 ? '' : text); need(['shell', 'notify'], () => start('script', { text }, 'script')); },
  scCopy() { Native.copy(W.log.join('\n')); toast(t('copied')); }
});

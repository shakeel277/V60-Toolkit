'use strict';
// Extra safety and diagnostics: boot brick-check before reboot, live A/B slot diff, V60 hardware health snapshot,
// script syntax dry-run (sh -n), partition badges, 30-day off-device backup reminder, and E_MOUNTED auto-guide buttons.

/** Short human badge describing what a partition holds, for Load and Erase tiles. */
function partHint(name) {
  const n = String(name || '').toLowerCase(), b = n.replace(/_[ab]$/, '');
  if (isOwn(n)) return t('ph_lock');
  if (b === 'boot' || b === 'init_boot' || b === 'vendor_boot') return t('ph_kernel');
  if (b === 'recovery') return t('ph_recovery');
  if (b === 'dtbo') return t('ph_hw');
  if (b.startsWith('vbmeta')) return t('ph_verify');
  if (b === 'cache' || b === 'misc') return t('ph_safe');
  if (['system', 'system_ext', 'product', 'vendor', 'odm'].includes(b)) return t('ph_system');
  if (/^(abl|xbl|tz|hyp|aop|keymaster|devcfg|cmnlib|qupfw|uefisecapp|imagefv)/.test(b)) return t('ph_boot');
  return '';
}

/** Gentle reminder card on Home when no backup has been exported off-device in 30+ days. */
function cloudReminder() {
  const hist = (S.history || []).filter(b => b.mine !== false && own(b));
  if (!hist.length) return '';
  const last = +(S.env && S.env.set && S.env.set.lastCloud || 0);
  const days = last ? Math.floor((Date.now() - last) / 864e5) : -1;
  if (last && days < 30) return '';
  return `<div style="margin-top:12px">${note('cloud', t('cl_rem_t'), last ? t('cl_rem_old', { d: days }) : t('cl_rem_never'), btn(t('cl_rem_go'), 'savedTab', { cls: 'slim main', icon: 'cloud' }))}</div>`;
}

// ---- Boot brick-check before reboot ----
function bootCheckSheet() {
  need(['root'], async () => {
    const o = { busy: true, res: null, err: '' };
    openSheet(() => t('bc_t'), () => {
      if (o.busy) return `<div class="busy">${icon('update').replace('"i"', '"i spin"')}<span>${t('bc_busy')}</span></div>`;
      if (o.err) return note('alert', '', o.err, '', true) + `<div class="btns">${btn(t('close'), 'closeSheet', { cls: 'main' })}</div>`;
      const r = o.res, sl = (r.slot || '').replace('_', '').toUpperCase() || '?';
      return `<p class="soft">${t('bc_s', { s: sl })}</p>`
        + note(r.ok ? 'ok' : 'alert', t(r.ok ? 'bc_ok_t' : 'bc_bad_t'), t(r.ok ? 'bc_ok_s' : 'bc_bad_s'), '', !r.ok)
        + r.items.map(x => row(x.ok ? 'ok' : 'alert', nm(x.name), `${x.empty ? t('bc_empty') : h(x.shape)} / ${h(x.want)} (${bytes(x.size)})`, '', { end: x.ok ? good : icon('error').replace('"i"', '"i wrong"') })).join('')
        + `<div class="btns">${r.ok ? btn(t('go'), 'bcReboot', { cls: 'main', icon: 'restart' }) : ''}${btn(t('close'), 'closeSheet', { cls: r.ok ? '' : 'main' })}</div>`;
    }, { bc: o });
    try { o.res = await call('bootCheck'); } catch (e) { o.err = errText(e); }
    o.busy = false;
    if (sheet && sheet.bc === o) drawSheet();
  });
}

// ---- Live Slot A vs Slot B diff ----
function slotDiffOpen() { need(['root', 'notify'], () => start('slotDiff', {}, 'slotDiff')); }

// ---- LG V60 Hardware / Storage Health Snapshot ----
function healthSheet() {
  need(['root'], async () => {
    const o = { busy: true, res: null, err: '' };
    openSheet(() => t('hl_t'), () => {
      if (o.busy) return `<div class="busy">${icon('update').replace('"i"', '"i spin"')}<span>${t('hl_busy')}</span></div>`;
      if (o.err) return note('alert', '', o.err, '', true) + `<div class="btns">${btn(t('close'), 'closeSheet', { cls: 'main' })}</div>`;
      const r = o.res, ufsMap = { '0x01': 'Normal', '0x02': 'Warning', '0x03': 'Critical' };
      const eol = ufsMap[String(r.EOL || '').trim().toLowerCase()] || (r.EOL || t('unknown'));
      const full = +r.CHG || 0, des = +r.DES || 0, soh = full > 0 && des > 0 ? Math.min(100, Math.round(full * 100 / des)) + '%' : '';
      const ds = (r.UNL === '0') ? t('pf_lock_yes') : (r.UNL === '1') ? t('pf_lock_no') : t('unknown');
      return `<p class="soft">${t('hl_s')}</p><div style="margin-top:8px">`
        + row('battery', t('hl_bat'), [r.HLT, r.CYC ? t('hl_cyc', { n: r.CYC }) : '', soh ? t('hl_soh', { n: soh }) : ''].filter(Boolean).join('. ') || t('unknown'), '', { end: ' ' })
        + row('disk', t('hl_ufs'), `${t('hl_eol')}: ${h(eol)}${r.LFA ? ` (A: ${h(r.LFA)}, B: ${h(r.LFB || '-')})` : ''}`, '', { end: ' ' })
        + row('finger', t('hl_drm'), r.drm ? (r.drm === 'empty' ? t('bc_empty') : h(r.drm)) : t('unknown'), '', { end: r.drm === 'empty' ? icon('error').replace('"i"', '"i wrong"') : r.drm ? good : ' ' })
        + row('chip', t('hl_persist'), r.persist ? (r.persist === 'empty' ? t('bc_empty') : h(r.persist)) : t('unknown'), '', { end: r.persist === 'empty' ? icon('error').replace('"i"', '"i wrong"') : r.persist ? good : ' ' })
        + row('unlock', t('pf_lock'), `${ds}${r.VBT ? ` (${h(r.VBT)})` : ''}`, '', { end: ' ' })
        + `</div><div class="btns">${btn(t('nt_again'), 'healthOpen', { icon: 'update' })}${btn(t('close'), 'closeSheet', { cls: 'main' })}</div>`;
    }, { hl: o });
    try { o.res = await call('health'); } catch (e) { o.err = errText(e); }
    o.busy = false;
    if (sheet && sheet.hl === o) drawSheet();
  });
}

// ---- Script syntax dry-run (sh -n) ----
async function scCheck() {
  const text = sheet && sheet.sc ? sheet.sc.text : '';
  if (!text.trim()) return toast(t('E_COMMAND'));
  try {
    const r = await call('scriptCheck', { text });
    if (r.ok) toast(t('sc_ok'));
    else confirmSheet(() => t('sc_bad_t'), () => `<code>${h(r.text)}</code>`, () => btn(t('done'), 'closeSheet', { cls: 'main' }));
  } catch (e) { oops(e); }
}

Object.assign(JOB, { slotDiff: 'j_slotDiff' });
Object.assign(JOB_END, {
  slotDiff: x => {
    const items = x.items || [], diffs = items.filter(i => i.status === 'diff').length;
    const list = items.map(i => `<div class="tile ${i.status === 'same' ? 'same' : 'diff'}"><b>${nm(i.base)}</b><span>${t('cmp_' + i.status)}</span></div>`).join('');
    return [diffs ? t('sd_some', { a: diffs, n: items.length }) : t('sd_all', { n: items.length }), [`<div class="tiles" style="margin-top:12px">${list}</div>`], true];
  }
});

Object.assign(DO, {
  bootCheck: bootCheckSheet,
  bcReboot() { closeSheet(); askRestart('', ''); },
  slotDiff: slotDiffOpen,
  healthOpen: healthSheet,
  scCheck,
  toFastbootdHere() { closeWork(); doRestart('', 'fastboot'); }
});

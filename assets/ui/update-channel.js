'use strict';
// Beta is an explicit preference, not a second automatic download.
const updateWords = (en, ur) => S.lang === 'ur' ? ur : en;
let updateChannelSaving = false;
const sameUpdateOffer = (a, b) => !!a && !!b && a.code === b.code && a.file === b.file && a.channel === b.channel && a.sha256.toLowerCase() === b.sha256.toLowerCase();
function updateValid(u) {
  return !!u && typeof u === 'object' && Number.isInteger(u.code) && u.code > 0 && u.code <= 2147483647
    && Number.isInteger(u.size) && u.size > 0 && u.size <= 64 * 1024 * 1024
    && typeof u.version === 'string' && u.version.trim().length > 0 && u.version.length <= 100
    && typeof u.file === 'string' && u.file.length <= 200 && u.file.endsWith('.apk') && /^[A-Za-z0-9._-]+\.apk$/.test(u.file)
    && typeof u.sha256 === 'string' && u.sha256.length === 64 && /^[0-9A-Fa-f]{64}$/.test(u.sha256);
}
function betaEnabled(d) { return !d || !d.switches || d.switches.betaChannel !== false; }
function updateChoice(d, settings) {
  const stable = d && updateValid(d.update) ? d.update : null, beta = d && updateValid(d.betaUpdate) ? d.betaUpdate : null;
  return betaEnabled(d) && settings && settings.updateChannel === 'beta' && beta && (!stable || beta.code > stable.code)
    ? { ...beta, channel: 'beta', must: false } : stable ? { ...stable, channel: 'stable' } : null;
}
function updateCandidate(d, settings, installedCode) {
  const u = updateChoice(d, settings);
  return u && u.code > installedCode ? { ...u, version: u.channel === 'beta' ? u.version + ' (Beta)' : u.version } : null;
}
function updateChannelRow() {
  const enabled = betaEnabled(D()), beta = enabled && S.env && S.env.set && S.env.set.updateChannel === 'beta';
  return row('update', updateWords('Update channel', 'Update channel'), beta ? 'Beta' : 'Stable', enabled ? 'updateChannelOpen' : '');
}
function updateChannelSheet() {
  if (!betaEnabled(D())) return toast(updateWords('Beta channel disabled by owner', 'Beta channel owner ne band kiya hai'));
  const beta = S.env.set.updateChannel === 'beta', u = updateChoice(D(), S.env.set);
  const choice = (value, label, description) => `<button class="pick" role="radio" aria-checked="${(beta ? 'beta' : 'stable') === value}" data-do="updateChannelSet" data-arg="${value}"><i></i><span class="grow"><b>${label}</b><span>${description}</span></span></button>`;
  openSheet(() => updateWords('Update channel', 'Update channel'), () =>
    `<div role="radiogroup">${choice('stable', 'Stable', updateWords('Recommended: only regular releases.', 'Behtar: sirf aam releases.'))}${choice('beta', 'Beta', updateWords('Try newer test releases when the owner publishes them.', 'Owner test release publish kare to use azmayein.'))}</div>`
    + (beta && (!u || u.channel !== 'beta') ? note('notice', '', updateWords('No newer beta is published. Stable releases still work.', 'Abhi naya beta publish nahi hua. Stable releases milti rahengi.')) : '')
    + note('verify', '', updateWords('Both channels verify the APK. Switching back to Stable will never downgrade your installed app; wait for a newer stable release.', 'Dono channels APK verify karte hain. Stable par wapas jane se purana version install nahi hoga; agle stable release ka intezar karein.'))
    + `<div class="btns">${btn(t('done'), 'closeSheet', { cls: 'main' })}</div>`);
}
Object.assign(DO, {
  updateChannelOpen: updateChannelSheet,
  async updateChannelSet(value) {
    if (!['stable', 'beta'].includes(value) || S.update === 'busy' || updateChannelSaving || value === 'beta' && !betaEnabled(D())) return;
    if (value === 'beta' && S.env.set.updateChannel !== 'beta') {
      return openSheet(() => updateWords('Join Beta', 'Beta join karein'), () =>
        note('alert', '', updateWords('Beta releases may contain bugs. Switching back cannot reinstall an older version over a newer beta.', 'Beta mein bugs ho sakte hain. Stable par wapas jane se naye beta par purana version install nahi hoga.'), '', true)
        + `<div class="btns">${btn(updateWords('Join Beta', 'Beta join karein'), 'updateChannelApply', { arg: 'beta', cls: 'main' })}${btn(t('cancel'), 'updateChannelOpen')}</div>`);
    }
    return DO.updateChannelApply(value);
  },
  async updateChannelApply(value) {
    if (!['stable', 'beta'].includes(value) || S.update === 'busy' || updateChannelSaving || value === 'beta' && !betaEnabled(D())) return;
    updateChannelSaving = true;
    // Don't reopen a sheet the user dismissed while a settings write was in flight.
    const opened = typeof sheet === 'undefined' ? undefined : sheet;
    try {
      await call('set', { key: 'updateChannel', value });
      S.env.set.updateChannel = value; S.offered = null; S.update = '';
      draw();
      if (typeof sheet === 'undefined' || sheet === opened) updateChannelSheet();
      // The main app's periodic checks continue using the chosen channel.
      await readCloud(true);
    } catch (e) { oops(e); }
    finally { updateChannelSaving = false; }
  },
  async install() {
    if (S.preview || S.env && S.env.previewOnly || S.update === 'busy' || updateChannelSaving) return;
    const current = newer(), offered = typeof sheet !== 'undefined' && sheet && sheet.updateOffer;
    const u = offered || current;
    if (!u) return;
    if (!sameUpdateOffer(u, current)) {
      // A poll changed the offer while the old dialog was visible; show the actual new version instead.
      if (offered) closeSheet();
      S.offered = null; draw();
      oops({ code: 'E_BAD_UPDATE' });
      await readCloud(true); return;
    }
    S.update = 'busy'; draw();
    try { await call('install', { code: u.code, file: u.file, sha256: u.sha256, channel: u.channel }); }
    catch (e) {
      oops(e);
      if (e && ['E_BAD_UPDATE', 'E_NO_UPDATE'].includes(e.code)) {
        if (typeof sheet !== 'undefined' && sheet && sheet.updateOffer) closeSheet();
        S.offered = null;
        await readCloud(true);
      }
    }
    finally { S.update = ''; draw(); }
  }
});

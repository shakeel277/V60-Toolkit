'use strict';
window.draw = draw;
(async () => {
  const at = performance.now(); S.env = await call('env'); const s = S.env.set;
  if (TEXT[s.lang]) S.lang = s.lang;
  S.hidden = s.notice || '';
  const c = await call('cloud', {}).catch(() => null); if (c && c.data) S.cloud = merge(c.data);
  if (s.look) try { const l = JSON.parse(s.look); for (const k in S.look) if (typeof l[k] === typeof S.look[k]) S.look[k] = l[k]; if (!DESIGNS.some(x => x[0] === S.look.design)) S.look.design = 'classy'; if (isLight(S.look.design)) { S.look.light = S.look.design; S.look.design = 'classy'; if (!l.mode) S.look.mode = 'light'; } if (!isLight(S.look.light)) S.look.light = 'pearl'; if (!['dark', 'light', 'auto'].includes(S.look.mode)) S.look.mode = 'dark'; if (!DASHES.includes(S.look.dash)) S.look.dash = 'duo'; if (s.dash52 !== '1') { S.look.dash = 'duo'; set('dash52', '1'); set('look', JSON.stringify(S.look)); } } catch (e) { /* unreadable: keep the standard look */ } else { set('dash52', '1'); startLook(); if (matchMedia('(prefers-reduced-motion:reduce)').matches) S.look.motion = false; }
  mood();
  const splash = $('splash'), end = () => { splash.classList.add('bye'); setTimeout(() => { splash.remove(); offerUpdate(); }, S.look.motion ? 300 : 0); draw(); enter(1); };
  const j = await call('job').catch(() => null);
  if (S.look.motion && !j) { splash.innerHTML = LOGO_MARK; setTimeout(end, Math.max(0, 1050 - (performance.now() - at))); } else end();
  if (j) { W = newWork(j.kind, {}, []); j.events.forEach(onJob); if (j.bytes) onJob(j.bytes); if (j.end) onDone(j.end); else { drawWork(); beat(); } mood(); }
  if (s.root === '1' && S.env.mode !== 'root') await call('askRoot').catch(() => null);
  await refresh(); readUsb(); readOnline(); readCloud(true);
  // While the app is open: new posts, notices and updates every three minutes, and the online number every five.
  setInterval(() => { if (!document.hidden && !W) readCloud(true); }, 180000); setInterval(() => { if (!document.hidden && !W) readOnline(); }, 300000);
})().catch(oops);

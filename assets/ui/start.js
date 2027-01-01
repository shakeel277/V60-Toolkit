"use strict";
window.draw = draw;
const startupCoverDone = () => { const cover = $('splash'); if (cover) cover.remove(); };
(async () => {
  // Only local preferences and the cached owner settings are needed to paint.
  // Never hold the first frame for a logo animation or a fixed delay.
  S.env = await call('env'); const s = S.env.set;
  if (TEXT[s.lang]) S.lang = s.lang;
  S.hidden = s.notice || '';
  const c = await call('cloud', {}).catch(() => null); if (c && c.data) S.cloud = merge(c.data);
  restoreLookSettings(s); mood();
  const j = await call('job').catch(() => null);
  // Restore an in-progress job before exposing the interface, so it never flashes Home first.
  if (j) { W = newWork(j.kind, {}, []); j.events.forEach(onJob); if (j.bytes) onJob(j.bytes); if (j.end) onDone(j.end); else { drawWork(); beat(); } mood(); }
  draw(); startupCoverDone(); offerUpdate();
  if (s.root === '1' && S.env.mode !== 'root') await call('askRoot').catch(() => null);
  await refresh(); readUsb(); readOnline(); readCloud(true);
  // Keep published notices and online counts fresh while the app is open.
  setInterval(() => { if (!document.hidden && !W) readCloud(true); }, 180000); setInterval(() => { if (!document.hidden && !W) readOnline(); }, 300000);
})().catch(e => { startupCoverDone(); oops(e); });

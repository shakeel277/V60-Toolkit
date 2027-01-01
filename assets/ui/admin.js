'use strict';
// The owner's panel. It edits a draft; publishing writes the draft to the website, where every app reads it.
// The GitHub token stays on the Android side: this page hands it over once and never gets it back.
const Admin = (() => {
  const PARTS = [['owner', 'owner', 'ad_owner'], ['links', 'link', 'ad_links'], ['places', 'website', 'ad_places'], ['posts', 'posts', 'ad_posts'], ['notice', 'notice', 'ad_notice'], ['policies', 'policy', 'ad_policies'], ['donate', 'donate', 'ad_donate'], ['update', 'app', 'ad_update'], ['look', 'look', 'ad_look'], ['switches', 'switches', 'ad_switches']];
  const TOKEN_URL = 'https://github.com/settings/personal-access-tokens/new?name=V60-Toolkit&description=Publishes+V60+Toolkit+data&expires_in=366&contents=write';
  const aw = (en, ur) => S.lang === 'ur' ? ur : en;
  const demo = () => !!(S.env && S.env.previewOnly);
  const saveLabel = () => demo() ? aw('Save on this phone', 'Is phone par save karein') : t('ad_publish');
  const GROUPS = [
    [['owner', 'links', 'places'], ['Profile & links', 'Profile aur links'], ['Edit the identity and destinations users see', 'Users ko nazar aane wali profile aur links badlein']],
    [['posts', 'notice', 'policies', 'donate'], ['Community & content', 'Community aur content'], ['Manage information, announcements and donations', 'Maloomat, notices aur donations manage karein']],
    [['look', 'switches'], ['Appearance & features', 'Design aur features'], ['Choose default designs, apply a dashboard once to all users, and manage features', 'Default design, sab users ko ek baar apply, aur features manage karein']],
    [['update'], ['App releases', 'App releases'], ['Manage Stable and Beta updates', 'Stable aur Beta updates manage karein']]
  ];
  let A = null, saveTimer, pendingDraft, saveChain = Promise.resolve(), crop = null;
  const el = () => $('admin'), copy = x => JSON.parse(JSON.stringify(x));
  const only = d => { const o = {}; for (const p of PARTS) o[p[0]] = d[p[0]]; o.betaUpdate = d.betaUpdate || null; o.placeStash = d.placeStash || {}; return copy(o); };
  const differs = k => JSON.stringify(A.draft[k]) !== JSON.stringify(A.base[k]);
  const changed = () => PARTS.filter(p => differs(p[0]) || p[0] === 'update' && differs('betaUpdate') || p[0] === 'places' && differs('placeStash')).map(p => p[0]);
  const queueDraft = text => { saveChain = saveChain.then(() => call('draft', { text })).catch(oops); return saveChain; };
  function flushDraft() {
    clearTimeout(saveTimer);
    if (pendingDraft !== undefined) { const snapshot = pendingDraft; pendingDraft = undefined; return queueDraft(snapshot); }
    return saveChain;
  }
  function keep() {
    if (!A || !A.draft) return;
    const data = { ...A.draft };
    // A picked APK token is only valid in this session; keep the other edits, not an unpublishable upload.
    if (A.apk) data[A.apkKey] = A.base[A.apkKey];
    pendingDraft = Object.keys(data).some(k => JSON.stringify(data[k]) !== JSON.stringify(A.base[k])) ? JSON.stringify({ rev: A.rev, data }) : null;
    clearTimeout(saveTimer); saveTimer = setTimeout(flushDraft, 400);
  }
  const publishing = () => !!(A && A.pub && !A.pub.end);
  function updatePublishButton() {
    if (!A || !A.draft) return;
    const b = el().querySelector('[data-do=adPublish]');
    if (!b) return;
    const n = changed().length; b.disabled = !n || A.busy || publishing();
    const span = b.querySelector('span');
    if (span) span.textContent = saveLabel() + (n ? ' (' + n + ')' : '');
  }

  async function open() {
    if (A && S.preview) { DO.leavePreview(); return; }
    if (A && !el().hidden) return;
    try {
      await flushDraft();
      const st = await call('adminState');
      A = { view: demo() ? 'board' : st.exists ? 'lock' : 'steps', step: 1, st, form: demo() ? {} : { token: '', repo: st.home, pass: '', pass2: '', old: '' }, busy: false };
      if (demo() || st.open) return load();
      show(1); if (st.exists && st.finger) DO.adFinger();
    } catch (e) { A = null; oops(e); }
  }
  /** This phone runs a newer app than the one the users get. */
  const minimum = k => Math.max(A.base.update ? A.base.update.code : 0, k === 'betaUpdate' && A.base.betaUpdate ? A.base.betaUpdate.code : 0);
  const mine = (k = 'update') => !demo() && !!A.base && !A.apk && S.env.code > minimum(k);
  const news = (r, k) => ({ version: r.version, code: r.code, size: r.size, file: '', sha256: '', must: k === 'update' && !!(A.draft[k] && A.draft[k].must), text: r.code === WHATSNEW.code && !(A.draft[k] && A.draft[k].code === r.code) ? copy(WHATSNEW.text) : (A.draft[k] && A.draft[k].text) || { en: '', ur: '' } });
  const staged = k => A.apk && A.apkKey === k;
  function stage(r, token, k) {
    if (r.code <= minimum(k)) { toast(t('ap_old', { v: h(String(minimum(k))) })); return false; }
    if (A.apk && A.apkKey !== k) A.draft[A.apkKey] = copy(A.base[A.apkKey]);
    A.apk = token; A.apkKey = k; A.release = null; A.draft[k] = news(r, k); keep(); draw(); return true;
  }

  const releaseTrack = k => k === 'betaUpdate' ? 'beta' : 'stable';
  const digest = s => typeof s === 'string' && /^[0-9a-fA-F]{64}$/.test(s) && s.length === 64;
  function releaseReady() {
    const x = A && A.release, u = A && A.apk && A.draft[A.apkKey], r = x && x.report;
    return !!(u && r && x.token === A.apk && x.key === A.apkKey && r.ready === true
      && r.revision === A.rev && r.track === releaseTrack(A.apkKey) && r.code === u.code && r.version === u.version && r.size === u.size
      && typeof r.packageName === 'string' && r.packageName.length > 0 && digest(r.sha256)
      && Array.isArray(r.signerSha256) && r.signerSha256.length > 0 && r.signerSha256.every(digest)
      && (r.originalSignerVerified === true && digest(r.baselineSha256) || r.originalSignerVerified === null && r.baseline === 'none'));
  }
  const releaseVersion = u => u ? `${h(u.version || aw('Unknown','Maloom nahi'))} (#${h(u.code || '?')})` : aw('None', 'Koi nahi');
  const releaseRow = (label, body, state) => `<div class="row" style="padding:10px 0"><span class="orb">${icon(state === 'ok' ? 'verify' : state === 'bad' ? 'alert' : 'app')}</span><span class="grow"><b>${label}</b><span style="overflow-wrap:anywhere;word-break:break-word">${body}</span></span></div>`;
  function releaseChecklist() {
    if (!A || !A.base) return '';
    const local = demo(), candidate = A.apk && A.draft[A.apkKey], x = A.release, r = x && x.report, ready = !local && releaseReady();
    const unknown = aw('Not verified', 'Verify nahi hua'), title = aw('Release Manager', 'Release Manager');
    const rows = [
      releaseRow(aw('Current Stable', 'Maujooda Stable'), r ? releaseVersion(r.stableCode ? {version:r.stableVersion,code:r.stableCode} : null) : releaseVersion(A.base.update), r ? 'ok' : ''),
      releaseRow(aw('Current Beta', 'Maujooda Beta'), r ? releaseVersion(r.betaCode ? {version:r.betaVersion,code:r.betaCode} : null) : releaseVersion(A.base.betaUpdate), r ? 'ok' : '')
    ];
    if (local) {
      rows.push(releaseRow(aw('Candidate on this phone','Is phone ka candidate'), releaseVersion({version:S.env.version,code:S.env.code}), ''),
        releaseRow(aw('Original public signing key','Asli public signing key'), aw('Unknown — preview package is not proof of release signing.', 'Maloom nahi — preview APK asli release signing ka saboot nahi.'), ''),
        releaseRow(aw('APK hash and published baseline','APK hash aur published baseline'), aw('Unavailable in local demo. No APK will be uploaded.', 'Local demo mein available nahi. APK upload nahi hogi.'), ''));
    } else {
      rows.push(releaseRow(aw('Candidate and channel', 'Candidate aur channel'), candidate ? releaseVersion(candidate) + ' · ' + (A.apkKey === 'betaUpdate' ? 'Beta' : 'Stable') : aw('Choose a signed APK first','Pehle signed APK chunein'), ready ? 'ok' : ''),
        releaseRow(aw('Package identity', 'Package identity'), ready ? h(r.packageName) : unknown, ready ? 'ok' : ''),
        releaseRow(aw('APK size & SHA-256', 'APK size aur SHA-256'), ready ? `${bytes(r.size)}<br><code style="overflow-wrap:anywhere;word-break:break-all">${h(r.sha256)}</code>` : unknown, ready ? 'ok' : ''),
        releaseRow(aw('Signing certificate SHA-256','Signing certificate SHA-256'), ready ? r.signerSha256.map(s=>`<code style="overflow-wrap:anywhere;word-break:break-all">${h(s)}</code>`).join('<br>') : unknown, ready ? 'ok' : ''),
        releaseRow(aw('Published signing baseline', 'Published signing baseline'), ready ? r.originalSignerVerified === true ? aw('Exact match to current public APK', 'Maujooda public APK se exact match') + ' · ' + h(r.baseline) + `<br><code style="overflow-wrap:anywhere;word-break:break-all">${h(r.baselineSha256)}</code>` : aw('No previously published APK to compare. Candidate matches installed app key only.', 'Compare ke liye pehli public APK nahi. Candidate sirf installed app key se match hai.') : unknown, ready && r.originalSignerVerified === true ? 'ok' : ''),
        releaseRow(aw('Release code / promotion rule','Release code / promotion rule'), ready ? r.promotion === 'same-beta' ? aw('Exact existing Beta APK; eligible for Stable promotion.', 'Existing Beta APK exact match; Stable promote kar sakte hain.') : r.promotion === 'beta-ahead' ? aw('Stable can update; Beta users with a higher code stay on Beta.', 'Stable update ho sakta hai; zyada code wale Beta users Beta par rahenge.') : aw('Version code is eligible for the selected channel.', 'Version code selected channel ke liye sahi hai.') : unknown, ready ? 'ok' : ''));
    }
    const status = local ? note('alert','',aw('Local demonstration only. Original public signing cannot be verified here.','Sirf local demo. Asli public signing yahan verify nahi ho sakti.'))
      : x && x.busy ? note('update','',aw('Verifying the APK and public baseline — no upload.','APK aur public baseline verify ho rahe hain — upload nahi.'))
      : x && x.error ? note('alert','',h(x.error), '', true)
      : ready ? note(r.originalSignerVerified === true ? 'verify' : 'alert','',r.originalSignerVerified === true ? aw('Ready for manual review. The candidate is checked again when publishing.', 'Manual review ke liye ready. Publish par candidate dobara check ho ga.') : aw('First release: no public signer baseline. Review the certificate before publishing.', 'Pehli release: public signer baseline nahi. Publish se pehle certificate check karein.'))
      : note('app','',aw('Verification is read-only and does not publish anything.','Verification read-only hai; kuch publish nahi hota.'));
    return `<section class="gl pad" style="margin:12px 0"><h3>${title}</h3>${rows.join('')}${status}${!local && candidate ? `<div class="btns">${btn(aw('Verify release', 'Release verify karein'),'adReleaseCheck',{icon:'verify',off:!!(x && x.busy)})}</div>` : ''}</section>`;
  }
  async function checkRelease() {
    if (demo() || !A || !A.apk || publishing() || A.release && A.release.busy) return;
    const owner=A, token=A.apk, key=A.apkKey, u=A.draft[key];
    const state={ token, key, busy:true }; A.release=state; draw(); drawSheet();
    try {
      const r=await call('adminReleaseCheck',{ apk:token, apkTrack:releaseTrack(key), code:u.code, version:u.version, size:u.size });
      if (A!==owner || A.apk!==token || A.apkKey!==key || A.release!==state) return;
      state.report=r;
      if (!releaseReady()) throw new Error(aw('Release verification response did not match the selected APK.','Verification selected APK se match nahi hui.'));
    } catch(e) {
      if (A!==owner || A.release!==state) return;
      state.report=null;
      state.error=(e && e.detail) || (e && e.code && typeof errText==='function' ? errText(e) : e && e.message) || aw('Release verification failed.','Release verify nahi hui.');
    } finally {
      if (A===owner && A.release===state) { state.busy=false; draw(); drawSheet(); }
    }
  }
  function updatePart(k) {
    const beta = k === 'betaUpdate', u = A.draft[k], was = A.base[k];
    if (demo()) return `<section class="gl pad"><p style="font-weight:650">${was ? t('ap_now', { v: h(was.version) }) : t('ap_none')}</p><p class="soft small" style="margin-top:8px">${aw('Release signing, APK selection and publishing are disabled in this local demo.', 'Local demo mein APK chunna, signing aur publish band hain.')}</p></section>`;
    const intro = beta ? updateWords('Only users who explicitly choose Beta receive this update. A beta must have a higher version code than Stable and the previous beta. For the next changed stable release, increase its code again.', 'Sirf Beta choose karne wale users ko yeh update milega. Beta ka version code Stable aur pichle beta se bara ho. Agli changed stable release ka code phir barhayein.') : t('ap_s');
    return `<p class="soft" style="margin:4px 4px 12px">${intro}</p>${beta && A.draft.switches.betaChannel === false ? note('alert','',aw('Beta channel is off. Users will get Stable until it is turned back on.','Beta channel off hai. On hone tak users ko Stable milega.')) : ''}<section class="gl pad"><p style="font-weight:650">${was ? t('ap_now', { v: h(was.version) }) : t('ap_none')}</p><div class="btns">${mine(k) ? btn(t('ap_mine', { v: h(S.env.version) }), 'adMine', { cls: 'main', icon: 'publish', arg: k }) : ''}${btn(t('ap_pick'), 'adApk', { icon: 'app', arg: k })}</div>${staged(k) ? note('ok', '', t('ap_ready', { v: h(u.version), s: bytes(u.size) })) : ''}${u ? (beta ? '' : toggle(u.must === true, 'alert', t('ap_must'), t('ap_must_s'), 'adMust')) + both(k + '.text', t('ap_notes'), { long: true, max: 1500 }) + `<div class="btns">${btn(t('ap_clear'), 'adNoUpdate', { cls: 'red', arg: k })}</div>` : ''}</section>`;
  }
  async function load() {
    A.busy = true; draw();
    try {
      const r = await call('adminLoad'), m = merge(r.data); A.rev = m.rev; A.time = m.time; A.base = only(m); A.draft = copy(A.base); A.apk = null; A.release = null;
      const kept = await call('draft', {}); if (kept) { const k = JSON.parse(kept); if (k.rev === A.rev) { A.draft = { ...A.draft, ...k.data }; toast(t('ad_restored')); } else call('draft', { text: null }).catch(oops); }
      if (demo()) { A.draft.update = copy(A.base.update); A.draft.betaUpdate = copy(A.base.betaUpdate); S.cloud = merge(r.data); }
      A.view = 'board'; if (!demo()) readOnline();
    } catch (e) {
      if (demo()) { A.busy = false; close(); oops(e); return; }
      if (e && e.code === 'E_LOCKED') A.view = 'lock'; oops(e);
    }
    A.busy = false; show(1);
  }
  function show() { draw(); el().scrollTop = 0; }
  function close() { flushDraft(); restorePreviewLook(); A = null; el().hidden = true; el().innerHTML = ''; draw2(); }
  const draw2 = () => window.draw();
  function back() { if (!A) return false; if (publishing() || A.busy) return true; if (el().hidden) { DO.leavePreview(); return true; } if (['board', 'lock', 'steps'].includes(A.view)) { if (A.view === 'steps' && A.step > 1) { A.step--; show(-1); } else close(); } else { A.view = 'board'; show(-1); } return true; }

  // ---- form pieces ----
  const at = path => path.split('.').reduce((o, k) => (o == null ? o : o[k]), path.startsWith('form.') ? A : A.draft);
  function put(path, v) {
    if (typeof path !== 'string') return;
    const k=path.split('.'); if (k.some(x => !x || ['__proto__','prototype','constructor'].includes(x))) return;
    if (demo() && (k[0] === 'form' || k[0] === 'update' || k[0] === 'betaUpdate')) return;
    const last=k.pop(); let o=path.startsWith('form.') ? A : A.draft;
    for(const x of k) { if(Array.isArray(o) && (!/^\d+$/.test(x) || Number(x)>=o.length)) return; if(!o || typeof o!=='object') return; o=o[x] === undefined || o[x] === null ? (o[x]={}) : o[x]; }
    if (o && typeof o==='object') o[last]=v;
  }
  const field = (path, label, o = {}) => `<label class="field"><span>${label}</span>${o.long ? `<textarea data-b="${path}" maxlength="${o.max || 6000}" rows="${o.rows || 4}">${h(at(path) || '')}</textarea>` : `<input type="${o.type || 'text'}" data-b="${path}" id="${o.id || ''}" value="${h(at(path) || '')}" maxlength="${o.max || 200}" placeholder="${h(o.ph || '')}" autocomplete="off" autocapitalize="${o.type || o.raw ? 'off' : 'sentences'}" spellcheck="false">`}${o.hint ? `<small>${o.hint}</small>` : ''}</label>`;
  const both = (path, label, o = {}) => field(path + '.en', `${label}, ${t('fd_en')}`, o) + field(path + '.ur', `${label}, ${t('fd_ur')}`, { ...o, hint: o.hint === undefined ? t('ur_hint') : o.hint });
  const chips = (path, list, name) => `<div class="chips">${list.map(x => `<button class="chip" data-do="adSet" data-arg="${path}=${x}" aria-pressed="${at(path) === x}" aria-label="${x}">${name ? name(x) : icon(x)}</button>`).join('')}</div>`;
  const list = (key, inner, name) => {
    const entries = A.draft[key], count = entries.filter(x => x.on !== false).length;
    const tools = (key, i) => `<div class="ad-list-actions">${btn(t('move_up'), 'adMove', { icon: 'up', arg: `${key}:${i}:-1`, off: i === 0, cls: 'slim' })}${btn(t('move_down'), 'adMove', { icon: 'down', arg: `${key}:${i}:1`, off: i === entries.length - 1, cls: 'slim' })}<button class="tool red" data-do="adAsk" data-arg="${key}:${i}" aria-label="${t('item_delete')}">${icon('trash')}<span>${t('item_delete')}</span></button></div>`;
    return `<div class="ad-list-head"><div><h3>${entries.length} ${aw('items', 'items')}</h3><p class="soft small">${count} ${t('on')} • ${entries.length - count} ${t('off')}</p></div>${btn(t('add'), 'adAdd', { icon: 'add', arg: key, cls: 'main' })}</div>`
      + (entries.length ? entries.map((x, i) => {
        const openIt = A.item === i, on = x.on !== false, title = h(name(x)) || aw('Untitled item', 'Bina naam item');
        return `<section class="gl item ad-list-card" data-item-index="${i}"><div class="ad-list-top"><button class="grow name" data-do="adItem" data-arg="${i}" aria-expanded="${openIt}"><b>${title}</b>${x.url || x.value ? `<span>${h(x.url || x.value)}</span>` : ''}</button><span class="ad-item-status" data-on="${on}">${t(on ? 'on' : 'off')}</span><button class="tool" data-do="adItem" data-arg="${i}" aria-label="${openIt ? t('close') : t('edit')}">${icon(openIt ? 'up' : 'edit')}<span>${openIt ? t('close') : t('edit')}</span></button></div>
          ${toggle(on, 'show', t('fd_show'), '', 'adFlip', `${key}.${i}.on`)}
          ${tools(key, i)}
          ${openIt ? `<div class="ad-list-editor">${inner(`${key}.${i}`, x)}<div class="btns">${btn(t('done'), 'adItem', { arg: i, icon: 'ok', cls: 'main' })}</div></div>` : ''}</section>`;
      }).join('') : `<p class="ad-empty soft">${t('empty_list')}</p>`);
  };
  const placeKeys = ['library', 'guide', 'tools'];
  function placeCard(k, ic) {
    const v = A.draft.places[k] || '', saved = A.draft.placeStash[k] || '', enabled = !!v;
    return `<section class="gl item ad-place-card"><div class="top3">${icon(ic)}<b class="grow">${t('pl_' + k)}</b><span class="ad-item-status" data-on="${enabled}">${t(enabled ? 'on' : 'off')}</span></div>`
      + toggle(enabled, 'show', t('fd_show'), '', 'adPlaceToggle', k)
      + field(enabled ? 'places.' + k : 'placeStash.' + k, t('fd_url'), { type: 'url', ph: 'https://', hint: !enabled && saved ? aw('Stored while off; not shown to users.', 'Off hone par save hai; users ko nahi dikhaya jata.') : '' })
      + `<div class="btns two">${btn(t('pl_back'), 'adSet', { cls: 'slim', icon: 'undo', arg: `places.${k}=${DEFAULTS.places[k]}` })}${btn(t('item_delete'), 'adPlaceAsk', { cls: 'slim red', icon: 'trash', arg: k, off: !v && !saved })}</div></section>`;
  }
  const titleOf = p => aw(...p);
  function overviewCard(k) { const p = PARTS.find(x => x[0] === k); return act(p[1], k === 'update' ? aw('Release Manager', 'Release Manager') : t(p[2]), info(k), 'adView', { arg: k, dot: changed().includes(k) }); }
  function applyOwnerLook(l) {
    if (!l || !S.look) return;
    const isDesign = k => DESIGNS.some(x => x[0] === k);
    S.look.design = isDesign(l.design) && !LIGHT.includes(l.design) ? l.design : S.look.design;
    S.look.light = LIGHT.includes(l.light) ? l.light : LIGHT.includes(l.design) ? l.design : S.look.light;
    S.look.mode = ['dark','light','auto'].includes(l.mode) ? l.mode : LIGHT.includes(l.design) ? 'light' : S.look.mode;
    if (DASHES.includes(l.dash)) S.look.dash = l.dash;
    if (typeof mood === 'function') mood();
  }
  function rolloutPending() {
    return !!(A && A.draft && A.draft.look && A.draft.look.rollout && A.draft.look.rollout.rev === Number(A.rev) + 1);
  }
  function lookSnapshot() {
    const l = A.draft.look;
    return {rev:Number(A.rev)+1, design:l.design, light:l.light, mode:l.mode, dash:l.dash};
  }
  function syncQueuedLook() {
    if (rolloutPending()) A.draft.look.rollout = lookSnapshot();
  }
  function draftName(id, kind, fallback) {
    const a = A.draft.look && A.draft.look.appearance, names = a && a[kind];
    return typeof (names && names[id]) === 'string' && names[id].trim() ? names[id].trim().slice(0,36) : fallback;
  }
  function appearancePanel() {
    const label=aw('Dashboard text and design names','Dashboard text aur design names');
    const help=aw('This text and display names apply to all themes after publishing. Blank fields keep the built-in name. IDs and tool actions never change.','Publish ke baad text aur display names sab themes par apply honge. Khali field default name rakhegi. IDs aur tool actions same rahenge.');
    const group=(kind,choices)=>choices.map(x=>field('look.appearance.'+kind+'.'+x[0],x[1],{max:36,ph:x[1],hint:aw('ID: ','ID: ')+x[0]})).join('');
    return '<section class="gl pad ad-appearance"><h3>'+label+'</h3><p class="soft small">'+help+'</p>'
      + both('look.appearance.title',aw('Dashboard title','Dashboard title'),{max:52,ph:'Command Center'})
      + both('look.appearance.subtitle',aw('Custom message','Custom message'),{max:110,long:true,rows:2})
      + both('look.appearance.badge',aw('Small badge','Chota badge'),{max:28,ph:aw('Optional','Optional')})
      + '<details class="ad-name-list" open><summary>'+aw('Rename all themes','Sab themes ke names badlein')+' ('+DESIGNS.length+')</summary>'+group('themeNames',DESIGNS)+'</details>'
      + '<details class="ad-name-list"><summary>'+aw('Rename all dashboards','Sab dashboard names badlein')+' ('+DASHES.length+')</summary>'+group('dashboardNames',DASHES.map(id=>[id,t('d_'+id)]))+'</details></section>';
  }
  function rolloutPanel() {
    const pending = rolloutPending(), l = A.draft.look, previous = A.base.look && A.base.look.rollout;
    const name = DESIGNS.find(x => x[0] === (l.mode === 'light' ? l.light : l.design));
    const heading = aw('Apply design once to all users','Sab users ko ek baar design apply karein');
    const hint = demo() ? aw('In local demo, nothing is sent to other phones.','Local demo mein dusre phones ko kuch nahi jata.') : aw('Normally these defaults affect new users. Queue a one-time rollout and publish when ready. Existing users receive the selected theme and dashboard once, then they can change either themselves.','Aam tor par defaults naye users ke liye hain. Ek baar apply queue karein aur publish karein. Purane users ko selected design/dashboard ek baar milega, phir user khud badal sakta hai.');
    return '<section class="gl pad ad-look-rollout"><h3>'+heading+'</h3><p class="soft small">'+hint+'</p><div class="ad-look-summary"><b>'+h(draftName(name ? name[0] : l.design,'themeNames',name ? name[1] : l.design))+'</b><span>'+h(draftName(l.dash,'dashboardNames',t('d_'+l.dash)))+' · '+t('md_'+l.mode)+'</span></div>'
      + (pending ? note('ok','',aw('Queued for next publish. Settings above will be used.','Agli publish ke liye ready. Upar wali settings apply hongi.')) : previous ? '<p class="soft small">'+aw('Last rollout revision: ','Aakhri rollout revision: ')+h(previous.rev)+'</p>' : '')
      + '<div class="btns">'+btn(aw('Command Center defaults','Command Center defaults'),'adLookDefaults',{icon:'look'})+btn(pending ? aw('Cancel queued rollout','Queued rollout cancel karein') : heading,pending?'adRolloutCancel':'adRolloutAsk',{cls:pending?'red':'main',icon:pending?'close':'users'})+'</div></section>';
  }
  function restorePreviewLook() {
    if (!A || !A.lookBeforePreview) return;
    Object.assign(S.look, A.lookBeforePreview); A.lookBeforePreview = null;
    if (typeof mood === 'function') mood();
  }

  // ---- views ----
  const VIEW = {
    steps() {
      const f = A.form, s = A.step, head = `<p class="soft">${t('ad_step', { a: s, b: 3 })}: ${t('ad_s' + s)}</p><div class="steps">${[1, 2, 3].map(i => `<i class="${i <= s ? 'on' : ''}"></i>`).join('')}</div>`;
      if (s === 1) return `<h1>${t('ad_setup_t')}</h1><p class="soft" style="margin:6px 0 14px">${t('ad_setup_s')}</p>${head}<section class="gl pad"><h3 style="font-size:19px">${t('ad_t1')}</h3><p class="soft" style="margin-top:6px">${t('ad_t1_s')}</p><ol><li>${t('ad_t1_1')}</li><li>${t('ad_t1_2', { r: h(A.st.home) })}</li><li>${t('ad_t1_3')}</li><li>${t('ad_t1_4')}</li></ol><div class="btns">${btn(t('ad_open_gh'), 'open', { icon: 'github', arg: TOKEN_URL })}${btn(t('ad_have'), 'adStep', { cls: 'main', arg: 2 })}</div></section>`;
      if (s === 2) return head + `<section class="gl pad">${field('form.repo', t('ad_repo'), { hint: t('ad_repo_h', { r: h(A.st.home) }), raw: true })}${field('form.token', t('ad_token'), { type: 'password', hint: t('ad_token_h'), max: 300 })}<div class="btns">${btn(A.busy ? t('ad_checking') : t('ad_check'), 'adCheck', { cls: 'main', icon: 'verify', off: A.busy })}</div></section>`;
      return head + `<section class="gl pad">${note('ok', '', t('ad_checked', { r: h(A.found.repo + '/' + A.found.dir + 'toolkit') }))}${field('form.pass', t('ad_pass'), { type: 'password', hint: t('ad_pass_h'), max: 100 })}${field('form.pass2', t('ad_pass2'), { type: 'password', max: 100 })}<p class="soft small" style="margin-top:14px">${t('ad_pass_s')}</p><div class="btns">${btn(A.busy ? t('ad_checking') : t('ad_finish'), 'adFinish', { cls: 'main', icon: 'password', off: A.busy })}</div></section>`;
    },
    lock() { return `<div style="text-align:center;padding:34px 0 18px"><span class="orb huge">${icon('password')}</span><h1>${t('ad_locked')}</h1><p class="soft" style="margin:6px auto 0">${t(A.st.finger ? 'ad_locked_f' : 'ad_locked_s')}</p>${A.st.finger ? `<div class="btns">${btn(t('ad_finger'), 'adFinger', { cls: 'main', icon: 'finger', off: A.busy })}</div>` : ''}</div><section class="gl pad">${field('form.pass', t('ad_password'), { type: 'password', max: 100, id: 'adpass' })}<div class="btns">${btn(A.busy ? t('ad_checking') : t('ad_unlock'), 'adUnlock', { cls: A.st.finger ? '' : 'main', off: A.busy })}${btn(t('ad_forgot'), 'adForgot')}</div></section>`; },
    board() {
      const c = changed(), o = S.online, count = Object.keys(DEFAULTS.switches).filter(k => A.draft.switches[k] !== false).length;
      const local = demo(), status = local ? aw('Local demo', 'Local demo') : A.rev ? t('ad_live') : t('ad_never');
      const intro = local ? aw('Try all controls. Your demo changes stay on this phone; no users receive them.', 'Sab controls azmayein. Demo changes isi phone tak hain; users ko nahi milte.') : aw('Edit content and defaults, preview your changes, then review and publish.', 'Content aur defaults badlein, preview karein, phir check karke publish karein.');
      const hero = `<section class="gl ad-hero"><div class="ad-hero-tag">${icon(local ? 'phone' : 'verify')}<span>${status}</span></div><h1 class="ad-hero-title">${aw('Owner control center', 'Owner control center')}</h1><p class="soft">${intro}</p><p class="soft small">${A.rev ? t('ad_ver', { n: A.rev, d: when(A.time) }) : local ? '' : h(A.st.repo)}</p><div class="ad-stats"><div class="ad-stat"><b class="num">${c.length}</b><span>${aw('Edited sections', 'Badle sections')}</span></div><div class="ad-stat"><b class="num">${count}/${Object.keys(DEFAULTS.switches).length}</b><span>${aw('Features on', 'Features on')}</span></div><div class="ad-stat"><b class="num">${A.draft.links.filter(x => x.on !== false).length}</b><span>${aw('Active links', 'Active links')}</span></div></div></section>`;
      return `<div class="ad-dashboard">${hero}`
        + (mine() ? `<div class="gl strip" style="margin-bottom:12px">${icon('app')}<div class="grow"><h3>${t('ap_wait_t', { v: h(S.env.version) })}</h3><p class="soft">${t(A.base.update ? 'ap_wait_s' : 'ap_wait_first', { v: A.base.update ? h(A.base.update.version) : '' })}</p>${btn(t('ap_all'), 'adMine', { cls: 'slim main', arg: 'now' })}</div></div>` : '')
        + (!local && o ? `<div class="gl three num" style="margin-top:12px">${[['on_now', o.now], ['on_today', o.today], ['on_all', o.all]].map(x => `<div><b>${Number(x[1]).toLocaleString('en')}</b><span>${t(x[0])}</span></div>`).join('')}</div>` : '')
        + GROUPS.map(([keys, title, caption]) => `<section class="ad-group"><div class="ad-group-head"><h3>${titleOf(title)}</h3><p class="soft small">${titleOf(caption)}</p></div><div class="parts ad-card-grid">${keys.map(overviewCard).join('')}</div></section>`).join('')
        + `<section class="ad-group">${local ? '' : `<div class="ad-group-head"><h3>${aw('Account & security', 'Account aur security')}</h3></div>`}${rows((local ? row('undo', aw('Reset local demo', 'Local demo reset karein'), aw('Restore the sample settings on this phone only', 'Sirf is phone par sample settings wapas karein'), 'adDemoResetAsk') : row('token', t('ad_security'), h(A.st.repo), 'adView', { arg: 'security' })) + (c.length ? row('undo', t('ad_discard'), aw('Discard only unpublished edits', 'Sirf draft changes discard karein'), 'adDiscard') : ''))}</section></div>`;
    },
    owner() { const o = A.draft.owner; return `<section class="gl pad" style="text-align:center"><div class="dp">${o.dp ? `<img src="${h(o.dp)}" alt="">` : `<span>${LOGO_MARK}</span>`}</div><div class="btns${o.dp ? ' two' : ''}" style="margin-top:0">${btn(t('dp_change'), 'adPicture', { icon: 'picture', cls: 'slim', off: false })}${o.dp ? btn(t('dp_remove'), 'adSet', { arg: 'owner.dp=', cls: 'slim' }) : ''}</div></section><section class="gl pad" style="margin-top:12px;padding-top:4px">${field('owner.name', t('fd_name'), { max: 40 })}${both('owner.tagline', t('fd_tagline'), { max: 80 })}${both('owner.bio', t('fd_bio'), { long: true, max: 600 })}</section>`; },
    links() { return list('links', p => `<p class="sub">${t('fd_icon')}</p>${chips(p + '.icon', LINK_ICONS)}${both(p + '.title', t('fd_title'), { max: 40 })}${field(p + '.url', t('fd_url'), { type: 'url', ph: 'https://' })}`, x => two(x.title)); },
    places() { return `<p class="ad-section-intro soft">${t('ad_places_s')} ${aw('Switch off a destination to keep its link saved for later, or delete it to remove the address.', 'Destination off karein to link save rahega, ya address hatane ke liye delete karein.')}</p>` + [['library','library'], ['guide','network'], ['tools','pc']].map(([k,ic]) => placeCard(k,ic)).join(''); },
    posts() { return list('posts', p => `<p class="sub">${t('fd_icon')}</p>${chips(p + '.icon', POST_ICONS)}${both(p + '.title', t('fd_title'), { max: 80 })}${both(p + '.text', t('fd_text'), { long: true })}${field(p + '.url', t('fd_url_o'), { type: 'url', ph: 'https://' })}`, x => two(x.title)); },
    policies() { return list('policies', p => `${both(p + '.title', t('fd_title'), { max: 80 })}${both(p + '.text', t('fd_text'), { long: true, rows: 9, max: 12000 })}`, x => two(x.title)); },
    donate() { return list('donate', p => `<p class="sub">${t('fd_icon')}</p>${chips(p + '.icon', DONATE_ICONS)}${both(p + '.title', t('fd_title'), { max: 40 })}${field(p + '.value', t('fd_value'), { max: 200, raw: true })}${field(p + '.name', t('fd_holder'), { max: 60 })}`, x => two(x.title)); },
    notice() { const n = A.draft.notice; return `<section class="gl pad" style="padding-top:8px">${toggle(n.on, 'notice', t('fd_show'), '', 'adFlip', 'notice.on')}<p class="sub">${t('fd_kind')}</p>${chips('notice.kind', ['info', 'warn'], x => icon(x === 'warn' ? 'alert' : 'notice') + t('k_' + x))}${both('notice.text', t('fd_text'), { long: true, max: 400 })}${field('notice.url', t('fd_url_o'), { type: 'url', ph: 'https://' })}</section>`; },
    update() { return releaseChecklist() + '<h2>Stable</h2>' + updatePart('update') + '<h2>Beta</h2>' + updatePart('betaUpdate') + `<p class="soft small" style="margin:12px 4px">${updateWords('Only one APK may be staged at a time. The other channel stays unchanged. Save and review the changes before publishing.', 'Ek waqt mein sirf ek APK ready kar sakte hain. Dusra channel tabdeel nahi hoga. Publish se pehle changes check karein.')}</p>`; },
    look() {
      const l = A.draft.look, darkDesigns = DESIGNS.filter(x => !LIGHT.includes(x[0])), lightDesigns = DESIGNS.filter(x => LIGHT.includes(x[0]));
      const designGroup = (key, list) => `<div class="designs">${list.map(x => `<button class="demo" data-theme="${x[0]}" data-do="adSet" data-arg="look.${key}=${x[0]}" aria-pressed="${l[key] === x[0]}"><i></i><span>${h(draftName(x[0],'themeNames',x[1]))}</span>${icon('check')}</button>`).join('')}</div>`;
      return `<p class="ad-section-intro soft">${aw('Choose the theme, mode and home dashboard. New users start here; rollouts are optional.', 'Design, mode aur home dashboard choose karein. Naye users isi se start karenge; rollout optional hai.')}</p><section class="gl pad"><p class="sub" style="margin-top:0">${aw('Default mode', 'Default mode')}</p>${chips('look.mode', ['dark','light','auto'], x => icon(x === 'dark' ? 'night' : x === 'light' ? 'day' : 'daynight') + t('md_' + x))}<p class="sub">${aw('Dark theme', 'Dark theme')}</p>${designGroup('design', darkDesigns)}<p class="sub">${aw('Light theme', 'Light theme')}</p>${designGroup('light', lightDesigns)}<p class="sub">${t('dash')}</p>${chips('look.dash', DASHES, x => icon(x) + h(draftName(x,'dashboardNames',t('d_' + x))))}</section>${rolloutPanel()}${appearancePanel()}`;
    },
    switches() {
      const icons = { apps:'apps', library:'library', donate:'donate', online:'users', posts:'posts', kernel:'kernel', other:'cable', pc:'pc', edl:'edl', rom:'rom', tools:'command', load:'load', deviceLab:'phone', hardwareLab:'check', romLab:'rom', problemFinder:'search', betaChannel:'update' };
      const keys = Object.keys(DEFAULTS.switches), groups = [['apps','library','donate','online','posts'], ['kernel','other','pc','edl','rom','tools','load'], ['deviceLab','hardwareLab','romLab','problemFinder','betaChannel','smartRom','smartDownloads','snapshotLab','customDashboard','setupWizard','offlineGuides','discoveryMode'],["moduleManager","updateCenter"],["backupVault","appManager","privacyDashboard","storageAnalyzer"],["batteryTimeline","performanceRecorder","audioLab","smartAlerts","smartProfiles"],["rescueCenter","deviceJournal","firmwareTracker","devicePassport","screenshotStudio"],["personalizationStudio","communityHub"],["homeHeaderText","homeStats","homeBattery","homeStorage","homeRam","homeTemperature","homeQuickActions","homeBackupCoverage","homeCableStatus","homeSummary","homeActivity","homeCommunityNews","homeDeviceDetails","homeSmartAlertCard"]];
      const labels = [aw('Content and community', 'Content aur community'), aw('Phone and recovery tools', 'Phone aur recovery tools'), aw('Labs and update options', 'Labs aur update options'),aw("Root & updates","Root aur updates"),aw("Backup & storage","Backup aur storage"),aw("Performance & monitoring","Performance aur monitoring"),aw("Recovery & device records","Recovery aur device records"),aw("Personalization & community","Design aur community"),aw("Dashboard cards & visibility","Dashboard cards aur visibility")];
      const render = k => toggle(A.draft.switches[k] !== false, icons[k] || 'show', t('x_' + k), t(A.draft.switches[k] !== false ? 'on' : 'off'), 'adFlip', 'switches.' + k);
      return `<p class="ad-section-intro soft">${t('x_s')}</p>` + groups.map((list,i) => { const present = list.filter(k => keys.includes(k)); return present.length ? `<section class="ad-group"><div class="ad-group-head"><h3>${labels[i]}</h3></div><div class="gl pad" style="padding-top:6px;padding-bottom:6px">${present.map(render).join('')}</div></section>` : ''; }).join('') + keys.filter(k => !groups.flat().includes(k)).map(render).join('');
    },
    security() { return `${rows(row('repo', t('sc_repo'), h(A.st.repo), '', { end: ' ' }) + row('lock', t('sc_lock'), t('sc_locks'), 'adLock') + row('token', t('sc_new_token'), '', 'adNewToken') + (A.st.fingerCan ? toggle(A.st.finger, 'finger', t('ad_finger'), t('ad_finger_s'), 'adFingerFlip') : ''))}<section class="gl pad" style="margin-top:12px;padding-top:6px">${field('form.old', t('sc_old'), { type: 'password', max: 100 })}${field('form.pass', t('ad_pass'), { type: 'password', hint: t('ad_pass_h'), max: 100 })}${field('form.pass2', t('ad_pass2'), { type: 'password', max: 100 })}<div class="btns">${btn(t('sc_change'), 'adPassword', { icon: 'password', off: A.busy })}</div></section><div class="btns">${btn(t('sc_remove'), 'adForgot', { cls: 'red', icon: 'trash' })}</div>`; }
  };
  const info = k => { const d = A.draft; return { owner: () => h(d.owner.name), links: () => String(d.links.length), places: () => Object.values(d.places).filter(Boolean).length + ' / 3', posts: () => String(d.posts.length), notice: () => d.notice.on ? t('on') : t('off'), policies: () => String(d.policies.length), donate: () => String(d.donate.length), update: () => d.update ? h(d.update.version) : '-', look: () => { const design = DESIGNS.find(x => x[0] === d.look.design); return design ? design[1] : h(d.look.design || t('unknown')); }, switches: () => Object.keys(d.switches).filter(x => d.switches[x]).length + ' / ' + Object.keys(DEFAULTS.switches).length }[k](); };
  function draw() {
    if (!A) return; const e = el(), y = e.scrollTop, board = !!A.draft && !['steps', 'lock'].includes(A.view), n = board ? changed().length : 0;
    const title = PARTS.concat([['security', '', 'ad_security']]).find(p => p[0] === A.view);
    e.hidden = false;
    e.innerHTML = `<div class="admin-app"><div class="bartop"><button class="tool" data-do="adBack" aria-label="${t('back')}"><span style="transform:scaleX(-1);display:block">${icon('next')}</span></button><h2>${title ? t(title[2]) : t('admin')}</h2><button class="tool" data-do="lang">${S.lang === 'en' ? 'EN' : 'UR'}</button>${board && !demo() ? `<button class="tool" data-do="adLock" aria-label="${t('sc_lock')}">${icon('lock')}</button>` : ''}</div>${demo() ? `<div class="ad-demo-banner">${icon('phone')}<div><b>${aw('LOCAL DEMO · NOT PUBLISHED','LOCAL DEMO · PUBLISH NAHI HOTA')}</b><p class="soft small">${aw('Changes stay on this phone. No login or APK publishing.','Changes isi phone par hain. Login ya APK publish nahi hoga.')}</p></div></div>` : ''}${A.busy && !A.draft && !['steps', 'lock'].includes(A.view) ? `<p class="soft">${t('ad_checking')}</p>` : VIEW[A.view]()}</div>${board ? `<div class="sticky"><div class="btns two">${btn(t('ad_preview'), 'adPreview', { icon: 'show' })}${btn(saveLabel() + (n ? ` (${n})` : ''), 'adPublish', { cls: 'main', icon: demo() ? 'ok' : 'publish', off: !n || A.busy || publishing() })}</div></div>` : ''}`;
    e.scrollTop = y;
  }

  // ---- the picture ----
  async function picture() {
    try {
      const f = await pick(); if (!f) return; const r = await call('image', { token: f.token }), im = new Image(); im.src = r.src; await im.decode();
      const B = 260, min = B / Math.min(im.naturalWidth, im.naturalHeight); crop = { im, min, zoom: 1, x: (B - im.naturalWidth * min) / 2, y: (B - im.naturalHeight * min) / 2 };
      const fix = () => { const s = min * crop.zoom; crop.x = Math.min(0, Math.max(B - im.naturalWidth * s, crop.x)); crop.y = Math.min(0, Math.max(B - im.naturalHeight * s, crop.y)); const g = $('cropimg'); if (g) g.style.transform = `translate(${crop.x}px,${crop.y}px) scale(${s})`; };
      openSheet(() => t('dp_crop'), () => `<p class="soft">${t('dp_crop_s')}</p><div class="crop" id="crop"><img id="cropimg" src="${r.src}" alt="" draggable="false"></div><input type="range" id="zoom" min="1" max="4" step="0.01" value="1" aria-label="${t('dp_zoom')}"><div class="btns">${btn(t('dp_use'), 'adUse', { cls: 'main' })}</div>`, { still: true, after() {
        fix(); const box = $('crop'); let last = null;
        box.onpointerdown = e => { last = [e.clientX, e.clientY]; box.setPointerCapture(e.pointerId); }; box.onpointermove = e => { if (!last) return; crop.x += e.clientX - last[0]; crop.y += e.clientY - last[1]; last = [e.clientX, e.clientY]; fix(); }; box.onpointerup = box.onpointercancel = () => { last = null; };
        $('zoom').oninput = e => { const z = +e.target.value, k = z / crop.zoom; crop.x = B / 2 - (B / 2 - crop.x) * k; crop.y = B / 2 - (B / 2 - crop.y) * k; crop.zoom = z; fix(); };
      } });
    } catch (e) { oops(e); }
  }
  function usePicture() { const s = crop.min * crop.zoom, c = document.createElement('canvas'); c.width = c.height = 320; c.getContext('2d').drawImage(crop.im, -crop.x / s, -crop.y / s, 260 / s, 260 / s, 0, 0, 320, 320); A.draft.owner.dp = c.toDataURL('image/jpeg', .86); crop = null; closeSheet(); keep(); draw(); }

  // ---- publishing ----
  function problem() {
    const d = A.draft, url = u => (u && !isLink(u) ? t('v_url', { u: h(u) }) : ''); if (!d.owner.name.trim()) return t('v_name');
    for (const [k, , name] of PARTS.filter(p => ['links', 'posts', 'policies', 'donate'].includes(p[0]))) for (const x of d[k]) { if (x.on === false) continue; if (!(x.title.en || x.title.ur || '').trim()) return t('v_title', { s: t(name) }); if (k === 'links' && !isLink(x.url)) return t('v_url', { u: h(x.url) }); if (k === 'donate' && !(x.value || '').trim()) return t('v_value'); if (url(x.url)) return url(x.url); }
    for (const k in d.places) if (url(d.places[k])) return url(d.places[k]);
    for (const k in d.placeStash) if (url(d.placeStash[k])) return url(d.placeStash[k]);
    return url(d.notice.url);
  }
  function askPublish() {
    if (!A || !A.draft || A.busy || publishing()) return;
    const bad = problem(); if (bad) return toast(bad); const c = changed(); if (!c.length) return;
    A.pub = null;
    openSheet(() => saveLabel(), () => {
      const p = A && A.pub; if (!p) return `<p class="soft">${demo() ? aw('Save these changes only on this phone? Nothing will be sent to users.', 'Ye changes sirf is phone par save karein? Users ko kuch nahi jayega.') : t('ad_pub_q')}</p><ul style="margin:10px 0;padding-left:20px">${c.map(k => `<li>${t(PARTS.find(x => x[0] === k)[2])}</li>`).join('')}</ul>${rolloutPending() ? note('notice','',demo() ? aw('Local demonstration only.','Sirf local demo.') : aw('The selected design and dashboard will apply ONCE to existing users. They can customize afterwards.','Selected design aur dashboard purane users par EK BAAR apply hoga. Phir user khud badal sakta hai.')) : ''}${A.apk ? note('app', '', A.apkKey === 'betaUpdate' ? updateWords('APK audience: Beta testers only.', 'APK sirf Beta testers ko milegi.') : updateWords('APK audience: Stable users and eligible Beta users.', 'APK Stable aur munasib Beta users ko milegi.')) + releaseChecklist() : ''}<div class="btns">${btn(demo() ? saveLabel() : t('ad_pub_go'), 'adGo', { cls: 'main', icon: demo() ? 'ok' : 'publish', off: !!A.apk && !releaseReady() })}</div>`;
      const steps = demo() ? ['save'] : (p.apk ? ['apk'] : []).concat(['save', 'wait']), now = steps.indexOf(p.step);
      return `<div class="prog">${steps.map((s, i) => { const done = p.end || i < now, on = !p.end && i === now; return `<div class="${done ? 'ok' : on ? 'now' : 'todo'}">${icon(done ? 'ok' : on ? 'update' : 'ring').replace('"i"', on ? '"i spin"' : '"i"')}<span>${demo() ? aw('Saving on this phone','Is phone par save ho raha hai') : t('pb_' + s)}</span></div>`; }).join('')}</div>${p.end ? `<p style="margin-top:14px;font-weight:640">${demo() ? aw('Saved on this phone. Nothing was published.', 'Is phone par save ho gaya. Kuch publish nahi hua.') : t(p.live ? 'pb_live' : 'pb_slow')}</p><div class="btns">${btn(t('done'), 'closeSheet', { cls: 'main' })}</div>` : ''}`;
    }, { adminPublish: true });
  }
  async function publish() {
    if (!A || !A.draft || A.busy || publishing()) return;
    const c = changed(); if (!c.length) return;
    const bad = problem(); if (bad) return toast(bad);
    if (!demo() && A.apk && !releaseReady()) return toast(aw('Verify the selected signed APK before publishing.', 'Publish se pehle selected signed APK verify karein.'));
    const owner = A, local = demo(), request = { data: copy(A.draft), apk: local ? '' : A.apk || '', apkTrack: !local && A.apkKey === 'betaUpdate' ? 'beta' : 'stable', message: local ? 'Local demo changes' : 'V60 Toolkit: ' + c.join(', ') };
    if (typeof normalizeAppearance === 'function' && request.data.look) request.data.look.appearance = normalizeAppearance(request.data.look.appearance);
    if (request.apk) { const r=A.release.report; request.releasePin={ code:r.code,version:r.version,size:r.size,track:r.track,sha256:r.sha256,revision:r.revision }; }
    // Demo must never stage or alter real release metadata, even if an old draft was retained.
    if (local) { request.data.update = copy(A.base.update); request.data.betaUpdate = copy(A.base.betaUpdate); }
    A.pub = { step: request.apk ? 'apk' : 'save', apk: !!request.apk }; updatePublishButton(); drawSheet();
    try {
      await flushDraft();
      const r = await call('publish', request);
      S.cloud = merge(r.data);
      if (local && c.includes('look')) applyOwnerLook(S.cloud.look);
      if (A !== owner) { window.draw(); return; }
      A.base = only(merge(r.data)); A.draft = copy(A.base); A.rev = r.data.rev; A.time = r.data.time; A.apk = null; A.apkKey = null; A.release = null; A.pub = { ...A.pub, end: true, live: r.live };
      clearTimeout(saveTimer); pendingDraft = undefined; queueDraft(null);
      draw(); drawSheet(); window.draw();
    } catch (e) {
      if (A !== owner) return oops(e);
      A.pub = null; if (A.apk) A.release = null; closeSheet();
      if (!demo() && e && e.code === 'E_LOCKED') { A.view = 'lock'; if (A.st.finger) { draw(); return DO.adFinger(); } }
      draw(); oops(e);
    }
  }

  const NEW = { links: () => ({ on: true, icon: 'link', title: { en: '', ur: '' }, url: '' }), posts: () => ({ on: true, icon: 'news', title: { en: '', ur: '' }, text: { en: '', ur: '' }, url: '', time: Date.now() }), donate: () => ({ on: true, icon: 'bank', title: { en: '', ur: '' }, value: '', name: '' }), policies: () => ({ on: true, title: { en: '', ur: '' }, text: { en: '', ur: '' } }) };
  const guard = f => async a => { if (demo() || !A || A.busy || publishing()) return; A.busy = true; draw(); try { await f(a); } catch (e) { oops(e); } if (A) { A.busy = false; draw(); } };
  /** After the password was typed: offers to do without it from now on. Asked once. */
  const offerFinger = () => { if (!demo() && A && A.st.open && A.st.fingerCan && !A.st.finger && S.env.set.noFinger !== '1') openSheet(() => t('ad_finger_ask'), () => `<p class="soft">${t('ad_finger_why')}</p><div class="btns">${btn(t('ad_finger_yes'), 'adFingerOn', { cls: 'main', icon: 'finger' })}${btn(t('ad_finger_no'), 'adFingerNo')}</div>`); };
  const samePass = () => { if (A.form.pass.length < 8) { toast(t('E_PASSWORD_SHORT')); return false; } if (A.form.pass !== A.form.pass2) { toast(t('ad_pass_diff')); return false; } return true; };
  const editableList = k => !!(A && A.draft && !A.busy && !publishing() && Object.prototype.hasOwnProperty.call(NEW,k) && Array.isArray(A.draft[k]));
  const validIndex = (k,i) => editableList(k) && (typeof i === 'number' || typeof i === 'string' && /^\d+$/.test(i)) && Number.isInteger(Number(i)) && Number(i) >= 0 && Number(i) < A.draft[k].length;
  Object.assign(DO, {
    adDemoResetAsk() { if (!demo() || !A || A.busy || publishing()) return; confirmSheet(() => aw('Reset local demo','Local demo reset karein'), () => aw('Remove your demo edits and restore sample settings on this phone? Nothing on GitHub changes.','Demo changes hata kar isi phone par sample settings wapas karein? GitHub par kuch nahi badlega.'), () => btn(aw('Reset local demo','Local demo reset karein'),'adDemoReset',{cls:'red',icon:'undo'})+btn(t('cancel'),'closeSheet')); },
    async adDemoReset() { if (!demo() || !A || A.busy || publishing()) return; try { closeSheet(); await flushDraft(); await call('adminDemoReset'); pendingDraft=undefined; clearTimeout(saveTimer); await load(); if (S.cloud) { applyOwnerLook(S.cloud.look); window.draw(); } } catch(e) { oops(e); } },
    adBack: back, adStep(n) { if (demo() || !A) return; A.step = +n; show(1); }, adView(k) { if (!A || A.busy || publishing() || !PARTS.some(x => x[0] === k) && (k !== 'security' || demo())) return; A.view = k; A.item = null; A.deleteTarget = null; if (!demo()) A.form.pass = A.form.pass2 = A.form.old = ''; show(1); }, adItem(i) { if (!editableList(A && A.view) || !validIndex(A.view, i)) return; A.item = A.item === Number(i) ? null : Number(i); draw(); },
    adCheck: guard(async () => { A.found = await call('adminCheck', { repo: A.form.repo.trim().replace(/^https?:\/\/(www\.)?github\.com\//, '').replace(/(\.git)?\/*$/, ''), token: A.form.token.trim() }); A.form.repo = A.found.repo; A.step = 3; }),
    adFinish: guard(async () => { if (!samePass()) return; A.st = await call('adminSetup', { repo: A.form.repo, token: A.form.token.trim(), password: A.form.pass }); A.form = { token: '', repo: '', pass: '', pass2: '', old: '' }; set('admin', '1'); await load(); offerFinger(); }),
    adUnlock: guard(async () => { A.st = await call('adminOpen', { password: A.form.pass }); A.form.pass = ''; await load(); offerFinger(); }),
    adFinger: guard(async () => { try { A.st = await ask3('finger', true, t('ad_finger_t'), t('ad_password')); } catch (e) { if (!A) return; if (e.code === 'E_FINGER_CHANGED') A.st.finger = false; if (e.code === 'E_CANCELLED') return; throw e; } A.form.pass = ''; await load(); }),
    async adFingerOn() { if (demo()) return; closeSheet(); try { A.st = await ask3('finger', false, t('ad_finger'), t('cancel')); toast(t('ad_finger_on')); } catch (e) { if (e.code !== 'E_CANCELLED') oops(e); } if (A) draw(); }, adFingerNo() { if (demo()) return; set('noFinger', '1'); closeSheet(); },
    async adFingerFlip() { if (demo()) return; if (!A.st.finger) return DO.adFingerOn(); try { A.st = await call('adminFingerOff'); set('noFinger', '1'); toast(t('ad_finger_off')); } catch (e) { oops(e); } draw(); },
    async adLock() { if (!A || A.busy || publishing()) return; keep(); await flushDraft(); if (!demo()) await call('adminLock').catch(oops); close(); }, adForgot() { if (demo()) return; confirmSheet(() => t('ad_reset'), () => t('ad_forgot_q'), () => hold(t('ad_reset'), 'adReset', { cls: 'red' })); },
    async adReset() { if (demo()) return; try { closeSheet(); A.st = await call('adminForget'); A.view = 'steps'; A.step = 1; A.form.repo = A.st.home; A.draft = null; show(1); } catch (e) { oops(e); } }, adNewToken() { if (demo()) return; A.view = 'steps'; A.step = 1; A.form.repo = A.st.repo || A.st.home; show(1); },
    adPassword: guard(async () => { if (!samePass()) return; await call('adminPassword', { old: A.form.old, password: A.form.pass }); A.form.pass = A.form.pass2 = A.form.old = ''; toast(t('sc_done')); }),
    adLookDefaults() {
      if (!A || !A.draft || A.busy || publishing() || A.view !== 'look') return;
      Object.assign(A.draft.look,{format:2,design:'command',light:'commandlight',mode:'dark',dash:'commanddeck'});
      syncQueuedLook(); keep(); draw();
    },
    adRolloutAsk() {
      if (!A || !A.draft || A.busy || publishing() || A.view !== 'look') return;
      A.rolloutConfirm = true;
      confirmSheet(()=>aw('Apply once to all users','Sab users ko ek baar apply karein'),()=>demo() ? aw('Queue local demo settings only?','Sirf local demo settings queue karein?') : aw('Queue the current design, mode and dashboard to apply to existing users once after you publish? Users may customize after that.','Current design, mode aur dashboard ko publish ke baad sab users par ek baar apply karein? Baad mein user khud change kar sakta hai.'),()=>btn(aw('Queue rollout','Rollout queue karein'),'adRolloutStage',{cls:'main',icon:'ok'})+btn(t('cancel'),'closeSheet'));
    },
    adRolloutStage() {
      if (!A || !A.draft || A.busy || publishing() || A.view !== 'look' || !A.rolloutConfirm) return;
      A.rolloutConfirm = false; closeSheet();
      A.draft.look.format = 2; A.draft.look.rollout = lookSnapshot(); keep(); draw();
    },
    adRolloutCancel() {
      if (!A || !A.draft || A.busy || publishing() || A.view !== 'look' || !rolloutPending()) return;
      A.draft.look.rollout = copy(A.base.look.rollout || null); keep(); draw();
    },
    adSet(a) {
      if (!A || A.busy || publishing() || typeof a !== 'string') return;
      const i = a.indexOf('='); if (i <= 0) return;
      const path = a.slice(0,i), v = a.slice(i+1), match = path.match(/^places\.([a-z]+)$/);
      if (path.startsWith('look.')) {
        const k=path.slice(5), valid=k==='design' ? DESIGNS.some(x=>x[0]===v)&&!LIGHT.includes(v) : k==='light' ? LIGHT.includes(v) : k==='dash' ? DASHES.includes(v) : k==='mode' ? ['dark','light','auto'].includes(v) : false;
        if (!valid || A.view!=='look') return;
        A.draft.look[k]=v; A.draft.look.format=2; syncQueuedLook();
      } else if (match && placeKeys.includes(match[1])) {
        const k = match[1];
        if (v && !isLink(v)) return toast(t('v_url', { u: h(v) }));
        A.draft.places[k] = v; delete A.draft.placeStash[k];
      } else if (!demo() || !path.startsWith('form.')) put(path, v);
      keep(); draw();
    },
    adFlip(path) {
      if (!A || A.busy || publishing() || typeof path !== 'string') return;
      const m = path.match(/^([a-z]+)\.(\d+)\.on$/), sw = path.match(/^switches\.([A-Za-z]+)$/);
      if (m ? !validIndex(m[1],m[2]) : sw ? !Object.prototype.hasOwnProperty.call(DEFAULTS.switches, sw[1]) : path !== 'notice.on') return;
      const v = at(path); put(path, v === false); keep(); draw();
    },
    adAdd(k) { if (!editableList(k)) return; A.draft[k].unshift(NEW[k]()); A.item = 0; keep(); draw(); },
    adAsk(a) {
      const [k,i] = String(a).split(':'); if (!validIndex(k,i)) return;
      const x = A.draft[k][Number(i)]; A.deleteTarget = { k, i:Number(i), x };
      confirmSheet(() => t('item_delete'), () => t('ad_del_q', { n: h(two(x.title) || x.url || x.value || aw('Untitled item', 'Bina naam item')) }), () => btn(t('item_delete'), 'adDrop', { cls:'red', icon:'trash', arg:a }) + btn(t('cancel'), 'closeSheet'));
    },
    adDrop(a) {
      const [k,i] = String(a).split(':'), d = A && A.deleteTarget;
      if (!d || d.k !== k || d.i !== Number(i) || !validIndex(k,i) || A.draft[k][Number(i)] !== d.x) return;
      A.draft[k].splice(Number(i),1); A.deleteTarget = null;
      if (A.item === Number(i)) A.item = null; else if (A.item > Number(i)) A.item--;
      closeSheet(); keep(); draw();
    },
    adMove(a) {
      const [k,i,d] = String(a).split(':'), from=Number(i), offset=Number(d), to=from+offset;
      if (!validIndex(k,i) || ![-1,1].includes(offset) || !validIndex(k,to)) return;
      const l=A.draft[k], x=l.splice(from,1)[0]; l.splice(to,0,x);
      if (A.item === from) A.item=to; else if(A.item === to) A.item=from;
      A.deleteTarget=null; keep(); draw();
    },
    adPlaceToggle(k) {
      if (!A || A.busy || publishing() || !placeKeys.includes(k)) return;
      const p=A.draft.places, stash=A.draft.placeStash;
      if(p[k]) { stash[k]=p[k]; p[k]=''; }
      else { const v=stash[k] || DEFAULTS.places[k] || ''; if(!isLink(v)) return toast(t('v_url',{u:h(v)})); p[k]=v; delete stash[k]; }
      keep(); draw();
    },
    adPlaceAsk(k) {
      if (!A || A.busy || publishing() || !placeKeys.includes(k)) return;
      A.placeDelete = { k, value: A.draft.places[k], stash: A.draft.placeStash[k] };
      confirmSheet(() => t('item_delete'), () => t('ad_del_q', { n: t('pl_' + k) }), () => btn(t('item_delete'),'adPlaceDelete',{cls:'red',icon:'trash',arg:k})+btn(t('cancel'),'closeSheet'));
    },
    adPlaceDelete(k) { if(!A || A.busy || publishing() || !placeKeys.includes(k) || !A.placeDelete || A.placeDelete.k!==k || A.placeDelete.value!==A.draft.places[k] || A.placeDelete.stash!==A.draft.placeStash[k]) return; A.placeDelete=null; A.draft.places[k]=''; delete A.draft.placeStash[k]; closeSheet(); keep(); draw(); },
    adPicture: picture, adUse: usePicture, adReleaseCheck: checkRelease,
    async adApk(k = 'update') { if (demo() || !A || A.busy || publishing() || !['update', 'betaUpdate'].includes(k)) return; try { const f = await pick(); if (!f) return; const r = await call('apkInfo', { token: f.token }); if (stage(r, f.token, k)) await checkRelease(); } catch (e) { oops(e); } },
    /** The installed app may be staged for a manually confirmed release. */
    async adMine(now) { if (demo() || !A || A.busy || publishing()) return; try { const k = now === 'betaUpdate' ? 'betaUpdate' : 'update', r = await call('myApk'); if (stage(r, r.token, k)) { await checkRelease(); if (now === 'now') askPublish(); } } catch (e) { oops(e); } }, adMust() { if (demo() || !A || !A.draft.update) return; A.draft.update.must = A.draft.update.must !== true; keep(); draw(); },
    adNoUpdate(k = 'update') { if (demo() || !A || publishing() || !['update', 'betaUpdate'].includes(k) || !A.draft[k]) return; A.clearUpdate = { k, value:A.draft[k] }; confirmSheet(() => t('ap_clear'), () => aw('Remove this update offer from the draft? It will only disappear after you publish.', 'Is update offer ko draft se hata dein? Publish ke baad hi hatay ga.'), () => btn(t('ap_clear'),'adClearUpdate',{cls:'red',arg:k})+btn(t('cancel'),'closeSheet')); },
    adClearUpdate(k) { if(demo() || !A || publishing() || !A.clearUpdate || A.clearUpdate.k!==k || A.clearUpdate.value!==A.draft[k]) return; A.clearUpdate=null; A.draft[k] = null; if(staged(k)){A.apk=null;A.apkKey=null;A.release=null;} closeSheet(); keep(); draw(); }, adDiscard() { confirmSheet(() => t('ad_discard'), () => t('ad_discard_q'), () => hold(t('ad_discard'), 'adThrow', { cls: 'red' })); }, adThrow() { A.draft = copy(A.base); A.apk = null; A.apkKey = null; A.release = null; keep(); closeSheet(); draw(); },
    adPreview() { if (!A || A.busy || publishing()) return; A.lookBeforePreview = { ...S.look }; S.preview = { ...merge(A.draft), rev: A.rev, time: A.time }; applyOwnerLook(S.preview.look); el().hidden = true; S.page = 'about'; window.draw(); go('home'); }, adPublish: askPublish, adGo: publish
  });
  return { open, back, draw, publishing, known: () => demo() || S.env.set.admin === '1', shown: () => !!A && !el().hidden, reopen() { if (A) { restorePreviewLook(); window.draw(); show(-1); } }, step(s) { if (A && A.pub) { A.pub.step = s; drawSheet(); } }, type(x) {
    if (!A || publishing() || !x || !x.dataset || typeof x.dataset.b !== 'string') return;
    const p=x.dataset.b; let v=x.value;
    if (p.startsWith('look.appearance.')) {
      const keys=p.split('.'), k=keys[2], id=keys[3];
      const len=keys.length===4 && ['title','subtitle','badge'].includes(k) && ['en','ur'].includes(id) ? {title:52,subtitle:110,badge:28}[k] : keys.length===4&&k==='themeNames'&&DESIGNS.some(x=>x[0]===id) ? 36 : keys.length===4&&k==='dashboardNames'&&DASHES.includes(id) ? 36 : 0;
      if (!len || A.view !== 'look' || typeof v !== 'string') return;
      v=v.replace(/[\x00-\x1f\x7f-\x9f]/g,' ').slice(0,len);
      A.draft.look.format=2;
    }
    put(p,v); if (!p.startsWith('form.')) { keep(); updatePublishButton(); }
  } };
})();

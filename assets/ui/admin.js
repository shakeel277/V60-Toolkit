'use strict';
// The owner's panel. It edits a draft; publishing writes the draft to the website, where every app reads it.
// The GitHub token stays on the Android side: this page hands it over once and never gets it back.
const Admin = (() => {
  const PARTS = [['owner', 'owner', 'ad_owner'], ['links', 'link', 'ad_links'], ['places', 'website', 'ad_places'], ['posts', 'posts', 'ad_posts'], ['notice', 'notice', 'ad_notice'], ['policies', 'policy', 'ad_policies'], ['donate', 'donate', 'ad_donate'], ['update', 'app', 'ad_update'], ['look', 'look', 'ad_look'], ['switches', 'switches', 'ad_switches']];
  const TOKEN_URL = 'https://github.com/settings/personal-access-tokens/new?name=V60-Toolkit&description=Publishes+V60+Toolkit+data&expires_in=366&contents=write';
  let A = null, saveTimer, crop = null;
  const el = () => $('admin'), copy = x => JSON.parse(JSON.stringify(x));
  const only = d => { const o = {}; for (const p of PARTS) o[p[0]] = d[p[0]]; return copy(o); };
  const changed = () => PARTS.filter(p => JSON.stringify(A.draft[p[0]]) !== JSON.stringify(A.base[p[0]])).map(p => p[0]);
  const keep = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => { if (A && A.draft) call('draft', { text: changed().length ? JSON.stringify({ rev: A.rev, data: { ...A.draft, update: A.apk ? A.base.update : A.draft.update } }) : null }).catch(oops); }, 400); };

  async function open() {
    try {
      const st = await call('adminState');
      A = { view: st.exists ? 'lock' : 'steps', step: 1, st, form: { token: '', repo: st.home, pass: '', pass2: '', old: '' }, busy: false };
      if (st.open) return load();
      show(1); if (st.exists && st.finger) DO.adFinger();
    } catch (e) { A = null; oops(e); }
  }
  /** This phone runs a newer app than the one the users get. */
  const mine = () => !!A.base && !A.apk && S.env.code > (A.base.update ? A.base.update.code : 0);
  const news = r => ({ version: r.version, code: r.code, size: r.size, file: '', sha256: '', must: !!(A.draft.update && A.draft.update.must), text: r.code === WHATSNEW.code && !(A.draft.update && A.draft.update.code === r.code) ? copy(WHATSNEW.text) : (A.draft.update && A.draft.update.text) || { en: '', ur: '' } });
  async function load() {
    A.busy = true; draw();
    try {
      const r = await call('adminLoad'), m = merge(r.data); A.rev = m.rev; A.time = m.time; A.base = only(m); A.draft = copy(A.base); A.apk = null;
      const kept = await call('draft', {}); if (kept) { const k = JSON.parse(kept); if (k.rev === A.rev) { A.draft = { ...A.draft, ...k.data }; toast(t('ad_restored')); } else call('draft', { text: null }).catch(oops); }
      A.view = 'board'; readOnline();
    } catch (e) { if (e.code === 'E_LOCKED') A.view = 'lock'; oops(e); }
    A.busy = false; show(1);
  }
  function show(dir) { draw(); const x = el().firstChild; el().scrollTop = 0; if (x && S.look.motion) { x.style.setProperty('--dir', dir); x.classList.add('enter'); setTimeout(() => x.classList.remove('enter'), 900); } }
  function close() { A = null; el().hidden = true; el().innerHTML = ''; draw2(); }
  const draw2 = () => window.draw();
  function back() { if (!A) return false; if (el().hidden) { DO.leavePreview(); return true; } if (['board', 'lock', 'steps'].includes(A.view)) { if (A.view === 'steps' && A.step > 1) { A.step--; show(-1); } else close(); } else { A.view = 'board'; show(-1); } return true; }

  // ---- form pieces ----
  const at = path => path.split('.').reduce((o, k) => (o == null ? o : o[k]), path.startsWith('form.') ? A : A.draft);
  function put(path, v) { const k = path.split('.'), last = k.pop(); let o = path.startsWith('form.') ? A : A.draft; for (const x of k) o = o[x] === undefined || o[x] === null ? (o[x] = {}) : o[x]; o[last] = v; }
  const field = (path, label, o = {}) => `<label class="field"><span>${label}</span>${o.long ? `<textarea data-b="${path}" maxlength="${o.max || 6000}" rows="${o.rows || 4}">${h(at(path) || '')}</textarea>` : `<input type="${o.type || 'text'}" data-b="${path}" id="${o.id || ''}" value="${h(at(path) || '')}" maxlength="${o.max || 200}" placeholder="${h(o.ph || '')}" autocomplete="off" autocapitalize="${o.type || o.raw ? 'off' : 'sentences'}" spellcheck="false">`}${o.hint ? `<small>${o.hint}</small>` : ''}</label>`;
  const both = (path, label, o = {}) => field(path + '.en', `${label}, ${t('fd_en')}`, o) + field(path + '.ur', `${label}, ${t('fd_ur')}`, { ...o, hint: o.hint === undefined ? t('ur_hint') : o.hint });
  const chips = (path, list, name) => `<div class="chips">${list.map(x => `<button class="chip" data-do="adSet" data-arg="${path}=${x}" aria-pressed="${at(path) === x}" aria-label="${x}">${name ? name(x) : icon(x)}</button>`).join('')}</div>`;
  const list = (key, inner, name) => (A.draft[key].length ? A.draft[key].map((x, i) => { const openIt = A.item === i; return `<section class="gl item"><div class="top3"><button class="grow name" data-do="adItem" data-arg="${i}"><b>${h(name(x)) || t('add')}</b>${x.url || x.value ? `<span>${h(x.url || x.value)}</span>` : ''}</button>
      <button class="tool" data-do="adItem" data-arg="${i}" aria-label="${t('edit')}">${icon('edit')}</button><button class="tool red" data-do="adAsk" data-arg="${key}:${i}" aria-label="${t('item_delete')}">${icon('trash')}</button></div>
      ${openIt ? `${toggle(x.on !== false, 'show', t('fd_show'), '', 'adFlip', `${key}.${i}.on`)}${inner(`${key}.${i}`, x)}<div class="btns two">${btn(t('move_up'), 'adMove', { icon: 'up', arg: `${key}:${i}:-1`, off: !i, cls: 'slim' })}${btn(t('move_down'), 'adMove', { icon: 'down', arg: `${key}:${i}:1`, off: i === A.draft[key].length - 1, cls: 'slim' })}</div><div class="btns" style="margin-top:10px">${btn(t('item_delete'), 'adAsk', { cls: 'red', icon: 'trash', arg: `${key}:${i}` })}</div>` : ''}</section>`; }).join('') : `<p class="soft" style="margin:16px 4px">${t('empty_list')}</p>`) + `<div class="btns">${btn(t('add'), 'adAdd', { icon: 'add', arg: key })}</div>`;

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
      const c = changed(), o = S.online;
      return (mine() ? `<div class="gl strip" style="margin-bottom:12px">${icon('app')}<div class="grow"><h3>${t('ap_wait_t', { v: h(S.env.version) })}</h3><p class="soft">${t(A.base.update ? 'ap_wait_s' : 'ap_wait_first', { v: A.base.update ? h(A.base.update.version) : '' })}</p>${btn(t('ap_all'), 'adMine', { cls: 'slim main', arg: 'now' })}</div></div>` : '') + `<section class="gl pad"><div style="display:flex;gap:14px;align-items:center"><span class="orb">${icon(A.rev ? 'ok' : 'publish')}</span><div class="grow"><h3 style="font-size:19px">${A.rev ? t('ad_live') : t('ad_never')}</h3><p class="soft small">${A.rev ? t('ad_ver', { n: A.rev, d: when(A.time) }) : h(A.st.repo)}</p></div></div><hr style="margin:14px 0"><p style="font-weight:650">${c.length ? t('ad_changes', { n: c.length }) : t('ad_same')}</p></section>
        ${o ? `<div class="gl three num" style="margin-top:12px">${[['on_now', o.now], ['on_today', o.today], ['on_all', o.all]].map(x => `<div><b>${Number(x[1]).toLocaleString('en')}</b><span>${t(x[0])}</span></div>`).join('')}</div>` : ''}
        <div class="parts">${PARTS.map(p => act(p[1], t(p[2]), info(p[0]), 'adView', { arg: p[0], dot: c.includes(p[0]) })).join('')}</div>
        <div style="height:12px"></div>${rows(row('token', t('ad_security'), h(A.st.repo), 'adView', { arg: 'security' }) + (c.length ? row('undo', t('ad_discard'), '', 'adDiscard') : ''))}`;
    },
    owner() { const o = A.draft.owner; return `<section class="gl pad" style="text-align:center"><div class="dp">${o.dp ? `<img src="${h(o.dp)}" alt="">` : `<span>${LOGO_MARK}</span>`}</div><div class="btns${o.dp ? ' two' : ''}" style="margin-top:0">${btn(t('dp_change'), 'adPicture', { icon: 'picture', cls: 'slim', off: false })}${o.dp ? btn(t('dp_remove'), 'adSet', { arg: 'owner.dp=', cls: 'slim' }) : ''}</div></section><section class="gl pad" style="margin-top:12px;padding-top:4px">${field('owner.name', t('fd_name'), { max: 40 })}${both('owner.tagline', t('fd_tagline'), { max: 80 })}${both('owner.bio', t('fd_bio'), { long: true, max: 600 })}</section>`; },
    links() { return list('links', p => `<p class="sub">${t('fd_icon')}</p>${chips(p + '.icon', LINK_ICONS)}${both(p + '.title', t('fd_title'), { max: 40 })}${field(p + '.url', t('fd_url'), { type: 'url', ph: 'https://' })}`, x => two(x.title)); },
    places() { return `<p class="soft" style="margin:4px 4px 12px">${t('ad_places_s')}</p>` + [['library', 'library'], ['guide', 'network'], ['tools', 'pc']].map(([k, ic]) => { const v = A.draft.places[k]; return `<section class="gl item" style="padding-bottom:14px"><div class="top3">${icon(ic)}<b class="grow">${t('pl_' + k)}</b>${v ? `<button class="tool red" data-do="adSet" data-arg="places.${k}=" aria-label="${t('item_delete')}: ${t('pl_' + k)}">${icon('trash')}</button>` : ''}</div>${field('places.' + k, t('fd_url'), { type: 'url', ph: 'https://' })}${v ? '' : `<p class="soft small" style="margin-top:8px">${t('pl_gone')}</p><div class="btns">${btn(t('pl_back'), 'adSet', { cls: 'slim', icon: 'undo', arg: `places.${k}=${DEFAULTS.places[k]}` })}</div>`}</section>`; }).join(''); },
    posts() { return list('posts', p => `<p class="sub">${t('fd_icon')}</p>${chips(p + '.icon', POST_ICONS)}${both(p + '.title', t('fd_title'), { max: 80 })}${both(p + '.text', t('fd_text'), { long: true })}${field(p + '.url', t('fd_url_o'), { type: 'url', ph: 'https://' })}`, x => two(x.title)); },
    policies() { return list('policies', p => `${both(p + '.title', t('fd_title'), { max: 80 })}${both(p + '.text', t('fd_text'), { long: true, rows: 9, max: 12000 })}`, x => two(x.title)); },
    donate() { return list('donate', p => `<p class="sub">${t('fd_icon')}</p>${chips(p + '.icon', DONATE_ICONS)}${both(p + '.title', t('fd_title'), { max: 40 })}${field(p + '.value', t('fd_value'), { max: 200, raw: true })}${field(p + '.name', t('fd_holder'), { max: 60 })}`, x => two(x.title)); },
    notice() { const n = A.draft.notice; return `<section class="gl pad" style="padding-top:8px">${toggle(n.on, 'notice', t('fd_show'), '', 'adFlip', 'notice.on')}<p class="sub">${t('fd_kind')}</p>${chips('notice.kind', ['info', 'warn'], x => icon(x === 'warn' ? 'alert' : 'notice') + t('k_' + x))}${both('notice.text', t('fd_text'), { long: true, max: 400 })}${field('notice.url', t('fd_url_o'), { type: 'url', ph: 'https://' })}</section>`; },
    update() { const u = A.draft.update, was = A.base.update; return `<p class="soft" style="margin:4px 4px 12px">${t('ap_s')}</p><section class="gl pad"><p style="font-weight:650">${was ? t('ap_now', { v: h(was.version) }) : t('ap_none')}</p><div class="btns">${mine() ? btn(t('ap_mine', { v: h(S.env.version) }), 'adMine', { cls: 'main', icon: 'publish' }) : ''}${btn(t('ap_pick'), 'adApk', { icon: 'app' })}</div>${A.apk ? note('ok', '', t('ap_ready', { v: h(u.version), s: bytes(u.size) })) : ''}${u ? toggle(u.must === true, 'alert', t('ap_must'), t('ap_must_s'), 'adMust') + both('update.text', t('ap_notes'), { long: true, max: 1500 }) + `<div class="btns">${btn(t('ap_clear'), 'adNoUpdate', { cls: 'red' })}</div>` : ''}</section>`; },
    look() { const l = A.draft.look; return `<p class="soft" style="margin:4px 4px 12px">${t('lk_s')}</p><section class="gl pad"><p class="sub" style="margin-top:0">${t('designs')}</p><div class="designs">${DESIGNS.map(x => `<button class="demo" data-theme="${x[0]}" data-do="adSet" data-arg="look.design=${x[0]}" aria-pressed="${l.design === x[0]}"><i></i><span>${x[1]}</span>${icon('check')}</button>`).join('')}</div><p class="sub">${t('dash')}</p>${chips('look.dash', DASHES, x => icon(x) + t('d_' + x))}</section>`; },
    switches() { return `<p class="soft" style="margin:4px 4px 12px">${t('x_s')}</p><section class="gl pad" style="padding-top:6px;padding-bottom:6px">${[['apps', 'apps'], ['library', 'library'], ['donate', 'donate'], ['online', 'users'], ['posts', 'posts'], ['kernel', 'kernel'], ['other', 'cable'], ['pc', 'pc'], ['edl', 'edl'], ['rom', 'rom'], ['tools', 'command'], ['load', 'load']].map(x => toggle(A.draft.switches[x[0]], x[1], t('x_' + x[0]), A.draft.switches[x[0]] ? t('on') : t('off'), 'adFlip', 'switches.' + x[0])).join('')}</section>`; },
    security() { return `${rows(row('repo', t('sc_repo'), h(A.st.repo), '', { end: ' ' }) + row('lock', t('sc_lock'), t('sc_locks'), 'adLock') + row('token', t('sc_new_token'), '', 'adNewToken') + (A.st.fingerCan ? toggle(A.st.finger, 'finger', t('ad_finger'), t('ad_finger_s'), 'adFingerFlip') : ''))}<section class="gl pad" style="margin-top:12px;padding-top:6px">${field('form.old', t('sc_old'), { type: 'password', max: 100 })}${field('form.pass', t('ad_pass'), { type: 'password', hint: t('ad_pass_h'), max: 100 })}${field('form.pass2', t('ad_pass2'), { type: 'password', max: 100 })}<div class="btns">${btn(t('sc_change'), 'adPassword', { icon: 'password', off: A.busy })}</div></section><div class="btns">${btn(t('sc_remove'), 'adForgot', { cls: 'red', icon: 'trash' })}</div>`; }
  };
  const info = k => { const d = A.draft; return { owner: () => h(d.owner.name), links: () => String(d.links.length), places: () => Object.values(d.places).filter(Boolean).length + ' / 3', posts: () => String(d.posts.length), notice: () => d.notice.on ? t('on') : t('off'), policies: () => String(d.policies.length), donate: () => String(d.donate.length), update: () => d.update ? h(d.update.version) : '-', look: () => DESIGNS.find(x => x[0] === d.look.design)[1], switches: () => Object.keys(d.switches).filter(x => d.switches[x]).length + ' / ' + Object.keys(DEFAULTS.switches).length }[k](); };
  function draw() {
    if (!A) return; const e = el(), y = e.scrollTop, board = !!A.draft && !['steps', 'lock'].includes(A.view), n = board ? changed().length : 0;
    const title = PARTS.concat([['security', '', 'ad_security']]).find(p => p[0] === A.view);
    e.hidden = false;
    e.innerHTML = `<div><div class="bartop"><button class="tool" data-do="adBack" aria-label="${t('back')}"><span style="transform:scaleX(-1);display:block">${icon('next')}</span></button><h2>${title ? t(title[2]) : t('admin')}</h2><button class="tool" data-do="lang">${S.lang === 'en' ? 'EN' : 'UR'}</button>${board ? `<button class="tool" data-do="adLock" aria-label="${t('sc_lock')}">${icon('lock')}</button>` : ''}</div>${A.busy && !A.draft && !['steps', 'lock'].includes(A.view) ? `<p class="soft">${t('ad_checking')}</p>` : VIEW[A.view]()}</div>${board ? `<div class="sticky"><div class="btns two">${btn(t('ad_preview'), 'adPreview', { icon: 'show' })}${btn(n ? t('ad_publish') + ` (${n})` : t('ad_publish'), 'adPublish', { cls: 'main', icon: 'publish', off: !n })}</div></div>` : ''}`;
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
    for (const [k, , name] of PARTS.filter(p => ['links', 'posts', 'policies', 'donate'].includes(p[0]))) for (const x of d[k]) { if (!(x.title.en || x.title.ur || '').trim()) return t('v_title', { s: t(name) }); if (k === 'links' && !isLink(x.url)) return t('v_url', { u: h(x.url) }); if (k === 'donate' && !(x.value || '').trim()) return t('v_value'); if (url(x.url)) return url(x.url); }
    for (const k in d.places) if (url(d.places[k])) return url(d.places[k]);
    return url(d.notice.url);
  }
  function askPublish() {
    const bad = problem(); if (bad) return toast(bad); const c = changed(); A.pub = null;
    openSheet(() => t('ad_publish'), () => {
      const p = A && A.pub; if (!p) return `<p class="soft">${t('ad_pub_q')}</p><ul style="margin:10px 0;padding-left:20px">${c.map(k => `<li>${t(PARTS.find(x => x[0] === k)[2])}</li>`).join('')}</ul><div class="btns">${btn(t('ad_pub_go'), 'adGo', { cls: 'main', icon: 'publish' })}</div>`;
      const steps = (p.apk ? ['apk'] : []).concat(['save', 'wait']), now = steps.indexOf(p.step);
      return `<div class="prog">${steps.map((s, i) => { const done = p.end || i < now, on = !p.end && i === now; return `<div class="${done ? 'ok' : on ? 'now' : 'todo'}">${icon(done ? 'ok' : on ? 'update' : 'ring').replace('"i"', on ? '"i spin"' : '"i"')}<span>${t('pb_' + s)}</span></div>`; }).join('')}</div>${p.end ? `<p style="margin-top:14px;font-weight:640">${t(p.live ? 'pb_live' : 'pb_slow')}</p><div class="btns">${btn(t('done'), 'closeSheet', { cls: 'main' })}</div>` : ''}`;
    });
  }
  async function publish() {
    const c = changed(); A.pub = { step: A.apk ? 'apk' : 'save', apk: !!A.apk }; drawSheet();
    try {
      const r = await call('publish', { data: A.draft, apk: A.apk || '', message: 'V60 Toolkit: ' + c.join(', ') });
      A.base = only(merge(r.data)); A.draft = copy(A.base); A.rev = r.data.rev; A.time = r.data.time; A.apk = null; A.pub = { ...A.pub, end: true, live: r.live }; call('draft', { text: null }).catch(oops); S.cloud = merge(r.data); draw(); drawSheet(); window.draw();
    } catch (e) { A.pub = null; closeSheet(); if (e.code === 'E_LOCKED') { A.view = 'lock'; if (A.st.finger) { draw(); return DO.adFinger(); } } draw(); oops(e); }
  }

  const NEW = { links: () => ({ icon: 'link', title: { en: '', ur: '' }, url: '' }), posts: () => ({ icon: 'news', title: { en: '', ur: '' }, text: { en: '', ur: '' }, url: '', time: Date.now() }), donate: () => ({ icon: 'bank', title: { en: '', ur: '' }, value: '', name: '' }), policies: () => ({ title: { en: '', ur: '' }, text: { en: '', ur: '' } }) };
  const guard = f => async a => { if (A.busy) return; A.busy = true; draw(); try { await f(a); } catch (e) { oops(e); } if (A) { A.busy = false; draw(); } };
  /** After the password was typed: offers to do without it from now on. Asked once. */
  const offerFinger = () => { if (A && A.st.open && A.st.fingerCan && !A.st.finger && S.env.set.noFinger !== '1') openSheet(() => t('ad_finger_ask'), () => `<p class="soft">${t('ad_finger_why')}</p><div class="btns">${btn(t('ad_finger_yes'), 'adFingerOn', { cls: 'main', icon: 'finger' })}${btn(t('ad_finger_no'), 'adFingerNo')}</div>`); };
  const samePass = () => { if (A.form.pass.length < 8) { toast(t('E_PASSWORD_SHORT')); return false; } if (A.form.pass !== A.form.pass2) { toast(t('ad_pass_diff')); return false; } return true; };
  Object.assign(DO, {
    adBack: back, adStep(n) { A.step = +n; show(1); }, adView(k) { A.view = k; A.item = null; A.form.pass = A.form.pass2 = A.form.old = ''; show(1); }, adItem(i) { A.item = A.item === +i ? null : +i; draw(); },
    adCheck: guard(async () => { A.found = await call('adminCheck', { repo: A.form.repo.trim().replace(/^https?:\/\/(www\.)?github\.com\//, '').replace(/(\.git)?\/*$/, ''), token: A.form.token.trim() }); A.form.repo = A.found.repo; A.step = 3; }),
    adFinish: guard(async () => { if (!samePass()) return; A.st = await call('adminSetup', { repo: A.form.repo, token: A.form.token.trim(), password: A.form.pass }); A.form = { token: '', repo: '', pass: '', pass2: '', old: '' }; set('admin', '1'); await load(); offerFinger(); }),
    adUnlock: guard(async () => { A.st = await call('adminOpen', { password: A.form.pass }); A.form.pass = ''; await load(); offerFinger(); }),
    adFinger: guard(async () => { try { A.st = await ask3('finger', true, t('ad_finger_t'), t('ad_password')); } catch (e) { if (!A) return; if (e.code === 'E_FINGER_CHANGED') A.st.finger = false; if (e.code === 'E_CANCELLED') return; throw e; } A.form.pass = ''; await load(); }),
    async adFingerOn() { closeSheet(); try { A.st = await ask3('finger', false, t('ad_finger'), t('cancel')); toast(t('ad_finger_on')); } catch (e) { if (e.code !== 'E_CANCELLED') oops(e); } if (A) draw(); }, adFingerNo() { set('noFinger', '1'); closeSheet(); },
    async adFingerFlip() { if (!A.st.finger) return DO.adFingerOn(); try { A.st = await call('adminFingerOff'); set('noFinger', '1'); toast(t('ad_finger_off')); } catch (e) { oops(e); } draw(); },
    async adLock() { keep(); await call('adminLock').catch(oops); close(); }, adForgot() { confirmSheet(() => t('ad_reset'), () => t('ad_forgot_q'), () => hold(t('ad_reset'), 'adReset', { cls: 'red' })); },
    async adReset() { try { closeSheet(); A.st = await call('adminForget'); A.view = 'steps'; A.step = 1; A.form.repo = A.st.home; A.draft = null; show(1); } catch (e) { oops(e); } }, adNewToken() { A.view = 'steps'; A.step = 1; A.form.repo = A.st.repo || A.st.home; show(1); },
    adPassword: guard(async () => { if (!samePass()) return; await call('adminPassword', { old: A.form.old, password: A.form.pass }); A.form.pass = A.form.pass2 = A.form.old = ''; toast(t('sc_done')); }),
    adSet(a) { const i = a.indexOf('='); put(a.slice(0, i), a.slice(i + 1)); keep(); draw(); }, adFlip(p) { const v = at(p); put(p, !(v === undefined ? true : v)); keep(); draw(); },
    adAdd(k) { A.draft[k].unshift(NEW[k]()); A.item = 0; keep(); draw(); }, adAsk(a) { const [k, i] = a.split(':'), x = A.draft[k][+i]; if (!(two(x.title) || x.url || x.value)) return DO.adDrop(a); confirmSheet(() => t('item_delete'), () => t('ad_del_q', { n: h(two(x.title) || x.url || x.value) }), () => btn(t('item_delete'), 'adDrop', { cls: 'red', icon: 'trash', arg: a }) + btn(t('cancel'), 'closeSheet')); }, adDrop(a) { const [k, i] = a.split(':'); A.draft[k].splice(+i, 1); A.item = null; closeSheet(); keep(); draw(); }, adMove(a) { const [k, i, d] = a.split(':'), l = A.draft[k], x = l.splice(+i, 1)[0]; l.splice(+i + +d, 0, x); A.item = null; keep(); draw(); },
    adPicture: picture, adUse: usePicture,
    async adApk() { try { const f = await pick(); if (!f) return; const r = await call('apkInfo', { token: f.token }), was = Math.max(A.base.update ? A.base.update.code : 0, 0); if (r.code <= was) return toast(t('ap_old', { v: h(A.base.update.version) })); A.apk = f.token; A.draft.update = news(r); draw(); } catch (e) { oops(e); } },
    /** The app on this phone goes to everybody: no file to look for. */
    async adMine(now) { try { const r = await call('myApk'); A.apk = r.token; A.draft.update = news(r); draw(); if (now) askPublish(); } catch (e) { oops(e); } }, adMust() { A.draft.update.must = A.draft.update.must !== true; keep(); draw(); },
    adNoUpdate() { A.draft.update = null; A.apk = null; keep(); draw(); }, adDiscard() { confirmSheet(() => t('ad_discard'), () => t('ad_discard_q'), () => hold(t('ad_discard'), 'adThrow', { cls: 'red' })); }, adThrow() { A.draft = copy(A.base); A.apk = null; keep(); closeSheet(); draw(); },
    adPreview() { S.preview = { ...merge(A.draft), rev: A.rev, time: A.time }; el().hidden = true; S.page = 'about'; window.draw(); go('home'); }, adPublish: askPublish, adGo: publish
  });
  return { open, back, draw, known: () => S.env.set.admin === '1', shown: () => !!A && !el().hidden, reopen() { if (A) show(-1); }, step(s) { if (A && A.pub) { A.pub.step = s; drawSheet(); } }, type(x) { put(x.dataset.b, x.value); if (!x.dataset.b.startsWith('form.')) keep(); } };
})();

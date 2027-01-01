'use strict';
// Public Android hardware inventory + manual, local diagnostics. No system settings are changed.
const hardwareText = (en, ur) => S.lang === 'ur' ? ur : en;
const hardwareColors = [
  ['White', 'Safed', '#ffffff'], ['Black', 'Kala', '#000000'], ['Red', 'Surkh', '#ff0000'],
  ['Green', 'Sabz', '#00ff00'], ['Blue', 'Neela', '#0000ff'], ['Gray', 'Gray', '#808080']
];
let hardwareScreen = null, hardwareAudio = null;

function hardwareLabTile() {
  return `<button data-do="hardwareLabOpen"><span class="orb">${icon('chip')}</span><b>${hardwareText('Hardware Lab', 'Hardware Lab')}</b></button>`;
}

function hardwareLabOpen() {
  if (typeof featureEnabled === 'function' && !featureEnabled('hardwareLab')) return featureOff();
  stopHardwareTone();
  openSheet(() => hardwareText('Hardware Lab', 'Hardware Lab'), () =>
    `<p class="soft">${hardwareText('Manual checks and live Android device detection. Nothing is modified or sent anywhere.', 'Manual checks aur Android device detection. Koi setting change ya data send nahi hoga.')}</p>`
    + rows(
      row('duo', 'Dual Screen Lab', hardwareText('Detected displays and manual visual checks', 'Displays aur manual screen checks'), 'hardwareDualOpen')
      + row('waves', 'Quad DAC Lab', hardwareText('Wired headset detection and channel test', 'Wired headset detection aur channel test'), 'hardwareDacOpen')
      + row('touch', 'OLED Screen Tester', hardwareText('Solid colors, burn-in inspection and touch grid', 'Colors, burn-in aur touch grid'), 'hardwareOledOpen')
    ), { hardwareLab: 'menu' });
}

function hardwareSubOpen(which, oldChecks) {
  stopHardwareTone();
  const o = { which, busy: true, result: null, error: '', tone: '', checks: oldChecks instanceof Set ? oldChecks : new Set() };
  openSheet(() => which === 'dual' ? 'Dual Screen Lab' : 'Quad DAC Lab', () => {
    const r = o.result;
    const tools = which === 'dual' ? hardwareDualBody(r, o.checks) : hardwareDacBody(r, o.tone);
    return (o.busy ? `<p class="soft">${hardwareText('Reading connected hardware…', 'Connected hardware check ho raha hai…')}</p>` :
      o.error ? note('alert', '', h(o.error), '', true) : '') + tools
      + `<div class="btns two">${btn(hardwareText('Refresh', 'Dobara check'), 'hardwareRefresh', { icon: 'update', arg: which, off: o.busy })}${btn(hardwareText('Back', 'Wapas'), 'hardwareLabOpen')}</div>`;
  }, { hardwareLab: which, hardwareState: o });
  call('hardwareLab').then(r => { o.result = r; }, e => {
    o.error = hardwareText('Device inventory is unavailable. Manual checks are still usable.', 'Device maloomat nahi mili. Manual checks ab bhi use kar sakte hain.');
  }).then(() => {
    o.busy = false;
    if (sheet && sheet.hardwareState === o) drawSheet();
  });
}

function hardwareDualBody(r, checks = new Set()) {
  const ds = r && r.displays || [], extra = ds.filter(d => !d.primary);
  let status = hardwareText('Display inventory unavailable', 'Display maloomat nahi mili');
  if (r && r.displayAvailable) status = extra.length
    ? hardwareText('Additional display detected by Android', 'Android ko extra display mila')
    : hardwareText('No additional display detected by Android', 'Android ko extra display nahi mila');
  const detail = r && r.displayAvailable
    ? ds.map(d => row('phone', h(d.name || ('Display ' + d.id)),
        h((d.primary ? hardwareText('Primary', 'Main') : hardwareText('Additional', 'Extra')) + ' · ' + d.width + ' × ' + d.height + ' · ' + (d.refreshHz || '?') + ' Hz · ' + (d.on ? hardwareText('On', 'On') : hardwareText('Not on', 'On nahi'))), '', { end: ' ' })).join('')
    : '';
  return note('duo', status, hardwareText('The LG case or a virtual display may not be exposed to an ordinary app. Detection does not prove the case passed a hardware test.', 'LG case ya virtual display app ko nazar na bhi aaye. Detection se hardware pass sabit nahi hota.'))
    + detail
    + `<h3>${hardwareText('Manual checklist', 'Manual checklist')}</h3>
    <div class="hardware-checks">${[
      [hardwareText('Open the case and enable Dual Screen using LG controls.', 'Case khol kar LG controls se Dual Screen on karein.')],
      [hardwareText('Check both displays stay visible; rotate the phone and check orientation.', 'Dono screens check karein; phone rotate kar ke orientation dekhein.')],
      [hardwareText('Use the color and touch tests on this display. If the ROM can move the app to the second display, repeat them there.', 'Is display par color aur touch test karein. Agar ROM doosri screen par app move kare to wahan bhi repeat karein.')],
      [hardwareText('Reconnect the case gently if needed and refresh this inventory.', 'Zaroorat par case gently reconnect karke inventory refresh karein.')]
    ].map((line, i) => `<label class="hardware-check"><input type="checkbox" data-hardware-check="${i}"${checks.has(i) ? ' checked' : ''} aria-label="${h(hardwareText('Mark completed check', 'Check complete mark karein') + ' ' + (i + 1))}"><span>${line[0]}</span></label>`).join('')}</div>
    <div class="btns">${btn(hardwareText('Open screen tests', 'Screen tests kholein'), 'hardwareOledOpen', { icon: 'touch', cls: 'main' })}</div>`;
}

function hardwareAudioName(k) {
  return ({ earpiece: hardwareText('Earpiece','Earpiece'), speaker: hardwareText('Speaker','Speaker'),
    wiredHeadset: hardwareText('Wired headset','Wired headset'), wiredHeadphones: hardwareText('Wired headphones','Wired headphones'),
    bluetooth: 'Bluetooth', hdmi: 'HDMI', usb: 'USB', other: hardwareText('Other audio output','Doosra audio output') })[k] || hardwareText('Unknown','Maloom nahi');
}

function hardwareDacBody(r, status) {
  const outputs = r && r.audioOutputs || [], wired = outputs.some(x => x.wired);
  const inv = r && r.audioAvailable;
  const wiredState = !inv ? hardwareText('Audio inventory unavailable', 'Audio maloomat nahi mili')
    : wired ? hardwareText('Wired headphones detected', 'Wired headphones mil gaye')
      : hardwareText('No wired headphones detected', 'Wired headphones nahi mile');
  const volume = inv && r.volume >= 0 && r.maxVolume > 0 ? Math.round(r.volume * 100 / r.maxVolume) + '%' : hardwareText('Unavailable', 'Maloom nahi');
  return note('waves', wiredState, hardwareText('Android lists available outputs. That does not prove the LG Quad DAC is active or whether those outputs are the current route. Check the LG Hi-Fi Quad DAC setting and use wired headphones for this test.', 'Android available audio outputs dikhata hai. Is se LG Quad DAC active honay ya current route ki tasdeeq nahi hoti. LG Hi-Fi Quad DAC setting check karein aur wired headphones use karein.'))
    + (inv ? outputs.map(x => row('waves', h(hardwareAudioName(x.type)), h(x.label || ''), '', { end: ' ' })).join('') : '')
    + row('waves', hardwareText('Media volume', 'Media volume'), h(volume), '', { end: ' ' })
    + note('alert', hardwareText('Start with a low volume', 'Pehle volume kam karein'), hardwareText('Set the phone media volume low before testing. Each button plays a quiet, brief 440 Hz tone through the current system output only.', 'Test se pehle phone media volume kam karein. Har button current system output par halka aur chhota 440 Hz tone play karta hai.'), '', true)
    + `<div class="btns two">${btn(hardwareText('Left tone', 'Left tone'), 'hardwareTone', { arg: 'left', icon: 'waves', cls: 'main' })}${btn(hardwareText('Right tone', 'Right tone'), 'hardwareTone', { arg: 'right', icon: 'waves', cls: 'main' })}</div><div class="btns">${btn(hardwareText('Stop sound', 'Awaz band'), 'hardwareToneStop', { icon: 'stop' })}</div>
      <p class="soft hardware-audio-status" role="status">${h(status || hardwareText('Listen for sound only on the selected side. Crossfeed or mono accessibility settings can change the result.', 'Awaz sirf selected side par sunain. Mono ya crossfeed settings se result badal sakta hai.'))}</p>`;
}

function stopHardwareTone() {
  if (!hardwareAudio) return;
  const a = hardwareAudio;
  hardwareAudio = null;
  try { if (a.osc) a.osc.stop(); } catch (_) {}
  try { a.ctx.close().catch(() => {}); } catch (_) {}
}
async function playHardwareTone(side) {
  stopHardwareTone();
  const state = sheet && sheet.hardwareState;
  if (!state || state.which !== 'dac') return;
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) throw new Error('WebAudio');
    const ctx = new Audio(), a = { ctx, osc: null };
    hardwareAudio = a;
    if (ctx.state === 'suspended') await ctx.resume();
    if (hardwareAudio !== a || !sheet || sheet.hardwareState !== state) {
      try { await ctx.close(); } catch (_) {}
      return;
    }
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    a.osc = osc; osc.type = 'sine'; osc.frequency.value = 440;
    const n = ctx.currentTime; gain.gain.setValueAtTime(0, n);
    gain.gain.linearRampToValueAtTime(0.025, n + 0.06);
    gain.gain.setValueAtTime(0.025, n + 0.66);
    gain.gain.linearRampToValueAtTime(0, n + 0.78);
    osc.connect(gain);
    if (ctx.createStereoPanner) {
      const pan = ctx.createStereoPanner(); pan.pan.value = side === 'left' ? -1 : 1; gain.connect(pan); pan.connect(ctx.destination);
    } else {
      const merge = ctx.createChannelMerger(2); gain.connect(merge, 0, side === 'left' ? 0 : 1); merge.connect(ctx.destination);
    }
    osc.start(n); osc.stop(n + 0.8);
    osc.onended = () => { if (hardwareAudio === a) stopHardwareTone(); };
    state.tone = hardwareText('Played ' + side + ' channel. Mark the result by listening; no automatic pass.', side + ' channel play hua. Sun kar khud check karein.');
  } catch (_) {
    stopHardwareTone();
    state.tone = hardwareText('Audio tone failed or is unsupported by this ROM/WebView.', 'Is ROM/WebView par audio tone nahi chala.');
  }
  if (sheet && sheet.hardwareState === state) drawSheet();
}

function hardwareOledOpen() {
  stopHardwareTone();
  openSheet(() => 'OLED Screen Tester', () =>
    `<p class="soft">${hardwareText('Look for persistent marks, stuck pixels or tint in each solid color. System bars may remain visible. This is a visual test, not an automatic panel diagnosis. Avoid leaving a bright image on the OLED for long. Tap the screen to restore hidden controls.', 'Har solid color par permanent marks, stuck pixels aur tint dekhein. System bars visible reh sakti hain. Yeh visual test hai, automatic diagnosis nahi. Bright image zyada dair na chhorain. Hidden controls wapas lanay ke liye screen tap karein.')}</p>
    <div class="hardware-swatches">${hardwareColors.map((c, i) => `<button class="gl" data-do="hardwareColor" data-arg="${i}"><i style="background:${c[2]}"></i><span>${hardwareText(c[0], c[1])}</span></button>`).join('')}</div>
    <div class="btns">${btn(hardwareText('Touch grid test', 'Touch grid test'), 'hardwareTouch', { cls: 'main', icon: 'touch' })}${btn(hardwareText('Back', 'Wapas'), 'hardwareLabOpen')}</div>`, { hardwareLab: 'oled' });
}

function hardwareScreenClose() {
  if (!hardwareScreen) return false;
  hardwareScreen.el.remove();
  hardwareScreen = null;
  return true;
}
function hardwareScreenOpen(mode, idx = 0) {
  hardwareScreenClose();
  const el = document.createElement('section');
  el.id = 'hardware-screen-test';
  el.className = 'hardware-screen-test';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', hardwareText('Screen test', 'Screen test'));
  hardwareScreen = { el, mode, idx, hidden: false, touched: new Set() };
  document.body.appendChild(el);
  if (mode === 'touch') renderHardwareTouch(); else renderHardwareColor();
}

function renderHardwareColor() {
  const s = hardwareScreen, color = hardwareColors[s.idx];
  s.el.style.background = color[2];
  s.el.classList.remove('is-touch');
  s.el.classList.toggle('hardware-pure', s.hidden);
  s.el.innerHTML = `<div class="hardware-screen-controls">
    <b>${hardwareText(color[0], color[1])}</b>
    <button data-do="hardwareColorNext">${hardwareText('Next', 'Agla')} →</button>
    <button data-do="hardwareColorHide">${hardwareText('Hide controls', 'Controls hide')}</button>
    <button data-do="hardwareScreenClose">${hardwareText('Exit', 'Bahar')}</button>
    </div>`;
  s.el.onclick = e => { if (s.hidden && !e.target.closest('[data-do]')) { s.hidden = false; renderHardwareColor(); } };
  if (!s.hidden) s.el.querySelector('button').focus({ preventScroll: true });
}

function renderHardwareTouch() {
  const s = hardwareScreen;
  s.el.style.background = '#111522'; s.el.classList.add('is-touch');
  s.el.innerHTML = `<div class="hardware-touch-head">
    <b>${hardwareText('Touch every cell', 'Har cell touch karein')}</b><span id="hardware-touch-count" role="status">0/32</span>
    <button data-do="hardwareTouchReset">${hardwareText('Reset', 'Reset')}</button><button data-do="hardwareScreenClose">${hardwareText('Exit', 'Bahar')}</button></div>
    <div class="hardware-touch-grid" aria-label="${hardwareText('Touch test grid', 'Touch test grid')}">${Array.from({length: 32}, (_, i) => `<div data-hardware-cell="${i}"></div>`).join('')}</div>
    <p class="hardware-touch-foot">${hardwareText('Drag or tap across every square; a missed square suggests retesting, not proof of a fault.', 'Har square par tap ya drag karein; missed square ko dobara test karein.')}</p>`;
  const grid = s.el.querySelector('.hardware-touch-grid');
  const hit = (x, y) => {
    const cell = document.elementFromPoint(x, y);
    if (!cell || !grid.contains(cell) || !cell.hasAttribute('data-hardware-cell')) return;
    const i = +cell.dataset.hardwareCell; if (s.touched.has(i)) return;
    s.touched.add(i); cell.classList.add('is-hit');
    s.el.querySelector('#hardware-touch-count').textContent = s.touched.size + '/32';
  };
  if ('PointerEvent' in window) {
    grid.addEventListener('pointerdown', e => { e.preventDefault(); grid.setPointerCapture(e.pointerId); hit(e.clientX, e.clientY); });
    grid.addEventListener('pointermove', e => { if (grid.hasPointerCapture(e.pointerId)) hit(e.clientX, e.clientY); });
  } else {
    const touches = e => { e.preventDefault(); for (const p of e.touches) hit(p.clientX, p.clientY); };
    grid.addEventListener('touchstart', touches, { passive: false }); grid.addEventListener('touchmove', touches, { passive: false });
    grid.addEventListener('mousedown', e => hit(e.clientX, e.clientY));
    grid.addEventListener('mousemove', e => { if (e.buttons) hit(e.clientX, e.clientY); });
  }
  s.el.querySelector('button').focus({ preventScroll: true });
}

Object.assign(DO, {
  hardwareLabOpen, hardwareDualOpen() { hardwareSubOpen('dual'); }, hardwareDacOpen() { hardwareSubOpen('dac'); },
  hardwareRefresh(which) { const o = sheet && sheet.hardwareState; hardwareSubOpen(which === 'dual' ? 'dual' : 'dac', o && o.which === 'dual' ? o.checks : null); },
  hardwareOledOpen, hardwareTone(side) { if (side === 'left' || side === 'right') playHardwareTone(side); },
  hardwareToneStop() { stopHardwareTone(); },
  hardwareColor(i) { i = Number(i); if (Number.isInteger(i) && hardwareColors[i]) hardwareScreenOpen('color', i); },
  hardwareColorNext() { if (hardwareScreen && hardwareScreen.mode === 'color') { hardwareScreen.idx = (hardwareScreen.idx + 1) % hardwareColors.length; renderHardwareColor(); } },
  hardwareColorHide() { if (hardwareScreen && hardwareScreen.mode === 'color') { hardwareScreen.hidden = true; renderHardwareColor(); } },
  hardwareTouch() { hardwareScreenOpen('touch'); }, hardwareTouchReset() { if (hardwareScreen && hardwareScreen.mode === 'touch') { hardwareScreen.touched.clear(); renderHardwareTouch(); } },
  hardwareScreenClose
});

// Hardware back stops a test first, then the existing app resumes its normal navigation.
const hardwarePreviousBack = window.V60.back;
window.V60.back = function () { if (hardwareScreenClose()) return true; stopHardwareTone(); return hardwarePreviousBack.apply(this, arguments); };
document.addEventListener('keydown', e => { if (e.key === 'Escape' && hardwareScreenClose()) e.preventDefault(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) stopHardwareTone(); });
new MutationObserver(() => { if ($('sheet').hidden) { stopHardwareTone(); hardwareScreenClose(); } }).observe($('sheet'), { attributes: true, attributeFilter: ['hidden'] });

// Preserve checklist selections across live inventory redraw, refresh and theme changes.
document.addEventListener('change', e => {
  const o = sheet && sheet.hardwareState, x = e.target;
  if (!o || o.which !== 'dual' || !x || !x.dataset || x.dataset.hardwareCheck == null) return;
  const i = Number(x.dataset.hardwareCheck);
  if (!Number.isInteger(i) || i < 0 || i >= 4) return;
  if (x.checked) o.checks.add(i); else o.checks.delete(i);
});

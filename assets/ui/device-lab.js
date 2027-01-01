'use strict';
// Read-only, permission-light diagnostics. Missing native values are deliberately not guessed.
const labText = (en, ur) => S.lang === 'ur' ? ur : en;
const labUnknown = () => labText('Not available on this device', 'Is phone par dastiyab nahi');
const labNumber = v => typeof v === 'number' && Number.isFinite(v);
const labVal = (v, f) => labNumber(v) ? f(v) : labUnknown();
const labValue = v => v === undefined || v === null || v === '' ? labUnknown() : String(v);
const labBool = v => typeof v === 'boolean' ? v ? labText('Yes', 'Haan') : labText('No', 'Nahi') : labUnknown();
const labSize = v => labVal(v, n => n === 0 ? '0 B' : bytes(n));
const labStatus = v => ({
  1: labText('Unknown', 'Maloom nahi'), 2: labText('Charging', 'Charge ho raha hai'),
  3: labText('Discharging', 'Charge kam ho raha hai'), 4: labText('Not charging', 'Charge nahi ho raha'),
  5: labText('Full', 'Full')
})[v] || labUnknown();
const labHealth = v => ({
  1: labText('Unknown', 'Maloom nahi'), 2: labText('Good', 'Theek'),
  3: labText('Overheated', 'Zyada garam'), 4: labText('Dead', 'Kharab'),
  5: labText('Overvoltage', 'Voltage zyada'), 6: labText('Unspecified failure', 'Battery fault'),
  7: labText('Cold', 'Zyada thandi')
})[v] || labUnknown();
const labThermal = v => ({
  0: labText('Normal', 'Normal'), 1: labText('Light', 'Halka'), 2: labText('Moderate', 'Darmiyani'),
  3: labText('Severe', 'Zyada'), 4: labText('Critical', 'Critical'), 5: labText('Emergency', 'Emergency'),
  6: labText('Shutdown', 'Band hone wala')
})[v] || labUnknown();
const labFacts = pairs => '<dl class="facts sure">' + pairs.map(([k, v]) => '<dt>' + h(k) + '</dt><dd>' + h(v) + '</dd>').join('') + '</dl>';
const labSection = (title, pairs) => '<section class="gl pad" style="margin:12px 0"><h3 style="margin-bottom:12px">' + h(title) + '</h3>' + labFacts(pairs) + '</section>';
const labBatteryFields = b => [
  [labText('Charge level', 'Charge'), labVal(b.percent, n => n + '%')],
  [labText('Android battery status', 'Android battery status'), labStatus(b.status)],
  [labText('Android battery condition', 'Android battery ki halat'), labHealth(b.health)],
  [labText('Battery temperature', 'Battery temperature'), labVal(b.tempDeciC, n => (n / 10).toFixed(1) + ' °C')],
  [labText('Battery voltage', 'Battery voltage'), labVal(b.voltageMv, n => (n / 1000).toFixed(3) + ' V')],
  [labText('Battery current (+ charging, − discharging)', 'Battery current (+ charge, − discharge)'), labVal(b.currentUa, n => (n / 1000).toFixed(0) + ' mA')],
  [labText('Remaining charge counter', 'Baqi charge counter'), labVal(b.chargeUah, n => (n / 1000).toFixed(0) + ' mAh')]
];
const labPerformanceFields = p => [
  [labText('Thermal stress', 'Garmi ka status'), labThermal(p.thermalStatus)],
  [labText('Processor cores available to app', 'App ko dastiyab processor cores'), labVal(p.cpuCores, String)],
  [labText('Available RAM / total', 'Khali RAM / total'), labSize(p.ramFree) + ' / ' + labSize(p.ramSize)],
  [labText('Low-memory warning', 'Kam RAM warning'), labBool(p.lowMemory)],
  [labText('Available storage / total', 'Khali storage / total'), labSize(p.diskFree) + ' / ' + labSize(p.diskSize)]
];
const labDeviceFields = d => [
  [labText('Reported model', 'Phone ka model'), labValue(d.model)],
  [labText('Reported V600 variant suffix', 'Reported V600 variant suffix'), labValue((/^LM[- ]?V600([A-Z0-9]{1,8})$/i.exec(d.model || '') || [])[1])],
  [labText('Device codename', 'Device codename'), labValue(d.device)],
  [labText('Product', 'Product'), labValue(d.product)],
  [labText('Board', 'Board'), labValue(d.board)],
  [labText('Android version', 'Android version'), labValue(d.android)],
  [labText('Security patch', 'Security patch'), labValue(d.patch)],
  [labText('ROM/build label', 'ROM/build label'), labValue(d.build)],
  [labText('Kernel', 'Kernel'), labValue(d.kernel)],
  [labText('Likely LG V60 family', 'Mumkin LG V60 family'), labBool(d.v60)]
];
const labNetworkFields = n => [
  [labText('Connected', 'Connected'), labBool(n.connected)],
  [labText('Connection type', 'Connection type'), labValue(n.transport)],
  [labText('Radio technology', 'Radio technology'), labValue(n.networkType)],
  [labText('Internet validated by Android', 'Android ne internet verify kiya'), labBool(n.validated)],
  [labText('Metered connection', 'Metered connection'), labBool(n.metered)],
  [labText('Transport-reported signal (raw)', 'Transport signal (raw)'), labVal(n.networkSignalRaw, String)],
  [labText('Cell signal level', 'Cell signal level'), labVal(n.cellBars, v => v + ' / 4')],
  [labText('Estimated link down / up (not internet speed)', 'Link estimate down / up (internet speed nahi)'), labVal(n.linkDownKbps, v => (v / 1000).toFixed(1) + ' Mbps') + ' / ' + labVal(n.linkUpKbps, v => (v / 1000).toFixed(1) + ' Mbps')],
  [labText('VoLTE registration', 'VoLTE registration'), labUnknown()]
];

// Whitelist public-safe device facts, numeric readings, and short known-format error codes only.
// Deliberately excludes Build.DISPLAY, raw logs, filenames, URLs, IPs, app lists, serials, IMEI, SIM and Wi-Fi data.
function deviceLabReport(d, activities) {
  const unknown = 'Unavailable', valid = v => typeof v === 'string' && /^[a-zA-Z0-9. _-]{1,64}$/.test(v) ? v : unknown;
  const b = d.battery || {}, p = d.performance || {}, n = d.network || {};
  const numeric = (v, unit) => labNumber(v) ? v + (unit || '') : unknown;
  const flags = v => typeof v === 'boolean' ? String(v) : unknown;
  // Known error codes may describe the type of fault without including the associated private detail/log.
  const errors = [...new Set((Array.isArray(activities) ? activities : []).filter(a => a && a.ok === false && typeof a.code === 'string' && /^E_[A-Z0-9_]{1,32}$/.test(a.code)).map(a => a.code))].slice(0, 8);
  // Do not share arbitrary device-property strings, even when they look harmless.
  const model = /^LM[- ]?V600[A-Z0-9]{0,8}$/i.test(d.model || '') ? valid(d.model) : unknown;
  const device = typeof d.device === 'string' && /^timelm[a-z0-9_-]{0,16}$/i.test(d.device) ? valid(d.device) : unknown;
  const android = /^\d+(?:\.\d+){0,2}$/.test(d.android || '') ? d.android : unknown;
  const patch = /^\d{4}-\d{2}-\d{2}$/.test(d.patch || '') ? d.patch : unknown;
  const kernel = typeof d.kernel === 'string' ? /^\d+(?:\.\d+){1,3}/.exec(d.kernel) : null;
  const version = S.env && typeof S.env.version === 'string' && /^\d+(?:\.\d+){0,3}$/.test(S.env.version) ? S.env.version : unknown;
  return [
    'V60 Toolkit redacted support report', 'Toolkit version: ' + version,
    'Model: ' + model, 'Device family: ' + device, 'Android: ' + android, 'Security patch: ' + patch,
    'Kernel numeric version: ' + (kernel ? kernel[0] : unknown), 'LG V60 family: ' + flags(d.v60),
    'Battery: ' + numeric(b.percent, '%'), 'Battery status code: ' + numeric(b.status),
    'Battery health code: ' + numeric(b.health), 'Battery temp: ' + (labNumber(b.tempDeciC) ? (b.tempDeciC / 10).toFixed(1) + ' C' : unknown),
    'RAM available/total: ' + numeric(p.ramFree, ' bytes') + ' / ' + numeric(p.ramSize, ' bytes'),
    'Storage available/total: ' + numeric(p.diskFree, ' bytes') + ' / ' + numeric(p.diskSize, ' bytes'),
    'Thermal status code: ' + numeric(p.thermalStatus), 'Low-memory warning: ' + flags(p.lowMemory),
    'Network connected: ' + flags(n.connected), 'Internet validated: ' + flags(n.validated),
    'Recent Toolkit error codes: ' + (errors.join(', ') || 'None available')
  ].join('\n');
}

function deviceLabTile() {
  return act('cockpit', labText('Device Lab', 'Device Lab'), labText('Health · Network · Variant · Gaming · Support', 'Health · Network · Variant · Gaming · Support'), 'deviceLabOpen');
}

function deviceLabOpen() {
  if (typeof featureEnabled === 'function' && !featureEnabled('deviceLab')) return featureOff();
  const o = { tab: 'health', r: null, err: '', loading: false, live: false, timer: null, first: null, probe: null, probeBusy: false, probeError: '' };
  const tabs = [
    ['health', 'battery', labText('Health Check', 'Health Check')],
    ['network', 'network', labText('Network Lab', 'Network Lab')],
    ['variant', 'phone', labText('Variant', 'Variant')],
    ['gaming', 'chip', labText('Gaming Monitor', 'Gaming Monitor')],
    ['support', 'logs', labText('Support Report', 'Support Report')]
  ];
  const refresh = () => { if (sheet && sheet.deviceLab === o) drawSheet(); };
  const sample = async () => {
    if (o.loading) return;
    o.loading = true; o.err = '';
    refresh();
    try { o.r = await call('deviceLab'); } catch (e) { o.err = errText(e); }
    finally { o.loading = false; refresh(); }
  };
  const liveTick = async () => {
    if (!o.live || !sheet || sheet.deviceLab !== o || o.tab !== 'gaming') { o.live = false; return; }
    if (document.visibilityState === 'hidden') { o.live = false; refresh(); return; }
    await sample();
    if (!o.first && o.r) o.first = { sample: o.r.sample, percent: o.r.battery && o.r.battery.percent };
    if (o.live && sheet && sheet.deviceLab === o && o.tab === 'gaming') o.timer = setTimeout(liveTick, 2500);
  };
  o.stop = () => { clearTimeout(o.timer); o.live = false; };
  o.sample = sample;
  o.start = () => { if (o.live) return; o.live = true; o.first = null; liveTick(); refresh(); };
  o.runProbe = async () => {
    if (o.probeBusy) return;
    o.probeBusy = true; o.probe = null; o.probeError = ''; refresh();
    try { o.probe = await call('deviceLabProbe'); } catch (e) { o.probeError = errText(e); }
    finally { o.probeBusy = false; refresh(); }
  };
  const report = () => deviceLabReport(o.r || {}, S.did);
  const tabButtons = () => '<div class="chips" role="tablist" aria-label="' + h(labText('Device Lab views', 'Device Lab views')) + '">' + tabs.map(([k, ic, label]) => '<button class="chip" role="tab" aria-selected="' + (o.tab === k) + '" aria-pressed="' + (o.tab === k) + '" data-do="deviceLabTab" data-arg="' + k + '">' + icon(ic) + h(label) + '</button>').join('') + '</div>';
  const render = () => {
    let content = '';
    const r = o.r;
    if (o.err) content += note('alert', '', o.err, '', true);
    if (!r && !o.err) content += '<div class="busy">' + icon('update') + '<span>' + h(labText('Reading device status…', 'Phone ka status parh rahe hain…')) + '</span></div>';
    if (r) {
      const b = r.battery || {}, p = r.performance || {}, n = r.network || {};
      if (o.tab === 'health') {
        content += labSection(labText('Battery & charging', 'Battery aur charging'), labBatteryFields(b));
        content += '<p class="soft small">' + h(labText('Android condition is not measured battery wear or capacity percentage. Current and charge counter depend on the hardware.', 'Android condition battery ki asli capacity ya wear percentage nahi hai. Current aur charge counter hardware par depend hain.')) + '</p>';
        content += labSection(labText('Memory & storage', 'Memory aur storage'), labPerformanceFields(p));
      } else if (o.tab === 'network') {
        content += labSection(labText('Connectivity & signal', 'Connectivity aur signal'), labNetworkFields(n));
        content += '<p class="soft small">' + h(labText('No location or phone-state permission is requested. Signal data can be hidden by Android; link bandwidth is an estimate only.', 'Location ya phone-state permission nahi maangi jati. Android signal chupa sakta hai; bandwidth sirf estimate hai.')) + '</p>';
        content += note('network', labText('Website connection probe', 'Website connection probe'), h(labText('Only when you tap below, downloads up to 256 KiB from www.lgv60.dev. Response time and sample rate are indicative, not a full internet speed test.', 'Sirf neeche tap par www.lgv60.dev se 256 KiB tak download hoga. Response time aur sample rate andaza hai, poora speed test nahi.')));
        if (o.probeError) content += note('alert', '', o.probeError, '', true);
        if (o.probe) {
          const q = o.probe;
          content += labSection(labText('Website probe result', 'Website probe result'), [
            ['HTTP', labVal(q.httpStatus, String)], [labText('Response time', 'Response time'), labVal(q.responseMs, v => v + ' ms')],
            [labText('Downloaded sample', 'Download sample'), labSize(q.sampleBytes)], [labText('Sample rate', 'Sample rate'), labVal(q.sampleMbps, v => v.toFixed(2) + ' Mbps')]
          ]);
        }
        content += '<div class="btns">' + btn(h(o.probeBusy ? labText('Testing…', 'Test ho raha hai…') : labText('Test website connection', 'Website connection test')), 'deviceLabProbe', { icon: 'network', off: o.probeBusy }) + '</div>';
      } else if (o.tab === 'variant') {
        content += labSection(labText('Reported hardware & ROM', 'Reported hardware aur ROM'), labDeviceFields(r));
        content += note('alert', labText('Compatibility not verified', 'Compatibility verify nahi hui'), h(labText('Custom ROMs may change these device properties. Confirm the exact hardware/carrier variant and ROM requirements before flashing. This detector is not an approval to flash.', 'Custom ROM ye model properties badal sakta hai. Flash se pehle exact hardware/carrier variant aur ROM requirements verify karein. Ye detector flash ki ijazat nahi deta.')), '', true);
      } else if (o.tab === 'gaming') {
        content += '<p class="soft">' + h(labText('Live readings while this screen is open. No overlay, game FPS, GPU speed or background monitoring is claimed.', 'Is screen ke khulay honay tak live readings. Overlay, game FPS, GPU speed ya background monitoring ka claim nahi.')) + '</p>';
        content += labSection(labText('Performance', 'Performance'), labPerformanceFields(p));
        content += labSection(labText('Power & heat', 'Power aur garmi'), labBatteryFields(b).filter((_, i) => [0, 3, 5].includes(i)));
        if (o.first && labNumber(r.sample) && labNumber(o.first.sample)) {
          content += labSection(labText('Session', 'Session'), [
            [labText('Elapsed sampled time', 'Sampled waqt'), Math.max(0, Math.floor((r.sample - o.first.sample) / 1000)) + ' s'],
            [labText('Battery level change', 'Battery charge mein tabdeeli'), labNumber(b.percent) && labNumber(o.first.percent) ? (b.percent - o.first.percent) + ' percentage points' : labUnknown()]
          ]);
        }
        content += '<div class="btns">' + btn(h(o.live ? labText('Stop live readings', 'Live readings band') : labText('Start live readings', 'Live readings shuru')), 'deviceLabLive', { icon: o.live ? 'stop' : 'cockpit', cls: 'main' }) + '</div>';
      } else if (o.tab === 'support') {
        content += note('permission', labText('Redacted report', 'Private data ke baghair report'), h(labText('Only verified-format device facts, summary readings and recent Toolkit error codes are included. No raw logs, app names, IMEI, serial, location, Wi-Fi or SIM identifiers. Review and copy only if you want to share.', 'Sirf device facts, readings aur recent Toolkit error codes hain. Raw logs, app names, IMEI, serial, location, Wi-Fi ya SIM IDs nahi. Pehle parhein, phir share karna ho to copy karein.')));
        content += '<div class="log" style="white-space:pre-wrap">' + h(report()) + '</div><div class="btns">' + btn(h(labText('Copy redacted report', 'Report copy karein')), 'deviceLabCopy', { cls: 'main', icon: 'copy' }) + '</div>';
      }
    }
    return tabButtons() + content + '<div class="btns two">' + btn(h(labText('Refresh', 'Dobara parhein')), 'deviceLabRefresh', { icon: 'update', off: o.loading }) + btn(t('close'), 'closeSheet') + '</div>';
  };
  openSheet(() => labText('Device Lab', 'Device Lab'), render, { deviceLab: o });
  sample();
}

Object.assign(DO, {
  deviceLabOpen() { deviceLabOpen(); },
  deviceLabTab(k) {
    if (!sheet || !sheet.deviceLab || !['health', 'network', 'variant', 'gaming', 'support'].includes(k)) return;
    const o = sheet.deviceLab; o.stop(); o.tab = k; drawSheet();
  },
  deviceLabRefresh() { if (sheet && sheet.deviceLab) sheet.deviceLab.sample(); },
  deviceLabLive() { if (sheet && sheet.deviceLab) { const o = sheet.deviceLab; o.live ? o.stop() : o.start(); drawSheet(); } },
  deviceLabProbe() { if (sheet && sheet.deviceLab && sheet.deviceLab.tab === 'network') sheet.deviceLab.runProbe(); },
  deviceLabCopy() { if (sheet && sheet.deviceLab && sheet.deviceLab.r) { Native.copy(deviceLabReport(sheet.deviceLab.r, S.did)); toast(h(labText('Redacted report copied', 'Report copy ho gayi'))); } }
});

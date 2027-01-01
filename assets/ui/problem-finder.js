'use strict';
// Local troubleshooting guide. Advice is deliberately read-only: no root, reset,
// rescue flash or other repair is started from this screen.
const fixWords = (en, ur) => S.lang === 'ur' ? ur : en;
const FIX_GUIDES = [
  { id: 'network', icon: 'network', en: 'Mobile data / Wi-Fi', ur: 'Mobile data / Wi-Fi',
    steps: [
      ['Check whether the problem affects Wi-Fi, mobile data, or both. Switch airplane mode off and check that the SIM is recognized.', 'Check karein problem Wi-Fi, mobile data ya dono mein hai. Airplane mode band karein aur SIM detect ho rahi hai ya nahi dekhein.'],
      ['Try a known working network or SIM if available. Note the carrier and your exact ROM version; do not change modem or IMEI partitions.', 'Agar mumkin ho doosra working network ya SIM test karein. Carrier aur ROM version note karein; modem ya IMEI partitions na badlein.'],
      ['Open Network Lab and share only the redacted report after checking its contents.', 'Network Lab kholein aur report check karne ke baad sirf private data ke baghair report share karein.']
    ], lab: 'deviceLabOpen' },
  { id: 'finger', icon: 'finger', en: 'Fingerprint sensor', ur: 'Fingerprint sensor',
    steps: [
      ['Clean the screen and finger, dry both, and try again. Check whether Android settings still show Fingerprint.', 'Screen aur ungli saaf aur dry karein, phir try karein. Android settings mein Fingerprint option dekhein.'],
      ['Note whether the issue began after a screen repair or ROM update. Before changing ROM or partitions, obtain an exact-model diagnosis.', 'Note karein masla screen repair ya ROM update ke baad shuru hua. ROM ya partitions badalne se pehle exact model ka diagnosis lein.'],
      ['If the sensor is missing from settings, collect the model and build report for support. Do not erase biometric files or partitions.', 'Agar sensor settings mein nahi hai, support ke liye model aur build report lein. Biometric files ya partitions erase na karein.']
    ], lab: 'deviceLabOpen' },
  { id: 'boot', icon: 'restart', en: 'Bootloop / startup failure', ur: 'Bootloop / start nahi hota',
    steps: [
      ['If the device is hot, disconnect the charger and allow it to cool. Avoid repeated forced restarts.', 'Agar device garam hai charger hata kar thanda hone dein. Bar bar forced restart na karein.'],
      ['Record the exact screen or error, model variant, ROM version, and the last change. If using Toolkit on another phone, inspect the cable status without writing anything.', 'Exact screen ya error, model, ROM version aur aakhri tabdeeli note karein. Doosre phone par Toolkit chala rahe hain to cable status dekhein, kuch write na karein.'],
      ['Keep existing backups. Ask for device-specific advice before flashing, erasing, or factory-resetting.', 'Maujooda backups mehfooz rakhein. Flash, erase ya factory reset se pehle exact device ke liye madad lein.']
    ], lab: 'romLabOpen' },
  { id: 'battery', icon: 'battery', en: 'Battery / charging / heat', ur: 'Battery / charging / heat',
    steps: [
      ['Try a reliable charger and cable, and check charging status while the device is cool. Avoid charging a swollen or damaged battery.', 'Reliable charger aur cable test karein. Device thanda ho to charging status dekhein. Phooli hui ya damaged battery charge na karein.'],
      ['Close intensive applications temporarily and observe the temperature. Current and temperature depend on workload and charging conditions.', 'Heavy apps kuch dair band kar ke temperature dekhein. Current aur temperature workload aur charging par depend karte hain.'],
      ['Use Health Check to inspect available readings. Unknown battery capacity is not proof of a bad battery.', 'Health Check mein available readings dekhein. Capacity unknown ho to battery kharab honay ka saboot nahi.']
    ], lab: 'deviceLabOpen' },
  { id: 'screen', icon: 'phone', en: 'Dual display / OLED / touch', ur: 'Dual display / OLED / touch',
    steps: [
      ['Check both displays and whether the second display is detected. If using a case, disconnect and reconnect it according to the manufacturer instructions.', 'Dono displays aur second display detection check karein. Case laga hai to manufacturer instructions ke mutabiq reconnect karein.'],
      ['Use the display and touch tests to distinguish a visual defect from a particular app. Avoid prolonged high-brightness test patterns.', 'Display aur touch tests se screen aur app ke maslay ka farq dekhein. Zyada dair high brightness test na chalayein.'],
      ['If the connector is damaged, stop testing and have it inspected; do not force it.', 'Agar connector damaged hai to test rok dein aur check karwaein. Force na karein.']
    ], lab: 'hardwareLabOpen' },
  { id: 'audio', icon: 'speaker', en: 'Headphone / DAC / audio', ur: 'Headphone / DAC / audio',
    steps: [
      ['Check system media output, and test with known good wired headphones. Begin at low volume.', 'System media output check karein aur working wired headphones test karein. Kam volume se shuru karein.'],
      ['Use the left/right channel test. A sound test does not prove that the LG Quad DAC is enabled.', 'Left/right channel test karein. Sound test se LG Quad DAC enabled hona confirm nahi hota.'],
      ['If a channel is silent, try another headset and check for physical connector damage. Do not insert objects into the port.', 'Agar aik channel silent hai doosra headset try karein aur connector damage check karein. Port mein koi cheez na daalein.']
    ], lab: 'hardwareLabOpen' }
];
function problemFinderOpen() {
  if (!featureEnabled('problemFinder')) return featureOff();
  openSheet(() => fixWords('Problem finder', 'Masla dhoondein'), () =>
    note('alert', '', fixWords('Choose a symptom. These are troubleshooting suggestions, not an automatic diagnosis. No repair is performed.', 'Masla chunein. Ye troubleshooting mashwaray hain, automatic diagnosis nahi. App koi repair nahi karegi.')) +
    rows(FIX_GUIDES.map(g => row(g.icon === 'speaker' ? 'phone' : g.icon, fixWords(g.en, g.ur), '', 'problemGuide', { arg: g.id })).join('')));
}
function problemGuide(id) {
  if (!featureEnabled('problemFinder')) return featureOff();
  const g = FIX_GUIDES.find(x => x.id === id);
  if (!g) return;
  const instructions = () => g.steps.map((s, i) => String(i + 1) + '. ' + fixWords(...s));
  openSheet(() => fixWords(g.en, g.ur), () =>
    '<div class="gl pad" style="margin-bottom:12px">' +
    instructions().map(s => '<p style="margin-bottom:12px">' + h(s) + '</p>').join('') +
    '</div><div class="btns">' +
    btn(fixWords('Open related lab', 'Related lab kholein'), g.lab, {icon:'command', cls:'main', off: !featureEnabled(({deviceLabOpen:'deviceLab',hardwareLabOpen:'hardwareLab',romLabOpen:'romLab'})[g.lab])}) +
    btn(fixWords('Copy steps', 'Steps copy karein'), 'problemCopy', {icon:'copy', arg:g.id}) +
    btn(fixWords('Back to symptoms', 'Wapas maslay'), 'problemFinderOpen') + '</div>');
}
Object.assign(DO, {
  problemFinderOpen,
  problemGuide,
  problemCopy(id) {
    const g = FIX_GUIDES.find(x => x.id === id);
    if (g) { Native.copy([fixWords(g.en, g.ur), ...g.steps.map((s, i) => String(i + 1) + '. ' + fixWords(...s))].join('\n')); toast(t('copied')); }
  }
});
// Added separately from the existing toolkit grid so its navigation remains intact.
function featureEnabled(key) { return !key || !D().switches || D().switches[key] !== false; }
function featureOff() { toast(fixWords('Disabled by the owner', 'Owner ne band kiya hai')); }
function newFeatureLabs() {
  const items = [
    ['deviceLab','phone',fixWords('Device lab', 'Device lab'),fixWords('Health, network, gaming, model and support report', 'Health, network, gaming, model aur support report'),'deviceLabOpen'],
    ['hardwareLab','touch',fixWords('Hardware lab', 'Hardware lab'),fixWords('OLED, touch, dual display and audio tests', 'OLED, touch, dual display aur audio tests'),'hardwareLabOpen'],
    ['romLab','flashcheck',fixWords('ROM lab', 'ROM lab'),fixWords('Read-only preview and ROM comparison', 'Read-only preview aur ROM compare'),'romLabOpen'],
    ['problemFinder','command',fixWords('Problem finder', 'Masla dhoondein'),fixWords('Step-by-step checks without modifying the phone', 'Phone ko badle baghair step-by-step checks'),'problemFinderOpen']
  ].filter(x => featureEnabled(x[0]));
  return items.length ? '<h2>' + fixWords('Labs & diagnostics', 'Labs aur diagnostics') + '</h2>' + rows(items.map(x => row(x[1],x[2],x[3],x[4])).join('')) : '';
}

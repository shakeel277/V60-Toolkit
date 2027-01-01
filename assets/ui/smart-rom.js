'use strict';
// Bundled snapshot of the owner's public ROM catalog, not a list of recommendations.
// Entries use the corresponding page's canonical URL and manually checked summaries
// of published notes. No account identifiers, installation instructions, or download
// URLs are bundled. The snapshot does not run or download a ROM.
const SMART_ROM_SOURCE = Object.freeze({
  owner: 'LG V60 by Dark',
  page: 'https://www.lgv60.dev/rom/',
  repository: 'https://github.com/shakeel277/LG-V60-FILES',
  commit: 'b4f811184aeab7803986fe684da68821b42f0fe4',
  date: '2027-01-01'
});
const SMART_ROMS = [
  {
    "id": "pmyad5s3p",
    "name": "AviumUi 16.2",
    "page": "https://www.lgv60.dev/rom/aviumui-16-2-lg-v60.html",
    "android": "",
    "category": "Custom ROMs",
    "build": "GApps",
    "status": "beta",
    "posted": "2026-12-30",
    "maintainer": "K5hiroi",
    "size": "",
    "announced": false,
    "features": [],
    "notes": {
      "en": "The listing reports incomplete GApps, partial VoLTE and a dual-SIM patch requirement.",
      "ur": "Listing mein GApps mukammal nahi, VoLTE partial hai aur dual-SIM patch ki zaroorat likhi hai."
    },
    "caution": true,
    "variants": []
  },
  {
    "id": "pmxrddl4h",
    "name": "Lunaris os 3.14",
    "page": "https://www.lgv60.dev/rom/lunaris-os-3-14-lg-v60.html",
    "android": "Android 16",
    "category": "Custom ROMs",
    "build": "GApps",
    "status": "stable",
    "posted": "2026-12-17",
    "maintainer": "Kiyomiyuki17",
    "size": "",
    "announced": false,
    "features": [
      "WiFi",
      "Mobile data",
      "VoLTE",
      "5G",
      "Dual SIM",
      "Camera",
      "Fingerprint",
      "Face unlock",
      "Bluetooth",
      "NFC",
      "Audio",
      "GPS",
      "Fast charging",
      "Root ready"
    ],
    "notes": {
      "en": "The listing notes a dual-SIM patch prerequisite and included GApps. Its known-issue section is blank, not a verified clean bill.",
      "ur": "Listing mein dual-SIM patch ki zaroorat aur GApps included hain. Known-issue section khali hai, tamam cheezein theek hone ka saboot nahi."
    },
    "caution": false,
    "variants": []
  },
  {
    "id": "pmy4mf637",
    "name": "ONE UI 9",
    "page": "https://www.lgv60.dev/rom/one-ui-9-lg-v60.html",
    "android": "Android 17",
    "category": "PORT ROM",
    "build": "GApps",
    "status": "beta",
    "posted": "2026-12-26",
    "maintainer": "Kiyomiyuki17",
    "size": "",
    "announced": false,
    "features": [],
    "notes": {
      "en": "The beta listing mentions a dual-SIM patch requirement and pre-rooting. Known issues are not specified.",
      "ur": "Beta listing mein dual-SIM patch aur pre-rooting ka zikr hai. Known issues wazeh nahi."
    },
    "caution": true,
    "variants": []
  },
  {
    "id": "pmy4klp7r",
    "name": "Thunder os Nex Gen",
    "page": "https://www.lgv60.dev/rom/thunder-os-nex-gen-lg-v60.html",
    "android": "Android 17",
    "category": "Thunder OS",
    "build": "GApps",
    "status": "beta",
    "posted": "2027-01-01",
    "maintainer": "Dr Qadeer",
    "size": "",
    "announced": true,
    "features": [
      "5G",
      "Camera",
      "Dual SIM",
      "Mobile data",
      "VoLTE",
      "WiFi",
      "Face unlock",
      "Bluetooth",
      "NFC",
      "Fingerprint",
      "Audio",
      "Root ready",
      "Fast charging",
      "GPS"
    ],
    "notes": {
      "en": "This is an announcement saying the ROM is coming soon, not confirmation that a build is available.",
      "ur": "Yeh aane wali ROM ka announcement hai, abhi build milne ki tasdeeq nahi."
    },
    "caution": true,
    "variants": []
  },
  {
    "id": "pmxrqcs0p",
    "name": "⚡️ HyperOS 3.0 | The Elite Evolution",
    "page": "https://www.lgv60.dev/rom/hyperos-3-0-the-elite-evolution-lg-v60.html",
    "android": "",
    "category": "PORT ROM",
    "build": "GApps",
    "status": "beta",
    "posted": "2026-12-17",
    "maintainer": "Dr Qadeer",
    "size": "",
    "announced": false,
    "features": [
      "WiFi",
      "Mobile data",
      "Camera",
      "Bluetooth",
      "NFC",
      "GPS",
      "Fast charging",
      "Root ready"
    ],
    "notes": {
      "en": "The listing reports single-SIM operation, unresolved dual-SIM support, haptics, fingerprint, Quad DAC, occasional System UI freezes, and face lock marked untested with a broken-camera note. Access is restricted to Elite members.",
      "ur": "Listing mein single-SIM operation, dual-SIM support ka masla, haptics, fingerprint, Quad DAC, kabhi System UI freeze aur face lock untested (broken-camera note) likha hai. Access Elite members tak mehdood hai."
    },
    "caution": true,
    "variants": []
  },
  {
    "id": "pmxri547e",
    "name": "COLOR OS 17",
    "page": "https://www.lgv60.dev/rom/color-os-17-lg-v60.html",
    "android": "Android 17",
    "category": "PORT ROM",
    "build": "GApps",
    "status": "stable",
    "posted": "2026-12-17",
    "maintainer": "@Kiyomiyuki17",
    "size": "5.80 GB",
    "announced": false,
    "features": [
      "WiFi",
      "Mobile data",
      "VoLTE",
      "5G",
      "Dual SIM",
      "Camera",
      "Fingerprint",
      "Face unlock",
      "Bluetooth",
      "NFC",
      "Audio",
      "GPS",
      "Fast charging",
      "Root ready"
    ],
    "notes": {
      "en": "The listing notes a dual-SIM patch requirement. Its known-issue section requests reports; absence of reports is not verification.",
      "ur": "Listing mein dual-SIM patch ki zaroorat likhi hai. Known-issue section reports mangta hai; reports na hona verification nahi."
    },
    "caution": false,
    "variants": []
  },
  {
    "id": "pmxrecpnc",
    "name": "ONE UI 8.0",
    "page": "https://www.lgv60.dev/rom/one-ui-8-0-lg-v60.html",
    "android": "Android 16",
    "category": "PORT ROM",
    "build": "GApps",
    "status": "stable",
    "posted": "2026-12-17",
    "maintainer": "@Kiyomiyuki17",
    "size": "",
    "announced": false,
    "features": [
      "WiFi",
      "Mobile data",
      "VoLTE",
      "5G",
      "Dual SIM",
      "Camera",
      "Fingerprint",
      "Bluetooth",
      "NFC",
      "Audio",
      "GPS",
      "Fast charging",
      "Root ready"
    ],
    "notes": {
      "en": "The listing reports partial SIM2 support and a face unlock issue, and notes a dual-SIM patch prerequisite.",
      "ur": "Listing mein SIM2 partial support, face unlock ka masla aur dual-SIM patch ki zaroorat likhi hai."
    },
    "caution": true,
    "variants": []
  },
  {
    "id": "evox124",
    "name": "Evolution X 12.4 Unofficial",
    "page": "https://www.lgv60.dev/rom/evolution-x-12-4-unofficial-lg-v60.html",
    "android": "Android 17",
    "category": "Custom ROMs",
    "build": "GApps",
    "status": "stable",
    "posted": "2026-12-01",
    "maintainer": "@K5hiroi",
    "size": "",
    "announced": false,
    "features": [
      "WiFi",
      "Mobile data",
      "VoLTE",
      "5G",
      "Dual SIM",
      "Camera",
      "Fingerprint",
      "Face unlock",
      "Bluetooth",
      "NFC",
      "Audio",
      "GPS",
      "Fast charging",
      "Root ready"
    ],
    "notes": {
      "en": "The listing says dual-SIM users need a patch on stock first. It does not identify exact tested model variants.",
      "ur": "Listing ke mutabiq dual-SIM users ko stock ROM par patch chahiye. Test kiye gaye exact models nahi likhe."
    },
    "caution": false,
    "variants": []
  },
  {
    "id": "thx15",
    "name": "Thunder OS 1.5",
    "page": "https://www.lgv60.dev/rom/thunder-os-1-5-lg-v60.html",
    "android": "Android 13",
    "category": "Thunder OS",
    "build": "GApps",
    "status": "stable",
    "posted": "2026-07-13",
    "maintainer": "Dr Qadeer",
    "size": "",
    "announced": false,
    "features": [
      "WiFi",
      "Mobile data",
      "VoLTE",
      "5G",
      "Dual SIM",
      "Camera",
      "Fingerprint",
      "Face unlock",
      "Bluetooth",
      "NFC",
      "Audio",
      "GPS",
      "Fast charging",
      "Root ready"
    ],
    "notes": {
      "en": "The maintainer notes a Docomo network issue with the default dual-SIM setup and includes a Docomo/SoftBank network-fix link. Read the current owner page for scope.",
      "ur": "Maintainer ne default dual-SIM setup mein Docomo network masla likha aur Docomo/SoftBank network-fix link diya hai. Scope ke liye owner page parhein."
    },
    "caution": true,
    "variants": [
      {
        "variant": "docomo",
        "kind": "warning",
        "en": "The listing specifically reports a Docomo networking problem because dual-SIM is enabled by default.",
        "ur": "Listing mein Docomo network ka masla specifically likha hai, kyunke dual-SIM default hai."
      },
      {
        "variant": "softbank",
        "kind": "mention",
        "en": "A Docomo/SoftBank network-fix link is listed; a separate SoftBank diagnosis or exact model test is not stated.",
        "ur": "Docomo/SoftBank network-fix link diya gaya hai; SoftBank ka alag diagnosis ya exact model test nahi likha."
      }
    ]
  },
  {
    "id": "thx14",
    "name": "Thunder OS 1.4",
    "page": "https://www.lgv60.dev/rom/thunder-os-1-4-lg-v60.html",
    "android": "Android 13",
    "category": "Thunder OS",
    "build": "",
    "status": "stable",
    "posted": "2026-02-24",
    "maintainer": "Dr Qadeer",
    "size": "",
    "announced": false,
    "features": [
      "WiFi",
      "Mobile data",
      "VoLTE",
      "5G",
      "Dual SIM",
      "Camera",
      "Fingerprint",
      "Face unlock",
      "Bluetooth",
      "NFC",
      "Audio",
      "GPS",
      "Fast charging",
      "Root ready"
    ],
    "notes": {
      "en": "The listing mentions server registration before installation. No exact tested device variant is stated.",
      "ur": "Listing mein installation se pehle server registration ka zikr hai. Exact tested model nahi likha."
    },
    "caution": false,
    "variants": []
  },
  {
    "id": "thx13",
    "name": "Thunder OS 1.3",
    "page": "https://www.lgv60.dev/rom/thunder-os-1-3-lg-v60.html",
    "android": "Android 13",
    "category": "Thunder OS",
    "build": "GApps",
    "status": "stable",
    "posted": "",
    "maintainer": "Dr Qadeer",
    "size": "",
    "announced": false,
    "features": [
      "WiFi",
      "Mobile data",
      "VoLTE",
      "5G",
      "Dual SIM",
      "Camera",
      "Fingerprint",
      "Bluetooth",
      "NFC",
      "Audio",
      "GPS",
      "Fast charging",
      "Root ready"
    ],
    "notes": {
      "en": "No specific variant test or documented issue is listed in this snapshot. This does not prove safety.",
      "ur": "Is snapshot mein model-specific test ya wazeh issue nahi likha. Yeh safety ka saboot nahi."
    },
    "caution": false,
    "variants": []
  },
  {
    "id": "thx12",
    "name": "Thunder OS 1.2",
    "page": "https://www.lgv60.dev/rom/thunder-os-1-2-lg-v60.html",
    "android": "Android 13",
    "category": "Thunder OS",
    "build": "GApps",
    "status": "stable",
    "posted": "",
    "maintainer": "Dr Qadeer",
    "size": "",
    "announced": false,
    "features": [
      "WiFi",
      "Mobile data",
      "5G",
      "Dual SIM",
      "Camera",
      "Fingerprint",
      "Bluetooth",
      "NFC",
      "Audio",
      "GPS",
      "Fast charging",
      "Root ready"
    ],
    "notes": {
      "en": "The listing mentions Docomo support/optimization and VoLTE on models it calls GL, but does not specify exact model codes or tested configurations.",
      "ur": "Listing mein Docomo support/optimization aur GL models par VoLTE ka zikr hai, lekin exact model codes ya tested configuration nahi likhi."
    },
    "caution": false,
    "variants": [
      {
        "variant": "docomo",
        "kind": "mention",
        "en": "The listing describes Docomo support/optimization, but does not name L-51A or any exact tested hardware/firmware configuration.",
        "ur": "Listing mein Docomo support/optimization likhi hai, lekin L-51A ya exact tested hardware/firmware configuration nahi likhi."
      }
    ]
  },
  {
    "id": "thx10",
    "name": "Thunder OS 1.0",
    "page": "https://www.lgv60.dev/rom/thunder-os-1-0-lg-v60.html",
    "android": "Android 13",
    "category": "Thunder OS",
    "build": "GApps",
    "status": "stable",
    "posted": "",
    "maintainer": "Dr Qadeer",
    "size": "",
    "announced": false,
    "features": [
      "WiFi",
      "Mobile data",
      "5G",
      "Camera",
      "Fingerprint",
      "Bluetooth",
      "NFC",
      "Audio",
      "GPS",
      "Fast charging"
    ],
    "notes": {
      "en": "The listing warns that some users may encounter Wi-Fi or data issues related to its custom kernel.",
      "ur": "Listing mein custom kernel se mutalliq Wi-Fi ya data maslay ka zikr hai."
    },
    "caution": true,
    "variants": []
  },
  {
    "id": "alpha47",
    "name": "AlphaDroid 4.7 Unofficial",
    "page": "https://www.lgv60.dev/rom/alphadroid-4-7-unofficial-lg-v60.html",
    "android": "Android 16",
    "category": "Custom ROMs",
    "build": "Vanilla",
    "status": "stable",
    "posted": "2026-11-30",
    "maintainer": "@K5hiroi",
    "size": "",
    "announced": false,
    "features": [
      "Fast charging",
      "Fingerprint",
      "5G",
      "NFC",
      "Bluetooth",
      "Camera",
      "VoLTE",
      "Mobile data",
      "Dual SIM",
      "WiFi",
      "Face unlock",
      "Audio",
      "Root ready",
      "GPS"
    ],
    "notes": {
      "en": "The listing describes a vanilla build, carrier-dependent VoLTE, and a dual-SIM patch prerequisite on stock.",
      "ur": "Listing mein vanilla build, carrier-dependent VoLTE aur stock par dual-SIM patch ki zaroorat hai."
    },
    "caution": false,
    "variants": []
  },
  {
    "id": "axion29",
    "name": "AxionOS 2.9 Unofficial",
    "page": "https://www.lgv60.dev/rom/axionos-2-9-unofficial-lg-v60.html",
    "android": "Android 16",
    "category": "Custom ROMs",
    "build": "Vanilla",
    "status": "stable",
    "posted": "2026-11-30",
    "maintainer": "@K5hiroi",
    "size": "",
    "announced": false,
    "features": [
      "WiFi",
      "Mobile data",
      "5G",
      "Dual SIM",
      "Camera",
      "Fingerprint",
      "Bluetooth",
      "NFC",
      "Audio",
      "GPS",
      "Fast charging",
      "Root ready",
      "VoLTE",
      "Face unlock"
    ],
    "notes": {
      "en": "The listing reports a 3D Sound Engine issue in social apps and notes a dual-SIM patch prerequisite.",
      "ur": "Listing mein social apps ka 3D Sound Engine issue aur dual-SIM patch ki zaroorat likhi hai."
    },
    "caution": true,
    "variants": []
  },
  {
    "id": "lunaris313",
    "name": "LunarisAOSP 3.13 Unofficial",
    "page": "https://www.lgv60.dev/rom/lunarisaosp-3-13-unofficial-lg-v60.html",
    "android": "Android 16",
    "category": "Custom ROMs",
    "build": "GApps",
    "status": "stable",
    "posted": "2026-11-30",
    "maintainer": "@K5hiroi",
    "size": "",
    "announced": false,
    "features": [
      "WiFi",
      "Mobile data",
      "5G",
      "Dual SIM",
      "Camera",
      "Fingerprint",
      "Bluetooth",
      "NFC",
      "Audio",
      "GPS",
      "Fast charging",
      "Root ready",
      "VoLTE"
    ],
    "notes": {
      "en": "The listing reports a 3D Sound Engine issue in social apps and requests testers. It notes a dual-SIM patch prerequisite.",
      "ur": "Listing mein social apps ka 3D Sound Engine issue, testers ki zaroorat aur dual-SIM patch ki zaroorat likhi hai."
    },
    "caution": true,
    "variants": []
  },
  {
    "id": "crdroid131",
    "name": "crDroid 13.1 Unofficial",
    "page": "https://www.lgv60.dev/rom/crdroid-13-1-unofficial-lg-v60.html",
    "android": "Android 17",
    "category": "Custom ROMs",
    "build": "Vanilla",
    "status": "stable",
    "posted": "2026-11-25",
    "maintainer": "@Gimhan5",
    "size": "",
    "announced": false,
    "features": [
      "WiFi",
      "Mobile data",
      "5G",
      "Dual SIM",
      "Camera",
      "Fingerprint",
      "Bluetooth",
      "NFC",
      "Audio",
      "GPS",
      "Fast charging",
      "Root ready",
      "Face unlock"
    ],
    "notes": {
      "en": "The listing describes a vanilla build and notes a dual-SIM patch prerequisite. Exact tested variants are not listed.",
      "ur": "Listing mein vanilla build aur dual-SIM patch ki zaroorat likhi hai. Exact tested variants nahi likhe."
    },
    "caution": false,
    "variants": []
  },
  {
    "id": "infx42",
    "name": "Infinity X 4.2 Unofficial",
    "page": "https://www.lgv60.dev/rom/infinity-x-4-2-unofficial-lg-v60.html",
    "android": "Android 17",
    "category": "Custom ROMs",
    "build": "GApps",
    "status": "stable",
    "posted": "2026-11-18",
    "maintainer": "@Kiyomiyuki17",
    "size": "2.42Gb",
    "announced": false,
    "features": [
      "WiFi",
      "Mobile data",
      "VoLTE",
      "5G",
      "Dual SIM",
      "Camera",
      "Fingerprint",
      "Face unlock",
      "Bluetooth",
      "NFC",
      "Audio",
      "GPS",
      "Fast charging",
      "Root ready"
    ],
    "notes": {
      "en": "The listing says the optional 5.15 kernel is unstable and notes a dual-SIM patch prerequisite.",
      "ur": "Listing ke mutabiq optional kernel 5.15 unstable hai aur dual-SIM patch ki zaroorat hai."
    },
    "caution": true,
    "variants": []
  },
  {
    "id": "pmy6v4hyr",
    "name": "CrossFlash ROM A13",
    "page": "https://www.lgv60.dev/rom/crossflash-rom-a13-lg-v60.html",
    "android": "Android 13",
    "category": "Custom ROMs",
    "build": "GApps",
    "status": "stable",
    "posted": "2026-12-28",
    "maintainer": "",
    "size": "",
    "announced": false,
    "features": [
      "Fast charging",
      "GPS",
      "Audio",
      "NFC",
      "Fingerprint",
      "Bluetooth",
      "Face unlock",
      "Camera",
      "Dual SIM",
      "WiFi",
      "Mobile data",
      "5G",
      "VoLTE"
    ],
    "notes": {
      "en": "The cross-flash listing does not identify exact model variants; cross-flashing requires separate device-specific review.",
      "ur": "Cross-flash listing mein exact model variants nahi likhe. Cross-flash se pehle device-specific review chahiye."
    },
    "caution": false,
    "variants": []
  }
];

// Exact model names are reported by Android, not proof of original hardware.
// The Japanese model aliases below are from the carriers' own model pages;
// the four LM model codes are listed in the owner's stock-firmware catalog.
const SMART_ROM_MODELS = Object.freeze([
  {id:'docomo',name:'Docomo · L-51A',aliases:['L51A'],source:'https://www.docomo.ne.jp/support/product/l51a/index.html'},
  {id:'softbank',name:'SoftBank · A001LG',aliases:['A001LG'],source:'https://www.softbank.jp/mobile/support/manual/smartphone/lg-v60-thinq-5g/menu/14426/'},
  {id:'v600tm',name:'LM-V600TM',aliases:['LMV600TM','V600TM']},
  {id:'v600ea',name:'LM-V600EA',aliases:['LMV600EA','V600EA']},
  {id:'v600vm',name:'LM-V600VM',aliases:['LMV600VM','V600VM']},
  {id:'v600am',name:'LM-V600AM',aliases:['LMV600AM','V600AM']}
]);
const SR = {choice:'auto',filter:'all',query:'',detail:'',modelMenu:false};
const srText = (en,ur)=> S.lang==='ur'?ur:en;
const srUnknown = ()=>srText('Not verified','Verify nahi hua');
const srModelById = id=>SMART_ROM_MODELS.find(x=>x.id===id)||null;
function srDetected(env){
  const model=String(env&&env.model||'').trim().toUpperCase().replace(/[\s_-]/g,'');
  const match=SMART_ROM_MODELS.find(x=>x.aliases.includes(model));
  return match?match.id:'unknown';
}
function srVariant(){
  return SR.choice==='auto'?srDetected(S.env):SR.choice;
}
function srEvidence(rom,variant){
  return variant==='unknown'?null:(rom.variants||[]).find(v=>v.variant===variant)||null;
}
function srVariantLabel(id){
  const m=srModelById(id);
  return m?m.name:srText('Unknown / other model','Unknown / doosra model');
}
function srStatus(rom){
  return rom.announced?srText('Announcement – availability unconfirmed','Announcement – availability confirm nahi'):
    rom.status==='stable'?srText('Catalog: Stable','Catalog: Stable'):
    rom.status==='beta'?srText('Catalog: Beta','Catalog: Beta'):srText('Catalog: status unspecified','Catalog: status maloom nahi');
}
function srEvidenceLabel(rom,variant){
  const e=srEvidence(rom,variant);
  if(!e)return srText('Model match: not verified','Model match: verify nahi hua');
  return e.kind==='warning'?srText('Model-specific warning','Model-specific warning'):srText('Model mentioned – not verified','Model ka zikr – verify nahi');
}
function srSelect(roms,variant,filter,query){
  const terms=String(query||'').toLowerCase().trim().split(/\s+/).filter(Boolean);
  const rank=r=>{const e=srEvidence(r,variant);return e?(e.kind==='warning'?0:1):2;};
  return roms.filter(r=>{
    if(filter==='stable'&&(r.status!=='stable'||r.announced))return false;
    if(filter==='beta'&&(r.status!=='beta'||r.announced))return false;
    if(filter==='announced'&&!r.announced)return false;
    if(filter==='model'&&!srEvidence(r,variant))return false;
    const searchable=[r.name,r.android,r.category,r.build,r.maintainer,r.status,r.announced?'announcement coming soon':'',r.notes.en,r.notes.ur,...r.features,...r.variants.flatMap(x=>[srVariantLabel(x.variant),x.en,x.ur])].join(' ').toLowerCase();
    return terms.every(x=>searchable.includes(x));
  }).sort((a,b)=>rank(a)-rank(b)||roms.indexOf(a)-roms.indexOf(b));
}
function smartRomTile(){
  return row('rom',srText('Smart ROM Match','Smart ROM Match'),srText('Browse '+SMART_ROMS.length+' catalog ROMs; read model-specific notes',SMART_ROMS.length+' catalog ROMs aur model-specific notes dekhein'),'smartRomOpen');
}
function srOpen(){
  SR.detail=''; SR.modelMenu=false;
  openSheet(()=>srText('Smart ROM Match','Smart ROM Match'),srBody,{smartRom:true,find: v=>{SR.query=v.slice(0,120);}});
}
function srDraw(){if(sheet&&sheet.smartRom)drawSheet();}
function srChip(label,act,arg,on){
  return `<button class="chip" data-do="${act}" data-arg="${h(arg)}" aria-pressed="${!!on}">${h(label)}</button>`;
}
function srModelBox(){
  const model=S.env&&S.env.model,device=S.env&&S.env.device,variant=srVariant();
  const detected=srDetected(S.env);
  const m=srModelById(variant);
  return `<section class="gl pad" style="margin-top:10px"><h3>${srText('Target model','Target model')}</h3><dl class="facts"><dt>${srText('Android reports','Android report')}</dt><dd>${h(model||srUnknown())}${device?' · '+h(device):''}</dd><dt>${srText('Matching against','Match target')}</dt><dd>${h(srVariantLabel(variant))}</dd><dt>${srText('Selection','Selection')}</dt><dd>${SR.choice==='auto'?srText('Automatic from reported model','Reported model se auto'):srText('Manually selected','Khud select kiya')}</dd></dl><p class="soft small">${srText('Cross-flashed devices can report a different model. If needed, select the original hardware model manually. A model match is not proof of ROM compatibility.','Cross-flashed phone doosra model report kar sakta hai. Zaroorat ho to asal hardware model select karein. Model match ROM compatibility ka saboot nahi.')}</p>${m&&m.source?btn(srText('Carrier model reference','Carrier model reference'),'smartRomCarrierSource',{icon:'website',arg:m.id,cls:'slim'}):''}${btn(srText(SR.modelMenu?'Close model options':'Choose another model',SR.modelMenu?'Model options band karein':'Doosra model chunein'),'smartRomModelMenu',{icon:'phone',cls:'slim'})}${SR.modelMenu?`<div class="chips" style="margin-top:8px">${srChip(srText('Auto · ','Auto · ')+srVariantLabel(detected),'smartRomModel','auto',SR.choice==='auto')}${SMART_ROM_MODELS.map(m=>srChip(m.name,'smartRomModel',m.id,SR.choice===m.id)).join('')}${srChip(srVariantLabel('unknown'),'smartRomModel','unknown',SR.choice==='unknown')}</div>`:''}</section>`;
}
function srListCard(r,variant){
  const evidence=srEvidence(r,variant);
  const details=[r.android||srText('Android version unspecified','Android version maloom nahi'),r.category,r.build].filter(Boolean).join(' · ');
  let classes=evidence&&evidence.kind==='warning'?'warn':'';
  return `<section class="gl pad ${classes}" style="margin-top:10px"><div class="grow"><h3>${h(r.name)}</h3><p class="soft small">${h(details)} · ${h(srStatus(r))}</p><p style="font-weight:630;margin-top:6px">${h(srEvidenceLabel(r,variant))}</p><p class="soft small">${h(evidence?srText(evidence.en,evidence.ur):srText(r.notes.en,r.notes.ur))}</p></div><div class="btns">${btn(srText('Read details','Details parhein'),'smartRomDetail',{arg:r.id,icon:'about',cls:'slim'})}${btn(srText('Owner page','Owner page'),'smartRomSource',{arg:r.id,icon:'website',cls:'slim'})}</div></section>`;
}
function srDetails(r){
  const variant=srVariant(),e=srEvidence(r,variant);
  const other=(r.variants||[]).filter(x=>x.variant!==variant);
  const facts=[['ROM',r.name],[srText('Android','Android'),r.android||srUnknown()],[srText('Build listing','Build listing'),r.build||srUnknown()],[srText('Category','Category'),r.category],[srText('Catalog status','Catalog status'),srStatus(r)],[srText('Listed date','Listed date'),r.posted],[srText('Catalog credit','Catalog credit'),r.maintainer],[srText('Listed file size','Listed file size'),r.size]].filter(x=>x[1]);
  return btn(srText('Back to catalog','Catalog par wapas'),'smartRomBack',{icon:'parent',cls:'slim'})+
    `<section class="gl pad" style="margin-top:10px"><h3>${h(r.name)}</h3><dl class="facts">${facts.map(x=>`<dt>${h(x[0])}</dt><dd>${h(x[1])}</dd>`).join('')}</dl></section>`+
    note(e&&e.kind==='warning'?'alert':'verify',h(srEvidenceLabel(r,variant))+' · '+h(srVariantLabel(variant)),h(e?srText(e.en,e.ur):srText('The catalog has no explicit evidence for this exact selected variant. Do not treat this listing as compatible.','Catalog mein is exact selected model ka wazeh saboot nahi. Is listing ko compatible na samjhein.')),'',true)+
    note(r.caution?'alert':'about',srText('Catalog notes','Catalog notes'),h(srText(r.notes.en,r.notes.ur)),'',!!r.caution)+
    (other.length?`<h3 style="margin-top:12px">${srText('Other model notices','Doosre models ke notices')}</h3>`+other.map(x=>note(x.kind==='warning'?'alert':'verify',h(srVariantLabel(x.variant)),h(srText(x.en,x.ur)),'',true)).join(''):'')+
    (r.features.length&&!r.announced?`<h3 style="margin-top:12px">${srText('Features the owner page lists','Owner page par likhe features')}</h3><p class="soft small">${srText('General catalog claims, not test results on your phone or exact variant.','Catalog ke general claims hain, aap ke phone ya exact model ke test nahi.')}</p><div class="tags start">${r.features.map(f=>`<span class="tag">${h(f)}</span>`).join('')}</div>`:'')+
    note('alert','',srText('Flash safety, file signatures, exact firmware, bootloader, and original hardware are not verified here. Review the current owner page and make a verified backup before considering any installation.','Flash safety, file signatures, exact firmware, bootloader aur asal hardware yahan verify nahi hue. Installation se pehle current owner page parhein aur verified backup banayein.'),'',true)+
    `<p class="soft small" style="overflow-wrap:anywhere">${h(r.page)}</p><div class="btns">${btn(srText(r.announced?'View announcement':'Read latest owner page',r.announced?'Announcement dekhein':'Latest owner page parhein'),'smartRomSource',{arg:r.id,icon:'website',cls:'main'})}</div>`;
}
function srBody(){
  const selected=SMART_ROMS.find(x=>x.id===SR.detail);
  if(selected)return srDetails(selected);
  const v=srVariant(),items=srSelect(SMART_ROMS,v,SR.filter,SR.query);
  const filters=[['all',srText('All','Sab')],['stable',srText('Listed stable','Listed stable')],['beta',srText('Listed beta','Listed beta')],['announced',srText('Announcements','Announcements')],['model',srText('My model notes','Mere model ke notes')]];
  return note('verify',srText('Read-only catalog','Read-only catalog'),srText('Offline snapshot of LG V60 by Dark. Search and compare published notes here; no download or flash starts automatically. No listing is certified for your phone.','LG V60 by Dark ka offline snapshot. Yahan published notes search karein; koi download ya flash khud start nahi hoga. Koi listing aap ke phone ke liye certified nahi.'))+
    srModelBox()+
    `<label class="field"><span>${srText('Search ROMs','ROMs search karein')}</span><input type="text" id="find" value="${h(SR.query)}" placeholder="${srText('Name, Android, issue…','Naam, Android, issue…')}" maxlength="120" autocomplete="off" autocapitalize="off" aria-label="${srText('Search ROM catalog','ROM catalog search')}"></label><div class="chips" style="margin-top:12px">${filters.map(x=>srChip(x[1],'smartRomFilter',x[0],SR.filter===x[0])).join('')}</div><p class="soft small" style="margin-top:12px">${items.length} / ${SMART_ROMS.length} ${srText('listings · model notices first, not a safety ranking','listings · model notices pehle, safety ranking nahi')}</p>`+
    (items.length?items.map(r=>srListCard(r,v)).join(''):note('alert','',SR.filter==='model'?srText('No explicit notes for this selected model. That does not mean the ROMs are safe; try the full catalog.','Selected model ke wazeh notes nahi. Is ka matlab ROMs safe nahi; poora catalog dekhein.'):srText('No ROMs match the current search and filter.','Current search aur filter se koi ROM match nahi.'),'',true))+
    `<p class="soft small" style="margin:14px 0 6px">${srText('Offline snapshot: ','Offline snapshot: ')}${h(SMART_ROM_SOURCE.date)} · ${h(SMART_ROM_SOURCE.commit.slice(0,7))}. ${srText('Availability and notes may change.','Availability aur notes badal sakte hain.')}</p><div class="btns">${btn(srText('Latest owner catalog','Latest owner catalog'),'smartRomCatalog',{icon:'website',cls:'slim'})}${btn(srText('Snapshot source','Snapshot source'),'smartRomSnapshot',{icon:'website',cls:'slim'})}</div>`;
}
Object.assign(DO,{
  smartRomOpen:srOpen,
  smartRomModelMenu(){SR.modelMenu=!SR.modelMenu;srDraw();},
  smartRomModel(k){if(k==='auto'||k==='unknown'||srModelById(k)){SR.choice=k;SR.modelMenu=false;srDraw();}},
  smartRomFilter(k){if(['all','stable','beta','announced','model'].includes(k)){SR.filter=k;srDraw();}},
  smartRomDetail(id){if(SMART_ROMS.some(r=>r.id===id)){SR.detail=id;drawSheet(true);}},
  smartRomBack(){SR.detail='';drawSheet(true);},
  smartRomSource(id){const r=SMART_ROMS.find(x=>x.id===id);if(r&&/^https:\/\/www\.lgv60\.dev\/rom\/[a-z0-9-]+\.html$/.test(r.page))openSite(r.page);},
  smartRomCatalog(){openSite(SMART_ROM_SOURCE.page);},
  smartRomSnapshot(){openSite(SMART_ROM_SOURCE.repository+'/tree/'+SMART_ROM_SOURCE.commit+'/rom');},
  smartRomCarrierSource(id){const m=srModelById(id);if(m&&m.source)openSite(m.source);}
});

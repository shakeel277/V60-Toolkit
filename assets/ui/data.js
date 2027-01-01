// What the app shows until the owner publishes something from the admin panel. Published data replaces these, part by part.
const DEFAULTS = {
  owner: {
    name: 'Dark', tagline: { en: 'Owner of LG V60 Dark', ur: 'LG V60 Dark ke owner' }, dp: '',
    bio: { en: 'I use an LG V60 myself, and share its ROMs, tools and guides at www.lgv60.dev.', ur: 'Main khud LG V60 istemal karta hun, aur is ke ROM, tools aur guides www.lgv60.dev par share karta hun.' }
  },
  links: [
    { icon: 'website', title: { en: 'Website', ur: 'Website' }, url: 'https://www.lgv60.dev/' },
    { icon: 'telegram', title: { en: 'Telegram group', ur: 'Telegram group' }, url: 'https://t.me/LG_V60_PAKISTANI' },
    { icon: 'telegram', title: { en: 'Telegram channel', ur: 'Telegram channel' }, url: 'https://t.me/qcloudlgv60' },
    { icon: 'whatsapp', title: { en: 'WhatsApp group', ur: 'WhatsApp group' }, url: 'https://chat.whatsapp.com/JCJh4ai1LYZAI7bbNQWkcy' },
    { icon: 'discord', title: { en: 'Discord server', ur: 'Discord server' }, url: 'https://discord.gg/sncvNaCHw' },
    { icon: 'youtube', title: { en: 'ROM reviews', ur: 'ROM reviews' }, url: 'https://www.youtube.com/@faisugaming69' },
    { icon: 'telegram', title: { en: 'Message Dark', ur: 'Dark ko message' }, url: 'https://t.me/Dark0007899' }
  ],
  // Where buttons in the app lead. An empty one hides its button.
  places: { library: 'https://www.lgv60.dev/#roms', guide: 'https://www.lgv60.dev/', tools: 'https://developer.android.com/tools/releases/platform-tools' },
  notice: { on: false, kind: 'info', text: { en: '', ur: '' }, url: '' },
  posts: [],
  policies: [
    { title: { en: 'Privacy', ur: 'Privacy' }, text: {
      en: 'Your backups, logins, contacts, messages, call log, Wi-Fi passwords, IMEI data and files stay on your phone. The app sends a backup somewhere only when you choose Send to Google Drive yourself, and only locked with your password. The list of your apps is read on the phone and goes nowhere.\n\nThe app reads news, links and updates from the owner\'s public page on GitHub and from www.lgv60.dev, which GitHub hosts too. To show how many people are online, it asks a free counting service, Abacus, to add one to a number. No name, account or phone detail is sent. Like any website, GitHub and Abacus can see the IP address a request comes from.\n\nYou can switch the counting off in Look and settings.\n\nThe app has no ads and no accounts.',
      ur: 'Aap ke backup, login, contacts, SMS, call log, Wi-Fi password, IMEI data aur files aap ke phone me hi rehte hain. Backup kahin tab hi jata he jab aap khud Google Drive par bhejein chunein, aur wo bhi aap ke password se lock ho kar. Aap ki apps ki list phone me hi parhi jati he, kahin nahi jati.\n\nApp khabrein, links aur update GitHub par owner ke public page se, aur www.lgv60.dev se leti he, jo GitHub par hi he. Online log ginne ke liye app ek free ginti ki service, Abacus, ko number me ek barhane ka kehti he. Naam, account ya phone ki koi maloomat nahi jati. Har website ki tarah GitHub aur Abacus request ka IP address dekh sakti hain.\n\nAap yeh ginti Look aur settings me band kar sakte hain.\n\nApp me ads aur accounts nahi hain.' } },
    { title: { en: 'Flashing is at your own risk', ur: 'Flash apni zimmedari par' }, text: {
      en: 'Flashing can stop a phone from starting, erase its data and end its warranty. The app checks what it writes and saves the old image first when you let it, but it cannot know whether an image suits your phone.\n\nYou decide what to flash, and Dark is not responsible for the result. If you are not sure, ask in the community first.',
      ur: 'Flash karne se phone band reh sakta he, data mit sakta he aur warranty khatam ho sakti he. App apna likha hua check karti he, aur aap kahein to purani image pehle save karti he, lekin yeh nahi jaan sakti ke image aap ke phone ke liye sahi he ya nahi.\n\nKya flash karna he yeh aap ka faisla he, aur nateeje ka zimmedar Dark nahi. Yaqeen na ho to pehle community me poochein.' } },
    { title: { en: 'Backups and IMEI', ur: 'Backup aur IMEI' }, text: {
      en: 'A backup of the modem partitions holds the IMEI of one phone. The app restores it only to the phone it came from, and compares the chip to be sure.\n\nAn app backup holds your logins. Lock it with a password.\n\nKeep backups private and never give them to anyone. Putting one phone\'s IMEI on another phone is against the law in many countries, and this app does not do it.\n\nKeep a copy on a PC. If the phone is lost, the backup on it is lost too.',
      ur: 'Modem partitions ke backup me ek phone ka IMEI hota he. App ise sirf usi phone me wapas dalti he jis ka he, aur yaqeen ke liye chip milati he.\n\nApp backup me aap ke login hote hain. Use password se lock karein.\n\nBackup kisi ko na dein. Ek phone ka IMEI dusre phone me dalna kai mulkon me qanoon ke khilaf he, aur yeh app aisa nahi karti.\n\nEk copy PC par rakhein. Phone gum hua to us me rakha backup bhi gum ho jayega.' } },
    { title: { en: 'Not made by LG', ur: 'LG ki app nahi' }, text: {
      en: 'V60 Toolkit is an independent app by Dark. It is not made, checked or supported by LG. LG and V60 ThinQ are names of their owner and are used here only to say which phone the app is for.',
      ur: 'V60 Toolkit Dark ki apni app he. LG ne ise na banaya, na check kiya, na support karta he. LG aur V60 ThinQ apne malik ke naam hain, yahan sirf phone batane ke liye likhe hain.' } }
  ],
  placeStash: {},
  update: null,
  betaUpdate: null,
  look: { format: 2, design: 'command', light: 'commandlight', dash: 'commanddeck', mode: 'dark', rollout: null, appearance: { title:{en:'',ur:''}, subtitle:{en:'',ur:''}, badge:{en:'',ur:''}, themeNames:{}, dashboardNames:{} } },
  donate: [],
  switches: { apps: true, library: true, donate: true, online: true, posts: true, kernel: true, other: true, pc: true, edl: true, rom: true, tools: true, load: true, deviceLab: true, hardwareLab: true, romLab: true, problemFinder: true, betaChannel: true, smartRom: true, smartDownloads: true, snapshotLab: true, customDashboard: true, setupWizard: true, offlineGuides: true, discoveryMode: true, moduleManager: true, updateCenter: true, backupVault: true, appManager: true, privacyDashboard: true, storageAnalyzer: true, batteryTimeline: true, performanceRecorder: true, audioLab: true, smartAlerts: true, smartProfiles: true, rescueCenter: true, deviceJournal: true, firmwareTracker: true, devicePassport: true, screenshotStudio: true, personalizationStudio: true, communityHub: true, homeHeaderText: true, homeStats: true, homeBattery: true, homeStorage: true, homeRam: true, homeTemperature: true, homeQuickActions: true, homeBackupCoverage: true, homeCableStatus: true, homeSummary: true, homeActivity: true, homeCommunityNews: true, homeDeviceDetails: true, homeSmartAlertCard: true }
};
/** What is new in this version, ready for the owner to publish or change. */
const WHATSNEW = { code: 24, text: {
  en: 'New Device Lab, Hardware Lab, ROM Lab and Problem Finder; additional themes and two-device dashboard; optional Stable/Beta update channel. New Command Center UI with matching light mode, reliability fixes, improved About and Admin control center, and upgrade-signing checks. Smart ROM Match, Downloads, personal dashboard, setup guides, snapshots and separate Apps/Data backup. Root Module Manager, Backup Vault, Update Center, app/privacy/storage tools, device monitoring, recovery and personalization. Command Center opens first; owner can apply a dashboard/theme once to all users, then each user may customize. Screen blinking and workspace navigation fixed. Compact live stats in the overview, quick tools higher up; owner-editable dashboard text, theme/dashboard names and card visibility.',
  ur: 'Naya Device Lab, Hardware Lab, ROM Lab aur Problem Finder; naye themes aur do-device dashboard; Stable/Beta updates ka option. Naya Command Center UI, matching light mode, reliability fixes, naya About aur Admin control center, aur update signing checks. Smart ROM Match, Downloads, personal dashboard, setup guides, snapshots aur alag Apps/Data backup. Root Module Manager, Backup Vault, Update Center, app/privacy/storage tools, device monitoring, recovery aur personalization. Pehli baar Command Center, owner ek baar sab par design laga sakta hai, phir user apni marzi se badal sakta hai. Screen blinking aur workspace navigation fix. Compact stats, quick tools upar, owner dashboard text, names aur card visibility edit kar sakta hai.' } };
const DESIGNS = [['classy', 'Classy Blue'], ['frost', 'Night Frost'], ['liquid', 'Liquid'], ['aurora', 'Aurora'], ['ember', 'Ember'], ['rose', 'Rose'], ['circuit', 'Circuit'], ['carbon', 'Carbon Black'], ['pearl', 'Classy White'], ['prism', 'Prism'], ['mint', 'Mint'], ['sky', 'Sky']];
const LIGHT = ['pearl', 'prism', 'mint', 'sky'];
const DASHES = ['duo', 'cockpit', 'vault', 'ring', 'stack', 'map'];
const LINK_ICONS = ['website', 'telegram', 'whatsapp', 'discord', 'youtube', 'github', 'facebook', 'link'];
const DONATE_ICONS = ['bank', 'wallet', 'coin', 'link'];
const POST_ICONS = ['news', 'rom', 'kernel', 'guide', 'download'];

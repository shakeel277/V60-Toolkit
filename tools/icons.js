// Makes assets/ui/icons.js from Lucide (ISC) and Simple Icons (CC0). Run: node tools/icons.js <node_modules>
const fs = require('fs'), path = require('path'), nm = process.argv[2];
const line = {
  duo: 'columns-2', cockpit: 'gauge', vault: 'vault', contacts: 'contact-round', history: 'history', timer: 'timer', many: 'archive-restore', same: 'equal', unchecked: 'shield-off',
  load: 'file-input', script: 'scroll-text',
  extract: 'package-open', logs: 'clipboard-list', command: 'square-code', slot: 'arrow-left-right', wipe: 'eraser', verity: 'shield-off', folder: 'folder', file: 'file', parent: 'corner-left-up', send: 'send', unlocked: 'lock-open',
  home: 'house', backup: 'hard-drive-download', flash: 'zap', restart: 'rotate-cw', about: 'info', language: 'languages', theme: 'palette',
  root: 'key-round', shizuku: 'terminal', files: 'folder-open', phone: 'smartphone', battery: 'battery-medium', usb: 'usb', cable: 'cable', pc: 'monitor',
  bootimg: 'file-cog', kernel: 'cpu', rom: 'package', zip: 'file-archive', restore: 'undo-2', trash: 'trash-2', check: 'check', ok: 'circle-check', alert: 'triangle-alert', error: 'circle-x',
  close: 'x', next: 'chevron-right', add: 'plus', copy: 'copy', verify: 'shield-check', recovery: 'wrench', sideload: 'arrow-down-to-line', bootloader: 'square-terminal',
  fastbootd: 'gauge', edl: 'life-buoy', power: 'power', website: 'globe', update: 'refresh-cw', search: 'search', lock: 'lock', network: 'signal', owner: 'user-round', licence: 'scale', save: 'save', edit: 'pencil', stop: 'square', look: 'swatch-book', notify: 'bell', show: 'eye', up: 'arrow-up', down: 'arrow-down', picture: 'image', publish: 'cloud-upload', users: 'users', policy: 'scroll-text', notice: 'megaphone', posts: 'newspaper', link: 'link', heat: 'thermometer', memory: 'memory-stick', disk: 'hard-drive', clock: 'clock', patch: 'calendar-check', ring: 'circle-dashed', stack: 'layers', map: 'grid-3x3', switches: 'toggle-right', guide: 'book-open', news: 'newspaper', touch: 'vibrate', motion: 'circle-play', glass: 'blend', waves: 'waves', admin: 'shield-user', token: 'key-square', repo: 'folder-git-2', password: 'lock-keyhole', app: 'package-check', download: 'download', undo: 'undo-2', settings: 'sliders-horizontal', permission: 'shield-check', facebook: 'thumbs-up', apps: 'layout-grid', library: 'library', flashcheck: 'list-checks', network: 'signal', cloud: 'cloud', compare: 'git-compare', auto: 'calendar-clock', bank: 'landmark', wallet: 'wallet', coin: 'bitcoin', donate: 'hand-heart', widget: 'panel-top', sim: 'card-sim', key: 'key-round', big: 'database', chip: 'cpu', airplane: 'plane', sms: 'message-square-text', calls: 'phone-call', wifi: 'wifi', finger: 'fingerprint', day: 'sun', night: 'moon', daynight: 'sun-moon', nightlight: 'moon-star', unlock: 'lock-open'
};
const brand = { telegram: 'telegram', discord: 'discord', whatsapp: 'whatsapp', youtube: 'youtube', github: 'github' };
const out = {};
for (const [k, f] of Object.entries(line)) {
  const s = fs.readFileSync(path.join(nm, 'lucide-static/icons', f + '.svg'), 'utf8');
  out[k] = { p: s.replace(/<!--[\s\S]*?-->/g, '').replace(/^[\s\S]*?<svg[\s\S]*?>/, '').replace(/<\/svg>\s*$/, '').replace(/\s*\n\s*/g, '') };
}
for (const [k, f] of Object.entries(brand)) out[k] = { b: fs.readFileSync(path.join(nm, 'simple-icons/icons', f + '.svg'), 'utf8').match(/ d="([^"]+)"/)[1] };
fs.writeFileSync(path.join(__dirname, '../assets/ui/icons.js'), '// Made by tools/icons.js from Lucide (ISC) and Simple Icons (CC0).\nconst ICONS=' + JSON.stringify(out) + ';\nfunction icon(n){const i=ICONS[n];if(!i)throw new Error("icon "+n);return i.b?`<svg class="i" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${i.b}"/></svg>`:`<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${i.p}</svg>`}\n');
console.log(Object.keys(out).length + ' icons');

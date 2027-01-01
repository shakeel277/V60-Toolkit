'use strict';
// Offline feature tests against isolated DOM/bridge substitutes; no network or real device writes.
const fs = require('fs'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(require('path').join(__dirname, '../../assets/ui/smart-downloads.js'), 'utf8');
const fixture = (preview) => {
  const elements = { sdUrl: { value: '' }, sdName: { value: '' }, sdSha: { value: '' }, sdError: {}, sdList: {}, sdStart: {} };
  const requests = [], exports = [];
  const state = { items: [{ id: '1', name: 'ROM.zip', status: 'unverified', bytes: 1000, total: 1000, hash: 'a'.repeat(64), expected: '' }], available: 987654321, busy: false };
  const h = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
  const c = { S: { lang: 'en', env: { previewOnly: preview } }, DO: {}, TEXT: {en: {}, ur: {}}, JOB: {}, JOB_END: {}, W: null,
    sheet: null, setTimeout: () => 0, document: { getElementById: id => elements[id] },
    featureEnabled: () => true, featureOff: () => null, icon: k => k, h, bytes: n => String(n),
    note: (i, t, b) => b, btn: (label, a, o={}) => '<button data-do="'+a+'" data-arg="'+(o.arg||'')+'">'+label+'</button>',
    act: () => '', openSheet: (title, body, attrs) => { c.sheet = {...attrs,title,body}; },
    call: async (method, args) => {
      requests.push([method, args]);
      if (method === 'smartDownloadStart') state.busy = true;
      return JSON.parse(JSON.stringify(state));
    },
    ask3: async (how, name) => { exports.push(['pick',how,name]); return {token:'created-document'}; },
    need: (what, next) => next(), start: (...args) => exports.push(args)
  };
  vm.createContext(c); vm.runInContext(src, c);
  return {c, elements, requests, exports};
};
(async () => {
  const p = fixture(true);
  p.c.DO.smartDownloadsOpen();
  await new Promise(setImmediate);
  assert(p.elements.sdList.innerHTML.includes('unverified'));
  assert(!p.elements.sdList.innerHTML.includes('sdExportAsk'));
  p.c.DO.sdExportAsk('1'); await p.c.DO.sdExport('1');
  assert.equal(p.exports.length, 0);
  p.elements.sdUrl.value = 'https://example.org/rom.zip';
  p.elements.sdName.value = 'rom.zip';
  p.elements.sdSha.value = 'f'.repeat(64);
  await p.c.DO.sdStart();
  assert.equal(p.requests.at(-1)[0], 'smartDownloadStart');
  assert.equal(p.requests.at(-1)[1].sha256, 'f'.repeat(64));
  assert.equal(p.elements.sdName.value, '');
  assert.equal(p.elements.sdStart.disabled, true);

  const q = fixture(false); q.c.DO.smartDownloadsOpen();
  await new Promise(setImmediate);
  assert(q.elements.sdList.innerHTML.includes('sdExportAsk'));
  q.c.DO.sdExportAsk('1');
  assert(q.elements.sdList.innerHTML.includes('unverified file'));
  await q.c.DO.sdExport('1');
  assert.deepEqual(q.exports[0], ['pick','create','ROM.zip']);
  assert.equal(q.exports[1][0], 'smartDownloadExport');
  assert.equal(q.exports[1][1].token, 'created-document');
  console.log('Smart Download UI bridge and preview/export checks passed');
})().catch(e => { console.error(e); process.exitCode = 1; });

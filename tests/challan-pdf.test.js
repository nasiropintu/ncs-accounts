'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('src/js/14-challan-pdf.js', 'utf8');

test('PDF page objects and cross-reference offsets are valid', () => {
  const make = vm.runInNewContext(source + '\nchallanPdfFromJpegs;', { TextEncoder, Uint8Array });
  const bytes = Buffer.from(make([
    { width: 1240, height: 1754, bytes: new Uint8Array([255, 216, 255, 217]) },
    { width: 1240, height: 1754, bytes: new Uint8Array([255, 216, 255, 217]) }
  ]));
  const raw = bytes.toString('latin1');
  assert.ok(raw.startsWith('%PDF-1.4'));
  assert.match(raw, /\/Count 2/);
  const xref = Number(raw.match(/startxref\n(\d+)/)[1]);
  assert.equal(raw.slice(xref, xref + 4), 'xref');
  const entries = raw.slice(xref).split('\n').slice(3, 11);
  entries.forEach((entry, i) => {
    const offset = Number(entry.slice(0, 10));
    assert.equal(raw.slice(offset, offset + String(i + 1).length + 6), (i + 1) + ' 0 obj');
  });
});

test('long challans paginate and render all line descriptions', async () => {
  const drawn = [];
  const context = {
    scale() {}, fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
    fillText(s) { drawn.push(s); }, measureText(s) { return { width: String(s).length * 5 }; }
  };
  const document = { fonts: { load: async () => [], ready: Promise.resolve() }, createElement: () => ({
    width: 0, height: 0, getContext: () => context,
    toBlob: cb => cb(new Blob([new Uint8Array([255, 216, 255, 217])], { type: 'image/jpeg' }))
  }) };
  const make = vm.runInNewContext(source + '\nmakeChallanPdf;', {
    document, TextEncoder, Uint8Array, Intl, S: { lang: 'bn' }, toBnNum: String,
    SHOP_BN: 'দোকান', SHOP_EN: 'Shop', SHOP_PROP_BN: '', SHOP_PROP_EN: '',
    SHOP_PHONES: '', SHOP_EMAIL: '', SHOP_ADDR_BN: '', SHOP_ADDR_EN: '',
    POS: { bnWords: () => '' }, wN: String
  });
  const lines = Array.from({ length: 100 }, (_, i) => ({ name: 'পণ্য ' + i, qty: 1, price: 10 }));
  const raw = Buffer.from(await make({ no: 'C1', lines, total: 1000 })).toString('latin1');
  assert.ok(Number(raw.match(/\/Count (\d+)/)[1]) > 1);
  assert.ok(drawn.includes('পণ্য 99'));
});

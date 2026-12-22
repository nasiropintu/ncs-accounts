'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('src/js/13-invoice-management.js', 'utf8');

test('archive renders selected bills as PDFs and delivers a ZIP', async () => {
  const helpers = source.slice(source.indexOf('  function crc32('), source.indexOf('\n})();'));
  let saved, errors = [];
  const ctx = {
    TextEncoder, Uint8Array, Blob, Date, Array, window: {},
    $: () => ({ textContent: 'Export ZIP', disabled: false }),
    makeChallanPdf: async b => new TextEncoder().encode('%PDF-1.4\n' + b.no),
    esc: String, lb: x => x, ltoast() {},
    console: { warn: (...args) => errors.push(args) },
    saveChallanZip: async (blob, name) => { saved = { blob, name }; }
  };
  const run = vm.runInNewContext(helpers + '\nexportInvoiceArchive;', ctx);
  await run([{ no: 'C1', d: '2026-12-18' }], 'date');
  assert.equal(errors.length, 0);
  assert.match(saved.name, /\.zip$/);
  const bytes = Buffer.from(await saved.blob.arrayBuffer());
  assert.equal(bytes.readUInt32LE(0), 0x04034b50);
  assert.ok(bytes.includes(Buffer.from('%PDF-1.4')));
  assert.ok(bytes.includes(Buffer.from('.pdf')));
  assert.equal(bytes.includes(Buffer.from('.html')), false);
});

test('Windows saves ZIP through the Downloads integration', async () => {
  const helper = source.slice(source.indexOf('async function saveChallanZip('), source.indexOf('function requestInvoiceDelete('));
  let received;
  const ctx = { Uint8Array, window: { NCS_ELECTRON: { saveChallanZip: async (name, bytes) => {
    received = { name, bytes }; return { ok: true, filename: name };
  } } } };
  const save = vm.runInNewContext(helper + '\nsaveChallanZip;', ctx);
  await save(new Blob(['ZIP']), 'invoices.zip');
  assert.equal(received.name, 'invoices.zip');
  assert.equal(Buffer.from(received.bytes).toString(), 'ZIP');
});

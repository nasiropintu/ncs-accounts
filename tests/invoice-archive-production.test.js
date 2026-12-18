'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('invoice ZIP preserves large UTF-8 invoices and directory offsets', async () => {
  const source = fs.readFileSync('src/js/13-invoice-management.js', 'utf8');
  const helpers = source.slice(source.indexOf('  function crc32('), source.indexOf('  function safeName('));
  const zipStore = vm.runInNewContext(helpers + '\nzipStore;', { TextEncoder, Blob, Uint8Array });
  const entries = [
    { name: 'README.txt', data: 'Invoices' },
    { name: 'date/invoice.html', data: 'চালান'.repeat(50000) },
    { name: 'date/second.html', data: '<p>Second</p>' }
  ];
  const bytes = Buffer.from(await zipStore(entries).arrayBuffer());
  let offset = 0;
  const offsets = [];
  for (const entry of entries) {
    offsets.push(offset);
    assert.equal(bytes.readUInt32LE(offset), 0x04034b50);
    const size = bytes.readUInt32LE(offset + 18);
    const nameSize = bytes.readUInt16LE(offset + 26);
    const extraSize = bytes.readUInt16LE(offset + 28);
    const start = offset + 30 + nameSize + extraSize;
    assert.equal(bytes.toString('utf8', offset + 30, offset + 30 + nameSize), entry.name);
    assert.equal(bytes.toString('utf8', start, start + size), entry.data);
    offset = start + size;
  }
  const centralStart = offset;
  for (const localOffset of offsets) {
    assert.equal(bytes.readUInt32LE(offset), 0x02014b50);
    assert.equal(bytes.readUInt32LE(offset + 42), localOffset);
    offset += 46 + bytes.readUInt16LE(offset + 28) + bytes.readUInt16LE(offset + 30) + bytes.readUInt16LE(offset + 32);
  }
  assert.equal(bytes.readUInt32LE(offset), 0x06054b50);
  assert.equal(bytes.readUInt16LE(offset + 10), entries.length);
  assert.equal(bytes.readUInt32LE(offset + 16), centralStart);
});

'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function setup() {
  const source = fs.readFileSync('src/js/13-invoice-management.js', 'utf8');
  const functions = source.slice(source.indexOf('function requestInvoiceDelete('));
  const bill = { id: 1, no: 'C1', d: '2026-12-18', total: 100, user: 'staff' };
  const entry = { id: 1, d: bill.d };
  const elements = { invoiceDeleteReason: { value: 'Duplicate' }, invoiceRejectReason: { value: 'Keep record' }, invoiceDeleteReject: {} };
  const state = { bills: [bill], entries: [entry], days: {} };
  let confirm, admin = false;
  const context = {
    S: state, U: { name: 'staff' }, $: id => elements[id],
    isA: () => admin, role: () => 'cashier', lb: x => x, esc: String, tk: String,
    ask: (title, body, callback) => { confirm = callback; },
    save: async () => true, ltoast() {}, lg() {}, wltVoidBlocked: () => false,
    setTimeout() {}, reviewQueue() {}
  };
  vm.runInNewContext(functions, context);
  return { bill, entry, state, context, confirm: () => confirm(), admin: () => { admin = true; context.U.name = 'admin'; } };
}

test('challan remains active until admin approves deletion', async () => {
  const t = setup();
  t.context.requestInvoiceDelete(t.bill);
  await t.confirm();
  assert.equal(t.bill.deleteReq.state, 'pending');
  assert.equal(t.bill.removed, undefined);
  t.context.reviewInvoiceDelete(1);
  assert.equal(t.entry.void, undefined);
  t.admin();
  t.context.reviewInvoiceDelete(1);
  await t.confirm();
  assert.equal(t.bill.deleteReq.state, 'approved');
  assert.equal(t.bill.removed, 1);
  assert.equal(t.entry.void, 1);
});

test('rejected requests leave the challan and entry active', async () => {
  const t = setup();
  t.context.requestInvoiceDelete(t.bill);
  await t.confirm();
  t.admin();
  t.context.reviewInvoiceDelete(1);
  t.context.$('invoiceDeleteReject').onclick();
  await t.confirm();
  assert.equal(t.bill.deleteReq.state, 'rejected');
  assert.equal(t.bill.removed, undefined);
  assert.equal(t.entry.void, undefined);
});

test('closed days cannot be changed by approval', async () => {
  const t = setup();
  t.context.requestInvoiceDelete(t.bill);
  await t.confirm();
  t.admin();
  t.state.days[t.bill.d] = { closed: true };
  t.context.reviewInvoiceDelete(1);
  assert.equal(await t.confirm(), false);
  assert.equal(t.bill.deleteReq.state, 'pending');
  assert.equal(t.entry.void, undefined);
});

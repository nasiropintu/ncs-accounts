'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('vm');

const BRAMS_PATH = path.resolve(__dirname, '..', 'src', 'js', '06c-brams.js');
const BRAMS_SRC = fs.readFileSync(BRAMS_PATH, 'utf8');

function loadBramsModule({ admin = true, user = { name: 'Cashier 1' } } = {}) {
  const inputs = {};
  const makeInput = (id, val = '', checked = false) => ({
    id, value: val, checked, style: {}, oninput: null, onchange: null
  });

  const S = { lang: 'en', brams: [], entries: [], tasks: [] };
  const askCalls = [];
  const toastMsgs = [];
  let savedCount = 0;
  const vBrams = { innerHTML: '' };
  const obEl = { onclick: null };

  const ctx = {
    S,
    U: user,
    Date,
    Math,
    Array,
    Object,
    String,
    Number,
    Sound: { tick() {}, buzz() {}, chaChing() {} },
    isA: () => admin,
    lb: (en) => en,
    esc: (s) => String(s == null ? '' : s),
    sd: (d) => d,
    todayIso: () => '2026-12-10',
    lg: () => {},
    save: () => { savedCount += 1; },
    ltoast: (m) => toastMsgs.push(m),
    confirm: () => true,
    $: (id) => {
      if (id === 'vBrams') return vBrams;
      if (id === 'ob') return obEl;
      return inputs[id] || null;
    },
    ask: (title, body, onOk, okText, wide) => {
      askCalls.push({ title, body, onOk, okText, wide });
    }
  };

  vm.runInNewContext(
    BRAMS_SRC + '\nthis.__test = { BRAMS_TYPES, BRAMS_STATUSES, recalcBramsApp, addBramsPayment, updateBramsStatus, openBramsForm, openBramsDetail, openBramsReceipt, openBramsReports, deleteBramsApp, getFilteredBrams, bramsUI };',
    ctx,
    { filename: '06c-brams.js' }
  );

  return {
    ...ctx.__test,
    S,
    inputs,
    makeInput,
    askCalls,
    toastMsgs,
    vBrams,
    getSavedCount: () => savedCount
  };
}

describe('Production BRAMS Module (06c-brams.js — Phase 3)', () => {
  it('supports all 14 statuses and 3 application categories', () => {
    const env = loadBramsModule();
    assert.equal(env.BRAMS_STATUSES.length, 14);
    assert.deepEqual(Object.keys(env.BRAMS_TYPES), ['new', 'correction', 'other']);
  });

  it('creates an application with separate govtFee/serviceCharge and traces statusHistory', () => {
    const env = loadBramsModule();
    env.openBramsForm(null);
    const modal = env.askCalls[0];

    env.inputs.bfName = env.makeInput('bfName', 'Rahim Uddin');
    env.inputs.bfMobile = env.makeInput('bfMobile', '01700000000');
    env.inputs.bfCat = env.makeInput('bfCat', 'correction');
    env.inputs.bfSub = env.makeInput('bfSub', 'Date of birth');
    env.inputs.bfGovtFee = env.makeInput('bfGovtFee', '100');
    env.inputs.bfServiceCharge = env.makeInput('bfServiceCharge', '200');
    env.inputs.bfStatus = env.makeInput('bfStatus', 'New application');

    assert.equal(modal.onOk(), true);
    assert.equal(env.S.brams.length, 1);
    const app = env.S.brams[0];
    assert.equal(app.serial, 'BR-2026-0001');
    assert.equal(app.totalAmount, 300);
    assert.equal(app.dueAmount, 300);
    assert.equal(app.paymentStatus, 'Unpaid');
    assert.equal(app.statusHistory.length, 1);
  });

  it('handles partial, multiple, and refund payments and prevents duplicate opKey posting', () => {
    const env = loadBramsModule();
    const app = { id: 'br_1', serial: 'BR-2026-0001', applicantName: 'Karim', govtFee: 100, serviceCharge: 200, payments: [] };
    env.recalcBramsApp(app);
    assert.equal(app.paymentStatus, 'Unpaid');

    // Partial payment (100 govt + 50 service) with Accounts posting enabled
    const r1 = env.addBramsPayment(app, {
      opKey: 'op_1', govtPart: 100, servicePart: 50, method: 'Cash', postServiceToAccounts: true
    });
    assert.equal(r1.ok, true);
    assert.equal(app.paidAmount, 150);
    assert.equal(app.dueAmount, 150);
    assert.equal(app.paymentStatus, 'Partial');
    // Crucial financial rule: only servicePart (50) is posted as Sale, NOT govtPart (100)
    assert.equal(env.S.entries.length, 1);
    assert.equal(env.S.entries[0].amt, 50);
    assert.equal(env.S.entries[0].bramsId, 'br_1');

    // Duplicate opKey must be rejected
    const dup = env.addBramsPayment(app, { opKey: 'op_1', govtPart: 0, servicePart: 50 });
    assert.equal(dup.ok, false);
    assert.equal(dup.duplicate, true);
    assert.equal(app.paidAmount, 150);

    // Second payment settles due
    const r2 = env.addBramsPayment(app, { opKey: 'op_2', govtPart: 0, servicePart: 150, postServiceToAccounts: false });
    assert.equal(r2.ok, true);
    assert.equal(app.paidAmount, 300);
    assert.equal(app.dueAmount, 0);
    assert.equal(app.paymentStatus, 'Paid');
    assert.equal(env.S.entries.length, 1); // not auto-posted

    // Refund exceeding paidAmount is rejected
    const badRef = env.addBramsPayment(app, { kind: 'refund', opKey: 'op_3', govtPart: 0, servicePart: 500 });
    assert.equal(badRef.ok, false);

    // Full refund transitions to Refunded
    const okRef = env.addBramsPayment(app, { kind: 'refund', opKey: 'op_4', govtPart: 100, servicePart: 200 });
    assert.equal(okRef.ok, true);
    assert.equal(app.paidAmount, 0);
    assert.equal(app.paymentStatus, 'Refunded');
  });

  it('tracks status transitions in append-only statusHistory and sets actualDate on delivery', () => {
    const env = loadBramsModule();
    const app = { id: 'br_1', status: 'New application', statusHistory: [] };
    env.updateBramsStatus(app, 'Submitted to office', 'Sent via counter');
    env.updateBramsStatus(app, 'Delivered to customer', 'Handed over');
    assert.equal(app.statusHistory.length, 2);
    assert.equal(app.statusHistory[0].from, 'New application');
    assert.equal(app.statusHistory[1].to, 'Delivered to customer');
    assert.equal(app.actualDate, '2026-12-10');
  });

  it('restricts application deletion to Admin', () => {
    const env = loadBramsModule({ admin: false });
    const app = { id: 'br_1', serial: 'BR-2026-0001' };
    env.S.brams.push(app);
    env.deleteBramsApp(app);
    assert.equal(app.removed, undefined);
    assert.match(env.toastMsgs[0], /Only Admin/i);
  });
});

'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { mergeState } = require('../src/js/00-sync-merge.js');

const base = (overrides = {}) => ({
  epoch: 10, entries: [], products: [], bills: [], moves: [], cust: [], ltx: [], atts: [], tasks: [],
  days: {}, names: {}, parties: {}, log: [], walletDates: [], counts: [], pending: [], history: [],
  wManual: {}, wManualU: {}, start: 100, ...overrides
});
const COLS = ['entries','products','bills','moves','cust','ltx','atts','tasks'];

describe('Production sync merge implementation', () => {
  it('keeps a versioned day reopen over a stale close', () => {
    const local = base({days:{'2026-12-01':{closed:null,u:22,prep:{x:1}}}});
    mergeState(local, {epoch:10,days:{'2026-12-01':{closed:{at:20},u:20}}}, COLS);
    assert.deepEqual(local.days['2026-12-01'], {closed:null,u:22,prep:{x:1}});
  });

  it('keeps the higher revision for a dated wallet opening', () => {
    const local = base({walletDates:[{d:'2026-12-01',u:31,balances:{bk:200}}]});
    mergeState(local, {epoch:10,walletDates:[{d:'2026-12-01',u:30,balances:{bk:100}}]}, COLS);
    assert.deepEqual(local.walletDates, [{d:'2026-12-01',u:31,balances:{bk:200}}]);
  });

  it('merges independent manual wallet revisions without reverting newer local values', () => {
    const local = base({wManual:{bk:350,ng:90},wManualU:{bk:40,ng:10}});
    mergeState(local, {epoch:10,wManual:{bk:250,ng:120},wManualU:{bk:39,ng:11}}, COLS);
    assert.deepEqual(local.wManual, {bk:350,ng:120});
    assert.deepEqual(local.wManualU, {bk:40,ng:11});
  });

  it('preserves both records when equal-epoch devices add distinct entries', () => {
    const local = base({entries:[{id:1,u:11,amt:50}]});
    mergeState(local, {epoch:10,entries:[{id:2,u:12,amt:75}]}, COLS);
    assert.deepEqual(local.entries.map(x=>x.id).sort(), [1,2]);
  });
});

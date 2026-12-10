const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');

globalThis.NcsSyncMerge = require('../src/js/00-sync-merge.js');
globalThis.NcsSupaAuth = require('../src/js/00b-supabase-auth.js');
const NcsSupaSync = require('../src/js/00c-supabase-sync.js');

describe('NcsSupaSync — Phase 2 offline outbox & delta sync', () => {
  const origCfg = globalThis.NCS_CONFIG;
  const origLS = globalThis.localStorage;
  const origFetch = globalThis.fetch;

  beforeEach(() => {
    const store = new Map();
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k)
    };
    globalThis.NCS_CONFIG = {
      AUTH_MODE: 'supabase',
      SUPABASE_URL: 'https://abcdef123456.supabase.co',
      SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.valid_placeholder_key'
    };
    localStorage.setItem('ncs_supa_session_v1', JSON.stringify({
      access_token: 'tok_sync',
      refresh_token: 'ref_sync',
      user_id: 'uuid-1',
      email: 'cashier@ncs.local'
    }));
    localStorage.setItem('ncs_supa_profile_v1', JSON.stringify({
      id: 'uuid-1',
      username: 'cashier1',
      role: 'cashier',
      active: true
    }));
  });

  afterEach(() => {
    globalThis.NCS_CONFIG = origCfg;
    globalThis.localStorage = origLS;
    globalThis.fetch = origFetch;
  });

  it('queues offline mutations in persistent outbox and flushes when back online', async () => {
    const S = {
      entries: [{ id: 101, d: '2026-12-09', t: '10:00', type: 'Sale', desc: 'Pen', pay: 'Cash', amt: 50, u: 1001 }],
      bills: [], products: [], moves: [], cust: [], ltx: [], atts: [], tasks: [],
      days: {}, walletDates: [], wManual: {}, wManualU: {}
    };

    const queued = NcsSupaSync.enqueueFromState(S);
    assert.equal(queued, 1);
    assert.equal(NcsSupaSync.hasPendingOutbox(), true);

    // Offline failure keeps outbox intact
    globalThis.fetch = async () => { throw new TypeError('NetworkError'); };
    const offRes = await NcsSupaSync.push(S);
    assert.equal(offRes.ok, false);
    assert.equal(offRes.offline, true);
    assert.equal(NcsSupaSync.hasPendingOutbox(), true);

    // Back online: flush succeeds and clears outbox
    const sentBodies = [];
    globalThis.fetch = async (_url, opts) => {
      sentBodies.push(JSON.parse(opts.body));
      return { ok: true, status: 204, text: async () => '' };
    };
    const onRes = await NcsSupaSync.push(S);
    assert.equal(onRes.ok, true);
    assert.equal(onRes.pushed, 1);
    assert.equal(NcsSupaSync.hasPendingOutbox(), false);
    assert.equal(String(sentBodies[0][0].id), '101');
    assert.equal(NcsSupaSync.getCursor().lastPushU, 1001);
  });

  it('enforces table write permissions by role', () => {
    assert.equal(NcsSupaSync.canWriteTable('cashier', 'entries'), true);
    assert.equal(NcsSupaSync.canWriteTable('cashier', 'days'), false);
    assert.equal(NcsSupaSync.canWriteTable('accountant', 'days'), true);
    assert.equal(NcsSupaSync.canWriteTable('accountant', 'shop_settings'), false);
    assert.equal(NcsSupaSync.canWriteTable('admin', 'shop_settings'), true);
  });

  it('pulls delta rows from Supabase and merges into local state via NcsSyncMerge', async () => {
    const S = {
      epoch: 0,
      entries: [{ id: 101, d: '2026-12-09', t: '10:00', type: 'Sale', desc: 'Pen', pay: 'Cash', amt: 50, u: 1001 }],
      bills: [], products: [], moves: [], cust: [], ltx: [], atts: [], tasks: [],
      days: {}, walletDates: [], counts: [], pending: [], history: [], log: []
    };

    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.includes('/rest/v1/entries')) {
        return {
          ok: true,
          status: 200,
          json: async () => ([{
            id: 102,
            u: 2005,
            data: { id: 102, d: '2026-12-09', t: '11:00', type: 'Sale', desc: 'Notebook', pay: 'Cash', amt: 120, u: 2005 }
          }])
        };
      }
      return { ok: true, status: 200, json: async () => ([]) };
    };

    const res = await NcsSupaSync.pull(S, ['entries', 'bills', 'products', 'moves', 'cust', 'ltx', 'atts', 'tasks']);
    assert.equal(res.ok, true);
    assert.equal(S.entries.length, 2);
    assert.equal(S.entries.some((e) => e.id === 102 && e.amt === 120), true);
    assert.equal(NcsSupaSync.getCursor().lastPullU, 2005);
  });

  it('keeps sync online when optional brams table returns HTTP 404 on pull and push', async () => {
    const S = {
      epoch: 0,
      entries: [{ id: 201, d: '2026-12-10', t: '12:00', type: 'Sale', desc: 'Print', pay: 'Cash', amt: 20, u: 3001 }],
      bills: [], products: [], moves: [], cust: [], ltx: [], atts: [], tasks: [],
      brams: [{ id: 'br_1', serial: 'BR-2026-0001', applicantName: 'Test', u: 3002 }],
      days: {}, walletDates: [], counts: [], pending: [], history: [], log: []
    };

    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.includes('/rest/v1/brams')) {
        return { ok: false, status: 404, text: async () => 'table not found', json: async () => ({}) };
      }
      return { ok: true, status: 200, text: async () => '', json: async () => ([]) };
    };

    const pushRes = await NcsSupaSync.push(S);
    assert.equal(pushRes.ok, true);
    assert.equal(pushRes.pushed, 1);

    const pullRes = await NcsSupaSync.pull(S, ['entries', 'bills', 'products', 'moves', 'cust', 'ltx', 'atts', 'tasks', 'brams']);
    assert.equal(pullRes.ok, true);
  });
});

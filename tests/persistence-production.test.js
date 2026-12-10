'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('vm');

const CORE_PATH = path.resolve(__dirname, '..', 'src', 'js', '01-core.js');
const CORE_SRC = fs.readFileSync(CORE_PATH, 'utf8');

function createDomStub() {
  const elements = new Map();
  const makeEl = (tag) => {
    const el = {
      tagName: String(tag || 'DIV').toUpperCase(),
      id: '',
      className: '',
      textContent: '',
      dataset: {},
      style: { cssText: '', display: '' },
      children: [],
      attributes: {},
      setAttribute(k, v) { this.attributes[k] = String(v); },
      getAttribute(k) { return this.attributes[k]; },
      append(...nodes) { this.children.push(...nodes); },
      querySelector(sel) {
        if (sel === '[data-storage-message]') {
          return this.children.find(c => c.dataset && c.dataset.storageMessage);
        }
        return null;
      }
    };
    return el;
  };
  return {
    body: {
      children: [],
      appendChild(el) {
        this.children.push(el);
        if (el.id) elements.set(el.id, el);
      }
    },
    getElementById(id) { return elements.get(id) || null; },
    createElement(tag) { return makeEl(tag); }
  };
}

function createIdbStub({ mode = 'ok' } = {}) {
  const storeData = new Map();
  const api = {
    storeData,
    open() {
      const req = { onupgradeneeded: null, onsuccess: null, onerror: null };
      queueMicrotask(() => {
        if (mode === 'open-error') {
          if (req.onerror) req.onerror(new Error('IDB open failed'));
          return;
        }
        const db = {
          objectStoreNames: { contains: () => true },
          createObjectStore() {},
          transaction(_storeName, _txMode) {
            const tx = { oncomplete: null, onerror: null, onabort: null };
            const objStore = {
              get(key) {
                const getReq = { result: storeData.get(key) || null, onsuccess: null, onerror: null };
                queueMicrotask(() => { if (getReq.onsuccess) getReq.onsuccess(); });
                return getReq;
              },
              put(val, key) {
                queueMicrotask(() => {
                  if (mode === 'write-error') {
                    if (tx.onerror) tx.onerror(new Error('IDB write failed'));
                  } else if (mode === 'write-abort') {
                    if (tx.onabort) tx.onabort(new Error('IDB write aborted'));
                  } else {
                    storeData.set(key, val);
                    if (tx.oncomplete) tx.oncomplete();
                  }
                });
              }
            };
            return {
              set oncomplete(fn) { tx.oncomplete = fn; },
              get oncomplete() { return tx.oncomplete; },
              set onerror(fn) { tx.onerror = fn; },
              get onerror() { return tx.onerror; },
              set onabort(fn) { tx.onabort = fn; },
              get onabort() { return tx.onabort; },
              objectStore: () => objStore
            };
          }
        };
        if (req.onsuccess) req.onsuccess({ target: { result: db } });
      });
      return req;
    }
  };
  return api;
}

function loadCore({ initialStorage = {}, throwOnSetItem = false, idbMode = 'ok', withIdb = true } = {}) {
  const storageMap = new Map(Object.entries(initialStorage));
  const localStorage = {
    getItem(k) { return storageMap.has(k) ? storageMap.get(k) : null; },
    setItem(k, v) {
      if (throwOnSetItem) throw new Error('QuotaExceededError');
      storageMap.set(k, String(v));
    }
  };
  const document = createDomStub();
  const idb = withIdb ? createIdbStub({ mode: idbMode }) : null;
  let scheduledCount = 0;

  const windowObj = {
    NCS_CONFIG: {},
    indexedDB: idb || undefined,
    _storageWarnDismissed: false
  };
  const ctx = {
    window: windowObj,
    NCS_CONFIG: windowObj.NCS_CONFIG,
    document,
    localStorage,
    console: { log() {}, warn() {}, error() {} },
    Date,
    Math,
    JSON,
    Map,
    Set,
    Promise,
    Number,
    Array,
    Object,
    String,
    Error,
    lb: (en) => en,
    ledReconcile: () => {},
    schedule: () => { scheduledCount += 1; },
    redrawActiveView: () => {}
  };
  vm.runInNewContext(
    CORE_SRC + '\nthis.__test = { getS: () => S, persist, save, NcsDB, getStorageFailure: () => storageFailureActive, getRecoveryKey: () => recoveryBackupKey };',
    ctx,
    { filename: '01-core.js' }
  );
  return {
    ...ctx.__test,
    storageMap,
    document,
    idb,
    getScheduledCount: () => scheduledCount,
    setThrowOnSetItem: (val) => { throwOnSetItem = val; }
  };
}

describe('Production persistence (01-core.js — A-01 / A-06)', () => {
  it('persists to localStorage and mirrors to IndexedDB on normal save', async () => {
    const env = loadCore();
    const s = env.getS();
    s.entries.push({ id: 99, d: '2026-12-10', t: '10:00', type: 'Sale', desc: 'Test', cat: 'Printing', pay: 'Cash', amt: 150 });
    const ok = await env.save();
    assert.equal(ok, true);
    assert.equal(env.getScheduledCount(), 1);
    assert.equal(env.getStorageFailure(), false);

    const saved = JSON.parse(env.storageMap.get('ncs_accounts_v2'));
    assert.ok(saved.entries.some(e => e.id === 99));
    assert.equal(saved.rev, 1);
  });

  it('falls back to IndexedDB and succeeds when localStorage throws QuotaExceededError', async () => {
    const env = loadCore({ throwOnSetItem: true, idbMode: 'ok' });
    const ok = await env.save();
    assert.equal(ok, true);
    assert.equal(env.getScheduledCount(), 1);
    assert.equal(env.getStorageFailure(), true);

    const idbCopy = env.idb.storeData.get('ncs_accounts_v2');
    assert.ok(idbCopy && idbCopy.rev === 1);
    const notice = env.document.getElementById('ncsStorageNotice');
    assert.ok(notice);
    assert.match(notice.querySelector('[data-storage-message]').textContent, /Saved to IndexedDB/i);
  });

  it('returns false and does NOT schedule sync when both localStorage and IndexedDB fail', async () => {
    const env = loadCore({ throwOnSetItem: true, idbMode: 'write-error' });
    const ok = await env.save();
    assert.equal(ok, false);
    assert.equal(env.getScheduledCount(), 0);
    assert.equal(env.getStorageFailure(), true);

    const notice = env.document.getElementById('ncsStorageNotice');
    assert.ok(notice);
    assert.match(notice.querySelector('[data-storage-message]').textContent, /Save failed/i);
  });

  it('returns false when localStorage fails and IndexedDB is unavailable', async () => {
    const env = loadCore({ throwOnSetItem: true, withIdb: false });
    const ok = await env.save();
    assert.equal(ok, false);
    assert.equal(env.getScheduledCount(), 0);
  });

  it('preserves corrupt raw storage into a recovery key before overwriting on save', async () => {
    const corrupt = '{"entries":[corrupt_json';
    const env = loadCore({ initialStorage: { ncs_accounts_v2: corrupt } });
    const ok = await env.persist();
    assert.equal(ok, true);
    const recKey = env.getRecoveryKey();
    assert.ok(recKey.startsWith('ncs_accounts_v2_recovery_'));
    assert.equal(env.storageMap.get(recKey), corrupt);
  });
});

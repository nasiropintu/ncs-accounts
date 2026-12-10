/* Supabase Offline Outbox, Delta Sync & Realtime Engine (Phase 2).
 * Zero external dependencies: uses standard fetch + WebSocket.
 * Preserves offline-first behavior for all roles (admin, accountant, cashier, keeper). */
var NcsSupaSync = (function () {
  var OUTBOX_KEY = 'ncs_supa_outbox_v1';
  var CURSOR_KEY = 'ncs_supa_cursor_v1';

  var TABLE_MAP = {
    entries: 'entries',
    bills: 'bills',
    products: 'products',
    moves: 'moves',
    cust: 'customers',
    ltx: 'ledger_tx',
    atts: 'attachments',
    tasks: 'tasks',
    brams: 'brams'
  };

  var realtimeWs = null;
  var heartbeatTimer = null;
  var pollTimer = null;
  var pullDebounce = null;
  var onRemoteApplied = null;

  function getStorage() {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  }

  function loadJson(key, fallback) {
    var st = getStorage();
    if (!st) return fallback;
    try {
      var raw = st.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function saveJson(key, val) {
    var st = getStorage();
    if (!st) return;
    try {
      st.setItem(key, JSON.stringify(val));
    } catch (e) {}
  }

  function getCursor() {
    return loadJson(CURSOR_KEY, { lastPullU: 0, lastPushU: 0 });
  }

  function saveCursor(c) {
    saveJson(CURSOR_KEY, c);
  }

  function getOutbox() {
    return loadJson(OUTBOX_KEY, {});
  }

  function saveOutbox(box) {
    saveJson(OUTBOX_KEY, box);
  }

  function hasPendingOutbox() {
    var box = getOutbox();
    return Object.keys(box).length > 0;
  }

  // Row mappers: NCS State -> Supabase Postgres row
  function toSupaRow(colKey, item, userId) {
    var u = Number(item && item.u) || Date.now();
    if (colKey === 'entries') {
      return {
        id: String(item.id),
        d: String(item.d || ''),
        t: item.t || null,
        type: String(item.type || 'Sale'),
        desc: item.desc || '',
        cat: item.cat || '',
        pay: item.pay || 'Cash',
        amt: Number(item.amt || 0),
        act: item.act !== undefined && item.act !== null && item.act !== '' ? Number(item.act) : null,
        adj: item.adj ? 1 : null,
        w: item.w || null,
        cu: item.cu ? String(item.cu) : null,
        party: item.party || null,
        phone: item.phone || null,
        lk: item.lk ? Number(item.lk) : null,
        void: !!item.void,
        vr: item.vr || null,
        removed: item.removed ? 1 : 0,
        by_name: item.by || null,
        u: u,
        updated_by: userId || null,
        data: item
      };
    }
    if (colKey === 'bills') {
      return {
        id: String(item.id),
        d: item.d || null,
        t: item.t || null,
        total: Number(item.total || item.amt || 0),
        void: !!item.void,
        removed: item.removed ? 1 : 0,
        u: u,
        updated_by: userId || null,
        data: item
      };
    }
    if (colKey === 'products') {
      return {
        id: String(item.id),
        name: String(item.name || ''),
        barcode: item.barcode || null,
        buy: Number(item.buy || 0),
        price: Number(item.price || 0),
        del: !!item.del,
        removed: item.removed ? 1 : 0,
        u: u,
        updated_by: userId || null,
        data: item
      };
    }
    if (colKey === 'moves') {
      return {
        id: String(item.id),
        d: item.d || null,
        pid: item.pid != null ? Number(item.pid) || null : null,
        qty: Number(item.qty != null ? item.qty : (item.q != null ? item.q : 0)),
        removed: item.removed ? 1 : 0,
        u: u,
        updated_by: userId || null,
        data: item
      };
    }
    if (colKey === 'cust') {
      return {
        id: String(item.id),
        name: String(item.name || ''),
        phone: item.phone || null,
        parent: item.parent ? Number(item.parent) : null,
        del: item.del ? 1 : 0,
        removed: item.removed ? 1 : 0,
        u: u,
        updated_by: userId || null,
        data: item
      };
    }
    if (colKey === 'ltx') {
      return {
        id: String(item.id),
        c: item.c ? Number(item.c) : null,
        d: item.d || null,
        dir: item.dir || null,
        amt: Number(item.amt || 0),
        w: item.w || null,
        src: item.src ? Number(item.src) : null,
        lnk: !!item.lnk,
        void: !!item.void,
        removed: item.removed ? 1 : 0,
        u: u,
        updated_by: userId || null,
        data: item
      };
    }
    // atts, tasks
    return {
      id: String(item.id),
      removed: item.removed ? 1 : 0,
      u: u,
      updated_by: userId || null,
      data: item
    };
  }

  function fromSupaRow(row) {
    if (row && row.data && typeof row.data === 'object' && Object.keys(row.data).length > 0) {
      var merged = Object.assign({}, row.data);
      if (row.u && (!merged.u || Number(row.u) > Number(merged.u))) merged.u = Number(row.u);
      return merged;
    }
    return row;
  }

  function canWriteTable(role, tableName) {
    if (role === 'admin') return true;
    if (role === 'accountant') return tableName !== 'shop_settings';
    if (role === 'cashier') {
      return ['entries', 'bills', 'customers', 'ledger_tx', 'moves', 'tasks', 'brams'].indexOf(tableName) !== -1;
    }
    if (role === 'keeper') {
      return ['products', 'moves', 'tasks'].indexOf(tableName) !== -1;
    }
    return false;
  }

  function enqueueFromState(S) {
    if (!S) return 0;
    var cursor = getCursor();
    var minU = Number(cursor.lastPushU || 0);
    var box = getOutbox();
    var added = 0;

    Object.keys(TABLE_MAP).forEach(function (colKey) {
      var tbl = TABLE_MAP[colKey];
      var list = Array.isArray(S[colKey]) ? S[colKey] : [];
      list.forEach(function (item) {
        if (!item || item.id == null) return;
        var u = Number(item.u) || 0;
        if (u > minU) {
          box[tbl + ':' + item.id] = { table: tbl, col: colKey, pk: 'id', item: item, u: u };
          added++;
        }
      });
    });

    if (S.days && typeof S.days === 'object') {
      Object.keys(S.days).forEach(function (d) {
        var dayObj = S.days[d];
        if (!dayObj) return;
        var u = Number(dayObj.u) || 0;
        if (u > minU) {
          box['days:' + d] = { table: 'days', pk: 'd', key: d, item: dayObj, u: u };
          added++;
        }
      });
    }

    if (Array.isArray(S.walletDates)) {
      S.walletDates.forEach(function (wd) {
        if (!wd || !wd.d) return;
        var u = Number(wd.u) || 0;
        if (u > minU) {
          box['wallet_dates:' + wd.d] = { table: 'wallet_dates', pk: 'd', key: wd.d, item: wd, u: u };
          added++;
        }
      });
    }

    if (S.wManual && typeof S.wManual === 'object') {
      var wU = S.wManualU || {};
      Object.keys(S.wManual).forEach(function (wk) {
        if (S.wManual[wk] == null) return;
        var u = Number(wU[wk]) || 0;
        if (u > minU) {
          box['wallet_manual:' + wk] = {
            table: 'wallet_manual',
            pk: 'wallet_key',
            key: wk,
            item: { wallet_key: wk, balance: Number(S.wManual[wk] || 0), u: u },
            u: u
          };
          added++;
        }
      });
    }

    saveOutbox(box);
    return added;
  }

  async function supaUpsert(cfg, accessToken, table, pk, rows, retried) {
    if (!rows.length) return { ok: true };
    var res = await fetch(cfg.url + '/rest/v1/' + table + '?on_conflict=' + encodeURIComponent(pk), {
      method: 'POST',
      headers: {
        apikey: cfg.anonKey,
        Authorization: 'Bearer ' + accessToken,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal'
      },
      body: JSON.stringify(rows)
    });
    if (res.status === 401 && !retried && typeof NcsSupaAuth !== 'undefined') {
      var refreshed = await NcsSupaAuth.refreshSession();
      if (refreshed && refreshed.session && refreshed.session.access_token) {
        return supaUpsert(cfg, refreshed.session.access_token, table, pk, rows, true);
      }
    }
    if (!res.ok) {
      var msg = '';
      try { msg = await res.text(); } catch (e) {}
      var err = new Error('Supabase upsert failed (' + table + ' HTTP ' + res.status + '): ' + msg);
      err.status = res.status;
      throw err;
    }
    return { ok: true };
  }

  async function push(S) {
    if (typeof NcsSupaAuth === 'undefined' || !NcsSupaAuth.isSupabaseEnabled()) {
      return { ok: false, reason: 'disabled' };
    }
    var auth = NcsSupaAuth.getCachedAuth();
    if (!auth) return { ok: false, reason: 'unauthenticated' };

    enqueueFromState(S);
    var box = getOutbox();
    var keys = Object.keys(box);
    if (!keys.length) return { ok: true, pushed: 0 };

    var cfg = NcsSupaAuth.getConfig();
    var role = auth.profile.role;
    var userId = auth.session.user_id;
    var token = auth.session.access_token;

    // Group outbox entries by table
    var grouped = {};
    keys.forEach(function (k) {
      var entry = box[k];
      if (!canWriteTable(role, entry.table)) {
        // Drop entries this role is not permitted to mutate
        delete box[k];
        return;
      }
      if (!grouped[entry.table]) grouped[entry.table] = { pk: entry.pk, keys: [], rows: [] };
      grouped[entry.table].keys.push(k);
      if (entry.col) {
        grouped[entry.table].rows.push(toSupaRow(entry.col, entry.item, userId));
      } else if (entry.table === 'days' || entry.table === 'wallet_dates') {
        grouped[entry.table].rows.push({
          d: entry.key,
          u: Number(entry.u || 0),
          updated_by: userId,
          data: entry.item
        });
      } else if (entry.table === 'wallet_manual') {
        grouped[entry.table].rows.push({
          wallet_key: entry.key,
          balance: Number(entry.item.balance || 0),
          u: Number(entry.u || 0),
          updated_by: userId
        });
      }
    });

    var pushedCount = 0;
    var maxU = Number(getCursor().lastPushU || 0);
    var tables = Object.keys(grouped);

    for (var i = 0; i < tables.length; i++) {
      var tbl = tables[i];
      var g = grouped[tbl];
      try {
        await supaUpsert(cfg, token, tbl, g.pk, g.rows, false);
        g.keys.forEach(function (k) {
          var u = Number(box[k] && box[k].u) || 0;
          if (u > maxU) maxU = u;
          delete box[k];
          pushedCount++;
        });
      } catch (err) {
        saveOutbox(box);
        if (!err.status) return { ok: false, offline: true, error: err };
        // RLS/403 on a specific table shouldn't trap the whole outbox forever
        if (err.status === 403) {
          if (tbl === 'brams' && typeof console !== 'undefined') {
            console.warn('Supabase table "brams" denied this role (HTTP 403); keeping its changes queued while other tables sync.');
            continue;
          }
          g.keys.forEach(function (k) { delete box[k]; });
          saveOutbox(box);
          continue;
        }
        // Missing optional/new table (e.g. brams before SQL migration) shouldn't block other tables
        if (err.status === 404 && tbl === 'brams') {
          if (typeof console !== 'undefined') console.warn('Supabase table "brams" not found (HTTP 404); skipping cloud push for brams.');
          continue;
        }
        return { ok: false, error: err };
      }
    }

    saveOutbox(box);
    var cursor = getCursor();
    if (maxU > Number(cursor.lastPushU || 0)) {
      cursor.lastPushU = maxU;
      saveCursor(cursor);
    }
    return { ok: true, pushed: pushedCount };
  }

  async function supaSelectSince(cfg, accessToken, table, sinceU, hasUCol, retried) {
    var q = hasUCol && sinceU > 0 ? ('?select=*&u=gt.' + sinceU + '&order=u.asc') : '?select=*';
    var res = await fetch(cfg.url + '/rest/v1/' + table + q, {
      method: 'GET',
      headers: {
        apikey: cfg.anonKey,
        Authorization: 'Bearer ' + accessToken,
        Accept: 'application/json'
      }
    });
    if (res.status === 401 && !retried && typeof NcsSupaAuth !== 'undefined') {
      var refreshed = await NcsSupaAuth.refreshSession();
      if (refreshed && refreshed.session && refreshed.session.access_token) {
        return supaSelectSince(cfg, refreshed.session.access_token, table, sinceU, hasUCol, true);
      }
    }
    if ((res.status === 403 || res.status === 404) && table === 'brams') {
      if (typeof console !== 'undefined') console.warn('Supabase table "brams" unavailable to this role (HTTP ' + res.status + '); skipping cloud pull for brams.');
      return [];
    }
    if (!res.ok) {
      var err = new Error('Supabase select failed (' + table + ' HTTP ' + res.status + ')');
      err.status = res.status;
      if (res.status === 401) err.authExpired = true;
      throw err;
    }
    return await res.json();
  }

  async function pull(S, COLS, forceFull) {
    if (typeof NcsSupaAuth === 'undefined' || !NcsSupaAuth.isSupabaseEnabled()) {
      return { ok: false, reason: 'disabled' };
    }
    var auth = NcsSupaAuth.getCachedAuth();
    if (!auth) return { ok: false, reason: 'unauthenticated' };

    var cfg = NcsSupaAuth.getConfig();
    var token = auth.session.access_token;
    var cursor = getCursor();
    var sinceU = forceFull ? 0 : Number(cursor.lastPullU || 0);
    var maxU = sinceU;
    var remote = { epoch: Number(S.epoch || 0) };

    var colKeys = Object.keys(TABLE_MAP);
    var fetches = colKeys.map(function (colKey) {
      return supaSelectSince(cfg, token, TABLE_MAP[colKey], sinceU, true, false).then(function (rows) {
        remote[colKey] = (rows || []).map(function (r) {
          if (Number(r.u || 0) > maxU) maxU = Number(r.u);
          return fromSupaRow(r);
        });
      });
    });

    fetches.push(supaSelectSince(cfg, token, 'days', sinceU, true, false).then(function (rows) {
      remote.days = {};
      (rows || []).forEach(function (r) {
        if (Number(r.u || 0) > maxU) maxU = Number(r.u);
        if (r.d) remote.days[r.d] = r.data || {};
      });
    }));

    fetches.push(supaSelectSince(cfg, token, 'wallet_dates', sinceU, true, false).then(function (rows) {
      remote.walletDates = (rows || []).map(function (r) {
        if (Number(r.u || 0) > maxU) maxU = Number(r.u);
        return r.data || { d: r.d };
      });
    }));

    fetches.push(supaSelectSince(cfg, token, 'wallet_manual', sinceU, true, false).then(function (rows) {
      if (!rows || !rows.length) return;
      remote.wManual = {};
      remote.wManualU = {};
      rows.forEach(function (r) {
        if (Number(r.u || 0) > maxU) maxU = Number(r.u);
        if (r.wallet_key) {
          remote.wManual[r.wallet_key] = Number(r.balance || 0);
          remote.wManualU[r.wallet_key] = Number(r.u || 0);
        }
      });
    }));

    fetches.push(supaSelectSince(cfg, token, 'shop_settings', 0, false, false).then(function (rows) {
      var st = Array.isArray(rows) ? rows[0] : null;
      if (!st) return;
      remote.start = Number(st.start_cash || 0);
      remote.epoch = Math.max(Number(remote.epoch || 0), Number(st.epoch || 0));
      if (st.drawer_base) remote.drawerBase = st.drawer_base;
      if (st.cat_imported) remote.catImported = 1;
      remote.rebootN = Number(st.reboot_n || 0);
      remote.rebootAt = Number(st.reboot_at || 0);
    }));

    await Promise.all(fetches);

    if (typeof NcsSyncMerge !== 'undefined' && typeof NcsSyncMerge.mergeState === 'function') {
      NcsSyncMerge.mergeState(S, remote, COLS || ['entries', 'products', 'bills', 'moves', 'cust', 'ltx', 'atts', 'tasks']);
    }

    if (maxU > sinceU) {
      cursor.lastPullU = maxU;
      saveCursor(cursor);
    }

    return { ok: true, maxU: maxU };
  }

  function startRealtime(onChangeCallback) {
    onRemoteApplied = onChangeCallback || null;
    if (typeof WebSocket === 'undefined' || typeof NcsSupaAuth === 'undefined' || !NcsSupaAuth.isSupabaseEnabled()) return;
    var auth = NcsSupaAuth.getCachedAuth();
    if (!auth) return;

    stopRealtime();
    var cfg = NcsSupaAuth.getConfig();
    var wsUrl = cfg.url.replace(/^https:\/\//, 'wss://') + '/realtime/v1/websocket?apikey=' + encodeURIComponent(cfg.anonKey) + '&vsn=1.0.0';

    try {
      realtimeWs = new WebSocket(wsUrl);
      realtimeWs.onopen = function () {
        realtimeWs.send(JSON.stringify({
          topic: 'realtime:public',
          event: 'phx_join',
          payload: {
            config: {
              broadcast: { self: false },
              presence: { key: '' },
              postgres_changes: [{ event: '*', schema: 'public' }]
            },
            access_token: auth.session.access_token
          },
          ref: '1'
        }));
        heartbeatTimer = setInterval(function () {
          if (realtimeWs && realtimeWs.readyState === 1) {
            realtimeWs.send(JSON.stringify({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: 'hb' }));
          }
        }, 25000);
      };
      realtimeWs.onmessage = function (ev) {
        try {
          var msg = JSON.parse(ev.data);
          if (msg && msg.event === 'postgres_changes' && onRemoteApplied) {
            clearTimeout(pullDebounce);
            pullDebounce = setTimeout(function () {
              onRemoteApplied();
            }, 300);
          }
        } catch (e) {}
      };
      realtimeWs.onclose = function () {
        if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = null; }
      };
    } catch (e) {}
  }

  function stopRealtime() {
    if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = null; }
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    if (realtimeWs) {
      try { realtimeWs.close(); } catch (e) {}
      realtimeWs = null;
    }
  }

  return {
    toSupaRow: toSupaRow,
    fromSupaRow: fromSupaRow,
    canWriteTable: canWriteTable,
    enqueueFromState: enqueueFromState,
    hasPendingOutbox: hasPendingOutbox,
    getOutbox: getOutbox,
    getCursor: getCursor,
    push: push,
    pull: pull,
    startRealtime: startRealtime,
    stopRealtime: stopRealtime
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = NcsSupaSync;

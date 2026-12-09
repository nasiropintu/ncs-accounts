/**
 * ═══════════════════════════════════════════════════════════════════════════
 *  NCS Accounts — Supabase → Google Sheet Hourly/Daily Mirror
 * ═══════════════════════════════════════════════════════════════════════════
 *  Setup inside your existing Google Sheet's Apps Script editor:
 *  1. Paste this file into a new script file (e.g., Mirror.gs) alongside Code.gs.
 *  2. Open Project Settings → Script Properties and add:
 *       - SUPABASE_URL              : https://<project-ref>.supabase.co
 *       - SUPABASE_SERVICE_ROLE_KEY : <your service_role key> (keep private!)
 *  3. Run setupHourlyMirrorTrigger() or setupDailyMirrorTrigger() once.
 * ═══════════════════════════════════════════════════════════════════════════
 */

function getMirrorConfig_() {
  const props = PropertiesService.getScriptProperties();
  const url = (props.getProperty('SUPABASE_URL') || '').replace(/\/+$/, '');
  const key = props.getProperty('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!url || !key) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in Script Properties.');
  }
  return { url, key };
}

function supaFetchTable_(cfg, table, orderCol) {
  const all = [];
  const pageSize = 1000;
  let offset = 0;

  while (true) {
    const endpoint =
      cfg.url + '/rest/v1/' + table +
      '?select=*' +
      (orderCol ? '&order=' + encodeURIComponent(orderCol) : '') +
      '&limit=' + pageSize + '&offset=' + offset;

    const res = UrlFetchApp.fetch(endpoint, {
      method: 'get',
      headers: {
        apikey: cfg.key,
        Authorization: 'Bearer ' + cfg.key,
        Accept: 'application/json'
      },
      muteHttpExceptions: true
    });

    const code = res.getResponseCode();
    if (code < 200 || code >= 300) {
      throw new Error('Supabase fetch failed (' + table + ', HTTP ' + code + '): ' + res.getContentText());
    }

    const batch = JSON.parse(res.getContentText() || '[]');
    all.push.apply(all, batch);
    if (batch.length < pageSize) break;
    offset += pageSize;
  }

  return all;
}

function mirrorEsc_(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string' && /^[=+\-@\t\r]/.test(val)) {
    return "'" + val;
  }
  return val;
}

function writeSheetRows_(ss, sheetName, headers, rows) {
  const sh = ss.getSheetByName(sheetName) || ss.insertSheet(sheetName);
  sh.clearContents();
  const out = [headers].concat(rows.map(function (r) {
    return r.map(mirrorEsc_);
  }));
  sh.getRange(1, 1, out.length, headers.length).setValues(out);
}

/**
 * Pulls latest entries & products from Supabase and mirrors them to the Sheet.
 * Also writes a daily snapshot tab `Backup YYYY-MM-DD` (Bangladesh UTC+6).
 */
function mirrorFromSupabase() {
  const cfg = getMirrorConfig_();
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  const entries = supaFetchTable_(cfg, 'entries', 'd.asc,t.asc,id.asc')
    .filter(function (e) { return !e.removed; });

  const entryHeaders = [
    'ID', 'Date', 'Time', 'Type', 'Description', 'Category',
    'Payment', 'Amount', 'Actual Cash', 'Status', 'Entered By', 'Party', 'Phone'
  ];
  const entryRows = entries.map(function (e) {
    return [
      e.id, e.d || '', e.t || '', e.type || '', e.desc || '', e.cat || '',
      e.pay || '', Number(e.amt || 0), e.act !== null && e.act !== undefined ? Number(e.act) : '',
      e.void ? ('Void: ' + (e.vr || '')) : 'Active',
      e.by_name || '', e.party || '', e.phone || ''
    ];
  });

  writeSheetRows_(ss, 'Entries_Mirror', entryHeaders, entryRows);

  const products = supaFetchTable_(cfg, 'products', 'name.asc')
    .filter(function (p) { return !p.removed && !p.del; });

  const prodHeaders = ['ID', 'Name', 'Barcode', 'Buy Price', 'Sell Price'];
  const prodRows = products.map(function (p) {
    return [p.id, p.name || '', p.barcode || '', Number(p.buy || 0), Number(p.price || 0)];
  });

  writeSheetRows_(ss, 'Products_Mirror', prodHeaders, prodRows);

  // Daily snapshot tab in UTC+6 (Bangladesh)
  const bdNow = new Date(Date.now() + 6 * 3600 * 1000);
  const today = bdNow.toISOString().slice(0, 10);
  writeSheetRows_(ss, 'Backup ' + today, entryHeaders, entryRows);
}

/**
 * Run once to enable automatic HOURLY backup from Supabase.
 */
function setupHourlyMirrorTrigger() {
  clearMirrorTriggers_();
  ScriptApp.newTrigger('mirrorFromSupabase')
    .timeBased()
    .everyHours(1)
    .create();
}

/**
 * Run once to enable automatic DAILY backup at ~11 PM - 12 AM (Sheet timezone).
 */
function setupDailyMirrorTrigger() {
  clearMirrorTriggers_();
  ScriptApp.newTrigger('mirrorFromSupabase')
    .timeBased()
    .everyDays(1)
    .atHour(23)
    .create();
}

function clearMirrorTriggers_() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'mirrorFromSupabase') {
      ScriptApp.deleteTrigger(t);
    }
  });
}

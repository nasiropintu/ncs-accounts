/**
 * One-time idempotent migration: Google Sheet (Code.gs State) -> Supabase.
 *
 * Usage:
 *   $env:SUPABASE_SERVICE_ROLE_KEY="sb_secret_..."
 *   node scripts/migrate-sheet-to-supabase.js
 *
 * Or from a local JSON backup file:
 *   $env:SUPABASE_SERVICE_ROLE_KEY="sb_secret_..."
 *   node scripts/migrate-sheet-to-supabase.js --file=path/to/backup.json
 */
const fs = require('fs');
const path = require('path');
const NcsSupaSync = require('../src/js/00c-supabase-sync.js');

function loadConfigJs() {
  const cfgPath = path.join(__dirname, '..', 'config.js');
  if (!fs.existsSync(cfgPath)) return {};
  const code = fs.readFileSync(cfgPath, 'utf8');
  const sandbox = { window: {} };
  const vm = require('vm');
  vm.runInNewContext(code, sandbox);
  return sandbox.window.NCS_CONFIG || {};
}

async function fetchSheetState(cfg) {
  const apiUrl = process.env.SHEET_API_URL || cfg.API_URL || cfg.url;
  const apiKey = process.env.SHEET_API_TOKEN || cfg.API_TOKEN || cfg.key;
  if (!apiUrl || !apiKey) {
    throw new Error('Missing API_URL or API_TOKEN in config.js (or pass --file=backup.json).');
  }
  const res = await fetch(apiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'pull', token: apiKey, key: apiKey }),
    redirect: 'follow'
  });
  if (!res.ok) throw new Error('Sheet pull failed: HTTP ' + res.status);
  const data = await res.json();
  if (!data.ok || !data.state) throw new Error('Sheet pull returned empty/invalid state: ' + JSON.stringify(data));
  return JSON.parse(data.state);
}

async function upsertBatch(supaUrl, serviceKey, table, pk, rows) {
  if (!rows.length) return 0;
  const chunkSize = 500;
  let total = 0;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const res = await fetch(`${supaUrl}/rest/v1/${table}?on_conflict=${encodeURIComponent(pk)}`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal'
      },
      body: JSON.stringify(chunk)
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Upsert ${table} failed (HTTP ${res.status}): ${text}`);
    }
    total += chunk.length;
  }
  return total;
}

async function main() {
  const cfg = loadConfigJs();
  const supaUrl = (process.env.SUPABASE_URL || cfg.SUPABASE_URL || '').replace(/\/+$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!supaUrl || !serviceKey) {
    console.error('Set SUPABASE_SERVICE_ROLE_KEY in environment (and SUPABASE_URL in config.js or env).');
    process.exit(1);
  }

  const fileArg = process.argv.find((a) => a.startsWith('--file='));
  const state = fileArg
    ? JSON.parse(fs.readFileSync(fileArg.slice('--file='.length), 'utf8'))
    : await fetchSheetState(cfg);

  console.log('Loaded source state. Migrating to Supabase...');

  const cols = [
    ['entries', 'entries'],
    ['bills', 'bills'],
    ['products', 'products'],
    ['moves', 'moves'],
    ['cust', 'customers'],
    ['ltx', 'ledger_tx'],
    ['atts', 'attachments'],
    ['tasks', 'tasks']
  ];

  for (const [colKey, tbl] of cols) {
    const items = Array.isArray(state[colKey]) ? state[colKey] : [];
    const rows = items
      .filter((x) => x && x.id != null)
      .map((x) => NcsSupaSync.toSupaRow(colKey, x, null));
    const count = await upsertBatch(supaUrl, serviceKey, tbl, 'id', rows);
    console.log(`  ${tbl}: ${count} rows`);
  }

  const days = Object.keys(state.days || {}).map((d) => ({
    d,
    u: Number(state.days[d]?.u || 0),
    data: state.days[d] || {}
  }));
  console.log(`  days: ${await upsertBatch(supaUrl, serviceKey, 'days', 'd', days)} rows`);

  const walletDates = (state.walletDates || [])
    .filter((x) => x && x.d)
    .map((x) => ({ d: x.d, u: Number(x.u || 0), data: x }));
  console.log(`  wallet_dates: ${await upsertBatch(supaUrl, serviceKey, 'wallet_dates', 'd', walletDates)} rows`);

  const wManual = Object.keys(state.wManual || {})
    .filter((k) => state.wManual[k] != null)
    .map((k) => ({
      wallet_key: k,
      balance: Number(state.wManual[k] || 0),
      u: Number((state.wManualU || {})[k] || 0)
    }));
  console.log(`  wallet_manual: ${await upsertBatch(supaUrl, serviceKey, 'wallet_manual', 'wallet_key', wManual)} rows`);

  const counts = (state.counts || [])
    .filter((x) => x && x.id != null)
    .map((x) => ({ id: Number(x.id), at: x.at ? Number(x.at) : null, data: x }));
  console.log(`  counts: ${await upsertBatch(supaUrl, serviceKey, 'counts', 'id', counts)} rows`);

  const settingsRow = [{
    id: 1,
    start_cash: Number(state.start || 0),
    epoch: Number(state.epoch || 0),
    drawer_base: state.drawerBase || null,
    cat_imported: state.catImported ? 1 : 0,
    reboot_n: Number(state.rebootN || 0),
    reboot_at: Number(state.rebootAt || 0)
  }];
  await upsertBatch(supaUrl, serviceKey, 'shop_settings', 'id', settingsRow);
  console.log('  shop_settings: 1 row');

  console.log('✅ Migration complete!');
}

main().catch((err) => {
  console.error('❌ Migration failed:', err.message);
  process.exit(1);
});

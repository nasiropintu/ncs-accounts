// NCS Daily Accounts — Configuration Template
// Copy this file to config.js and fill in your credentials.
//
// Phase 1 (Supabase Auth + Sync):
//   Set AUTH_MODE: 'supabase', SUPABASE_URL, and SUPABASE_ANON_KEY.
//   The anon key is public; access is enforced by Supabase Row-Level Security (RLS).
//
// Legacy Google Apps Script Sync (during migration):
//   Keep SYNC_MODE: 'v1', API_URL, and API_TOKEN while migrating existing Sheet data.

window.NCS_CONFIG = {
  AUTH_MODE: 'legacy', // Switch to 'supabase' once Supabase project & users are configured
  SUPABASE_URL: 'https://YOUR_PROJECT_REF.supabase.co',
  SUPABASE_ANON_KEY: 'YOUR_SUPABASE_ANON_PUBLIC_KEY',
  SUPABASE_ADMIN_EMAIL: '', // Optional: lets the admin sign in with the short ID "admin"
  SUPABASE_EMAIL_DOMAIN: 'ncs.local', // Maps short staff IDs (e.g. "rahim" -> "rahim@ncs.local")

  // Legacy Google Sheet Sync (Phase 0 / migration fallback)
  SYNC_MODE: 'v1',
  API_URL: 'https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec',
  API_TOKEN: 'YOUR_SECRET_SYNC_TOKEN',
  BETA: false
};

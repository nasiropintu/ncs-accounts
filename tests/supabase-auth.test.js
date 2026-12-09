const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const NcsSupaAuth = require('../src/js/00b-supabase-auth.js');

describe('NcsSupaAuth — Phase 1 config, identity & role permissions', () => {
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
  });

  afterEach(() => {
    globalThis.NCS_CONFIG = origCfg;
    globalThis.localStorage = origLS;
    globalThis.fetch = origFetch;
  });

  it('keeps legacy mode disabled until valid Supabase config is set', () => {
    globalThis.NCS_CONFIG = { AUTH_MODE: 'legacy' };
    assert.equal(NcsSupaAuth.isSupabaseEnabled(), false);

    globalThis.NCS_CONFIG = {
      AUTH_MODE: 'supabase',
      SUPABASE_URL: 'https://YOUR_PROJECT_REF.supabase.co',
      SUPABASE_ANON_KEY: 'YOUR_SUPABASE_ANON_PUBLIC_KEY'
    };
    assert.equal(NcsSupaAuth.isSupabaseEnabled(), false);

    globalThis.NCS_CONFIG = {
      AUTH_MODE: 'supabase',
      SUPABASE_URL: 'https://abcdef123456.supabase.co',
      SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.valid_placeholder_key'
    };
    assert.equal(NcsSupaAuth.isSupabaseEnabled(), true);
  });

  it('normalizes bare staff IDs to internal domain while preserving full Gmail addresses', () => {
    globalThis.NCS_CONFIG = { SUPABASE_EMAIL_DOMAIN: 'ncs.local' };
    assert.equal(NcsSupaAuth.normalizeLoginEmail('Rahim'), 'rahim@ncs.local');
    assert.equal(NcsSupaAuth.normalizeLoginEmail('  owner@gmail.com  '), 'owner@gmail.com');
    assert.equal(NcsSupaAuth.normalizeLoginEmail(''), '');
  });

  it('enforces role-based permissions for admin, accountant, cashier, and keeper', () => {
    assert.equal(NcsSupaAuth.hasPermission('admin', 'manage_staff'), true);
    assert.equal(NcsSupaAuth.hasPermission('accountant', 'close_day'), true);
    assert.equal(NcsSupaAuth.hasPermission('accountant', 'manage_staff'), false);
    assert.equal(NcsSupaAuth.hasPermission('cashier', 'create_entry'), true);
    assert.equal(NcsSupaAuth.hasPermission('cashier', 'reopen_day'), false);
    assert.equal(NcsSupaAuth.hasPermission('keeper', 'manage_products'), true);
    assert.equal(NcsSupaAuth.hasPermission('keeper', 'create_entry'), false);
  });

  it('caches session & profile on login and preserves them offline on network failure', async () => {
    globalThis.NCS_CONFIG = {
      AUTH_MODE: 'supabase',
      SUPABASE_URL: 'https://abcdef123456.supabase.co',
      SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.valid_placeholder_key',
      SUPABASE_EMAIL_DOMAIN: 'ncs.local'
    };

    globalThis.fetch = async (url) => {
      if (String(url).includes('/auth/v1/token')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            access_token: 'tok_123',
            refresh_token: 'ref_123',
            expires_in: 3600,
            user: { id: 'user-uuid-1', email: 'rahim@ncs.local' }
          })
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ([
          { id: 'user-uuid-1', username: 'rahim', email: 'rahim@ncs.local', full_name: 'Rahim', role: 'cashier', active: true }
        ])
      };
    };

    const res = await NcsSupaAuth.signInWithPassword('rahim', 'secret123');
    assert.equal(res.profile.role, 'cashier');
    assert.equal(NcsSupaAuth.getCachedAuth().session.access_token, 'tok_123');

    // Simulate offline network error during refreshSession()
    globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
    const offline = await NcsSupaAuth.refreshSession();
    assert.equal(offline.profile.username, 'rahim');
    assert.equal(offline.session.access_token, 'tok_123');
  });

  it('lists and updates staff profiles via Supabase REST API', async () => {
    globalThis.NCS_CONFIG = {
      AUTH_MODE: 'supabase',
      SUPABASE_URL: 'https://abcdef123456.supabase.co',
      SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.valid_placeholder_key'
    };
    localStorage.setItem('ncs_supa_session_v1', JSON.stringify({ access_token: 'adm_tok', user_id: 'adm-1' }));
    localStorage.setItem('ncs_supa_profile_v1', JSON.stringify({ id: 'adm-1', role: 'admin', active: true }));

    let lastMethod = '';
    globalThis.fetch = async (_url, opts) => {
      lastMethod = opts.method;
      if (opts.method === 'PATCH') {
        return { ok: true, status: 200, json: async () => ([{ id: 'st-1', role: 'accountant', active: true }]) };
      }
      return { ok: true, status: 200, json: async () => ([{ id: 'st-1', username: 'rahim', role: 'cashier', active: true }]) };
    };

    const list = await NcsSupaAuth.listProfiles();
    assert.equal(lastMethod, 'GET');
    assert.equal(list.length, 1);

    const updated = await NcsSupaAuth.updateProfile('st-1', { role: 'accountant' });
    assert.equal(lastMethod, 'PATCH');
    assert.equal(updated.role, 'accountant');
  });

  it('creates PKCE pair, builds Google OAuth URL, and exchanges code for session', async () => {
    globalThis.NCS_CONFIG = {
      AUTH_MODE: 'supabase',
      SUPABASE_URL: 'https://abcdef123456.supabase.co',
      SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.valid_placeholder_key'
    };

    const pkce = await NcsSupaAuth.createPkcePair();
    assert.ok(pkce.codeVerifier && pkce.codeChallenge);
    const url = NcsSupaAuth.buildGoogleOAuthUrl('http://127.0.0.1:4321/callback', pkce.codeChallenge);
    assert.ok(url.includes('provider=google'));
    assert.ok(url.includes('code_challenge_method=S256'));

    globalThis.fetch = async (u) => {
      if (String(u).includes('grant_type=pkce')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            access_token: 'pkce_tok',
            refresh_token: 'pkce_ref',
            expires_in: 3600,
            user: { id: 'g-1', email: 'owner@gmail.com' }
          })
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ([{ id: 'g-1', username: 'owner', email: 'owner@gmail.com', full_name: 'Owner', role: 'admin', active: true }])
      };
    };

    const res = await NcsSupaAuth.exchangeCodeForSession('auth_code_1', pkce.codeVerifier);
    assert.equal(res.profile.role, 'admin');
    assert.equal(NcsSupaAuth.getCachedAuth().session.access_token, 'pkce_tok');
  });
});

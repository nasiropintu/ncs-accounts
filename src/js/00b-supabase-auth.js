/* Supabase Auth & Offline Session Module (Phase 1).
 * Zero external dependencies: uses standard fetch against Supabase Auth & REST APIs.
 * Required directly by Node tests and bundled into index.html by scripts/build.js. */
var NcsSupaAuth = (function () {
  var SESSION_KEY = 'ncs_supa_session_v1';
  var PROFILE_KEY = 'ncs_supa_profile_v1';

  var ROLE_PERMISSIONS = {
    admin: ['read', 'create_entry', 'edit_entry', 'void_entry', 'close_day', 'reopen_day', 'manage_products', 'manage_staff', 'manage_settings'],
    accountant: ['read', 'create_entry', 'edit_entry', 'void_entry', 'close_day', 'reopen_day', 'manage_products'],
    cashier: ['read', 'create_entry'],
    keeper: ['read', 'manage_products']
  };

  function getGlobalConfig() {
    if (typeof window !== 'undefined' && window.NCS_CONFIG) return window.NCS_CONFIG;
    if (typeof globalThis !== 'undefined' && globalThis.NCS_CONFIG) return globalThis.NCS_CONFIG;
    return {};
  }

  function getStorage() {
    if (typeof localStorage !== 'undefined') return localStorage;
    return null;
  }

  function getConfig() {
    var cfg = getGlobalConfig();
    var url = String(cfg.SUPABASE_URL || '').trim().replace(/\/+$/, '');
    var anonKey = String(cfg.SUPABASE_ANON_KEY || '').trim();
    var mode = String(cfg.AUTH_MODE || 'legacy').trim().toLowerCase();
    var domain = String(cfg.SUPABASE_EMAIL_DOMAIN || 'ncs.local').trim().toLowerCase();
    return { mode: mode, url: url, anonKey: anonKey, domain: domain };
  }

  function isSupabaseEnabled() {
    var c = getConfig();
    return c.mode === 'supabase' && /^https:\/\//.test(c.url) && c.anonKey.length > 20 && !/YOUR_/.test(c.url + c.anonKey);
  }

  function normalizeLoginEmail(idOrEmail, domainOverride) {
    var raw = String(idOrEmail || '').trim().toLowerCase();
    if (!raw) return '';
    if (raw.indexOf('@') !== -1) return raw;
    var domain = String(domainOverride || getConfig().domain || 'ncs.local').trim().toLowerCase();
    return raw.replace(/\s+/g, '') + '@' + domain;
  }

  function saveJson(key, val) {
    var st = getStorage();
    if (!st) return;
    try {
      if (val === null || val === undefined) st.removeItem(key);
      else st.setItem(key, JSON.stringify(val));
    } catch (e) {}
  }

  function loadJson(key) {
    var st = getStorage();
    if (!st) return null;
    try {
      var raw = st.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function getCachedAuth() {
    var session = loadJson(SESSION_KEY);
    var profile = loadJson(PROFILE_KEY);
    if (!session || !profile || !profile.active) return null;
    return { session: session, profile: profile };
  }

  function clearSession() {
    saveJson(SESSION_KEY, null);
    saveJson(PROFILE_KEY, null);
  }

  function hasPermission(role, action) {
    var perms = ROLE_PERMISSIONS[String(role || '').toLowerCase()];
    if (!perms) return false;
    return perms.indexOf(action) !== -1;
  }

  async function fetchProfile(accessToken, userId) {
    var c = getConfig();
    if (!c.url || !c.anonKey) throw new Error('Supabase is not configured');
    var endpoint = c.url + '/rest/v1/profiles?id=eq.' + encodeURIComponent(userId) + '&select=id,username,email,full_name,role,active&limit=1';
    var res = await fetch(endpoint, {
      method: 'GET',
      headers: {
        apikey: c.anonKey,
        Authorization: 'Bearer ' + accessToken,
        Accept: 'application/json'
      }
    });
    if (!res.ok) throw new Error('Failed to load user profile (HTTP ' + res.status + ')');
    var rows = await res.json();
    var profile = Array.isArray(rows) ? rows[0] : null;
    if (!profile) throw new Error('Account is not registered in shop staff profiles');
    if (!profile.active) throw new Error('Account is deactivated by admin');
    return profile;
  }

  async function completeAuthSession(sessionData) {
    if (!sessionData || !sessionData.access_token || !sessionData.user || !sessionData.user.id) {
      throw new Error('Invalid auth session response');
    }
    var profile = await fetchProfile(sessionData.access_token, sessionData.user.id);
    var storedSession = {
      access_token: sessionData.access_token,
      refresh_token: sessionData.refresh_token || '',
      expires_at: sessionData.expires_at ? Number(sessionData.expires_at) * 1000 : (Date.now() + (Number(sessionData.expires_in || 3600) * 1000)),
      user_id: sessionData.user.id,
      email: sessionData.user.email || profile.email || ''
    };
    saveJson(SESSION_KEY, storedSession);
    saveJson(PROFILE_KEY, profile);
    return { session: storedSession, profile: profile };
  }

  async function signInWithPassword(idOrEmail, password) {
    var c = getConfig();
    if (!isSupabaseEnabled()) throw new Error('Supabase auth is not enabled');
    var email = normalizeLoginEmail(idOrEmail, c.domain);
    if (!email || !password) throw new Error('Staff ID/email and password are required');

    var res = await fetch(c.url + '/auth/v1/token?grant_type=password', {
      method: 'POST',
      headers: {
        apikey: c.anonKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ email: email, password: String(password) })
    });
    var data = await res.json();
    if (!res.ok) throw new Error(data.error_description || data.msg || 'Invalid login credentials');
    return completeAuthSession(data);
  }

  function toBase64Url(bytes) {
    var str = '';
    for (var i = 0; i < bytes.length; i++) str += String.fromCharCode(bytes[i]);
    return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  async function createPkcePair() {
    var rnd = new Uint8Array(32);
    crypto.getRandomValues(rnd);
    var codeVerifier = toBase64Url(rnd);
    var digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(codeVerifier));
    var codeChallenge = toBase64Url(new Uint8Array(digest));
    return { codeVerifier: codeVerifier, codeChallenge: codeChallenge };
  }

  function buildGoogleOAuthUrl(redirectTo, codeChallenge) {
    var c = getConfig();
    if (!isSupabaseEnabled()) throw new Error('Supabase auth is not enabled');
    return c.url + '/auth/v1/authorize?provider=google'
      + '&redirect_to=' + encodeURIComponent(redirectTo)
      + '&code_challenge=' + encodeURIComponent(codeChallenge)
      + '&code_challenge_method=S256';
  }

  async function exchangeCodeForSession(authCode, codeVerifier) {
    var c = getConfig();
    if (!isSupabaseEnabled()) throw new Error('Supabase auth is not enabled');
    if (!authCode || !codeVerifier) throw new Error('Missing OAuth code or PKCE verifier');
    var res = await fetch(c.url + '/auth/v1/token?grant_type=pkce', {
      method: 'POST',
      headers: {
        apikey: c.anonKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ auth_code: authCode, code_verifier: codeVerifier })
    });
    var data = await res.json();
    if (!res.ok) throw new Error(data.error_description || data.msg || 'Google OAuth exchange failed');
    return completeAuthSession(data);
  }

  async function signInWithGoogleIdToken(idToken, nonce) {
    var c = getConfig();
    if (!isSupabaseEnabled()) throw new Error('Supabase auth is not enabled');
    if (!idToken) throw new Error('Missing Google ID token');

    var body = { provider: 'google', id_token: idToken };
    if (nonce) body.nonce = nonce;

    var res = await fetch(c.url + '/auth/v1/token?grant_type=id_token', {
      method: 'POST',
      headers: {
        apikey: c.anonKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });
    var data = await res.json();
    if (!res.ok) throw new Error(data.error_description || data.msg || 'Google sign-in failed');
    return completeAuthSession(data);
  }

  async function refreshSession() {
    var cached = getCachedAuth();
    if (!cached) return null;
    var c = getConfig();
    if (!isSupabaseEnabled() || !cached.session.refresh_token) return cached;

    try {
      var res = await fetch(c.url + '/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        headers: {
          apikey: c.anonKey,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ refresh_token: cached.session.refresh_token })
      });
      if (!res.ok) {
        // Explicit server rejection (revoked/expired refresh token)
        if (res.status === 400 || res.status === 401) {
          clearSession();
          return null;
        }
        return cached;
      }
      var data = await res.json();
      return await completeAuthSession(data);
    } catch (e) {
      // Offline fallback: keep cached session/profile so staff can record offline entries
      return cached;
    }
  }

  async function signOut() {
    var cached = getCachedAuth();
    var c = getConfig();
    clearSession();
    if (cached && cached.session && cached.session.access_token && isSupabaseEnabled()) {
      try {
        await fetch(c.url + '/auth/v1/logout', {
          method: 'POST',
          headers: {
            apikey: c.anonKey,
            Authorization: 'Bearer ' + cached.session.access_token
          }
        });
      } catch (e) {}
    }
  }

  async function authedRest(pathAndQuery, method, body, retried) {
    var cached = getCachedAuth();
    var c = getConfig();
    if (!cached || !cached.session || !cached.session.access_token) throw new Error('Not signed in');
    if (!isSupabaseEnabled()) throw new Error('Supabase is not enabled');
    var res = await fetch(c.url + '/rest/v1/' + pathAndQuery, {
      method: method || 'GET',
      headers: {
        apikey: c.anonKey,
        Authorization: 'Bearer ' + cached.session.access_token,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Prefer: 'return=representation'
      },
      body: body ? JSON.stringify(body) : undefined
    });
    if (res.status === 401 && !retried) {
      var refreshed = await refreshSession();
      if (refreshed && refreshed.session && refreshed.session.access_token) {
        return authedRest(pathAndQuery, method, body, true);
      }
    }
    if (!res.ok) {
      var errTxt = '';
      try { errTxt = await res.text(); } catch (e) {}
      throw new Error('Supabase profile request failed (HTTP ' + res.status + '): ' + errTxt);
    }
    return await res.json();
  }

  async function listProfiles() {
    return authedRest('profiles?select=id,username,email,full_name,role,active&order=created_at.asc', 'GET', null, false);
  }

  async function updateProfile(id, patch) {
    if (!id) throw new Error('Missing profile id');
    var payload = Object.assign({}, patch, { updated_at: new Date().toISOString() });
    var rows = await authedRest('profiles?id=eq.' + encodeURIComponent(id), 'PATCH', payload, false);
    return Array.isArray(rows) ? rows[0] : rows;
  }

  return {
    getConfig: getConfig,
    isSupabaseEnabled: isSupabaseEnabled,
    normalizeLoginEmail: normalizeLoginEmail,
    getCachedAuth: getCachedAuth,
    clearSession: clearSession,
    hasPermission: hasPermission,
    signInWithPassword: signInWithPassword,
    signInWithGoogleIdToken: signInWithGoogleIdToken,
    createPkcePair: createPkcePair,
    buildGoogleOAuthUrl: buildGoogleOAuthUrl,
    exchangeCodeForSession: exchangeCodeForSession,
    refreshSession: refreshSession,
    signOut: signOut,
    listProfiles: listProfiles,
    updateProfile: updateProfile
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = NcsSupaAuth;

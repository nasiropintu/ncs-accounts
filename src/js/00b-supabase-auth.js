/* Supabase Auth & Offline Session Module (Phase 1).
 * Zero external dependencies: uses standard fetch against Supabase Auth & REST APIs.
 * Required directly by Node tests and bundled into index.html by scripts/build.js. */
var NcsSupaAuth = (function () {
  var SESSION_KEY = 'ncs_supa_session_v1';
  var PROFILE_KEY = 'ncs_supa_profile_v1';
  var DEVICE_STORE_KEY = 'ncs_device_auth_v2';
  var DEVICE_STORE_FALLBACK_KEY = 'ncs_device_auth_fallback_v2';
  var deviceState = { activeId: null, accounts: {}, pins: {}, pinLocks: {} };
  var deviceStoreReady = false;
  var deviceStorePromise = null;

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
    var adminEmail = String(cfg.SUPABASE_ADMIN_EMAIL || '').trim().toLowerCase();
    return { mode: mode, url: url, anonKey: anonKey, domain: domain, adminEmail: adminEmail };
  }

  function isSupabaseEnabled() {
    var c = getConfig();
    return c.mode === 'supabase' && /^https:\/\//.test(c.url) && c.anonKey.length > 20 && !/YOUR_/.test(c.url + c.anonKey);
  }

  function normalizeLoginEmail(idOrEmail, domainOverride) {
    var raw = String(idOrEmail || '').trim().toLowerCase();
    if (!raw) return '';
    if (raw.indexOf('@') !== -1) return raw;
    var cfg = getConfig();
    if (raw === 'admin' && cfg.adminEmail) return cfg.adminEmail;
    var domain = String(domainOverride || cfg.domain || 'ncs.local').trim().toLowerCase();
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

  function nativeStore() {
    if (typeof window === 'undefined') return null;
    if (window.NCS_ELECTRON && typeof window.NCS_ELECTRON.authStoreGet === 'function') {
      return {
        get: function () { return window.NCS_ELECTRON.authStoreGet(); },
        set: function (value) { return window.NCS_ELECTRON.authStoreSet(value); },
        clear: function () { return window.NCS_ELECTRON.authStoreClear(); }
      };
    }
    if (window.NcsNativeAuth && typeof window.NcsNativeAuth.authStoreGet === 'function') {
      return {
        get: function () { return window.NcsNativeAuth.authStoreGet(); },
        set: function (value) { return window.NcsNativeAuth.authStoreSet(value); },
        clear: function () { return window.NcsNativeAuth.authStoreClear(); }
      };
    }
    return null;
  }

  async function persistDeviceState() {
    var raw = JSON.stringify(deviceState);
    var store = nativeStore();
    if (store) {
      await store.set(raw);
      if (await store.get() !== raw) throw new Error('The device did not confirm saving your PIN. Please restart the app and try again.');
      return;
    }
    var st = getStorage();
    if (!st) throw new Error('Device storage is unavailable. Reopen NCS Accounts and try again.');
    st.setItem(DEVICE_STORE_FALLBACK_KEY, raw);
    if (st.getItem(DEVICE_STORE_FALLBACK_KEY) !== raw) throw new Error('The device did not confirm saving your PIN. Please reopen the app and try again.');
  }

  async function initializeDeviceStore() {
    if (deviceStoreReady) return;
    if (deviceStorePromise) return deviceStorePromise;
    deviceStorePromise = (async function () {
      var raw = null, store = nativeStore();
      try {
        if (store) raw = await store.get();
        else {
          var st = getStorage();
          raw = st && st.getItem(DEVICE_STORE_FALLBACK_KEY);
        }
        if (raw) {
          var parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            deviceState = Object.assign({ activeId: null, accounts: {}, pins: {}, pinLocks: {} }, parsed);
          }
        }
      } catch (e) {
        deviceState = { activeId: null, accounts: {}, pins: {}, pinLocks: {} };
      }

      // Migrate the previous single-account localStorage session to the protected device store.
      var oldSession = loadJson(SESSION_KEY), oldProfile = loadJson(PROFILE_KEY);
      if (oldSession && oldProfile && oldProfile.id && !deviceState.accounts[oldProfile.id]) {
        deviceState.accounts[oldProfile.id] = { session: oldSession, profile: oldProfile };
        deviceState.activeId = oldProfile.id;
        saveJson(SESSION_KEY, null);
        saveJson(PROFILE_KEY, null);
        await persistDeviceState();
      }
      deviceStoreReady = true;
    })();
    try { await deviceStorePromise; }
    finally { deviceStorePromise = null; }
  }

  function getCachedAuth() {
    var account = deviceStoreReady && deviceState.activeId ? deviceState.accounts[deviceState.activeId] : null;
    var session = account && account.session || loadJson(SESSION_KEY);
    var profile = account && account.profile || loadJson(PROFILE_KEY);
    if (!session || !profile || !profile.active) return null;
    return { session: session, profile: profile };
  }

  async function clearSession(userId) {
    await initializeDeviceStore();
    var id = userId || deviceState.activeId;
    if (id) {
      delete deviceState.accounts[id];
      delete deviceState.pins[id];
      delete deviceState.pinLocks[id];
    }
    if (deviceState.activeId === id) deviceState.activeId = null;
    saveJson(SESSION_KEY, null);
    saveJson(PROFILE_KEY, null);
    await persistDeviceState();
  }

  function listDeviceAccounts() {
    if (!deviceStoreReady) {
      var oldProfile = loadJson(PROFILE_KEY), oldSession = loadJson(SESSION_KEY);
      return oldProfile && oldSession ? [{ id: oldProfile.id, username: oldProfile.username, full_name: oldProfile.full_name, email: oldProfile.email, role: oldProfile.role, hasPin: false }] : [];
    }
    return Object.keys(deviceState.accounts || {}).map(function (id) {
      var a = deviceState.accounts[id], p = a && a.profile || {};
      return { id: id, username: p.username || '', full_name: p.full_name || p.username || p.email || '', email: p.email || '', role: p.role || '', hasPin: !!deviceState.pins[id] };
    }).filter(function (p) { return p.id; });
  }

  function hasDevicePin(userId) {
    return !!(deviceStoreReady && deviceState.pins && deviceState.pins[userId]);
  }

  async function setDevicePin(userId, pin) {
    await initializeDeviceStore();
    if (!userId || !/^\d{4,6}$/.test(String(pin || ''))) throw new Error('PIN must be 4 to 6 digits');
    if (typeof crypto === 'undefined' || !crypto.subtle || typeof TextEncoder === 'undefined') throw new Error('Secure PIN setup is unavailable in this app window. Update and reopen NCS Accounts, then try again.');
    var salt = new Uint8Array(16);
    crypto.getRandomValues(salt);
    var key = await crypto.subtle.importKey('raw', new TextEncoder().encode(String(pin)), 'PBKDF2', false, ['deriveBits']);
    var bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: salt, iterations: 310000, hash: 'SHA-256' }, key, 256);
    deviceState.pins[userId] = {
      salt: Array.from(salt).map(function (b) { return b.toString(16).padStart(2, '0'); }).join(''),
      hash: Array.from(new Uint8Array(bits)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join(''),
      iterations: 310000
    };
    delete deviceState.pinLocks[userId];
    await persistDeviceState();
  }

  async function verifyDevicePin(userId, pin) {
    await initializeDeviceStore();
    var lock = deviceState.pinLocks[userId] || { attempts: 0, until: 0 };
    if (Date.now() < lock.until) throw new Error('Too many attempts. Try again later.');
    var record = deviceState.pins[userId];
    if (!record || !/^\d{4,6}$/.test(String(pin || ''))) return false;
    var salt = new Uint8Array((record.salt.match(/.{2}/g) || []).map(function (x) { return parseInt(x, 16); }));
    var key = await crypto.subtle.importKey('raw', new TextEncoder().encode(String(pin)), 'PBKDF2', false, ['deriveBits']);
    var bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: salt, iterations: record.iterations || 310000, hash: 'SHA-256' }, key, 256);
    var hash = Array.from(new Uint8Array(bits)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    var ok = hash.length === record.hash.length, diff = 0;
    for (var i = 0; i < hash.length; i++) diff |= hash.charCodeAt(i) ^ record.hash.charCodeAt(i);
    ok = ok && diff === 0;
    if (ok) delete deviceState.pinLocks[userId];
    else {
      lock.attempts++;
      if (lock.attempts >= 5) { lock.attempts = 0; lock.until = Date.now() + 60000; }
      deviceState.pinLocks[userId] = lock;
    }
    await persistDeviceState();
    return ok;
  }

  async function activateDeviceAccount(userId) {
    await initializeDeviceStore();
    if (!deviceState.accounts[userId]) throw new Error('This account is not saved on this device');
    deviceState.activeId = userId;
    await persistDeviceState();
    return getCachedAuth();
  }

  async function lockDeviceAccount() {
    await initializeDeviceStore();
    deviceState.activeId = null;
    await persistDeviceState();
  }

  function hasPermission(role, action) {
    var perms = ROLE_PERMISSIONS[String(role || '').toLowerCase()];
    if (!perms) return false;
    return perms.indexOf(action) !== -1;
  }

  async function fetchProfile(accessToken, userId) {
    var c = getConfig();
    if (!c.url || !c.anonKey) throw new Error('Supabase is not configured');
    var base = c.url + '/rest/v1/profiles?id=eq.' + encodeURIComponent(userId) + '&select=id,username,email,full_name,role,active';
    var headers = { apikey: c.anonKey, Authorization: 'Bearer ' + accessToken, Accept: 'application/json' };
    var res = await fetch(base + ',needs_password_change&limit=1', { method: 'GET', headers: headers });
    // Existing shops can sign in and set a local PIN before the optional onboarding
    // migration is applied. New staff onboarding still requires that migration.
    if (res.status === 400) res = await fetch(base + '&limit=1', { method: 'GET', headers: headers });
    if (!res.ok) throw new Error('Failed to load user profile (HTTP ' + res.status + ')');
    var rows = await res.json();
    var profile = Array.isArray(rows) ? rows[0] : null;
    if (!profile) throw new Error('Account is not registered in shop staff profiles');
    if (typeof profile.needs_password_change !== 'boolean') profile.needs_password_change = false;
    if (!profile.active) throw new Error('Account is deactivated by admin');
    return profile;
  }

  async function completeAuthSession(sessionData) {
    if (!sessionData || !sessionData.access_token || !sessionData.user || !sessionData.user.id) {
      throw new Error('Invalid auth session response');
    }
    await initializeDeviceStore();
    var profile = await fetchProfile(sessionData.access_token, sessionData.user.id);
    var storedSession = {
      access_token: sessionData.access_token,
      refresh_token: sessionData.refresh_token || '',
      expires_at: sessionData.expires_at ? Number(sessionData.expires_at) * 1000 : (Date.now() + (Number(sessionData.expires_in || 3600) * 1000)),
      user_id: sessionData.user.id,
      email: sessionData.user.email || profile.email || ''
    };
    deviceState.accounts[profile.id] = { session: storedSession, profile: profile };
    deviceState.activeId = profile.id;
    await persistDeviceState();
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

  async function isGoogleProviderEnabled() {
    var c = getConfig();
    if (!isSupabaseEnabled()) throw new Error('Supabase auth is not enabled');
    var res = await fetch(c.url + '/auth/v1/settings', { headers: { apikey: c.anonKey, Accept: 'application/json' } });
    if (!res.ok) throw new Error('Could not check Google sign-in settings (HTTP ' + res.status + ')');
    var settings = await res.json();
    return !!(settings && settings.external && settings.external.google);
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
          await clearSession();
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
    await clearSession(cached && cached.profile && cached.profile.id);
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

  async function updatePassword(password) {
    if (String(password || '').length < 10) throw new Error('Password must be at least 10 characters');
    var auth = getCachedAuth(), c = getConfig();
    if (!auth || !auth.session || !auth.session.access_token) throw new Error('Sign in again before changing your password');
    var res = await fetch(c.url + '/auth/v1/user', {
      method: 'PUT',
      headers: { apikey: c.anonKey, Authorization: 'Bearer ' + auth.session.access_token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: String(password) })
    });
    var data = {};
    try { data = await res.json(); } catch (e) {}
    if (!res.ok) throw new Error(data.message || data.msg || 'Could not update password');
    var resFlag = await fetch(c.url + '/functions/v1/manage-staff', {
      method: 'POST',
      headers: { apikey: c.anonKey, Authorization: 'Bearer ' + auth.session.access_token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'clear_password_flag' })
    });
    if (!resFlag.ok) throw new Error('Password changed, but could not finish first-time setup. Sign in again or contact an admin.');
    var profile = Object.assign({}, auth.profile, { needs_password_change: false });
    if (profile && deviceState.accounts[auth.profile.id]) {
      deviceState.accounts[auth.profile.id].profile = profile;
      await persistDeviceState();
    }
    return getCachedAuth();
  }

  async function createStaff(payload) {
    var auth = getCachedAuth(), c = getConfig();
    if (!auth || auth.profile.role !== 'admin') throw new Error('Only an admin can add staff');
    var res = await fetch(c.url + '/functions/v1/manage-staff', {
      method: 'POST',
      headers: { apikey: c.anonKey, Authorization: 'Bearer ' + auth.session.access_token, 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.assign({ action: 'create' }, payload || {}))
    });
    var data = {};
    try { data = await res.json(); } catch (e) {}
    if (!res.ok) throw new Error(data.error || 'Could not add staff (HTTP ' + res.status + ')');
    return data;
  }

  return {
    getConfig: getConfig,
    isSupabaseEnabled: isSupabaseEnabled,
    normalizeLoginEmail: normalizeLoginEmail,
    getCachedAuth: getCachedAuth,
    initialize: initializeDeviceStore,
    listDeviceAccounts: listDeviceAccounts,
    hasDevicePin: hasDevicePin,
    setDevicePin: setDevicePin,
    verifyDevicePin: verifyDevicePin,
    activateDeviceAccount: activateDeviceAccount,
    lockDeviceAccount: lockDeviceAccount,
    clearSession: clearSession,
    hasPermission: hasPermission,
    signInWithPassword: signInWithPassword,
    signInWithGoogleIdToken: signInWithGoogleIdToken,
    createPkcePair: createPkcePair,
    buildGoogleOAuthUrl: buildGoogleOAuthUrl,
    isGoogleProviderEnabled: isGoogleProviderEnabled,
    exchangeCodeForSession: exchangeCodeForSession,
    refreshSession: refreshSession,
    signOut: signOut,
    listProfiles: listProfiles,
    updateProfile: updateProfile,
    updatePassword: updatePassword,
    createStaff: createStaff
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = NcsSupaAuth;

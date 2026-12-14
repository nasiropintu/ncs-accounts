const GOOGLE_SYNC_SESSION = 'ncs_google_session';
const GOOGLE_SYNC_EMAIL = 'ncs_google_email';

function googleClaims_(jwt) {
  try { return JSON.parse(atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); }
  catch (e) { return {}; }
}

async function googleAuthRequest_() {
  const cfg = window.NCS_CONFIG || {};
  if (!cfg.GOOGLE_WEB_CLIENT_ID) throw new Error('Google sign-in is not configured in this build.');
  if (window.NCS_NATIVE === 'electron') {
    if (!window.NCS_ELECTRON || !window.NCS_ELECTRON.googleSignIn || !cfg.GOOGLE_DESKTOP_CLIENT_ID) {
      throw new Error('Desktop Google sign-in is not available in this build.');
    }
    const desktop = await window.NCS_ELECTRON.googleSignIn(cfg.GOOGLE_DESKTOP_CLIENT_ID);
    if (!desktop || !desktop.code || !desktop.codeVerifier || !desktop.redirectUri || desktop.clientId !== cfg.GOOGLE_DESKTOP_CLIENT_ID) {
      throw new Error('Desktop Google sign-in did not return a valid authorization response.');
    }
    return { action: 'googleLogin', desktop: desktop };
  }
  const login = window.NCS_SOCIAL_LOGIN;
  if (!login) throw new Error('Google sign-in module is missing. Rebuild the app.');
  await login.initialize({ google: { webClientId: cfg.GOOGLE_WEB_CLIENT_ID, mode: 'online' } });
  const result = await login.login({ provider: 'google', options: { scopes: ['openid', 'email', 'profile'], style: 'standard', prompt: 'select_account' } });
  if (!result || !result.result || !result.result.idToken) throw new Error('Google did not return an ID token.');
  return { action: 'googleLogin', idToken: result.result.idToken };
}

async function googleSyncSignIn_() {
  const cfg = window.NCS_CONFIG || {};
  const apiField = document.getElementById('s4');
  const api = apiField && apiField.value.trim() ? apiField.value.trim() : syncUrl();
  if (!api || api.includes('YOUR_DEPLOYMENT_ID')) throw new Error('Enter the deployed Apps Script Web App URL in Settings first.');
  const authRequest = await googleAuthRequest_();
  const claims = authRequest.idToken ? googleClaims_(authRequest.idToken) : {};
  const response = await fetch(api, {
    method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(authRequest), redirect: 'follow'
  });
  if (!response.ok) throw new Error('Apps Script sign-in failed (HTTP ' + response.status + ').');
  const result = await response.json();
  if (!result.ok || !result.session) {
    if (result.error === 'auth_setup') throw new Error('Apps Script Google OAuth properties are missing.');
    if (result.error === 'desktop_setup') throw new Error('Apps Script is missing the Desktop OAuth client secret. Add GOOGLE_DESKTOP_CLIENT_ID and GOOGLE_DESKTOP_CLIENT_SECRET, then redeploy the Web App.');
    if (result.error === 'google_exchange') throw new Error('Google rejected the desktop sign-in exchange (' + (result.detail || 'unknown error') + '). Verify the Desktop OAuth Script Properties and redeploy.');
    throw new Error('Google account is not authorized for this shop.');
  }
  localStorage.setItem('ncs_sync_url', api);
  S.sync = Object.assign({}, S.sync || {}, { url: api });
  localStorage.setItem(GOOGLE_SYNC_SESSION, result.session);
  localStorage.setItem(GOOGLE_SYNC_EMAIL, result.email || claims.email || '');
  return result;
}

document.addEventListener('click', async function (event) {
  const signIn = event.target.closest && event.target.closest('#googleSignInSync');
  if (signIn) {
    signIn.disabled = true;
    const status = document.getElementById('testSyncStatus');
    if (status) status.textContent = lb('Signing in with Google…', 'গুগলে সাইন ইন হচ্ছে…');
    try {
      await googleSyncSignIn_();
      if (status) status.textContent = localStorage.getItem(GOOGLE_SYNC_EMAIL) || 'Google account connected';
      setSt('pend');
      await pull(true);
      if (typeof ltoast === 'function') ltoast(lb('Google account connected', 'গুগল অ্যাকাউন্ট যুক্ত হয়েছে'));
    } catch (error) {
      if (status) status.textContent = error && error.message ? error.message : String(error);
      console.error('Google sync sign-in failed:', error);
    } finally { signIn.disabled = false; }
    return;
  }
  const signOut = event.target.closest && event.target.closest('#clearSyncCreds');
  if (signOut) {
    const session = localStorage.getItem(GOOGLE_SYNC_SESSION) || '';
    const api = syncUrl();
    if (session && api) {
      try { await fetch(api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'googleLogout', session: session }) }); } catch (e) {}
    }
    localStorage.removeItem(GOOGLE_SYNC_SESSION);
    localStorage.removeItem(GOOGLE_SYNC_EMAIL);
    localStorage.removeItem('ncs_sync_key');
    setSt('off');
    const status = document.getElementById('testSyncStatus');
    if (status) status.textContent = 'Signed out';
  }
});

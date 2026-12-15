// Expose to window for v10 Sync engine and database
window.save = save;
window.persist = persist;
window.render = render;
window.homeUI = homeUI;
window.redrawActiveView = typeof redrawActiveView === 'function' ? redrawActiveView : null;
window.calc = typeof calc === 'function' ? calc : null;
window.animateCounts = typeof animateCounts === 'function' ? animateCounts : null;
window.POS = POS;
window.ledUI = ledUI;
window.setSt = setSt;
window.push = push;
window.pull = pull;
window.S = S;
window.NcsDB = NcsDB;

applyLang();
start();
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js'));
// Show a small refresh prompt when a newer PWA build is waiting to activate.
if ('serviceWorker' in navigator) {
  var updatePromptShown = false;
  function offerPwaUpdate(reg) {
    if (updatePromptShown || !reg || !reg.waiting || !navigator.serviceWorker.controller) return;
    updatePromptShown = true;
    var bar = document.createElement('div');
    bar.setAttribute('role', 'status');
    bar.style.cssText = 'position:fixed;left:12px;right:12px;bottom:calc(env(safe-area-inset-bottom,0px) + 78px);z-index:2147483600;display:flex;align-items:center;gap:12px;padding:12px 14px;border:1px solid var(--line);border-radius:14px;background:var(--card);color:var(--ink);box-shadow:0 12px 34px rgba(15,35,55,.24);font:14px/1.4 system-ui,sans-serif';
    var message = document.createElement('span');
    message.textContent = 'An update is available.';
    message.style.flex = '1';
    var refresh = document.createElement('button');
    refresh.type = 'button';
    refresh.textContent = 'Refresh';
    refresh.style.cssText = 'border:0;border-radius:9px;padding:8px 12px;background:var(--acc);color:#fff;font-weight:700';
    refresh.onclick = function () {
      refresh.disabled = true;
      sessionStorage.setItem('ncs-pwa-refreshing', '1');
      navigator.serviceWorker.addEventListener('controllerchange', function () { location.reload(); }, { once: true });
      reg.waiting.postMessage({ type: 'SKIP_WAITING' });
    };
    var close = document.createElement('button');
    close.type = 'button';
    close.setAttribute('aria-label', 'Dismiss update notice');
    close.textContent = '\u00d7';
    close.style.cssText = 'border:0;background:transparent;color:inherit;font-size:22px;padding:0 3px';
    close.onclick = function () { bar.remove(); };
    bar.append(message, refresh, close);
    document.body.appendChild(bar);
  }
  window.NCS_checkPwaUpdate = function () {
    if (!navigator.serviceWorker) return Promise.resolve({ status: 'unavailable' });
    return navigator.serviceWorker.getRegistration().then(function (reg) {
      if (!reg) return { status: 'unavailable' };
      function ready() {
        if (reg.waiting && navigator.serviceWorker.controller) {
          offerPwaUpdate(reg);
          return true;
        }
        return false;
      }
      if (ready()) return { status: 'ready', version: (window.APP_VERSION || '') };
      return new Promise(function (resolve) {
        var finished = false, timer;
        function done(status) {
          if (finished) return;
          finished = true;
          clearTimeout(timer);
          resolve({ status: status, version: window.APP_VERSION || '' });
        }
        function watch(worker) {
          if (!worker) return;
          worker.addEventListener('statechange', function () {
            if (worker.state === 'installed') done(ready() ? 'ready' : 'up-to-date');
            else if (worker.state === 'redundant') done('error');
          });
        }
        reg.addEventListener('updatefound', function () { watch(reg.installing); }, { once: true });
        if (reg.installing) watch(reg.installing);
        timer = setTimeout(function () { done(ready() ? 'ready' : 'up-to-date'); }, 25000);
        reg.update().then(function () {
          if (ready()) done('ready');
          else if (!reg.installing) done('up-to-date');
        }).catch(function (error) {
          done('error');
          console.log('PWA update check failed', error);
        });
      });
    }).catch(function (error) {
      return { status: 'error', error: error && error.message ? error.message : String(error) };
    });
  };
  navigator.serviceWorker.addEventListener('message', function (event) {
    if (event.data && event.data.type === 'UPDATE_READY') offerPwaUpdate(event.data.registration);
  });
  navigator.serviceWorker.addEventListener('controllerchange', function () {
    if (sessionStorage.getItem('ncs-pwa-refreshing') === '1') {
      sessionStorage.removeItem('ncs-pwa-refreshing');
      location.reload();
    }
  });
  addEventListener('load', function () {
    navigator.serviceWorker.getRegistration().then(function (reg) {
      if (!reg) return;
      offerPwaUpdate(reg);
      reg.addEventListener('updatefound', function () {
        var installing = reg.installing;
        if (!installing) return;
        installing.addEventListener('statechange', function () {
          if (installing.state === 'installed') offerPwaUpdate(reg);
        });
      });
      reg.update().catch(function () {});
    }).catch(function () {});
  });
}

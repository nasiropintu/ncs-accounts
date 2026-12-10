const { app, BrowserWindow, Menu, dialog, shell, protocol, net, session, ipcMain, safeStorage } = require('electron');
const { autoUpdater } = require('electron-updater');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { Readable } = require('stream');
const { pathToFileURL } = require('url');

// The app files live in "www". Packaged: resources/www. Dev: ../www
const WWW = app.isPackaged ? path.join(process.resourcesPath, 'www') : path.join(__dirname, '..', 'www');

function isWithinPath(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative === '' || (!path.isAbsolute(relative) && relative !== '..' && !relative.startsWith('..' + path.sep));
}
function realPathIfExists(candidate) {
  try { return fs.realpathSync.native ? fs.realpathSync.native(candidate) : fs.realpathSync(candidate); }
  catch (e) { return null; }
}
function resolveAppFile(urlPath) {
  let decoded;
  try { decoded = decodeURIComponent(urlPath); } catch (e) { return null; }
  if (decoded.includes('\\') || decoded.includes('\0')) return null;
  const root = realPathIfExists(WWW);
  if (!root) return null;
  const candidate = path.resolve(root, '.' + decoded);
  if (!isWithinPath(root, candidate)) return null;
  const real = realPathIfExists(candidate);
  if (!real || !isWithinPath(root, real)) return null;
  try { if (!fs.statSync(real).isFile()) return null; } catch (e) { return null; }
  return real;
}

const VIDEO_EXT_RE = /\.(mp4|webm|mov|mkv|avi|m4v)$/i;
const videoGrantFile = path.join(app.getPath('userData'), 'video-path-grants.json');
const approvedVideoFiles = new Set();
const approvedVideoFolders = new Set();
function saveVideoGrants() {
  try {
    fs.mkdirSync(path.dirname(videoGrantFile), { recursive: true });
    fs.writeFileSync(videoGrantFile, JSON.stringify({ files: [...approvedVideoFiles], folders: [...approvedVideoFolders] }), { mode: 0o600 });
  } catch (e) {}
}
function loadVideoGrants() {
  try {
    const saved = JSON.parse(fs.readFileSync(videoGrantFile, 'utf8'));
    (saved.files || []).forEach((p) => { const real = realPathIfExists(p); if (real && VIDEO_EXT_RE.test(real) && fs.statSync(real).isFile()) approvedVideoFiles.add(real); });
    (saved.folders || []).forEach((p) => { const real = realPathIfExists(p); if (real && fs.statSync(real).isDirectory()) approvedVideoFolders.add(real); });
    saveVideoGrants();
  } catch (e) {}
}
function grantVideoFile(filePath) {
  const real = realPathIfExists(filePath);
  if (!real || !VIDEO_EXT_RE.test(real)) return null;
  try { if (!fs.statSync(real).isFile()) return null; } catch (e) { return null; }
  approvedVideoFiles.add(real);
  saveVideoGrants();
  return real;
}
function grantVideoFolder(folderPath) {
  const real = realPathIfExists(folderPath);
  if (!real) return null;
  try { if (!fs.statSync(real).isDirectory()) return null; } catch (e) { return null; }
  approvedVideoFolders.add(real);
  saveVideoGrants();
  return real;
}
function isApprovedVideo(filePath) {
  const real = realPathIfExists(filePath);
  if (!real || !VIDEO_EXT_RE.test(real)) return null;
  try { if (!fs.statSync(real).isFile()) return null; } catch (e) { return null; }
  if (approvedVideoFiles.has(real)) return real;
  for (const folder of approvedVideoFolders) if (isWithinPath(folder, real)) return real;
  return null;
}

// Serve the app from app://ncs/ (a secure origin: camera, clipboard and fetch behave like on https)
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }
]);

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

let win = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 420,
    minHeight: 600,
    backgroundColor: '#F7F7F5',
    title: 'NCS Accounts',
    icon: path.join(WWW, 'icon-512.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  win.loadURL('app://ncs/index.html');

  // Links to other sites (WhatsApp, Facebook...) open in the normal browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('app://ncs/')) {
      e.preventDefault();
      if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    }
  });
  win.on('closed', () => { win = null; });
}

function buildMenu() {
  const template = [
    { label: 'File', submenu: [{ role: 'quit', label: 'Exit' }] },
    { label: 'View', submenu: [
      { role: 'reload' }, { role: 'togglefullscreen' }, { type: 'separator' },
      { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'resetZoom' }
    ] },
    { label: 'Help', submenu: [
      { label: 'Check for updates', click: () => checkUpdates(true) },
      { label: 'Version ' + app.getVersion(), enabled: false }
    ] }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

let manualCheck = false;
function checkUpdates(manual) {
  if (!app.isPackaged) {
    if (manual) dialog.showMessageBox({ message: 'Updates only work in the installed app.' });
    return;
  }
  manualCheck = !!manual;
  autoUpdater.checkForUpdates().catch(() => {
    if (manual) dialog.showMessageBox({ type: 'warning', message: 'Could not check for updates. Check your internet connection.' });
  });
}

function setupUpdater() {
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true; // if you pick "Later", it installs when you close the app
  autoUpdater.on('update-available', (i) => {
    if (manualCheck) dialog.showMessageBox({ message: 'Version ' + i.version + ' found. Downloading now.' });
  });
  autoUpdater.on('update-not-available', () => {
    if (manualCheck) dialog.showMessageBox({ message: 'You have the latest version (' + app.getVersion() + ').' });
    manualCheck = false;
  });
  autoUpdater.on('update-downloaded', (i) => {
    dialog.showMessageBox(win || undefined, {
      type: 'info',
      buttons: ['Restart now', 'Later'],
      defaultId: 1,
      cancelId: 1,
      title: 'Update ready',
      message: 'Version ' + i.version + ' is ready to install.',
      detail: 'Pick "Later" if you are in the middle of work. It installs automatically when you close the app.'
    }).then((r) => { if (r.response === 0) autoUpdater.quitAndInstall(); });
  });
  autoUpdater.on('error', (e) => {
    console.log('Updater error:', e && e.message);
    if (manualCheck) dialog.showMessageBox({ type: 'warning', message: 'Update check failed: ' + (e && e.message ? e.message : e) });
    manualCheck = false;
  });
  setTimeout(() => checkUpdates(false), 10 * 1000);
  setInterval(() => checkUpdates(false), 4 * 60 * 60 * 1000);
}

app.whenReady().then(() => {
  const authStorePath = path.join(app.getPath('userData'), 'ncs-auth-store.bin');
  const checkAuthStoreSender = (evt) => {
    const senderUrl = evt.senderFrame && evt.senderFrame.url || '';
    if (!senderUrl.startsWith('app://ncs/')) throw new Error('Unauthorized auth store access');
    if (!safeStorage.isEncryptionAvailable()) throw new Error('OS secure storage is unavailable');
  };
  ipcMain.handle('ncs:auth-store-get', async (evt) => {
    checkAuthStoreSender(evt);
    try { return safeStorage.decryptString(await fs.promises.readFile(authStorePath)); }
    catch (e) { if (e && e.code === 'ENOENT') return null; throw e; }
  });
  ipcMain.handle('ncs:auth-store-set', async (evt, value) => {
    checkAuthStoreSender(evt);
    if (typeof value !== 'string' || value.length > 2000000) throw new Error('Invalid auth store data');
    const tmp = authStorePath + '.tmp';
    await fs.promises.writeFile(tmp, safeStorage.encryptString(value), { mode: 0o600 });
    await fs.promises.rename(tmp, authStorePath);
    return true;
  });
  ipcMain.handle('ncs:auth-store-clear', async (evt) => {
    checkAuthStoreSender(evt);
    try { await fs.promises.unlink(authStorePath); } catch (e) { if (!e || e.code !== 'ENOENT') throw e; }
    return true;
  });

  app.setAppUserModelId('com.ncs.accounts');
  loadVideoGrants();

  protocol.handle('app', (request) => {
    let u;
    try { u = new URL(request.url); } catch (e) { return new Response('Bad request', { status: 400 }); }
    let p = u.pathname;
    if (p === '/' || p === '') p = '/index.html';

    // Admin-selected local video background — serve any video file by absolute path with HTTP Range support
    if (p === '/localvideo') {
      const vp = u.searchParams.get('path');
      if (vp && VIDEO_EXT_RE.test(vp)) {
        try {
          const abs = isApprovedVideo(vp);
          if (abs) {
            const stat = fs.statSync(abs);
            const fileSize = stat.size;
            const ext = path.extname(abs).toLowerCase();
            const mimeTypes = {
              '.mp4': 'video/mp4',
              '.m4v': 'video/mp4',
              '.webm': 'video/webm',
              '.mov': 'video/quicktime',
              '.mkv': 'video/x-matroska',
              '.avi': 'video/x-msvideo'
            };
            const mimeType = mimeTypes[ext] || 'video/mp4';
            const rangeHeader = request.headers.get('range');
            if (rangeHeader) {
              const m = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
              if (m) {
                let start, end;
                if (m[1] === '' && m[2] !== '') {
                  const suffix = parseInt(m[2], 10);
                  start = Math.max(0, fileSize - suffix);
                  end = fileSize - 1;
                } else {
                  start = m[1] ? parseInt(m[1], 10) : 0;
                  end = m[2] ? Math.min(parseInt(m[2], 10), fileSize - 1) : fileSize - 1;
                }
                if (isNaN(start) || isNaN(end) || start < 0 || start >= fileSize || end < start) {
                  return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${fileSize}` } });
                }
                const nodeStream = fs.createReadStream(abs, { start, end });
                nodeStream.on('error', () => {});
                return new Response(Readable.toWeb(nodeStream), {
                  status: 206,
                  headers: {
                    'Content-Type': mimeType,
                    'Content-Length': String(end - start + 1),
                    'Content-Range': `bytes ${start}-${end}/${fileSize}`,
                    'Accept-Ranges': 'bytes'
                  }
                });
              }
            }
            const nodeStream = fs.createReadStream(abs);
            nodeStream.on('error', () => {});
            return new Response(Readable.toWeb(nodeStream), {
              status: 200,
              headers: {
                'Content-Type': mimeType,
                'Content-Length': String(fileSize),
                'Accept-Ranges': 'bytes'
              }
            });
          }
        } catch (e) {}
      }
      return new Response('Not found', { status: 404 });
    }

    const file = resolveAppFile(p);
    if (!file) return new Response('Forbidden', { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });

  // Camera (barcode scan) and clipboard only; everything else denied
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => {
    cb(['media', 'clipboard-read', 'clipboard-sanitized-write'].includes(permission));
  });

  function listVideosInDir(dirPath) {
    try {
      const dir = realPathIfExists(dirPath);
      if (!dir) return [];
      const st = fs.statSync(dir);
      if (!st.isDirectory()) return [];
      return fs.readdirSync(dirPath, { withFileTypes: true })
        .filter((d) => d.isFile() && VIDEO_EXT_RE.test(d.name))
        .map((d) => grantVideoFile(path.join(dir, d.name)))
        .filter(Boolean)
        .sort();
    } catch (e) {
      return [];
    }
  }

  ipcMain.handle('ncs:pick-video', async () => {
    const res = await dialog.showOpenDialog(win || undefined, {
      title: 'Select Background Video(s)',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Video Files', extensions: ['mp4', 'webm', 'mov', 'mkv', 'avi', 'm4v'] }]
    });
    if (res.canceled || !res.filePaths || !res.filePaths.length) return [];
    return res.filePaths.map(grantVideoFile).filter(Boolean);
  });

  ipcMain.handle('ncs:pick-video-folder', async () => {
    const res = await dialog.showOpenDialog(win || undefined, {
      title: 'Select Background Video Folder',
      properties: ['openDirectory']
    });
    if (res.canceled || !res.filePaths || !res.filePaths.length) return null;
    const folder = grantVideoFolder(res.filePaths[0]);
    if (!folder) return null;
    return { folder, files: listVideosInDir(folder) };
  });

  ipcMain.handle('ncs:list-video-folder', async (_evt, dirPath) => {
    const real = realPathIfExists(dirPath);
    if (!real || !approvedVideoFolders.has(real)) return [];
    return listVideosInDir(real);
  });

  const isWin11BackdropSupported = () => {
    if (process.platform !== 'win32') return false;
    const build = parseInt((os.release().split('.')[2] || '0'), 10);
    return build >= 22621 && typeof BrowserWindow.prototype.setBackgroundMaterial === 'function';
  };

  ipcMain.handle('ncs:get-backdrop-caps', async () => {
    return { supported: isWin11BackdropSupported(), platform: process.platform };
  });

  ipcMain.handle('ncs:set-backdrop-material', async (_evt, material) => {
    const allowed = ['none', 'acrylic', 'mica'];
    const mat = allowed.includes(material) ? material : 'none';
    if (!win || win.isDestroyed() || !isWin11BackdropSupported()) {
      return { ok: false, material: 'none', supported: false };
    }
    try {
      if (mat === 'acrylic' || mat === 'mica') {
        win.setBackgroundColor('#00000000');
        win.setBackgroundMaterial(mat);
      } else {
        win.setBackgroundMaterial('none');
        win.setBackgroundColor('#F7F7F5');
      }
      return { ok: true, material: mat, supported: true };
    } catch (e) {
      return { ok: false, material: 'none', supported: false };
    }
  });

  ipcMain.handle('ncs:google-oauth', async (_evt, opts) => {
    const supaUrl = String((opts && opts.supaUrl) || '').replace(/\/+$/, '');
    const codeChallenge = String((opts && opts.codeChallenge) || '');
    if (!/^https:\/\//.test(supaUrl) || !codeChallenge) {
      throw new Error('Invalid Supabase OAuth parameters');
    }
    return new Promise((resolve, reject) => {
      let settled = false;
      const server = http.createServer((req, res) => {
        try {
          const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
          if (reqUrl.pathname !== '/callback') {
            res.writeHead(404);
            res.end('Not found');
            return;
          }
          const code = reqUrl.searchParams.get('code');
          const err = reqUrl.searchParams.get('error_description') || reqUrl.searchParams.get('error');
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end('<!doctype html><html><body style="font-family:system-ui,sans-serif;text-align:center;padding:48px"><h2>' +
            (err ? 'Sign-in failed' : 'Sign-in complete') +
            '</h2><p>You can close this tab and return to NCS Accounts.</p><script>setTimeout(()=>window.close(),1200)</script></body></html>');
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            server.close();
            if (win && !win.isDestroyed()) { if (win.isMinimized()) win.restore(); win.focus(); }
            if (err) reject(new Error(err));
            else if (code) resolve({ code });
            else reject(new Error('No authorization code returned'));
          }
        } catch (e) {
          res.writeHead(400);
          res.end('Bad request');
        }
      });
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          try { server.close(); } catch (e) {}
          reject(new Error('Google Sign-In timed out'));
        }
      }, 120000);
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        const redirectTo = `http://127.0.0.1:${addr.port}/callback`;
        const authUrl = `${supaUrl}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirectTo)}&code_challenge=${encodeURIComponent(codeChallenge)}&code_challenge_method=S256`;
        shell.openExternal(authUrl).catch((e) => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            try { server.close(); } catch (x) {}
            reject(e);
          }
        });
      });
    });
  });

  buildMenu();
  createWindow();
  setupUpdater();

  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});

app.on('second-instance', () => {
  if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

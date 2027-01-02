const { app, BrowserWindow, Menu, Tray, dialog, shell, protocol, net, session, ipcMain } = require('electron');
const { autoUpdater } = require('electron-updater');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Readable } = require('stream');
const { pathToFileURL } = require('url');
const http = require('http');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { spawn } = require('child_process');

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
const AUDIO_EXT_RE = /\.(mp3|wav|ogg|oga|m4a|aac|flac|opus|wma|mkv|mka|ac3|eac3|dts|thd|truehd)$/i;
const MEDIA_EXT_RE = /\.(mp4|webm|mov|mkv|avi|m4v|mp3|wav|ogg|oga|m4a|aac|flac|opus|wma|mka|ac3|eac3|dts|thd|truehd)$/i;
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
    (saved.files || []).forEach((p) => { const real = realPathIfExists(p); if (real && MEDIA_EXT_RE.test(real) && fs.statSync(real).isFile()) approvedVideoFiles.add(real); });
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
function grantAudioFile(filePath) {
  const real = realPathIfExists(filePath);
  if (!real || !AUDIO_EXT_RE.test(real)) return null;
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
function isApprovedMedia(filePath) {
  const real = realPathIfExists(filePath);
  if (!real || !MEDIA_EXT_RE.test(real)) return null;
  try { if (!fs.statSync(real).isFile()) return null; } catch (e) { return null; }
  if (approvedVideoFiles.has(real)) return real;
  for (const folder of approvedVideoFolders) if (VIDEO_EXT_RE.test(real) && isWithinPath(folder, real)) return real;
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
let tray = null;
let isQuitting = false;
let startWithWindows = false;
let startHiddenInTray = true;
const START_IN_TRAY_ARG = '--start-in-tray';
const STARTUP_ARGS = [START_IN_TRAY_ARG];
let nativePlayerProcess = null;
const mediaPlayerWins = { video: null, audio: null };
let audioMonitor = null;
let externalAudioActive = false;
const mediaPlayerAudioActive = new Set();

function reportOtherAudio(){
  if(!win||win.isDestroyed())return;
  win.webContents.send('ncs:other-audio-active',!!(externalAudioActive||mediaPlayerAudioActive.size));
}
function startAudioSessionMonitor(){
  if(process.platform!=='win32'||audioMonitor)return;
  const helper=app.isPackaged?path.join(process.resourcesPath,'audio-session-monitor','NcsAudioMonitor.exe'):path.join(__dirname,'audio-session-monitor','publish','NcsAudioMonitor.exe');
  if(!fs.existsSync(helper))return;
  const ignorePid=win&&win.webContents&&!win.webContents.isDestroyed()?String(win.webContents.getOSProcessId()):'0';
  try{
    audioMonitor=spawn(helper,['--ignore-pid',ignorePid,'--ignore-process','NcsBgAudioRenderer'],{windowsHide:true,stdio:['ignore','pipe','ignore']});
    let pending='';audioMonitor.stdout.on('data',chunk=>{pending+=chunk.toString('utf8');let i;while((i=pending.indexOf('\n'))>=0){const line=pending.slice(0,i).trim();pending=pending.slice(i+1);const next=line==='1';if(next!==externalAudioActive){externalAudioActive=next;reportOtherAudio()}}});
    audioMonitor.on('error',()=>{audioMonitor=null;externalAudioActive=false;reportOtherAudio()});
    audioMonitor.on('close',()=>{audioMonitor=null;externalAudioActive=false;reportOtherAudio()});
  }catch(e){audioMonitor=null}
}

function createMediaPlayerWindow(mode){
  mode=mode==='audio'?'audio':'video';
  let playerWin=mediaPlayerWins[mode];
  if(playerWin&&!playerWin.isDestroyed()){playerWin.show();playerWin.focus();return playerWin}
  playerWin=new BrowserWindow({width:1280,height:800,minWidth:720,minHeight:480,frame:false,resizable:true,movable:true,thickFrame:true,show:false,backgroundColor:'#091017',...(process.platform==='win32'?{backgroundMaterial:'acrylic'}:{}),title:mode==='audio'?'NCS Audio Player':'NCS Video Player',icon:path.join(WWW,'icon.ico'),webPreferences:{preload:path.join(__dirname,'preload.js'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
  mediaPlayerWins[mode]=playerWin;
  playerWin.loadURL('app://ncs/player.html?mode='+mode);
  playerWin.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  playerWin.webContents.on('will-navigate',(e,url)=>{if(!url.startsWith('app://ncs/player.html'))e.preventDefault()});
  playerWin.webContents.on('before-input-event',(e,input)=>{if(input.type==='keyDown'&&input.key==='F11'){e.preventDefault();playerWin.setFullScreen(!playerWin.isFullScreen())}});
  playerWin.once('ready-to-show',()=>{if(!playerWin.isDestroyed())playerWin.show()});
  playerWin.on('enter-full-screen',()=>{if(!playerWin.isDestroyed())playerWin.webContents.send('ncs:media-fullscreen-change',true)});
  playerWin.on('leave-full-screen',()=>{if(!playerWin.isDestroyed())playerWin.webContents.send('ncs:media-fullscreen-change',false)});
  playerWin.on('closed',()=>{mediaPlayerWins[mode]=null;mediaPlayerAudioActive.delete(playerWin.id);reportOtherAudio()});
  return playerWin;
}

function trustedPlayer(event){
  const url=String(event.senderFrame&&event.senderFrame.url||'');
  const playerWin=BrowserWindow.fromWebContents(event.sender);
  return !!(playerWin&&!playerWin.isDestroyed()&&Object.values(mediaPlayerWins).includes(playerWin)&&url.startsWith('app://ncs/player.html'));
}
function desktopPreferencesPath(){return path.join(app.getPath('userData'),'desktop-preferences.json')}
function readDesktopPreferences(){
  try{const value=JSON.parse(fs.readFileSync(desktopPreferencesPath(),'utf8'));if(typeof value.startWithWindows==='boolean')return{startWithWindows:value.startWithWindows,startHiddenInTray:value.startHiddenInTray!==false}}catch(e){}
  return{startWithWindows:process.platform==='win32'&&app.isPackaged,startHiddenInTray:true};
}
function writeDesktopPreferences(){
  const target=desktopPreferencesPath(),temp=target+'.tmp';
  fs.mkdirSync(path.dirname(target),{recursive:true});
  fs.writeFileSync(temp,JSON.stringify({startWithWindows,startHiddenInTray},null,2));
  fs.renameSync(temp,target);
}
function applyWindowsStartup(enabled){
  if(process.platform!=='win32'||!app.isPackaged)return false;
  const args=enabled&&startHiddenInTray?STARTUP_ARGS:[];
  app.setLoginItemSettings({openAtLogin:!!enabled,enabled:true,args});
  return !!app.getLoginItemSettings({args}).openAtLogin===!!enabled;
}
function setDesktopLaunchSettings(settings){
  if(process.platform!=='win32'||!app.isPackaged||!tray)return{supported:false,enabled:false};
  const previous={startWithWindows,startHiddenInTray};
  if(settings&&typeof settings.startWithWindows==='boolean')startWithWindows=settings.startWithWindows;
  if(settings&&typeof settings.startHiddenInTray==='boolean')startHiddenInTray=settings.startHiddenInTray;
  try{
    writeDesktopPreferences();
    const applied=applyWindowsStartup(startWithWindows);
    if(!applied)throw new Error('Windows did not confirm the startup setting.');
    updateTrayMenu();
    return{supported:true,enabled:startWithWindows,startHiddenInTray};
  }catch(error){
    startWithWindows=previous.startWithWindows;startHiddenInTray=previous.startHiddenInTray;
    try{writeDesktopPreferences()}catch(e){}
    updateTrayMenu();
    return{supported:true,enabled:previous.startWithWindows,startHiddenInTray:previous.startHiddenInTray,error:error.message||String(error)};
  }
}
function showMainWindow(){
  if(!win||win.isDestroyed())createWindow();
  if(win){if(win.isMinimized())win.restore();win.show();win.focus()}
}
function updateTrayMenu(){
  if(!tray)return;
  tray.setContextMenu(Menu.buildFromTemplate([
    {label:'Open NCS Accounts',click:showMainWindow},
    {type:'separator'},
    {label:'Start with Windows',type:'checkbox',checked:startWithWindows,click:item=>{const result=setDesktopLaunchSettings({startWithWindows:item.checked});if(!result.supported||result.error)updateTrayMenu()}},
    {type:'separator'},
    {label:'Exit',click:()=>{isQuitting=true;app.quit()}}
  ]));
}
function createTray(){
  if(process.platform!=='win32'||tray)return;
  const icon=path.join(WWW,'icon.ico');
  if(!fs.existsSync(icon))return;
  tray=new Tray(icon);
  tray.setToolTip('NCS Accounts');
  updateTrayMenu();
  tray.on('click',showMainWindow);
  tray.on('double-click',showMainWindow);
}
app.on('before-quit',()=>{isQuitting=true;if(tray){tray.destroy();tray=null}if(audioMonitor&&!audioMonitor.killed)audioMonitor.kill()});

function createWindow(options={}) {
  const hidden=!!options.hidden;
  win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 420,
    minHeight: 600,
    backgroundColor: '#F7F7F5',
    title: 'NCS Accounts',
    icon: path.join(WWW, 'icon.ico'),
    show: !hidden,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  win.on('close',event=>{if(process.platform==='win32'&&tray&&!isQuitting){event.preventDefault();win.hide()}});
  win.once('ready-to-show',()=>{if(!hidden&&win&&!win.isDestroyed())win.show()});
  win.loadURL('app://ncs/index.html');
  win.webContents.once('did-finish-load',startAudioSessionMonitor);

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

function trustedMainWindow(event){
  const url=String(event.senderFrame&&event.senderFrame.url||'');
  return !!(win&&!win.isDestroyed()&&BrowserWindow.fromWebContents(event.sender)===win&&url.startsWith('app://ncs/index.html'));
}
ipcMain.handle('ncs:get-desktop-startup',event=>{
  if(!trustedMainWindow(event))return{supported:false,enabled:false};
  return{supported:process.platform==='win32'&&app.isPackaged&&!!tray,enabled:startWithWindows,startHiddenInTray};
});
ipcMain.handle('ncs:set-desktop-startup',(event,value)=>{
  if(!trustedMainWindow(event))return{supported:false,enabled:false};
  return setDesktopLaunchSettings(value);
});

ipcMain.handle('ncs:open-media-player',(event,mode)=>{
  const url=String(event.senderFrame&&event.senderFrame.url||'');
  if(!url.startsWith('app://ncs/index.html')||BrowserWindow.fromWebContents(event.sender)!==win)throw new Error('Media player request rejected.');
  createMediaPlayerWindow(mode);return true;
});
ipcMain.handle('ncs:open-ncs-player',(event)=>{
  const url=String(event.senderFrame&&event.senderFrame.url||'');
  if(!url.startsWith('app://ncs/index.html')||BrowserWindow.fromWebContents(event.sender)!==win)throw new Error('NCS Player request rejected.');
  if(process.platform!=='win32')throw new Error('NCS Player is available in the Windows app.');
  if(nativePlayerProcess&&nativePlayerProcess.exitCode===null)return true;
  const exe=process.env.NCS_PLAYER_EXE|| (app.isPackaged?path.join(path.dirname(process.execPath),'NCS Player','NCSPlayer.exe'):path.join(__dirname,'..','..','NCS Player','publish','NCSPlayer.exe'));
  if(!fs.existsSync(exe))throw new Error('NCS Player has not been built or installed.');
  nativePlayerProcess=spawn(exe,[],{cwd:path.dirname(exe),detached:true,stdio:'ignore',windowsHide:false});
  nativePlayerProcess.once('exit',()=>{nativePlayerProcess=null});
  nativePlayerProcess.unref();
  return true;
});
ipcMain.handle('ncs:close-media-player',(event)=>{if(!trustedPlayer(event))return false;BrowserWindow.fromWebContents(event.sender).close();return true});
ipcMain.handle('ncs:minimize-media-player',(event)=>{if(!trustedPlayer(event))return false;BrowserWindow.fromWebContents(event.sender).minimize();return true});
ipcMain.handle('ncs:maximize-media-player',(event)=>{if(!trustedPlayer(event))return false;const p=BrowserWindow.fromWebContents(event.sender);if(p.isMaximized())p.unmaximize();else p.maximize();return p.isMaximized()});
ipcMain.handle('ncs:toggle-media-fullscreen',(event)=>{if(!trustedPlayer(event))return false;const p=BrowserWindow.fromWebContents(event.sender);p.setFullScreen(!p.isFullScreen());return p.isFullScreen()});
ipcMain.handle('ncs:set-media-fullscreen',(event,value)=>{if(!trustedPlayer(event))return false;const p=BrowserWindow.fromWebContents(event.sender);p.setFullScreen(!!value);return p.isFullScreen()});
ipcMain.on('ncs:media-player-audio-active',(event,value)=>{if(!trustedPlayer(event))return;const p=BrowserWindow.fromWebContents(event.sender);if(value)mediaPlayerAudioActive.add(p.id);else mediaPlayerAudioActive.delete(p.id);reportOtherAudio()});
ipcMain.handle('ncs:grant-dropped-media',(event,paths)=>{
  if(!trustedPlayer(event)||!Array.isArray(paths))return [];
  return paths.slice(0,100).map(p=>{if(typeof p!=='string')return null;return VIDEO_EXT_RE.test(p)?grantVideoFile(p):AUDIO_EXT_RE.test(p)?grantAudioFile(p):null}).filter(Boolean);
});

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
  app.setAppUserModelId('com.ncs.accounts');
  loadVideoGrants();
  createTray();
  const desktopPreferences=readDesktopPreferences();
  startWithWindows=!!desktopPreferences.startWithWindows;
  startHiddenInTray=desktopPreferences.startHiddenInTray!==false;
  if(process.platform==='win32'&&app.isPackaged){
    try{writeDesktopPreferences();const applied=applyWindowsStartup(startWithWindows);if(!applied)console.warn('Windows startup registration was not confirmed.')}catch(error){console.warn('Could not apply Windows startup preference:',error&&error.message||error)}
  }

  protocol.handle('app', (request) => {
    let u;
    try { u = new URL(request.url); } catch (e) { return new Response('Bad request', { status: 400 }); }
    let p = u.pathname;
    if (p === '/' || p === '') p = '/index.html';

    // User-selected local video/audio media — serve approved files with HTTP Range support
    if (p === '/localvideo') {
      const vp = u.searchParams.get('path');
      if (vp && MEDIA_EXT_RE.test(vp)) {
        try {
          const abs = isApprovedMedia(vp);
          if (abs) {
            const stat = fs.statSync(abs);
            const fileSize = stat.size;
            const ext = path.extname(abs).toLowerCase();
            const mimeTypes = {
              '.mp4': 'video/mp4',
              '.m4v': 'video/mp4',
              '.webm': 'video/webm',
              '.mov': 'video/quicktime',
              '.mkv': u.searchParams.get('mode') === 'audio' ? 'audio/x-matroska' : 'video/x-matroska',
              '.avi': 'video/x-msvideo',
              '.mp3': 'audio/mpeg',
              '.wav': 'audio/wav',
              '.ogg': 'audio/ogg',
              '.oga': 'audio/ogg',
              '.m4a': 'audio/mp4',
              '.aac': 'audio/aac',
              '.flac': 'audio/flac',
              '.opus': 'audio/ogg',
              '.wma': 'audio/x-ms-wma',
              '.mka': 'audio/x-matroska',
              '.ac3': 'audio/ac3',
              '.eac3': 'audio/eac3',
              '.dts': 'audio/vnd.dts',
              '.thd': 'audio/vnd.dolby.thd',
              '.truehd': 'audio/vnd.dolby.thd'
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

  ipcMain.handle('ncs:pick-video', async (event) => {
    const res = await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender) || win || undefined, {
      title: 'Select Background Video(s)',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Video Files', extensions: ['mp4', 'webm', 'mov', 'mkv', 'avi', 'm4v'] }]
    });
    if (res.canceled || !res.filePaths || !res.filePaths.length) return [];
    return res.filePaths.map(grantVideoFile).filter(Boolean);
  });

  ipcMain.handle('ncs:pick-audio', async (event) => {
    const res = await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender) || win || undefined, {
      title: 'Select Audio File(s)',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Audio Files', extensions: ['mp3', 'wav', 'ogg', 'oga', 'm4a', 'aac', 'flac', 'opus', 'wma', 'mkv', 'mka', 'ac3', 'eac3', 'dts', 'thd', 'truehd'] }]
    });
    if (res.canceled || !res.filePaths || !res.filePaths.length) return [];
    return res.filePaths.map(grantAudioFile).filter(Boolean);
  });

  ipcMain.handle('ncs:save-challan-zip', async (event, nameHint, bytes) => {
    if (!win || event.sender !== win.webContents || !event.senderFrame || !String(event.senderFrame.url || '').startsWith('app://ncs/')) throw new Error('ZIP export unavailable.');
    if (!(bytes instanceof Uint8Array)) throw new Error('Invalid ZIP data.');
    const stem = String(nameHint || 'NCS_Invoices').replace(/\.zip$/i, '').replace(/[^a-z0-9_-]/gi, '').slice(0, 80) || 'NCS_Invoices';
    for (let i = 1; i < 1000; i++) {
      const filename = stem + (i === 1 ? '' : '_' + i) + '.zip';
      try {
        await fs.promises.writeFile(path.join(app.getPath('downloads'), filename), Buffer.from(bytes), { flag: 'wx' });
        return { ok: true, filename };
      } catch (err) { if (err.code !== 'EEXIST') throw err; }
    }
    throw new Error('Could not create a unique ZIP filename in Downloads.');
  });

  ipcMain.handle('ncs:save-invoice-pdf', async (event, nameHint) => {
    if (!event.senderFrame || !String(event.senderFrame.url || '').startsWith('app://')) throw new Error('PDF export request rejected.');
    const stem = String(nameHint || 'NCS_Challan').replace(/\.pdf$/i, '').replace(/[^a-z0-9_-]/gi, '').slice(0, 80) || 'NCS_Challan';
    const pdf = await event.sender.printToPDF({ pageSize: 'A4', printBackground: true, preferCSSPageSize: true, margins: { top: 0, right: 0, bottom: 0, left: 0 } });
    const downloads = app.getPath('downloads');
    for (let i = 1; i < 1000; i++) {
      const filename = stem + (i === 1 ? '' : '_' + i) + '.pdf';
      const target = path.join(downloads, filename);
      try {
        await fs.promises.writeFile(target, pdf, { flag: 'wx' });
        return { ok: true, filename };
      } catch (err) {
        if (err.code !== 'EEXIST') throw err;
      }
    }
    throw new Error('Could not create a unique PDF filename in Downloads.');
  });

  ipcMain.handle('ncs:list-system-fonts', async () => {
    try {
      const raw = execFileSync('reg.exe', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Fonts'], { encoding: 'utf8', windowsHide: true, timeout: 5000 });
      const names = raw.split(/\r?\n/).map(line => line.match(/^\s+(.+?)\s+REG_\w+\s+/)).filter(Boolean).map(match => match[1].replace(/\s*\([^)]*\)\s*$/, '').replace(/\s+(TrueType|OpenType|Bold|Italic|Regular)$/i, '').trim());
      return [...new Set(names)].filter(Boolean).sort((a, b) => a.localeCompare(b));
    } catch (e) { return []; }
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

  ipcMain.handle('ncs:google-sign-in', async (event, clientId) => {
    if (!event.senderFrame || !String(event.senderFrame.url || '').startsWith('app://')) throw new Error('Sign-in request rejected.');
    if (typeof clientId !== 'string' || !clientId.endsWith('.apps.googleusercontent.com')) throw new Error('Desktop OAuth client ID is not configured.');
    return new Promise((resolve, reject) => {
      const verifier = crypto.randomBytes(32).toString('base64url');
      const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
      const state = crypto.randomBytes(24).toString('base64url');
      let finished = false;
      let timer;
      const finish = (err, token) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        server.close();
        if (err) reject(err); else resolve(token);
      };
      const server = http.createServer(async (req, res) => {
        const callback = new URL(req.url, 'http://127.0.0.1');
        if (callback.pathname !== '/') { res.writeHead(404).end(); return; }
        if (callback.searchParams.get('state') !== state) { res.writeHead(400).end('Sign-in state did not match. You may close this tab.'); finish(new Error('Google sign-in state check failed.')); return; }
        const code = callback.searchParams.get('code');
        if (!code) { res.writeHead(400).end('Google sign-in was cancelled. You may close this tab.'); finish(new Error('Google sign-in was cancelled.')); return; }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end('<!doctype html><title>NCS Accounts</title><p>Google sign-in complete. Return to NCS Accounts.</p>');
        finish(null, { code: code, codeVerifier: verifier, redirectUri: redirectUri, clientId: clientId });
      });
      let redirectUri = '';
      server.on('error', (err) => finish(err));
      server.listen(0, '127.0.0.1', async () => {
        const address = server.address();
        redirectUri = 'http://127.0.0.1:' + address.port + '/';
        const auth = new URL('https://accounts.google.com/o/oauth2/v2/auth');
        auth.search = new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri, response_type: 'code', scope: 'openid email profile', state, code_challenge: challenge, code_challenge_method: 'S256', prompt: 'select_account' }).toString();
        timer = setTimeout(() => finish(new Error('Google sign-in timed out.')), 3 * 60 * 1000);
        try { await shell.openExternal(auth.toString()); }
        catch (err) { finish(new Error('Could not open the system browser for Google sign-in.')); }
      });
    });
  });

  ipcMain.handle('ncs:check-for-updates', async (event) => {
    if (!event.senderFrame || !String(event.senderFrame.url || '').startsWith('app://')) throw new Error('Update request rejected.');
    if (!app.isPackaged) return { status: 'unavailable' };
    manualCheck = true;
    try {
      const result = await autoUpdater.checkForUpdates();
      return result && result.isUpdateAvailable
        ? { status: 'downloading', version: result.updateInfo && result.updateInfo.version }
        : { status: 'up-to-date', version: app.getVersion() };
    } catch (error) {
      manualCheck = false;
      return { status: 'error', error: error && error.message ? error.message : String(error) };
    }
  });

  buildMenu();
  createWindow({hidden:process.platform==='win32'&&process.argv.includes(START_IN_TRAY_ARG)});
  setupUpdater();

  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});

app.on('second-instance', () => {
  showMainWindow();
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin'&&!tray) app.quit(); });

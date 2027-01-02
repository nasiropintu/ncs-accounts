const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('NCS_ELECTRON', {
  pickVideo: () => ipcRenderer.invoke('ncs:pick-video'),
  pickAudio: () => ipcRenderer.invoke('ncs:pick-audio'),
  openMediaPlayer: (mode) => ipcRenderer.invoke('ncs:open-media-player', mode),
  openNcsPlayer: () => ipcRenderer.invoke('ncs:open-ncs-player'),
  closeMediaPlayer: () => ipcRenderer.invoke('ncs:close-media-player'),
  minimizeMediaPlayer: () => ipcRenderer.invoke('ncs:minimize-media-player'),
  toggleMaximizeMediaPlayer: () => ipcRenderer.invoke('ncs:maximize-media-player'),
  toggleMediaFullscreen: () => ipcRenderer.invoke('ncs:toggle-media-fullscreen'),
  setMediaFullscreen: (value) => ipcRenderer.invoke('ncs:set-media-fullscreen', !!value),
  setMediaPlaybackActive: (value) => ipcRenderer.send('ncs:media-player-audio-active', !!value),
  grantDroppedMedia: (files) => ipcRenderer.invoke('ncs:grant-dropped-media', (files || []).map((file) => {
    try { return webUtils.getPathForFile(file) || ''; } catch (e) { return ''; }
  }).filter(Boolean)),
  onMediaFullscreenChange: (callback) => ipcRenderer.on('ncs:media-fullscreen-change', (_event, value) => callback(!!value)),
  onOtherAudio: (callback) => ipcRenderer.on('ncs:other-audio-active', (_event, value) => callback(!!value)),
  saveInvoicePdf: (filename) => ipcRenderer.invoke('ncs:save-invoice-pdf', filename),
  saveChallanZip: (filename, bytes) => ipcRenderer.invoke('ncs:save-challan-zip', filename, bytes),
  listSystemFonts: () => ipcRenderer.invoke('ncs:list-system-fonts'),
  pickVideoFolder: () => ipcRenderer.invoke('ncs:pick-video-folder'),
  listVideoFolder: (dirPath) => ipcRenderer.invoke('ncs:list-video-folder', dirPath),
  getBackdropCaps: () => ipcRenderer.invoke('ncs:get-backdrop-caps'),
  setBackdropMaterial: (material) => ipcRenderer.invoke('ncs:set-backdrop-material', material),
  checkForUpdates: () => ipcRenderer.invoke('ncs:check-for-updates'),
  getDesktopStartup: () => ipcRenderer.invoke('ncs:get-desktop-startup'),
  setDesktopStartup: (settings) => ipcRenderer.invoke('ncs:set-desktop-startup', settings),
  googleSignIn: (clientId) => ipcRenderer.invoke('ncs:google-sign-in', clientId),
  getFilePath: (file) => {
    try {
      return (file && webUtils && typeof webUtils.getPathForFile === 'function')
        ? (webUtils.getPathForFile(file) || '')
        : '';
    } catch (e) {
      return '';
    }
  }
});

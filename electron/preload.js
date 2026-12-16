const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('NCS_ELECTRON', {
  pickVideo: () => ipcRenderer.invoke('ncs:pick-video'),
  pickAudio: () => ipcRenderer.invoke('ncs:pick-audio'),
  saveInvoicePdf: (filename) => ipcRenderer.invoke('ncs:save-invoice-pdf', filename),
  listSystemFonts: () => ipcRenderer.invoke('ncs:list-system-fonts'),
  pickVideoFolder: () => ipcRenderer.invoke('ncs:pick-video-folder'),
  listVideoFolder: (dirPath) => ipcRenderer.invoke('ncs:list-video-folder', dirPath),
  getBackdropCaps: () => ipcRenderer.invoke('ncs:get-backdrop-caps'),
  setBackdropMaterial: (material) => ipcRenderer.invoke('ncs:set-backdrop-material', material),
  checkForUpdates: () => ipcRenderer.invoke('ncs:check-for-updates'),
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

// Windows installer settings. The GitHub repo is taken from the build environment (GitHub Actions sets it),
// so the installed app knows where to look for updates.
const repo = (process.env.GITHUB_REPOSITORY || '').split('/');
const publish = repo.length === 2 && repo[0] && repo[1]
  ? [{ provider: 'github', owner: repo[0], repo: repo[1] }]
  : [{ provider: 'github' }];

module.exports = {
  appId: 'com.ncs.accounts',
  productName: 'NCS Accounts',
  copyright: 'Nur Computer & Stationery',
  directories: { output: 'dist', buildResources: 'build' },
  files: [
    'electron/**/*',
    '!electron/audio-session-monitor/publish/**/*',
    '!electron/audio-session-monitor/bin/**/*',
    '!electron/audio-session-monitor/obj/**/*',
    '!electron/native-player/publish/**/*',
    '!electron/native-player/bin/**/*',
    '!electron/native-player/obj/**/*',
    'package.json',
    '!node_modules/@capacitor/**',
    '!node_modules/@capgo/**'
  ],
  extraResources: [
    { from: 'www', to: 'www' },
    { from: 'electron/audio-session-monitor/publish', to: 'audio-session-monitor' },
    { from: 'electron/native-player/publish', to: 'ncs-player', filter: ['NCSPlayer.exe'] }
  ],
  win: {
    target: [{ target: 'nsis', arch: ['x64'] }],
    icon: 'build/icon.ico',
    // Keep resource editing enabled so the NCS icon is embedded in the EXE;
    // skip only signing, since this project has no Windows signing certificate.
    signExecutable: false
  },
  nsis: {
    installerIcon: 'build/icon.ico',
    uninstallerIcon: 'build/icon.ico',
    installerHeaderIcon: 'build/icon.ico',
    oneClick: true,
    perMachine: false,
    allowToChangeInstallationDirectory: false,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    shortcutName: 'NCS Accounts',
    deleteAppDataOnUninstall: false,
    include: 'build/installer.nsh',
    artifactName: 'NCS-Accounts-Setup-${version}.${ext}'
  },
  publish
};

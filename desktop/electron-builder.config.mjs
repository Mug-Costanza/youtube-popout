export default {
  appId: 'io.github.mug-costanza.youtube-popout',
  productName: 'YouTube Pop-out',
  directories: { output: 'dist', buildResources: 'build' },
  files: ['package.json', 'src/**', 'assets/**'],
  extraResources: [
    { from: 'out/popout-helper.exe', to: 'popout-helper.exe' }, // a program and files for the browser can't be started from inside the archive
    { from: 'out/extension', to: 'extension', filter: ['*.js', '*.json', '*.png'] },
  ],
  asar: true,
  npmRebuild: false,
  publish: null,
  electronLanguages: ['en-US', 'en'],
  electronFuses: {
    runAsNode: false,
    enableNodeOptionsEnvironmentVariable: false,
    enableNodeCliInspectArguments: false,
    enableEmbeddedAsarIntegrityValidation: true,
    onlyLoadAppFromAsar: true,
    grantFileProtocolExtraPrivileges: false,
  },
  win: { icon: 'build/icon.ico', signAndEditExecutable: true, target: [{ target: 'nsis', arch: 'x64' }, { target: 'portable', arch: 'x64' }] },
  nsis: { oneClick: false, perMachine: false, allowElevation: false, allowToChangeInstallationDirectory: true, deleteAppDataOnUninstall: false, include: 'build/installer.nsh', artifactName: 'YouTube-Pop-out-windows-setup.${ext}' },
  // no version in the names: the README's download links name these files, and must stay right for every release
  portable: { artifactName: 'YouTube-Pop-out-windows-portable.${ext}' },
};

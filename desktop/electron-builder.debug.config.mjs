// The program behind "Run from source.bat": Electron with the debugging switches open, which the released files keep closed. scripts/build-debug.mjs uses this.
import normal from './electron-builder.config.mjs';

export default {
  ...normal,
  directories: { ...normal.directories, output: 'dist-debug' },
  extraResources: normal.extraResources.filter((r) => r.to === 'popout-helper.exe'), // the extension is made from the source at every start
  asar: false,
  electronFuses: {
    ...normal.electronFuses,
    runAsNode: true,
    enableNodeCliInspectArguments: true,
    enableEmbeddedAsarIntegrityValidation: false,
    onlyLoadAppFromAsar: false,
  },
  win: { ...normal.win, executableName: 'YouTube Pop-out debug', target: [{ target: 'dir', arch: 'x64' }] },
};

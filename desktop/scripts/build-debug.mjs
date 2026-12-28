// npm run build:debug: the folder "Debug program" for "Run from source.bat", into dist-debug/. It holds Electron and the helper, but none of the app's
// code: its resources/app only starts debug/start.mjs in the source folder. Runs on Linux, like build.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { Arch, build, Platform } from 'electron-builder';
import { buildHelper } from './helper.mjs';

const root = path.join(import.meta.dirname, '..');
process.chdir(root);
process.env.ELECTRON_BUILDER_CACHE ??= path.join(root, 'node_modules', '.cache', 'electron-builder');
process.env.CSC_IDENTITY_AUTO_DISCOVERY = 'false';
buildHelper();
fs.rmSync('dist-debug', { recursive: true, force: true });
await build({ targets: Platform.WINDOWS.createTarget(['dir'], Arch.x64), config: { extends: path.join(root, 'electron-builder.debug.config.mjs') }, publish: 'never' });
const to = path.join('dist-debug', 'Debug program');
fs.renameSync(path.join('dist-debug', 'win-unpacked'), to);
for (const f of fs.readdirSync('dist-debug')) if (f !== 'Debug program') fs.rmSync(path.join('dist-debug', f), { recursive: true });
const app = path.join(to, 'resources', 'app');
fs.rmSync(app, { recursive: true, force: true });
fs.mkdirSync(app);
const { name, productName, version } = JSON.parse(fs.readFileSync('package.json', 'utf8'));
fs.writeFileSync(path.join(app, 'package.json'), `${JSON.stringify({ name, productName, version, type: 'module', main: 'start.mjs' }, null, 2)}\n`);
fs.copyFileSync(path.join('debug', 'loader.mjs'), path.join(app, 'start.mjs'));
console.log(to);

// npm run build: the Windows setup file and the portable program, into dist/, with their checksums.
// Runs on Linux and needs clang and binutils. On first use electron-builder fetches Electron and its own tools (NSIS, 7-Zip) into node_modules/.cache;
// it checks them against the checksums that come with its version, which package-lock.json pins.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Arch, build, Platform } from 'electron-builder';
import { buildExtension } from './extension.mjs';
import { buildHelper, helper } from './helper.mjs';

const root = path.join(import.meta.dirname, '..');
process.chdir(root);
process.env.ELECTRON_BUILDER_CACHE ??= path.join(root, 'node_modules', '.cache', 'electron-builder');
process.env.CSC_IDENTITY_AUTO_DISCOVERY = 'false';
// Windows has no clang as a rule: there POPOUT_HELPER names a finished helper, with its whole path, to take instead of building one
if (process.env.POPOUT_HELPER) { fs.mkdirSync(path.dirname(helper), { recursive: true }); fs.copyFileSync(process.env.POPOUT_HELPER, helper); } else buildHelper();
buildExtension();
await build({ targets: Platform.WINDOWS.createTarget(['nsis', 'portable'], Arch.x64), config: { extends: path.join(root, 'electron-builder.config.mjs') }, publish: 'never' });
for (const extra of ['builder-debug.yml', 'builder-effective-config.yaml', 'latest.yml']) fs.rmSync(path.join('dist', extra), { force: true });
const files = fs.readdirSync('dist').filter((f) => f.endsWith('.exe')).sort();
fs.writeFileSync(path.join('dist', 'SHA256SUMS.txt'), files.map((f) => `${createHash('sha256').update(fs.readFileSync(path.join('dist', f))).digest('hex')}  ${f}\n`).join(''));
console.log(fs.readFileSync(path.join('dist', 'SHA256SUMS.txt'), 'utf8'));

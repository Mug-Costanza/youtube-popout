// The end-to-end test, on Linux only: the real app and a real browser with the real extension, on a hidden screen and without sound.
// host.mjs stands in for the Windows helper between them, so nothing here says how the Windows parts do. Needs Xephyr, metacity, python3, the network
// and Brave or Chrome (BROWSER=...), which gets an empty profile of its own.   node test/e2e/run.mjs   SHOTS=folder keeps pictures
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CHROMIUM, HOST } from '../../src/main/messages.js';

const here = import.meta.dirname;
const root = path.join(here, '..', '..');
const work = fs.mkdtempSync(path.join(process.env.WORK ?? path.join(os.homedir(), '.cache'), 'popout-e2e-'));
const browser = process.env.BROWSER ?? '/usr/bin/brave-browser';
const data = path.join(work, 'data');
const profile = path.join(work, '.config', /brave/.test(browser) ? 'BraveSoftware/Brave-Browser' : 'google-chrome'); // where they look for helpers
const wrapper = path.join(work, 'host.sh');
fs.writeFileSync(wrapper, `#!/bin/sh\nexec '${process.execPath}' '${path.join(here, 'host.mjs')}' '${data}' "$1" 2>'${work}/host.log'\n`, { mode: 0o755 });
fs.mkdirSync(path.join(profile, 'NativeMessagingHosts'), { recursive: true });
fs.writeFileSync(path.join(profile, 'NativeMessagingHosts', `${HOST}.json`), JSON.stringify({ name: HOST, description: 'test', path: wrapper, type: 'stdio', allowed_origins: [CHROMIUM] }));
const env = { ...process.env, HOME: work, WORK: work, PROFILE: profile, EXTENSION: process.env.EXTENSION ?? path.join(root, '..', 'extension'), BROWSER: browser };
const p = spawn('timeout', [process.env.SECONDS ?? '120', 'python3', path.join(here, 'hidden.py'), '1280', '900', path.join(root, 'node_modules', 'electron', 'dist', 'electron'), `--user-data-dir=${data}`, '--password-store=basic', '--mute-audio', path.join(here, 'app.mjs')], { env, stdio: ['ignore', 'inherit', process.env.VERBOSE ? 'inherit' : 'ignore'] });
for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, () => p.kill('SIGTERM'));
p.on('close', (code) => {
  setTimeout(() => { fs.rmSync(work, { recursive: true, force: true, maxRetries: 5 }); process.exit(code ?? 1); }, 1500);
});

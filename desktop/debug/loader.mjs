// The only file in "Debug program" that isn't Electron: starts the source. scripts/build-debug.mjs puts it there.
import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const start = path.join(process.env.POPOUT_SOURCE ?? '', 'debug', 'start.mjs');
if (process.env.POPOUT_SOURCE && fs.existsSync(start)) await import(pathToFileURL(start).href);
else { console.error('Start this with "Run from source.bat".'); app.exit(1); }

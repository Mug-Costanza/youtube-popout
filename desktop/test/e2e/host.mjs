// Linux only, for the tests: does what native/helper.c does between the browser and the app, over a Unix socket.
// node host.mjs FOLDER ORIGIN
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { pack, unpacker } from '../../src/main/messages.js';

const [folder, origin] = process.argv.slice(2);
let app = null;
let hello = null;
let state = null;
process.stdin.on('data', unpacker((b) => {
  const { type } = JSON.parse(b);
  if (type === 'hello') hello = Buffer.from(b);
  if (type === 'state' || type === 'none') state = Buffer.from(b);
  app?.write(pack(Buffer.from(b)));
}, () => process.exit(1)));
process.stdin.on('end', () => process.exit(0));
function knock() {
  let text;
  try { text = fs.readFileSync(path.join(folder, 'link'), 'utf8'); } catch { setTimeout(knock, 500); return; }
  const [address, secret] = text.split('\n');
  const s = net.connect(address, () => { app = s; for (const m of [`${secret}\n${origin}`, hello, state]) if (m) s.write(pack(m)); });
  s.on('data', unpacker((b) => process.stdout.write(pack(Buffer.from(b))), () => s.destroy()));
  s.on('error', () => {});
  s.on('close', () => { app = null; setTimeout(knock, 500); });
}
knock();

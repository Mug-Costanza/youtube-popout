// Makes the extension this app gives to the browsers, in out/extension: ../extension and the sound mixer for the page.
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..');
const from = path.join(root, '..', 'extension');
const to = path.join(root, 'out', 'extension');

export function buildExtension() {
  fs.rmSync(to, { recursive: true, force: true });
  fs.mkdirSync(to, { recursive: true });
  for (const f of fs.readdirSync(from)) if (/\.(js|png)$/.test(f)) fs.copyFileSync(path.join(from, f), path.join(to, f));
  // a script inside a page can't import anything, so the two files become one function
  const code = ['mixer.js', 'in-page.js'].map((f) => fs.readFileSync(path.join(root, 'src', 'audio', f), 'utf8').replace(/^import .*\n/gm, '').replace(/^export /gm, '')).join('\n');
  fs.writeFileSync(path.join(to, 'mixer.js'), `(() => {\n${code}})()\n`);
  const manifest = JSON.parse(fs.readFileSync(path.join(from, 'manifest.json'), 'utf8'));
  manifest.content_scripts.find((s) => s.world === 'MAIN').js.push('mixer.js');
  fs.writeFileSync(path.join(to, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  return to;
}
if (process.argv[1] === import.meta.filename) console.log(buildExtension());

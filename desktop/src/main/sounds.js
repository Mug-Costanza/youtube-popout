// The user's own background sounds: the audio files in the folder "Background sounds" in their music folder.
import fs from 'node:fs';
import path from 'node:path';

const KINDS = /\.(ogg|oga|opus|mp3|flac|wav|m4a)$/i;

export function ownSounds(folder) {
  let files;
  try { files = fs.readdirSync(folder); } catch { return []; }
  return files.filter((f) => KINDS.test(f) && !f.startsWith('.') && f.length <= 200)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })).slice(0, 500)
    .map((f) => ({ id: `my:${f}`, name: path.parse(f).name, group: 'My sounds', file: `/my/${encodeURIComponent(f)}`, own: true }));
}

/** The file behind an address /my/…, or null if it is not one of those. */
export function ownFile(folder, pathname) {
  if (!pathname.startsWith('/my/')) return null;
  let name;
  try { name = decodeURIComponent(pathname.slice(4)); } catch { return null; }
  const sound = ownSounds(folder).find((s) => s.id === `my:${name}`);
  return sound ? path.join(folder, sound.id.slice(3)) : null;
}

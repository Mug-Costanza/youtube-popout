// The video that was in here last, to go on with: { id, title, at }, `at` in seconds. In last.json in the app's data folder, and nowhere else.
import fs from 'node:fs';
import { writeWhole } from './files.js';
import { isVideoId } from './youtube.js';

export function load(file) {
  try {
    const { id, title, at } = JSON.parse(fs.readFileSync(file, 'utf8'));
    return isVideoId(id) && typeof title === 'string' && Number.isFinite(at) ? { id, title: title.slice(0, 300), at: Math.max(0, Math.floor(at)) } : null;
  } catch { return null; }
}
export const save = (file, last) => writeWhole(file, `${JSON.stringify(last)}\n`);

/** What to keep now that this is playing, or null if `last` still says it well enough: a new video at once, then every half minute. */
export function next(last, video) {
  if (!video?.id || !video.duration || video.ad || video.live) return null;
  const at = video.time > video.duration - 10 ? 0 : Math.floor(video.time); // it was seen to the end: from the start then
  if (last?.id === video.id && Math.abs(last.at - at) < 30 && (last.title || !video.title)) return null;
  return { id: video.id, title: video.title, at };
}
export const url = (last) => `https://www.youtube.com/watch?v=${last.id}${last.at ? `&t=${last.at}s` : ''}`;

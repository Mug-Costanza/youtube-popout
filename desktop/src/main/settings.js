// One plain JSON object. Anything unexpected in the file falls back to the default.
import fs from 'node:fs';
import { writeWhole } from './files.js';
import { DEFAULT_WIDTH, MIN_WIDTH } from './layout.js';
import { BROWSERS } from './messages.js';

export const ACTIONS = ['show', 'playpause', 'back', 'forward', 'previous', 'next', 'faster', 'slower', 'captions', 'pip', 'tab'];
export const AFTER = ['both', 'pip', 'plain', 'off']; // when four videos are suggested at the end of one: always, only with picture-in-picture, only without, never

const number = (low, high, usual) => (v) => (Number.isFinite(v) ? Math.max(low, Math.min(v, high)) : usual);
const flag = (usual) => (v) => (typeof v === 'boolean' ? v : usual);
const one = (list) => (v) => (list.includes(v) ? v : list[0]);
const place = (v) => (Number.isFinite(v) ? Math.round(v) : null);
const text = (max) => (v) => (typeof v === 'string' && v.length <= max ? v : null);
const shape = (fields) => (v) => Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, f(v?.[k])]));
const sound = shape({ id: text(220), volume: number(0, 10, 5) });
const slider = (most) => number(-most, most, 0);
const effect = number(0, 10, 0);
const width = (usual) => (v) => Math.round(number(MIN_WIDTH, 8000, usual)(v));

export const clean = shape({
  x: place,
  y: place,
  width: width(DEFAULT_WIDTH), // with the picture
  narrow: width(MIN_WIDTH), // without it
  onTop: flag(true),
  burnIn: flag(true),
  inside: flag(true), // the picture goes into the window
  after: one(AFTER),
  connected: flag(false), // a browser has been connected before
  browser: (v) => (typeof v === 'string' && Object.hasOwn(BROWSERS, v) ? v : null), // the one that was connected last
  shortcuts: shape(Object.fromEntries(ACTIONS.map((a) => [a, (v) => text(60)(v) ?? '']))),
  mixer: shape({ sub: slider(12), bass: slider(12), mids: slider(12), voices: slider(12), treble: slider(12), balance: slider(10), reverb: effect, lofi: effect }), // of the video's sound
  ambience: shape({ sounds: (v) => [0, 1].map((i) => sound(Array.isArray(v) ? v[i] : null)), always: flag(false) }),
});

export function load(file) {
  try { return clean(JSON.parse(fs.readFileSync(file, 'utf8'))); } catch { return clean({}); }
}

export const save = (file, settings) => writeWhole(file, `${JSON.stringify(settings, null, 1)}\n`);

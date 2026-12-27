// The app's program with one of these after its name tells the pop-out that is already open what to do, for shortcuts of other programs:
//   skip 10, skip -10, do playpause, do next, do captions ...
import { ACTIONS } from './settings.js';

export const NAMES = [...ACTIONS, 'mute'];

/** { action, value } from the end of a command line, or null if there is none. */
export function commandFrom(argv) {
  const [word, value] = argv.slice(-2);
  if (word === 'skip' && /^[+-]?\d{1,5}$/.test(value)) return { action: 'skip', value: Number(value) };
  const name = String(value).toLowerCase();
  return word === 'do' && NAMES.includes(name) ? { action: name } : null;
}

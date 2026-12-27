// Keys inside the window, as on YouTube.
const KEYS = { ' ': 'playpause', k: 'playpause', j: 'back', l: 'forward', arrowleft: 'back5', arrowright: 'forward5', arrowup: 'louder', arrowdown: 'quieter', m: 'mute', c: 'captions', '/': 'search' };

export function actionFor({ key, ctrl, alt, meta, shift }) {
  if (ctrl || alt || meta) return null;
  const k = String(key).toLowerCase();
  if (shift) return k === 'n' ? 'next' : k === 'p' ? 'previous' : k === '/' ? 'search' : k === '>' || k === '.' ? 'faster' : k === '<' || k === ',' ? 'slower' : null;
  return Object.hasOwn(KEYS, k) ? KEYS[k] : null;
}

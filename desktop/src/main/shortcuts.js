// Shortcuts that work in any program. settings.js has the usual ones; the user can change each or switch it off.
import { ACTIONS } from './settings.js';

const KEY = /^(?:[A-Z0-9]|F(?:[1-9]|1[0-9]|2[0-4])|Space|Left|Right|Up|Down|Home|End|PageUp|PageDown|Insert|Delete|[,./;'\[\]\\=-])$/;
const MODIFIERS = ['Ctrl', 'Alt', 'Shift', 'Super'];

/** Electron's name for a combination such as { mods: ['Ctrl', 'Alt'], key: 'N' }, or null if it is not one to take over everywhere. */
export function accelerator(text) {
  const parts = String(text).split('+');
  const key = parts.pop();
  if (!KEY.test(key) || new Set(parts).size !== parts.length || !parts.every((m) => MODIFIERS.includes(m))) return null;
  if (!parts.some((m) => m !== 'Shift')) return null; // plain keys belong to the program in use
  return [...MODIFIERS.filter((m) => parts.includes(m)), key].join('+');
}

/** Registers what is set and returns { action: 'why not' } ('modifier': one is missing) for the ones that could not be. */
export function apply(globalShortcut, shortcuts, run) {
  globalShortcut.unregisterAll();
  const problems = {};
  for (const action of ACTIONS) {
    if (!shortcuts[action]) continue;
    const keys = accelerator(shortcuts[action]);
    let ok = false;
    // the system refuses combinations that another program or the desktop already uses; those stay with them
    if (keys && !globalShortcut.isRegistered(keys)) { try { ok = globalShortcut.register(keys, () => run(action)); } catch { /* unknown key on this system */ } }
    if (!ok) problems[action] = keys ? 'Already in use' : 'modifier';
  }
  return problems;
}

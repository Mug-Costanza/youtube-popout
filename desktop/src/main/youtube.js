// Search and suggestions, read from YouTube's ordinary public pages. No account, no API key.
// This is the one file that depends on how those pages are built: if search or suggestions stop
// working, this is the place to look. `get(url)` must return { url, text } (see fetchPage in main.js).

const ID = /^[\w-]{11}$/;
export const isVideoId = (v) => typeof v === 'string' && ID.test(v);

/** The video id in a YouTube address, or null. */
export function videoIdFromUrl(text) {
  let u;
  try { u = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`); } catch { return null; }
  const host = u.hostname.toLowerCase().replace(/^(www|m|music)\./, '');
  let id = null;
  if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = u.pathname === '/watch' ? u.searchParams.get('v') : /^\/(?:embed|shorts|live|v)\/([^/]+)/.exec(u.pathname)?.[1];
  }
  return isVideoId(id) ? id : null;
}

/** An address of any kind, which is played or opened and not searched for. */
export const isLink = (text) => /^\s*(?:https?:|(?:[\w-]+\.)*(?:youtube\.com|youtu\.be)(?:\/|$))/i.test(text);

export const watchUrl = (id) => `https://www.youtube.com/watch?v=${id}`;
export const thumbnail = (id) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;

function* find(node, key) {
  if (Array.isArray(node)) for (const v of node) yield* find(v, key);
  else if (node && typeof node === 'object') {
    if (key in node) yield node[key];
    for (const v of Object.values(node)) yield* find(v, key);
  }
}
const first = (node, key) => find(node, key).next().value;
const textOf = (o) => o?.simpleText ?? o?.content ?? (o?.runs ?? []).map((r) => r.text ?? '').join('');

/** The JSON object that follows `name =` in the page. Counts brackets, so it doesn't depend on what comes after. */
export function pageData(html, name) {
  const at = new RegExp(`${name}\\s*=\\s*\\{`).exec(html);
  if (!at) return null;
  const start = at.index + at[0].length - 1;
  let depth = 0;
  let quoted = false;
  for (let i = start; i < html.length; i++) {
    const c = html[i];
    if (quoted) { if (c === '\\') i++; else if (c === '"') quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) { try { return JSON.parse(html.slice(start, i + 1)); } catch { return null; } }
  }
  return null;
}

export function parseSearch(html, count = 12) {
  const data = pageData(html, 'ytInitialData');
  if (!data) throw new Error('no results in the page');
  const found = new Map();
  for (const v of find(data, 'videoRenderer')) {
    if (!isVideoId(v?.videoId) || found.has(v.videoId)) continue;
    found.set(v.videoId, { id: v.videoId, title: textOf(v.title), length: textOf(v.lengthText) || 'live', channel: textOf(v.ownerText) });
    if (found.size === count) break;
  }
  return [...found.values()];
}

/** What YouTube's search box suggests, as plain text. The answer is a script: name(JSON). */
export function parseHints(text, words, count = 6) {
  const rows = JSON.parse(text.slice(text.indexOf('(') + 1, text.lastIndexOf(')')))?.[1];
  if (!Array.isArray(rows)) return [];
  const all = rows.map((r) => (typeof r?.[0] === 'string' ? r[0].replace(/\s+/g, ' ').trim().slice(0, 200) : ''));
  return [...new Set(all)].filter((w) => w && w !== words).slice(0, count);
}

export function parseSuggestions(html, after, count = 12) {
  const found = new Map();
  for (const v of lockups(first(pageData(html, 'ytInitialData'), 'secondaryResults'))) {
    if (v.id === after || found.has(v.id)) continue;
    found.set(v.id, v);
    if (found.size === count) break;
  }
  return [...found.values()];
}
function* lockups(node) {
  for (const v of find(node, 'lockupViewModel')) {
    const id = v?.contentId;
    if (v?.contentType !== 'LOCKUP_CONTENT_TYPE_VIDEO' || !isVideoId(id)) continue;
    const meta = first(v.metadata, 'lockupMetadataViewModel') ?? v.metadata;
    const row = first(meta, 'metadataRows')?.[0];
    yield {
      id,
      title: textOf(first(meta, 'title')),
      length: first(v, 'thumbnailBadgeViewModel')?.text ?? '',
      channel: textOf(first(row, 'text')),
    };
  }
}

/** YouTube answered with its cookie question instead of the page. The user has to answer it. */
export class ConsentNeeded extends Error {
  constructor(url) { super('consent needed'); this.url = url; }
}
const checked = (page) => {
  if (new URL(page.url).hostname.startsWith('consent.')) throw new ConsentNeeded(page.url);
  return page.text;
};

export async function search(get, words) {
  const q = new URLSearchParams({ search_query: words, sp: 'EgIQAQ==' }); // sp: videos only
  return parseSearch(checked(await get(`https://www.youtube.com/results?${q}`)));
}
export async function suggestions(get, id) {
  return parseSuggestions(checked(await get(watchUrl(id))), id);
}
const HINTS = 'https://suggestqueries-clients6.youtube.com';
export const HINTS_WARM = `${HINTS}/generate_204`; // an empty answer; asked for to have the connection open
/** `get` must send no cookies here: YouTube gets the typed words and nothing else. */
export async function hints(get, words) {
  const q = new URLSearchParams({ client: 'youtube', ds: 'yt', hl: 'en', ie: 'utf-8', oe: 'utf-8', q: words.slice(0, 200) });
  return parseHints((await get(`${HINTS}/complete/search?${q}`)).text, words);
}

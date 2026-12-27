// Drawn for this app, in the rounded style of common video players.
const RING = (flip) => `<g fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round"${flip ? ' transform="translate(24 0) scale(-1 1)"' : ''}><path d="M20 13.2A8 8 0 1 1 12 5.2"/><path d="M11.6 1.6 16.6 5.2 11.6 8.8Z" fill="#fff" stroke="none"/></g><text x="12" y="16.3" font-family="Roboto,Ubuntu,sans-serif" font-weight="bold" font-size="8.2" text-anchor="middle" fill="#fff">10</text>`;
const SPEAKER = (waves) => `<path d="M3.5 9.2v5.6h3.6l4.9 4.4V4.8L7.1 9.2Z" fill="#fff" stroke="#fff" stroke-linejoin="round"/><g fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round">${waves}</g>`;
const SKIP = '<path d="M3 6.9v10.2L11 12ZM12.6 6.9v10.2L20.6 12Z" fill="#fff" stroke="#fff" stroke-width="2" stroke-linejoin="round"/>';
const LINES = (inner) => `<g fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${inner}</g>`;
const ICONS = {
  play: '<path d="M7 4.2v15.6a.8.8 0 0 0 1.2.7l12.6-7.8a.8.8 0 0 0 0-1.4L8.2 3.5A.8.8 0 0 0 7 4.2Z" fill="#fff"/>',
  pause: '<rect x="5.5" y="4" width="4.6" height="16" rx=".9" fill="#fff"/><rect x="13.9" y="4" width="4.6" height="16" rx=".9" fill="#fff"/>',
  next: SKIP,
  previous: `<g transform="translate(24 0) scale(-1 1)">${SKIP}</g>`,
  forward: RING(false),
  back: RING(true),
  silent: SPEAKER('<path d="M15.8 9.4l5.2 5.2M21 9.4l-5.2 5.2"/>'),
  low: SPEAKER('<path d="M15.2 8.9a4.4 4.4 0 0 1 0 6.2"/>'),
  high: SPEAKER('<path d="M15.2 8.9a4.4 4.4 0 0 1 0 6.2M17.7 6a8.5 8.5 0 0 1 0 12"/>'),
  browser: LINES('<path d="M11 5H5.5A1.5 1.5 0 0 0 4 6.5v12A1.5 1.5 0 0 0 5.500 20h12a1.5 1.5 0 0 0 1.5-1.5V13"/><path d="M14.5 4H20v5.5M20 4l-8.5 8.5"/>'),
  search: LINES('<circle cx="10.5" cy="10.5" r="6"/><path d="M15.2 15.2 20 20"/>'),
  mixer: '<g stroke="#fff" stroke-width="1.9" stroke-linecap="round"><path d="M6 4v16M12 4v16M18 4v16"/></g><g fill="#fff"><circle cx="6" cy="14.5" r="2.7"/><circle cx="12" cy="8.5" r="2.7"/><circle cx="18" cy="13" r="2.7"/></g>',
  more: '<g fill="#fff"><circle cx="12" cy="5.500" r="1.900"/><circle cx="12" cy="12" r="1.900"/><circle cx="12" cy="18.500" r="1.900"/></g>',
  hush: LINES('<path d="M4 10v4M8 6.500v11M12 9v6"/><path d="M16 9.500l5 5M21 9.500l-5 5"/>'),
  pip: '<rect x="3" y="5" width="18" height="14" rx="1.8" fill="none" stroke="#fff" stroke-width="1.9"/><rect x="11.5" y="11" width="7" height="5.5" rx=".8" fill="#fff"/>',
  captions: LINES('<rect x="2.8" y="5" width="18.4" height="14" rx="2"/><path d="M10.300 10.600a2.100 2.100 0 1 0 0 2.800M17.300 10.600a2.100 2.100 0 1 0 0 2.800"/>'),
  close: LINES('<path d="M7 7l10 10M17 7 7 17"/>'),
};

/** Puts an icon into a button. The drawings above are the only markup that ever gets here. */
export function setIcon(button, name) {
  if (button.dataset.icon === name) return;
  button.dataset.icon = name;
  const svg = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`, 'image/svg+xml').documentElement;
  button.querySelector('svg')?.remove();
  button.prepend(svg);
}

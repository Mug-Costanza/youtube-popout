// The mixer panel: one element with its own styles, for any place at least 300 pixels wide.
//
//   settings = { mixer: {...as in mixer.js}, ambience: { sounds: [{ id, volume }, { id, volume }], always } }
//              always: the background sounds play without a video too
//   sounds   = what createAmbience().list() returns
//   onChange(settings, part)   part is 'mixer' or 'ambience', settings a fresh copy of both
//   mixing       false: only the background sounds, no sliders for the sound of the video
//   onFolder()   optional: a button that opens the folder for the user's own sounds
//
// The element also has update(settings), for changes made elsewhere, and setSounds(sounds). Neither calls onChange.

const MIXER = [
  ['sub', 'Sub', -12, 12],
  ['bass', 'Bass', -12, 12],
  ['mids', 'Mids', -12, 12],
  ['voices', 'Voices', -12, 12],
  ['treble', 'Treble', -12, 12],
  ['balance', 'Balance', -10, 10],
  ['reverb', 'Reverb', 0, 10],
  ['lofi', 'Lo-fi', 0, 10],
]
const PRESETS = [
  ['Normal', {}],
  ['Bass', { sub: 6, bass: 6, treble: 1 }],
  ['Voices', { sub: -7, bass: -5, mids: -1, voices: 5, treble: 1 }],
  ['Night', { sub: -10, bass: -7, mids: 1, voices: 3, treble: -3 }],
  ['Lo-fi', { sub: 2, bass: 3, reverb: 3, lofi: 6 }],
]
const START = 5 // volume of a background sound until it is moved

const CSS = `
:host { display: block; min-width: 280px; box-sizing: border-box; color-scheme: dark; }
* { box-sizing: border-box; }
.panel { padding: 12px 14px; background: #17181b; color: #e8e9ec; border: 1px solid #2b2d33; border-radius: 10px;
  font: 13px/1.3 system-ui, sans-serif; container-type: inline-size; }
.groups { display: grid; gap: 14px; }
h2 { margin: 0 0 4px; font-size: 12px; font-weight: 600; color: #9a9da6; }
section { min-width: 0; }
.row { display: grid; grid-template-columns: 58px minmax(0, 1fr) 58px; align-items: center; gap: 10px; min-height: 28px; }
output { text-align: right; font-variant-numeric: tabular-nums; color: #9a9da6; white-space: nowrap; }
.row.on output { color: #e8e9ec; }
input[type=range] { -webkit-appearance: none; appearance: none; width: 100%; height: 24px; margin: 0; background: none; cursor: pointer; border-radius: 6px; }
input::-webkit-slider-runnable-track { height: 4px; border-radius: 2px;
  background: linear-gradient(to right, #3a3d45 var(--from), #7aa7ff var(--from), #7aa7ff var(--to), #3a3d45 var(--to)); }
input::-webkit-slider-thumb { -webkit-appearance: none; width: 14px; height: 14px; margin-top: -5px; border-radius: 50%; background: #e8e9ec; }
select, button { height: 28px; border: 1px solid #3a3d45; border-radius: 6px; background: #22242a; color: inherit; font: inherit; }
select { width: 100%; min-width: 0; padding: 0 6px; }
button { padding: 0 12px; cursor: pointer; }
button:hover:not(:disabled), select:hover { background: #2b2e36; }
button:disabled { color: #74777f; cursor: default; }
:focus-visible { outline: 2px solid #7aa7ff; outline-offset: 1px; }
.pick { margin: 4px 0 2px; }
.pick + .row { margin-bottom: 10px; }
.row.none { opacity: 0.45; }
input:disabled { cursor: default; }
.always { display: flex; align-items: center; justify-content: space-between; min-height: 32px; cursor: pointer; }
input[type=checkbox] { appearance: none; -webkit-appearance: none; width: 34px; height: 20px; margin: 0; border-radius: 10px; background: #3a3d45; cursor: pointer; }
input[type=checkbox]::before { content: ''; display: block; width: 14px; height: 14px; margin: 3px; border-radius: 50%; background: #e8e9ec; transition: margin .15s; }
input[type=checkbox]:checked { background: #7aa7ff; }
input[type=checkbox]:checked::before { margin-left: 17px; }
.foot { display: flex; justify-content: flex-end; gap: 8px; margin-top: 10px; }
.presets { display: flex; gap: 5px; margin-bottom: 8px; }
.presets button { flex: 1; padding: 0 4px; font-size: 12px; }
.presets button[aria-pressed=true] { background: #3a3d45; border-color: #7aa7ff; }
@container (min-width: 560px) { .groups { grid-template-columns: 1fr 1fr; gap: 28px; } }
@media (forced-colors: active) { input { appearance: auto; -webkit-appearance: auto; } }
`

function make(tag, props = {}, ...children) {
  const el = Object.assign(document.createElement(tag), props)
  el.append(...children)
  return el
}

function words(key, x) {
  if (key === 'balance') return x ? `${x < 0 ? 'left' : 'right'} ${Math.abs(x)}` : 'middle'
  if (['sub', 'bass', 'mids', 'voices', 'treble'].includes(key)) return x ? `${x > 0 ? '+' : '−'}${Math.abs(x)} dB` : '0 dB'
  return x ? String(x) : 'off'
}

export function mixerPanel({ settings, sounds = [], onChange = () => {}, onFolder, mixing = true } = {}) {
  const mixer = { sub: 0, bass: 0, mids: 0, voices: 0, treble: 0, balance: 0, reverb: 0, lofi: 0, volume: 1 }
  const slots = [{ id: null, volume: START }, { id: null, volume: START }]
  const host = document.createElement('div')
  const root = host.attachShadow({ mode: 'open' })
  const sheet = new CSSStyleSheet()
  sheet.replaceSync(CSS)
  root.adoptedStyleSheets = [sheet]

  const rows = []
  const tell = (part) => {
    show()
    onChange({ mixer: { ...mixer }, ambience: { sounds: slots.map((x) => ({ ...x })), always: always.checked } }, part)
  }

  function slider(part, values, [key, label, min, max], rest = 0, spoken = label) {
    const input = make('input', { type: 'range', min, max, step: 1, title: 'Double-click or press Delete to reset' })
    input.setAttribute('aria-label', spoken)
    const output = make('output')
    const row = make('div', { className: 'row' }, make('span', { textContent: label }), input, output)
    const change = (x) => {
      if (x === values[key]) return
      values[key] = x
      tell(part)
    }
    const reset = () => {
      input.value = rest
      change(rest)
    }
    input.addEventListener('input', () => change(Number(input.value)))
    input.addEventListener('dblclick', reset)
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Delete' && e.key !== 'Backspace') return
      e.preventDefault()
      reset()
    })
    rows.push(() => {
      const x = values[key]
      if (Number(input.value) !== x) input.value = x
      const at = (v) => (v - min) / (max - min)
      // the thumb's middle travels 14 px less than the track is long
      // at the very ends the color goes all the way, or a short gray piece would stick out beside it
      const place = (v) => (at(v) <= 0 ? '0%' : at(v) >= 1 ? '100%' : `calc(${at(v) * 100}% + ${7 - at(v) * 14}px)`)
      input.style.setProperty('--from', place(Math.min(x, 0)))
      input.style.setProperty('--to', place(Math.max(x, 0)))
      output.value = words(key, x)
      input.setAttribute('aria-valuetext', output.value)
      row.classList.toggle('on', x !== 0)
      if (part === 'ambience') {
        input.disabled = !values.id
        row.classList.toggle('none', !values.id)
      }
    })
    return row
  }

  const picks = slots.map((slot, i) => {
    const pick = make('select')
    pick.setAttribute('aria-label', `Background sound ${i + 1}`)
    pick.addEventListener('change', () => {
      slot.id = pick.value || null
      if (slot.id && !slot.volume) slot.volume = START
      tell('ambience')
    })
    return pick
  })
  const reset = make('button', { type: 'button', textContent: mixing ? 'Reset all' : 'Reset' })
  reset.addEventListener('click', () => {
    const { volume } = mixer
    Object.assign(mixer, { sub: 0, bass: 0, mids: 0, voices: 0, treble: 0, balance: 0, reverb: 0, lofi: 0, volume }) // the player's own volume isn't on this panel
    for (const slot of slots) Object.assign(slot, { id: null, volume: START })
    tell('mixer')
    tell('ambience')
    root.querySelector('input').focus()
  })

  const presets = PRESETS.map(([name, given]) => {
    const button = make('button', { type: 'button', textContent: name })
    button.addEventListener('click', () => {
      for (const [k] of MIXER) mixer[k] = given[k] ?? 0
      tell('mixer')
    })
    rows.push(() => button.setAttribute('aria-pressed', String(MIXER.every(([k]) => mixer[k] === (given[k] ?? 0)))))
    return button
  })
  const folder = make('button', { type: 'button', textContent: 'My sounds…', title: 'Opens a folder. Audio files you put there appear in the list of background sounds' })
  folder.addEventListener('click', () => onFolder())

  function setSounds(list) {
    sounds = list ?? []
    const groups = new Map()
    for (const s of sounds) groups.set(s.group || 'Other', [...(groups.get(s.group || 'Other') ?? []), s])
    for (const pick of picks) {
      pick.replaceChildren(make('option', { value: '', textContent: 'None' }), ...[...groups].map(([label, all]) =>
        make('optgroup', { label }, ...all.map((s) => make('option', { value: s.id, textContent: s.name })))))
      pick.disabled = !sounds.length
    }
    show()
  }

  const always = make('input', { type: 'checkbox', title: 'The sounds go on with no video playing' })
  always.addEventListener('change', () => tell('ambience'))

  function show() {
    for (const row of rows) row()
    picks.forEach((pick, i) => {
      pick.value = slots[i].id ?? ''
      if (pick.selectedIndex < 0) pick.value = ''
      for (const o of pick.options) o.disabled = o.value !== '' && o.value === slots[1 - i].id // the other one plays it
    })
    reset.disabled = slots.every((x) => !x.id) && MIXER.every(([k]) => !mixer[k])
  }

  function update(given) {
    for (const k in mixer) if (given?.mixer?.[k] !== undefined) mixer[k] = given.mixer[k]
    given?.ambience?.sounds?.slice(0, slots.length).forEach((x, i) => {
      slots[i].id = x?.id ?? null
      slots[i].volume = Number.isFinite(x?.volume) ? Math.max(0, Math.min(10, x.volume)) : START
    })
    if (typeof given?.ambience?.always === 'boolean') always.checked = given.ambience.always
    show()
  }

  root.append(make('div', { className: 'panel' },
    make('div', { className: 'groups' },
      ...(mixing ? [make('section', {}, make('h2', { textContent: 'Sound' }), make('div', { className: 'presets' }, ...presets), ...MIXER.map((m) => slider('mixer', mixer, m)))] : []),
      make('section', {}, make('h2', { textContent: 'Background sounds' }),
        ...slots.flatMap((slot, i) => [make('div', { className: 'pick' }, picks[i]),
          slider('ambience', slot, ['volume', 'Volume', 0, 10], START, `Volume of background sound ${i + 1}`)]),
        make('label', { className: 'always' }, 'Play without a video', always))),
    make('div', { className: 'foot' }, ...(onFolder ? [folder] : []), reset)))
  setSounds(sounds)
  update(settings)
  return Object.assign(host, { update, setSounds })
}

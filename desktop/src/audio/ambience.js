// Background sounds beside the video: up to two at once, recordings or generated noise, each with its own volume.
// Recordings are played by media elements, which decode a little at a time; only the compressed file is kept, and
// only while it is chosen.
import { ramp, softClip, filterArray, random } from './mixer.js'

const LINGER = 6 // seconds it goes on after a pause, so that it doesn't stop between two videos
const FADE = 1.5
const OVERLAP = 4 // of a recording's end with its own start
const NOISE_SECONDS = 10
export const MOST = 2 // sounds at once
export const NOISES = [['white', 'White noise'], ['pink', 'Pink noise'], ['brown', 'Brown noise']]
  .map(([id, name]) => ({ id, name, group: 'Noise' }))

const MEAN = 0.054 // of the recordings and the noise
const loudness = (x) => 2.9 * (x / 10) ** 1.6

/** A stereo loop at the same mean level as the recordings whose end runs into its start. */
export function makeNoise(rate, color) {
  const n = Math.round(rate * NOISE_SECONDS)
  const buffer = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: rate })
  for (let c = 0; c < 2; c++) {
    const x = buffer.getChannelData(c)
    const rnd = random(100 + c)
    for (let i = 0; i < n; i++) x[i] = rnd() + rnd() + rnd() - 1.5
    if (color === 'pink') {
      // Paul Kellet's filter, one round ahead so that the loop closes
      const p = [[0.99886, 0.0555179], [0.99332, 0.0750759], [0.969, 0.153852], [0.8665, 0.3104856], [0.55, 0.5329522], [-0.7616, -0.016898]]
      const b = [0, 0, 0, 0, 0, 0]
      let last = x[n - 1] * 0.115926
      for (let round = 0; round < 2; round++) {
        for (let i = 0; i < n; i++) {
          const w = x[i]
          let sum = last + w * 0.5362
          for (let k = 0; k < 6; k++) sum += b[k] = p[k][0] * b[k] + w * p[k][1]
          last = w * 0.115926
          if (round) x[i] = sum
        }
      }
    } else if (color === 'brown') {
      let y = 0
      const keep = Math.exp((-2 * Math.PI * 30) / rate)
      for (let round = 0; round < 2; round++) {
        for (let i = 0; i < n; i++) {
          y = y * keep + x[i]
          if (round) x[i] = y
        }
      }
    }
    filterArray(x, 'high', 20, rate, 2)
    filterArray(x, 'low', 16000, rate, 2)
    let sum = 0
    for (const v of x) sum += v * v
    const scale = MEAN / Math.sqrt(sum / n)
    for (let i = 0; i < n; i++) x[i] *= scale
  }
  return buffer
}

/** A gain that brings the user's own file near the level of the others. Listens to its beginning only: hours of sound would not fit into memory. */
async function leveled(blob) {
  const PART = 3e6
  for (const part of blob.size > PART ? [blob.slice(0, PART), ...(blob.size < 3e7 ? [blob] : [])] : [blob]) {
    try {
      const heard = await new OfflineAudioContext(1, 1, 24000).decodeAudioData(await part.arrayBuffer())
      let sum = 0
      for (let c = 0; c < heard.numberOfChannels; c++) for (const v of heard.getChannelData(c)) sum += v * v
      const mean = Math.sqrt(sum / (heard.length * heard.numberOfChannels))
      return mean > 1e-5 ? Math.max(0.05, Math.min(4, MEAN / mean)) : 1
    } catch { /* some kinds can't be cut */ }
  }
  return 0.3
}

/** One recording, played by two elements in turn that overlap at the seam. */
function createLoop(ctx, url, direct, out, gain) {
  const level = new GainNode(ctx, { gain: 0 })
  const even = new GainNode(ctx, { gain })
  level.connect(even).connect(out)
  const decks = [0, 1].map(() => {
    const audio = new Audio()
    audio.preload = 'auto'
    audio.src = url
    const gain = new GainNode(ctx, { gain: 0 })
    new MediaElementAudioSourceNode(ctx, { mediaElement: audio }).connect(gain).connect(level)
    return { audio, gain }
  })
  let now = 0
  let turning = false
  let rewind = 0
  let running = false
  let gone = false
  const play = (deck) => deck.audio.play().catch(() => {})
  decks.forEach((deck, i) => {
    const { audio, gain } = deck
    audio.addEventListener('error', () => {
      // a content policy without "media-src blob:" refuses the copy in memory; then the file itself
      if (gone || audio.src !== url) return
      audio.src = direct
      if (running && (i === now || turning)) play(deck)
    })
    audio.addEventListener('playing', () => {
      if (gone || !turning || i === now) return
      const before = decks[now]
      const left = before.audio.ended ? 0 : before.audio.duration - before.audio.currentTime
      const time = Math.max(0.05, Math.min(OVERLAP, audio.duration / 3, left - 0.05))
      ramp(ctx, gain.gain, 1, time, true)
      ramp(ctx, before.gain.gain, 0, time, true)
      now = i
      turning = false
      rewind = setTimeout(() => {
        before.audio.pause()
        before.audio.currentTime = 0
      }, time * 1000 + 150)
    })
    const turn = () => {
      if (gone || !running || i !== now || turning) return
      turning = true
      clearTimeout(rewind) // late, if the page was busy for long: it would stop the one that starts now
      if (!decks[1 - i].audio.paused) {
        decks[1 - i].audio.pause()
        decks[1 - i].audio.currentTime = 0
      }
      play(decks[1 - i])
    }
    audio.addEventListener('timeupdate', () => {
      const { duration, currentTime } = audio
      if (duration - currentTime < Math.min(OVERLAP, duration / 3) + 0.5) turn()
    })
    audio.addEventListener('ended', () => {
      if (turning && i === now) play(decks[1 - i])
      turn()
    })
  })
  return {
    level,
    decks,
    start() {
      running = true
      if (decks[now].gain.gain.value === 0 && !turning) ramp(ctx, decks[now].gain.gain, 1, 0.02)
      play(decks[now])
      if (turning) play(decks[1 - now])
    },
    pause() {
      running = false
      for (const d of decks) d.audio.pause()
    },
    remove() {
      gone = true
      clearTimeout(rewind)
      for (const { audio } of decks) {
        audio.pause()
        audio.removeAttribute('src')
        audio.load()
      }
      level.disconnect()
      even.disconnect()
      URL.revokeObjectURL(url)
    },
  }
}

function createNoise(ctx, color, out) {
  const level = new GainNode(ctx, { gain: 0 })
  const source = new AudioBufferSourceNode(ctx, { buffer: makeNoise(ctx.sampleRate, color), loop: true })
  source.connect(level).connect(out)
  source.start()
  return { level, start() {}, pause() {}, remove() { source.stop(); level.disconnect() } }
}

export async function createAmbience(baseUrl) {
  const base = new URL(String(baseUrl).replace(/\/?$/, '/'), document.baseURI)
  let sounds = [...NOISES]
  try {
    sounds = [...(await (await fetch(new URL('ambience.json', base))).json()), ...NOISES]
  } catch (e) {
    console.warn('Background sounds: no list', e) // noise still works
  }
  let mine = [] // the user's own files
  let chosen = [] // [{ id, volume }]
  let touched = false // the first set() restores settings, later ones are the user's
  let isPlaying = false
  let until = 0 // audible at least until then
  let timer = 0
  let resting = 0
  let rested = false
  let destroyed = false
  let ctx = null
  let master = null
  const voices = new Map() // id -> what plays
  const loading = new Set()
  const leaving = new Set()

  const audible = () => !destroyed && chosen.some((c) => c.volume > 0) && (isPlaying || performance.now() < until)

  /** The file in memory, compressed: works the same whatever way the app serves its files. */
  async function load(sound) {
    const r = await fetch(new URL(sound.file, base))
    if (!r.ok && r.status !== 0) throw new Error(`${sound.file}: ${r.status}`)
    const blob = await r.blob()
    return { url: URL.createObjectURL(blob), gain: sound.own ? await leveled(blob) : 1 }
  }

  function leave(id) {
    const old = voices.get(id)
    voices.delete(id)
    leaving.add(old)
    ramp(ctx, old.level.gain, 0, FADE, true)
    setTimeout(() => {
      if (leaving.delete(old)) old.remove()
    }, FADE * 1000 + 200)
  }

  /** Bring what plays in line with what is chosen. Old sounds wait for the new ones to load, so no hole opens. */
  function sync() {
    if (!audible()) return
    const wanted = new Map(chosen.filter((c) => c.volume > 0).map((c) => [c.id, loudness(c.volume)]))
    for (const [id, gain] of wanted) {
      const voice = voices.get(id)
      if (voice) {
        voice.start()
        ramp(ctx, voice.level.gain, gain, 0.15)
        continue
      }
      if (loading.has(id)) continue
      const sound = sounds.find((s) => s.id === id)
      const begin = (made) => {
        voices.set(id, made)
        made.start()
        ramp(ctx, made.level.gain, gain, FADE, true)
      }
      if (!sound.file) {
        begin(createNoise(ctx, id, master))
        continue
      }
      loading.add(id)
      load(sound).then(({ url, gain: own }) => {
        loading.delete(id)
        if (destroyed || !audible() || !chosen.some((c) => c.id === id && c.volume > 0)) URL.revokeObjectURL(url)
        else begin(createLoop(ctx, url, new URL(sound.file, base).href, master, own))
        sync()
      }, (e) => {
        loading.delete(id)
        console.warn('Background sound', e)
        chosen = chosen.filter((c) => c.id !== id)
        sync()
      })
    }
    if (![...wanted.keys()].some((id) => loading.has(id))) for (const id of [...voices.keys()]) if (!wanted.has(id)) leave(id)
  }

  function update() {
    if (destroyed) return
    clearTimeout(timer)
    const left = until - performance.now()
    if (!isPlaying && left > 0) timer = setTimeout(update, left + 20)
    if (audible()) {
      if (!ctx) {
        ctx = new AudioContext({ latencyHint: 'playback' })
        master = new GainNode(ctx, { gain: 0 })
        const clip = softClip(ctx)
        master.connect(clip.input)
        clip.output.connect(ctx.destination)
      }
      clearTimeout(resting)
      resting = 0
      if (ctx.state !== 'running') ctx.resume().catch(() => {})
      if (rested) {
        // what was given up during the silence must not be heard again
        for (const [id, voice] of voices) if (!chosen.some((c) => c.id === id && c.volume > 0)) { voices.delete(id); voice.remove() }
        rested = false
      }
      sync()
      ramp(ctx, master.gain, 1, FADE / 2)
    } else if (ctx && !resting && !rested) {
      ramp(ctx, master.gain, 0, FADE)
      resting = setTimeout(() => {
        resting = 0
        rested = true
        for (const voice of voices.values()) voice.pause()
        ctx.suspend().catch(() => {})
      }, FADE * 1000 + 200)
    }
  }

  return {
    /** The user's own files, instead of the ones given before: [{ id, name, group, file, own: true }]. Returns whether that changed anything. */
    own(list) {
      if (JSON.stringify(list) === JSON.stringify(mine)) return false
      sounds = [...sounds.filter((s) => !s.own), ...list]
      mine = list
      return true
    },
    /** Recordings, the three noises, then the user's own: [{ id, name, group, ... }]. */
    list: () => sounds.map((s) => ({ ...s })),
    /** { sounds: [{ id, volume: 0..10 }, ...] }, two at most; id null for none. A change by the user is heard for six
     *  seconds even when nothing plays; the first call only restores settings and stays quiet. */
    set(given) {
      const old = JSON.stringify(chosen)
      const next = []
      for (const { id, volume } of (given?.sounds ?? []).slice(0, MOST)) {
        if (!sounds.some((s) => s.id === id) || next.some((c) => c.id === id)) continue
        next.push({ id, volume: Math.max(0, Math.min(10, Number(volume) || 0)) })
      }
      chosen = next
      if (touched && old !== JSON.stringify(chosen)) until = Math.max(until, performance.now() + LINGER * 1000)
      touched = true
      update()
    },
    /** `now`: stop without the linger. */
    playing(on, now = false) {
      on = Boolean(on)
      if (now && !on) until = 0
      else if (isPlaying && !on) until = Math.max(until, performance.now() + LINGER * 1000)
      isPlaying = on
      update()
    },
    destroy() {
      destroyed = true
      clearTimeout(timer)
      clearTimeout(resting)
      for (const v of [...voices.values(), ...leaving]) v.remove()
      voices.clear()
      leaving.clear()
      ctx?.close().catch(() => {})
    },
  }
}

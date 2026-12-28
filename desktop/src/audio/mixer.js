// Tone, balance, reverb, lo-fi and volume for a media element. Plain Web Audio, no imports, no worklets and no
// blob URLs, so this one file also runs inside a page with a strict content policy.
//
// While every setting is at rest the element isn't touched at all. Once a setting has needed the graph, the browser
// offers no way back out of it, so "at rest" then means one straight wire at gain 1.

export const NEUTRAL = Object.freeze({ sub: 0, bass: 0, mids: 0, voices: 0, treble: 0, balance: 0, reverb: 0, lofi: 0, volume: 1 })
export const RANGES = Object.freeze({
  sub: [-12, 12], bass: [-12, 12], mids: [-12, 12], voices: [-12, 12], treble: [-12, 12], balance: [-10, 10], reverb: [0, 10], lofi: [0, 10], volume: [0, 1],
})
const BANDS = {
  sub: ['lowshelf', 50, 0],
  bass: ['peaking', 110, 0.9],
  mids: ['peaking', 500, 0.8],
  voices: ['peaking', 2800, 0.8],
  treble: ['highshelf', 8000, 0],
}
const GLIDE = 0.06 // seconds a changed value takes to arrive
const SETTLE = 0.25
const LIMIT = { threshold: -3, knee: 0, ratio: 20, attack: 0.002, release: 0.2 }
const LOWS = { ...LIMIT, threshold: -6 } // the lows have their own limiter, so that boosting them holds back nothing else
const WAIT = { ...LIMIT, threshold: 0, ratio: 1 } // changes nothing, but takes as long as a limiter
const SPLIT = 150 // hertz, where the lows end

const db = (x) => 10 ** (x / 20)
const clamp = (x, [low, high]) => Math.max(low, Math.min(high, x))
const isFlat = (s) => Object.keys(NEUTRAL).every((k) => k === 'volume' || s[k] === 0)

/** Known keys only, as numbers within range; anything else keeps the value from `base`. */
export function cleanSettings(given, base = NEUTRAL) {
  const s = { ...base }
  for (const k in NEUTRAL) {
    const x = given?.[k]
    if (x !== null && x !== undefined && x !== '' && Number.isFinite(Number(x))) s[k] = clamp(Number(x), RANGES[k])
  }
  return s
}

// ---------------------------------------------------------------- shared helpers

const ramps = new WeakMap() // AudioParam -> [[time, value], ...], what we last asked of it

function put(ctx, param, value) {
  param.cancelScheduledValues(0)
  param.value = value
  ramps.set(param, [[ctx.currentTime, value]])
}

function valueAt(points, t) {
  if (t <= points[0][0]) return points[0][1]
  for (let i = 1; i < points.length; i++) {
    const [t0, a] = points[i - 1]
    const [t1, b] = points[i]
    if (t < t1) return a + ((b - a) * (t - t0)) / (t1 - t0)
  }
  return points.at(-1)[1]
}

/** Move a parameter to `to` without a step, also from the middle of an earlier move. `power` keeps the loudness
 *  of a crossfade between two unrelated sounds level. */
export function ramp(ctx, param, to, seconds = GLIDE, power = false, delay = 0) {
  const old = ramps.get(param) ?? [[0, param.value]]
  if (old.at(-1)[1] === to) return
  const at = ctx.currentTime + 0.005
  const from = valueAt(old, at)
  if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(at)
  else param.cancelScheduledValues(at) // Firefox
  param.setValueAtTime(from, at)
  const points = [[at, from]]
  const begin = at + delay
  if (delay) {
    points.push([begin, from])
    param.setValueAtTime(from, begin)
  }
  const steps = power ? 24 : 1
  for (let i = 1; i <= steps; i++) {
    const u = Math.sin((Math.PI / 2) * (i / steps)) ** 2
    const v = i === steps ? to : Math.sqrt(from * from + (to * to - from * from) * u)
    points.push([begin + (seconds * i) / steps, v])
    param.linearRampToValueAtTime(v, begin + (seconds * i) / steps)
  }
  ramps.set(param, points)
}

/** Repeatable random numbers, so that the room and the crackle are the same every time. */
export function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function curve(points, f) {
  const c = new Float32Array(points)
  const half = (points - 1) / 2
  for (let i = 0; i < points; i++) c[i] = f((i - half) / half)
  return c
}

/** Last safety: exact up to -1 dB, then bends over so that nothing passes -0.1 dB. */
export function softClip(ctx) {
  const input = new GainNode(ctx, { gain: 0.25 })
  const knee = 0.89
  const top = 0.989
  const shaper = new WaveShaperNode(ctx, {
    curve: curve(8193, (x) => {
      const a = Math.abs(x * 4)
      return Math.sign(x) * (a <= knee ? a : knee + (top - knee) * Math.tanh((a - knee) / (top - knee)))
    }),
  })
  input.connect(shaper)
  return { input, output: shaper }
}

/** Second-order Butterworth low or high pass over an array, in place. Two rounds make a loop's end fit its start. */
export function filterArray(x, type, hz, rate, rounds = 1) {
  const w = Math.tan((Math.PI * hz) / rate)
  const n = 1 / (1 + Math.SQRT2 * w + w * w)
  const b0 = type === 'low' ? w * w * n : n
  const b1 = type === 'low' ? 2 * b0 : -2 * b0
  const a1 = 2 * (w * w - 1) * n
  const a2 = (1 - Math.SQRT2 * w + w * w) * n
  let z1 = 0
  let z2 = 0
  for (let r = 1; r <= rounds; r++) {
    for (let i = 0; i < x.length; i++) {
      const v = x[i]
      const y = b0 * v + z1
      z1 = b1 * v - a1 * y + z2
      z2 = b0 * v - a2 * y
      if (r === rounds) x[i] = y
    }
  }
  return x
}

const buffers = new WeakMap() // context -> generated sounds
function once(ctx, name, make) {
  if (!buffers.has(ctx)) buffers.set(ctx, {})
  return (buffers.get(ctx)[name] ??= make())
}

/** A soft hall of about two seconds in which high tones die away sooner. Its energy is 1. */
function room(ctx) {
  const rate = ctx.sampleRate
  const n = Math.round(rate * 2.2)
  const rnd = random(7)
  const buffer = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: rate })
  for (let c = 0; c < 2; c++) {
    const out = buffer.getChannelData(c)
    for (const [low, high, length] of [[150, 700, 2.0], [700, 2500, 1.6], [2500, 7000, 0.9]]) {
      const x = new Float32Array(n)
      for (let i = 0; i < n; i++) x[i] = rnd() - 0.5
      filterArray(x, 'high', low, rate)
      filterArray(x, 'low', high, rate)
      let sum = 0
      for (let i = 0; i < n; i++) sum += x[i] * x[i]
      const scale = 1 / Math.sqrt(sum / n)
      const fall = Math.exp(-6.9 / (length * rate))
      for (let i = 0, e = scale; i < n; i++, e *= fall) out[i] += x[i] * e
    }
    let energy = 0
    for (let i = 0; i < n; i++) {
      out[i] *= Math.min(1, Math.max(0, i / rate - 0.012) / 0.02) * Math.min(1, (n - i) / (rate * 0.05))
      energy += out[i] * out[i]
    }
    const scale = 1 / Math.sqrt(energy)
    for (let i = 0; i < n; i++) out[i] *= scale
  }
  return buffer
}

/** Eleven seconds of small, uneven ticks, as from a worn record. Peaks at 1. */
function ticks(ctx) {
  const rate = ctx.sampleRate
  const n = rate * 11
  const rnd = random(11)
  const buffer = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: rate })
  const [l, r] = [buffer.getChannelData(0), buffer.getChannelData(1)]
  for (let k = 0; k < 11 * 9; k++) {
    const at = Math.floor(rnd() * n)
    const size = Math.min(1, 0.08 * (1 - rnd()) ** -0.8)
    const hz = 900 + 3200 * rnd()
    const fall = 700 + 2500 * rnd()
    const side = 0.35 + 0.3 * rnd()
    for (let i = 0; i < rate * 0.006; i++) {
      const t = i / rate
      const v = size * Math.sin(2 * Math.PI * hz * t) * Math.exp(-fall * t)
      l[(at + i) % n] += v * Math.sqrt(1 - side)
      r[(at + i) % n] += v * Math.sqrt(side)
    }
  }
  let peak = 0
  for (const c of [l, r]) for (const v of c) peak = Math.max(peak, Math.abs(v))
  for (const c of [l, r]) for (let i = 0; i < n; i++) c[i] /= peak
  return buffer
}

// ---------------------------------------------------------------- the graph

/** A direct wire beside an effect that exists only while it is used. */
function bypassable(ctx, build, settle = 0) {
  const input = new GainNode(ctx)
  const output = new GainNode(ctx)
  const dry = new GainNode(ctx)
  input.connect(dry).connect(output)
  put(ctx, dry.gain, 1)
  let live = null
  let timer = 0
  return {
    input,
    output,
    set(dryLevel, wetLevel, value, instant) {
      const delay = live || !(wetLevel > 0) ? 0 : settle
      const fade = (param, to) => (instant ? put(ctx, param, to) : ramp(ctx, param, to, GLIDE, false, delay))
      fade(dry.gain, dryLevel)
      if (wetLevel > 0) {
        clearTimeout(timer)
        timer = 0
        if (!live) {
          live = build(ctx)
          live.wet = new GainNode(ctx, { gain: 0 })
          put(ctx, live.wet.gain, 0)
          live.set(value, true)
          input.connect(live.input)
          live.output.connect(live.wet).connect(output)
        } else live.set(value, instant)
        fade(live.wet.gain, wetLevel)
      } else if (live) {
        fade(live.wet.gain, 0)
        // Built anew next time: a kept convolver would bring back the end of what it played before.
        timer ||= setTimeout(() => {
          timer = 0
          input.disconnect(live.input)
          live.wet.disconnect()
          live.stop?.()
          live = null
        }, 400)
      }
    },
    get live() { return live },
  }
}

function buildReverb(ctx) {
  const node = new ConvolverNode(ctx, { buffer: once(ctx, 'room', () => room(ctx)), disableNormalization: true })
  return { input: node, output: node, set() {} }
}

/** Only what is between two limits, a slight waver, a soft bend, a little crackle. */
function buildLofi(ctx) {
  const thin = new BiquadFilterNode(ctx, { type: 'highpass', Q: 20 * Math.log10(0.7) })
  const dull = new BiquadFilterNode(ctx, { type: 'lowpass', Q: 20 * Math.log10(0.8) })
  const drive = new GainNode(ctx)
  const bend = new WaveShaperNode(ctx, { curve: curve(4097, (x) => Math.tanh(4 * x)) })
  const undrive = new GainNode(ctx)
  const tape = new DelayNode(ctx, { maxDelayTime: 0.05, delayTime: 0.003 })
  const slow = new OscillatorNode(ctx, { frequency: 0.55 })
  const fast = new OscillatorNode(ctx, { frequency: 5.3 })
  const slowDepth = new GainNode(ctx)
  const fastDepth = new GainNode(ctx)
  const record = new AudioBufferSourceNode(ctx, { buffer: once(ctx, 'ticks', () => ticks(ctx)), loop: true })
  const recordLevel = new GainNode(ctx)
  const gate = new GainNode(ctx)
  const output = new GainNode(ctx)
  thin.connect(dull).connect(drive).connect(bend).connect(undrive).connect(tape).connect(output)
  slow.connect(slowDepth).connect(tape.delayTime)
  fast.connect(fastDepth).connect(tape.delayTime)
  record.connect(recordLevel).connect(gate).connect(output)
  for (const s of [slow, fast, record]) s.start()
  return {
    input: thin,
    output,
    set({ lofi, crackle }, instant) {
      const go = instant ? put : ramp
      const step = (Math.max(lofi, 0.5) - 1) / 9
      const k = 0.4 + 0.08 * lofi
      go(ctx, thin.frequency, 20 * 8 ** step)
      go(ctx, dull.frequency, Math.min(14000 * (2500 / 14000) ** step, ctx.sampleRate / 2.1))
      go(ctx, drive.gain, k / 4)
      go(ctx, undrive.gain, 1 / k)
      go(ctx, slowDepth.gain, 0.00009 * lofi) // pitch moves by up to 0.3 %, five cents
      go(ctx, fastDepth.gain, 0.0000015 * lofi)
      go(ctx, recordLevel.gain, 0.035 * (lofi / 10) ** 1.2)
      go(ctx, gate.gain, crackle)
    },
    stop() {
      for (const s of [slow, fast, record]) s.stop()
    },
  }
}

/** The browser's compressor adds a fixed gain of its own; take that off again so that quiet sound passes as it is. */
function limit(ctx, options) {
  const input = new DynamicsCompressorNode(ctx, options)
  const makeup = -0.6 * (options.threshold - options.threshold / options.ratio)
  return { input, output: input.connect(new GainNode(ctx, { gain: db(-makeup) })) }
}

/** One side of a Linkwitz-Riley crossover: both sides together are as loud as before at every pitch. */
function side(ctx, from, type) {
  const make = () => new BiquadFilterNode(ctx, { type, frequency: SPLIT, Q: 20 * Math.log10(Math.SQRT1_2) }) // this Q is in decibels
  return from.connect(make()).connect(make())
}

function buildMixer(ctx) {
  const input = new GainNode(ctx, { channelCount: 2, channelCountMode: 'explicit' })
  const bands = {}
  let at = input
  for (const [name, [type, frequency, Q]] of Object.entries(BANDS)) {
    bands[name] = new BiquadFilterNode(ctx, { type, frequency: Math.min(frequency, ctx.sampleRate / 2.1), Q })
    at = at.connect(bands[name])
  }
  const lofi = bypassable(ctx, buildLofi)
  const reverb = bypassable(ctx, buildReverb)
  at.connect(lofi.input)
  lofi.output.connect(reverb.input)

  const split = new ChannelSplitterNode(ctx, { numberOfOutputs: 2 })
  const left = new GainNode(ctx)
  const right = new GainNode(ctx)
  const merge = new ChannelMergerNode(ctx, { numberOfInputs: 2 })
  const stereo = new GainNode(ctx, { channelCount: 2, channelCountMode: 'explicit' }) // an idle effect may hand on one channel
  reverb.output.connect(stereo).connect(split)
  split.connect(left, 0).connect(merge, 0, 0)
  split.connect(right, 1).connect(merge, 0, 1)

  // Nothing is turned down for a boost; the limiters catch what would distort.
  const lows = limit(ctx, LOWS)
  const rest = limit(ctx, WAIT)
  const all = limit(ctx, LIMIT)
  const clip = softClip(ctx)
  side(ctx, merge, 'lowpass').connect(lows.input)
  side(ctx, merge, 'highpass').connect(rest.input)
  lows.output.connect(all.input)
  rest.output.connect(all.input)
  all.output.connect(clip.input)

  return {
    input,
    output: clip.output,
    limiter: all.input,
    set(s, instant) {
      const go = instant ? put : ramp
      for (const name in bands) go(ctx, bands[name].gain, s[name])
      lofi.set(s.lofi ? 0 : 1, s.lofi ? 1 : 0, s, instant)
      reverb.set(1 - 0.045 * s.reverb, 0.05 * s.reverb, s, instant)
      go(ctx, left.gain, Math.min(1, 1 - s.balance / 10))
      go(ctx, right.gain, Math.min(1, 1 + s.balance / 10))
    },
    stop() {
      lofi.live?.stop()
    },
  }
}

/** The whole mixer for any context, offline ones too: connect something to `input` and `output` to something. */
export function createGraph(ctx) {
  // The browser's compressor starts out closed and takes a moment to open; the direct sound stays until then.
  const mixer = bypassable(ctx, buildMixer, SETTLE)
  const volume = new GainNode(ctx)
  put(ctx, volume.gain, 1)
  mixer.output.connect(volume)
  let first = true
  let settings = { ...NEUTRAL }
  let crackle = 1
  const apply = () => {
    const flat = isFlat(settings)
    if (!flat || mixer.live) mixer.set(flat ? 1 : 0, flat ? 0 : 1, { ...settings, crackle }, first)
    ;(first ? put : ramp)(ctx, volume.gain, settings.volume)
    first = false
  }
  return {
    input: mixer.input,
    output: volume,
    set(given) {
      settings = cleanSettings(given, settings)
      apply()
    },
    /** 0 to 1: the crackle must not go on when the video is paused or turned down. */
    crackle(level) {
      if (level === crackle) return
      crackle = level
      if (settings.lofi) apply()
    },
    get reduction() { return mixer.live ? mixer.live.limiter.reduction : 0 },
  }
}

// ---------------------------------------------------------------- media elements

const KEY = Symbol.for('popout-player.mixer')
const IDLE = 5 // seconds of pause after which the audio engine may rest
let engine = null // one AudioContext for all elements of the page
const tapped = new Set()

function getEngine() {
  if (engine) return engine
  engine = new AudioContext({ latencyHint: 'balanced' })
  const wake = () => {
    // An element whose sound goes through a stopped engine stands still, so never leave it stopped.
    if (engine.state !== 'running' && [...tapped].some((t) => t.wanted())) engine.resume().catch(() => {})
  }
  engine.addEventListener('statechange', () => {
    engine.asked = false
    wake()
  })
  const gesture = () => {
    if (engine.state !== 'running' && engine.asked) engine.resume().catch(() => {})
    else wake()
  }
  for (const type of ['pointerdown', 'pointerup', 'keydown']) addEventListener(type, gesture, { capture: true, passive: true })
  engine.wake = wake
  let rest = 0
  engine.mayRest = () => {
    clearTimeout(rest)
    rest = setTimeout(() => {
      if (engine.state === 'running' && ![...tapped].some((t) => t.wanted())) engine.suspend().catch(() => {})
    }, IDLE * 1000)
  }
  return engine
}

/** May we hear this element's sound? From another site without permission, the browser hands us silence. */
function access(video) {
  const src = video.currentSrc
  if (!src || video.srcObject || /^(blob|data):/.test(src) || video.crossOrigin !== null) return 'yes'
  if (video.videoWidth && video.readyState >= 2) {
    try {
      const c = document.createElement('canvas')
      c.width = c.height = 1
      const g = c.getContext('2d')
      g.drawImage(video, 0, 0, 1, 1)
      if (g.getImageData(0, 0, 1, 1).data[3]) return 'yes' // see-through: no picture to draw yet, which says nothing
    } catch {
      return 'no'
    }
  }
  try {
    if (new URL(src).origin !== location.origin || location.origin === 'null') return 'no'
  } catch {
    return 'no'
  }
  return 'unsure' // our own address may still have led elsewhere
}

/** Plays the element's address beside it, for when its own sound can't be had any more. */
function createStandIn(video, volume) {
  const audio = new Audio()
  audio.preload = 'auto'
  audio.src = video.currentSrc
  const follow = () => {
    audio.muted = video.muted
    audio.volume = clamp(video.volume * volume(), [0, 1])
    audio.playbackRate = video.playbackRate
    const on = !video.paused && !video.ended && !video.seeking && video.readyState >= 3
    if (Math.abs(audio.currentTime - video.currentTime) > (on ? 0.15 : 0.02) && !audio.seeking) audio.currentTime = video.currentTime
    if (on && audio.paused) audio.play().catch(() => {})
    else if (!on && !audio.paused) audio.pause()
  }
  const events = ['play', 'playing', 'pause', 'waiting', 'seeking', 'seeked', 'ratechange', 'volumechange', 'timeupdate', 'ended']
  for (const e of events) video.addEventListener(e, follow)
  follow()
  return {
    audio,
    follow,
    stop() {
      for (const e of events) video.removeEventListener(e, follow)
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
    },
  }
}

function level(analyser) {
  if (!analyser) return { peak: 0, rms: 0 }
  const x = new Float32Array(analyser.fftSize)
  analyser.getFloatTimeDomainData(x)
  let peak = 0
  let sum = 0
  for (const v of x) {
    peak = Math.max(peak, Math.abs(v))
    sum += v * v
  }
  return { peak, rms: Math.sqrt(sum / x.length) }
}

function createController(video) {
  let settings = { ...NEUTRAL }
  let detached = false
  let source = null // from the first time a setting is used, for good
  let graph = null
  let refused = false // somebody else already took this element's sound
  let ears = null
  let standIn = null
  let silentSince = null

  const wanted = () => !isFlat(settings) || settings.volume !== 1
  const playing = () => !video.paused && !video.ended

  function listen() {
    if (ears || !source) return
    ears = { in: new AnalyserNode(engine, { fftSize: 2048 }), out: new AnalyserNode(engine, { fftSize: 2048 }) }
    source.connect(ears.in)
    graph.output.connect(ears.out)
  }

  function checkSource() {
    const mine = source ? access(video) : 'yes'
    if (mine === 'no' && !standIn && video.currentSrc) standIn = createStandIn(video, () => settings.volume)
    if (mine !== 'no') {
      standIn?.stop()
      standIn = null
    }
    silentSince = null
  }

  /** For the rare address we can't judge beforehand: exact silence for three played seconds means it is withheld. */
  function checkSilence() {
    if (!source || standIn || !playing() || video.muted || !video.volume || access(video) !== 'unsure') return
    listen()
    if (level(ears.in).peak > 0) silentSince = null
    else if (silentSince === null || video.currentTime < silentSince) silentSince = video.currentTime
    else if (video.currentTime - silentSince > 3) standIn = createStandIn(video, () => settings.volume)
  }

  function tap() {
    if (source || refused || detached || !wanted() || video.readyState < 2 || access(video) === 'no') return
    const ctx = getEngine()
    if (ctx.state !== 'running') {
      // Until the engine really runs (it may need a click first), the element keeps its own sound.
      if (!ctx.asked) ctx.resume().catch(() => {})
      ctx.asked = true
      return
    }
    try {
      source = new MediaElementAudioSourceNode(ctx, { mediaElement: video })
    } catch {
      refused = true
      return
    }
    graph = createGraph(ctx)
    graph.crackle(gate())
    graph.set(NEUTRAL)
    graph.set(settings)
    source.connect(graph.input)
    graph.output.connect(ctx.destination)
    tapped.add(self)
    if (!playing()) ctx.mayRest()
  }

  const gate = () => (playing() && video.readyState >= 3 && !video.muted ? video.volume : 0)
  const self = { wanted: playing }

  const on = {
    play: () => {
      if (source) engine.wake()
      update()
    },
    playing: () => update(),
    pause: () => {
      update()
      if (source) engine.mayRest()
    },
    ended: () => on.pause(),
    waiting: () => update(),
    volumechange: () => update(),
    emptied: () => {
      standIn?.stop()
      standIn = null
      on.pause()
    },
    loadeddata: () => {
      checkSource()
      update()
    },
    timeupdate: () => {
      if (!source) tap()
      else checkSilence()
    },
  }
  function update() {
    if (!source) tap()
    graph?.crackle(gate())
  }
  for (const e in on) video.addEventListener(e, on[e])
  const retry = () => update()

  return {
    set(given) {
      if (detached) return
      settings = cleanSettings(given, settings)
      if (source) graph.set(settings)
      else if (wanted() && !refused) {
        getEngine().addEventListener('statechange', retry)
        tap()
      }
      standIn?.follow()
    },
    get: () => ({ ...settings }),
    /** Peak and mean level (0 to 1) before and after, the limiter's work in dB, and what is happening:
     *  'untouched', 'waiting' (for the engine or the media), 'mixing', 'stand-in' or 'unavailable'. */
    meter() {
      listen()
      const state = standIn ? 'stand-in' : source ? 'mixing' : !wanted() ? 'untouched'
        : refused || (video.readyState >= 2 && access(video) === 'no') ? 'unavailable' : 'waiting'
      return { state, input: level(ears?.in), output: level(ears?.out), reduction: graph?.reduction ?? 0 }
    },
    /** Back to the untouched sound. The element can be attached again later. */
    detach() {
      settings = { ...NEUTRAL }
      graph?.set(settings)
      standIn?.follow()
      detached = true
      engine?.removeEventListener('statechange', retry)
      if (ears) {
        source.disconnect(ears.in)
        graph.output.disconnect(ears.out)
        ears = null
      }
    },
    attach() { detached = false },
  }
}

/** The mixer of a media element. Calling it again for the same element gives the same mixer. */
export function attachMixer(video) {
  if (!video[KEY]) Object.defineProperty(video, KEY, { value: createController(video) })
  const { attach, ...mixer } = video[KEY]
  attach()
  return mixer
}

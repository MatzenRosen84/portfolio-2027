// All sound of the site: two music files, one for the site and one for the
// game, which fade into each other (setMode), plus synthesised effects on
// top (Web Audio, no further files). Every tone played here comes from the
// minor pentatonic scale of the track that is playing, so it cannot clash.
//
// Nothing sounds before start() is called, and browsers only allow that
// from a click, tap or key press (see sound.js).
import { Ambient } from './ambient'

const MUSIC = `${import.meta.env.BASE_URL}content/sound/music/`
// file and key note of each track. The site track is in G minor, the game
// track in C minor. A new track in another key needs its key note here.
const TRACKS = {
  site: { file: 'ambient.mp3', key: 98 }, // G2
  game: { file: 'game.mp3', key: 130.81 }, // C3
}
const MUSIC_LEVEL = 0.45
const EFFECT_LEVEL = 0.9
const CROSSFADE = 1.1 // time constant in seconds; the fade is through after about three of them

const PENTA = [0, 3, 5, 7, 10] // minor pentatonic: 1, b3, 4, 5, b7
let key = TRACKS.site.key
// step 0 = the key note, 5 = an octave above it, 10 = two octaves ...
export const freq = (step) => key * 2 ** ((PENTA[((step % 5) + 5) % 5] + 12 * Math.floor(step / 5)) / 12)

let ctx, master, dry, wet, noiseBuffer
const tracks = {} // name -> { el, level, failed, rest }
let mode = 'site'
let drone // generated stand-in if the site track cannot be loaded
let on = false
let sleep

function build() {
  ctx = new (window.AudioContext || window.webkitAudioContext)()
  master = ctx.createGain()
  master.gain.value = 0
  // keeps several loud effects at once from distorting
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -10
  limiter.ratio.value = 8
  master.connect(limiter)
  limiter.connect(ctx.destination)

  dry = ctx.createGain()
  dry.gain.value = EFFECT_LEVEL
  dry.connect(master)

  // a large, soft room: decaying noise as the impulse response
  const length = Math.floor(ctx.sampleRate * 2.6)
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch)
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3
  }
  const room = ctx.createConvolver()
  room.buffer = impulse
  wet = ctx.createGain()
  wet.gain.value = EFFECT_LEVEL
  wet.connect(room)
  room.connect(master)

  noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const data = noiseBuffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1

  track('site')
}

// the <audio> element of a track with its own volume, made on first use
function track(name) {
  if (tracks[name]) return tracks[name]
  const el = new Audio()
  el.loop = true
  el.preload = 'auto'
  const level = ctx.createGain()
  level.gain.value = 0
  ctx.createMediaElementSource(el).connect(level)
  level.connect(master)
  const t = (tracks[name] = { el, level, failed: false })
  el.addEventListener('error', () => {
    t.failed = true
    if (name === 'site') {
      // no track at all: fall back to the generated drone
      drone ||= new Ambient()
      if (on) drone.start()
    } else if (mode === name) {
      mix() // no game track: the site track simply stays
    }
  })
  el.src = MUSIC + TRACKS[name].file
  return t
}

// bring the track of the current mode up and the other one down
function mix() {
  if (!ctx) return
  const wanted = mode !== 'site' && track(mode).failed ? 'site' : mode
  const t = ctx.currentTime
  for (const name of Object.keys(tracks)) {
    const { el, level } = tracks[name]
    const up = name === wanted
    level.gain.cancelScheduledValues(t)
    level.gain.setTargetAtTime(up ? MUSIC_LEVEL : 0, t, CROSSFADE)
    clearTimeout(tracks[name].rest)
    if (up) {
      if (on) el.play().catch(() => {})
    } else {
      // once it can no longer be heard it stops, and picks up there next time
      tracks[name].rest = setTimeout(() => el.pause(), CROSSFADE * 4000)
    }
  }
}

// 'site' or 'game': which music plays and which key the effects are in
export function setMode(name) {
  if (name === mode) return
  mode = name
  key = TRACKS[name].key
  planet(-1)
  if (ctx) {
    track(name)
    mix()
  }
}

export function start() {
  if (!ctx) build()
  on = true
  clearTimeout(sleep)
  ctx.resume()
  track(mode)
  mix()
  drone?.start()
  const t = ctx.currentTime
  master.gain.cancelScheduledValues(t)
  master.gain.setTargetAtTime(1, t, 0.8)
}

export function stop() {
  if (!ctx) return
  on = false
  planet(-1)
  gameState(null)
  drone?.stop()
  const t = ctx.currentTime
  master.gain.cancelScheduledValues(t)
  master.gain.setTargetAtTime(0, t, 0.3)
  sleep = setTimeout(() => {
    for (const t of Object.values(tracks)) t.el.pause()
    ctx.suspend()
  }, 1500)
}

// ------------------------------------------------------------ building blocks

const live = () => on && ctx

// to the speakers, with an optional place in the stereo field and share of room
function output(node, pan = 0, send = 0) {
  if (pan && ctx.createStereoPanner) {
    const panner = ctx.createStereoPanner()
    panner.pan.value = pan
    node.connect(panner)
    node = panner
  }
  node.connect(dry)
  if (send) {
    const share = ctx.createGain()
    share.gain.value = send
    node.connect(share)
    share.connect(wet)
  }
}

function shaped(source, t, { time, gain, attack = 0.005, filter, pan, send }) {
  let node = source
  if (filter) {
    const f = ctx.createBiquadFilter()
    f.type = filter.type || 'lowpass'
    f.Q.value = filter.q ?? 1
    f.frequency.setValueAtTime(filter.from, t)
    if (filter.to) f.frequency.exponentialRampToValueAtTime(filter.to, t + time)
    node.connect(f)
    node = f
  }
  const amp = ctx.createGain()
  amp.gain.setValueAtTime(0.0001, t)
  amp.gain.exponentialRampToValueAtTime(gain, t + attack)
  amp.gain.exponentialRampToValueAtTime(0.0001, t + time)
  node.connect(amp)
  output(amp, pan, send)
}

// one tone: { type, from, to, time, gain, attack, at, detune, filter: { type, from, to, q }, pan, send }
function tone(o) {
  if (!live()) return
  const t = ctx.currentTime + (o.at || 0)
  const osc = ctx.createOscillator()
  osc.type = o.type || 'sine'
  osc.detune.value = o.detune || 0
  osc.frequency.setValueAtTime(o.from, t)
  if (o.to && o.to !== o.from) osc.frequency.exponentialRampToValueAtTime(o.to, t + o.time)
  shaped(osc, t, o)
  osc.start(t)
  osc.stop(t + o.time + 0.05)
}

// a burst of noise, same options without the pitch
function noise(o) {
  if (!live()) return
  const t = ctx.currentTime + (o.at || 0)
  const src = ctx.createBufferSource()
  src.buffer = noiseBuffer
  src.loop = true
  shaped(src, t, o)
  src.start(t, Math.random() * 1.5)
  src.stop(t + o.time + 0.05)
}

// --------------------------------------------------------------- the site

let mx = 0.5 // cursor position, 0..1 from the top left
let my = 0.5

// One soft piano note. Every partial is two strings a few cents apart, so
// the note shimmers a little; the overtones sit slightly sharp, as on real
// strings, and die away sooner the higher they are. Low notes ring longer
// than high ones, and no two notes are struck exactly alike.
// level 1 is a gentle mezzo-piano; pan -1..1.
function piano(f, { at = 0, level = 1, pan = 0, length = 2.6 } = {}) {
  const bright = 0.6 + (1 - my) * 0.8 // cursor further up: a little more open
  const touch = level * (0.85 + Math.random() * 0.3)
  const ring = length * Math.min(1.5, Math.max(0.6, (330 / f) ** 0.35))
  const parts = [[1, 0.03, 1], [2.003, 0.01 * bright, 0.55], [3.01, 0.0045 * bright, 0.36], [4.03, 0.002 * bright, 0.24], [5.06, 0.001 * bright, 0.15]]
  for (const [ratio, gain, lasts] of parts) {
    if (f * ratio > 6000) continue
    for (const detune of [-3.5, 3.5]) {
      tone({ from: f * ratio, time: ring * lasts, gain: gain * touch, attack: 0.012, at, pan, detune, send: 0.9 })
    }
  }
  // the hammer: a short dull thud, hardly there
  noise({ time: 0.05, gain: 0.006 * touch, attack: 0.004, at, pan, filter: { from: 900 }, send: 0.5 })
}

// pressing a link or button: a single quiet piano note
export function click() {
  piano(freq(10), { level: 0.45, length: 1.6 })
}

// Hovering anything that can be pressed (links, buttons, moons, timeline
// thumbnails): no note, just a short breath of air passing by on the side
// the cursor is on. The index shifts it a little higher or lower, so moving
// along a row is not the same sound over and over.
let lastBrush = 0
export function brush(index = 0) {
  const now = performance.now()
  if (now - lastBrush < 70) return // sweeping across a row: not a rattle
  lastBrush = now
  const centre = 900 * 2 ** ((index % 7) / 7)
  noise({
    time: 0.32,
    gain: 0.035,
    attack: 0.12,
    pan: (mx - 0.5) * 1.4,
    filter: { type: 'bandpass', from: centre, to: centre * 2.4, q: 0.9 },
    send: 0.6,
  })
}

// A planet under the cursor: one calm piano chord of three notes, struck
// almost together and left to ring. Each planet has its own root note; the
// voicing changes from visit to visit.
const ROOTS = [5, 6, 8, 7, 9, 10] // key note, b3, 5, 4, b7, octave
// scale steps above the root: bass, middle, top
const VOICINGS = [
  [-5, 0, 3],
  [-5, 2, 5],
  [-10, 0, 2],
  [-5, 0, 7],
]
let lastPlanet = -1
let lastChord = 0
let visits = 0

export function planet(index) {
  if (index < 0) {
    lastPlanet = -1
    return
  }
  if (!live()) return
  // not again for the same planet right away (the cursor wobbling on its edge)
  const now = performance.now()
  if (index === lastPlanet && now - lastChord < 1500) return
  lastPlanet = index
  lastChord = now
  const step = ROOTS[index % ROOTS.length]
  const pan = (mx - 0.5) * 1.2
  VOICINGS[(index + visits++) % VOICINGS.length].forEach((offset, i) => {
    piano(freq(step + offset), { at: i * 0.035, level: i === 0 ? 0.85 : 0.65, pan, length: 3.6 })
  })
}

export function mouse(x, y) {
  mx = x
  my = y
}

// Camera moves: 'planet' (to a page), 'dive' (into a project), 'back' (to
// the overview). Air only, no pitched sweeps: those belong to the game.
export function swoosh(kind) {
  if (kind === 'dive') {
    noise({ time: 1.1, gain: 0.06, attack: 0.5, filter: { type: 'bandpass', from: 350, to: 2400, q: 0.8 }, send: 0.8 })
  } else if (kind === 'back') {
    noise({ time: 0.9, gain: 0.05, attack: 0.15, filter: { type: 'bandpass', from: 1800, to: 300, q: 0.8 }, send: 0.8 })
  } else {
    noise({ time: 0.9, gain: 0.05, attack: 0.35, filter: { type: 'bandpass', from: 320, to: 1900, q: 0.8 }, send: 0.8 })
  }
}

// --------------------------------------------------------------- the game

const GAME = {
  // own guns: a bright zap falling two octaves
  laser() {
    const d = (Math.random() - 0.5) * 60
    tone({ type: 'sawtooth', from: 1760, to: 220, time: 0.13, gain: 0.045, detune: d, filter: { type: 'bandpass', from: 2600, to: 700, q: 2 } })
    tone({ type: 'square', from: 3520, to: 440, time: 0.08, gain: 0.018, detune: d })
    noise({ time: 0.04, gain: 0.03, filter: { type: 'highpass', from: 5000 } })
  },
  // theirs: lower and duller, somewhere to the side
  enemy() {
    tone({ type: 'square', from: 520, to: 110, time: 0.22, gain: 0.04, pan: Math.random() * 1.6 - 0.8, filter: { from: 1800, to: 400 }, send: 0.3 })
  },
  // something blows up
  boom() {
    noise({ time: 0.7, gain: 0.3, filter: { from: 2400, to: 90, q: 0.7 }, send: 0.5 })
    tone({ from: 130, to: 28, time: 0.55, gain: 0.35 })
    noise({ time: 0.25, gain: 0.08, at: 0.05, filter: { type: 'bandpass', from: 3500, to: 900, q: 3 } })
  },
  // own ship is hit: a thump and a ring in the hull
  hit() {
    noise({ time: 0.18, gain: 0.3, filter: { from: 1200, to: 200 } })
    tone({ type: 'sawtooth', from: 95, to: 38, time: 0.4, gain: 0.25, filter: { from: 600, to: 120 } })
    tone({ from: freq(17), time: 0.6, gain: 0.03, send: 0.7 })
    tone({ from: freq(17) * 1.01, time: 0.6, gain: 0.03, send: 0.7 })
  },
  // repair cell
  pickup() {
    ;[10, 13, 15].forEach((step, i) => tone({ type: 'triangle', from: freq(step), time: 0.25, gain: 0.06, at: i * 0.06, send: 0.5 }))
  },
  // planet discovered: the chord opens upwards
  found() {
    ;[5, 8, 10, 11, 13, 15].forEach((step, i) => tone({ type: 'triangle', from: freq(step), time: 1.4, gain: 0.055, at: i * 0.09, send: 0.9, filter: { from: 4000, to: 900 } }))
    tone({ type: 'sawtooth', from: freq(0), time: 2, gain: 0.05, attack: 0.5, filter: { from: 300, to: 900 }, send: 0.6 })
  },
  // Snatched by a black hole: a short hard suck (0.3 s, FALL_SNATCH in
  // game.js), then the hole closes with a heavy blow that rolls on for seconds.
  fall() {
    // the suck: everything rushes inwards and upwards in pitch
    noise({ time: 0.32, gain: 0.3, attack: 0.26, filter: { type: 'bandpass', from: 300, to: 6000, q: 2 } })
    tone({ type: 'sawtooth', from: 65.4, to: 1046, time: 0.3, gain: 0.14, attack: 0.24, filter: { from: 800, to: 5000 } })
    // the blow: a deep drop, a growl above it and a crack on top
    const at = 0.3
    tone({ from: 130.8, to: 24, time: 2.6, gain: 0.75, at })
    tone({ from: 65.4, to: 20, time: 3.2, gain: 0.5, at })
    tone({ type: 'sawtooth', from: 98, to: 30, time: 1.8, gain: 0.3, at, filter: { from: 900, to: 80, q: 2 }, send: 0.6 })
    noise({ time: 0.5, gain: 0.5, at, filter: { from: 5000, to: 200 }, send: 0.6 })
    noise({ time: 3, gain: 0.3, at, filter: { from: 600, to: 40 }, send: 0.8 })
    // a dark fifth left hanging in the room
    tone({ type: 'triangle', from: freq(-5), time: 3.5, gain: 0.1, at: at + 0.05, attack: 0.3, send: 1 })
    tone({ type: 'triangle', from: freq(-2), time: 3.5, gain: 0.07, at: at + 0.05, attack: 0.3, send: 1 })
  },
  // own ship destroyed
  lost() {
    GAME.boom()
    noise({ time: 1.6, gain: 0.25, at: 0.1, filter: { from: 1500, to: 60 }, send: 0.7 })
    ;[15, 13, 11, 10, 5].forEach((step, i) => tone({ type: 'triangle', from: freq(step), time: 0.7, gain: 0.04, at: 0.2 + i * 0.16, send: 0.8 }))
  },
  // all planets found
  win() {
    ;[5, 6, 8, 10, 11, 13, 15, 20].forEach((step, i) => tone({ type: 'triangle', from: freq(step), time: 1.6, gain: 0.05, at: i * 0.11, send: 0.9 }))
  },
  // Start pressed: the dark layer is drawn into the button (0.65 s) and
  // bursts out of it again as stars
  start() {
    noise({ time: 0.65, gain: 0.16, attack: 0.5, filter: { type: 'bandpass', from: 4500, to: 160, q: 1.5 }, send: 0.4 })
    tone({ from: 440, to: 55, time: 0.65, gain: 0.1, attack: 0.45 })
    const at = 0.62
    tone({ from: 65.4, to: 30, time: 0.7, gain: 0.35, at })
    noise({ time: 1.1, gain: 0.12, at, filter: { type: 'highpass', from: 2500, to: 7000 }, send: 0.9 })
    ;[10, 13, 15, 18, 20].forEach((step, i) => tone({ from: freq(step), time: 1.2, gain: 0.03, at: at + i * 0.05, send: 1 }))
  },
}

export function game(name) {
  try {
    GAME[name]?.()
  } catch {
    // no sound, no problem
  }
}

// Sounds that last: engine, the rumble near a black hole, the scan.
// state: { speed, boost, near (0..1, how deep in a hole's pull), scan (0..1 or null) }
// or null when no game is running.
let loops = null

function buildLoops() {
  const hum = (type, f, level, into) => {
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.value = f
    const g = ctx.createGain()
    g.gain.value = level
    osc.connect(g)
    g.connect(into)
    osc.start()
    return osc
  }
  const air = (into) => {
    const src = ctx.createBufferSource()
    src.buffer = noiseBuffer
    src.loop = true
    src.connect(into)
    src.start()
  }
  const channel = (send) => {
    const g = ctx.createGain()
    g.gain.value = 0
    output(g, 0, send)
    return g
  }

  // engine: two low tones and some air through one filter
  const engine = channel(0.1)
  const engineTone = ctx.createBiquadFilter()
  engineTone.frequency.value = 220
  engineTone.connect(engine)
  const engineOscs = [hum('sawtooth', 55, 0.5, engineTone), hum('square', 27.5, 0.4, engineTone)]
  const jet = ctx.createBiquadFilter()
  jet.type = 'bandpass'
  jet.frequency.value = 700
  jet.Q.value = 0.8
  const jetLevel = ctx.createGain()
  jetLevel.gain.value = 0
  jet.connect(jetLevel)
  jetLevel.connect(engine)
  air(jet)

  // black hole: two tones a little apart, so they beat, over a deep rumble
  const hole = channel(0.4)
  const holeOscs = [hum('sine', 41.2, 0.8, hole), hum('sine', 43.6, 0.8, hole), hum('sawtooth', 110, 0.08, hole)]
  const rumble = ctx.createBiquadFilter()
  rumble.frequency.value = 110
  rumble.connect(hole)
  air(rumble)

  // scan: a trembling tone that rises until the planet is known
  const scan = channel(0.6)
  const tremble = ctx.createGain()
  tremble.gain.value = 0.6
  tremble.connect(scan)
  const scanOsc = hum('sine', 660, 1, tremble)
  const lfo = ctx.createOscillator()
  lfo.frequency.value = 11
  const depth = ctx.createGain()
  depth.gain.value = 0.4
  lfo.connect(depth)
  depth.connect(tremble.gain)
  lfo.start()

  loops = { engine, engineTone, engineOscs, jetLevel, hole, holeOscs, scan, scanOsc }
}

export function gameState(state) {
  if (!ctx) return
  if (!loops) {
    if (!state || !on) return
    buildLoops()
  }
  const t = ctx.currentTime
  const s = on ? state : null
  const set = (param, value, lag = 0.15) => param.setTargetAtTime(value, t, lag)

  set(loops.engine.gain, s ? 0.05 + (s.boost ? 0.035 : 0) : 0)
  set(loops.hole.gain, s ? s.near * s.near * 0.4 : 0, 0.2)
  set(loops.scan.gain, s && s.scan != null ? 0.03 : 0, 0.08)
  if (!s) return
  const pitch = 40 + s.speed * 0.42
  set(loops.engineOscs[0].frequency, pitch)
  set(loops.engineOscs[1].frequency, pitch / 2)
  set(loops.engineTone.frequency, 160 + s.speed * 3)
  set(loops.jetLevel.gain, s.boost ? 0.5 : 0.08, 0.25)
  // deeper in the pull the tones sink
  loops.holeOscs.forEach((osc, i) => set(osc.frequency, [41.2, 43.6, 110][i] * (1 - s.near * 0.25), 0.3))
  if (s.scan != null) set(loops.scanOsc.frequency, 660 * 2 ** s.scan, 0.05)
}

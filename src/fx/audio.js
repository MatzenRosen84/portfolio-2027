// All sound of the site: the music file, plus synthesised effects on top of
// it (Web Audio, no further files). The music is in C major, so every tone
// played here comes from its pentatonic scale (C D E G A) and cannot clash.
//
// Nothing sounds before start() is called, and browsers only allow that
// from a click, tap or key press (see sound.js).
import { Ambient } from './ambient'

const MUSIC_URL = `${import.meta.env.BASE_URL}content/sound/music/ambient.mp3`
const MUSIC_LEVEL = 0.45
const EFFECT_LEVEL = 0.9

const PENTA = [0, 3, 5, 7, 10] // A C D E G
// step 0 = A2, 5 = A3, 10 = A4, 15 = A5 ...
export const freq = (step) => 110 * 2 ** ((PENTA[((step % 5) + 5) % 5] + 12 * Math.floor(step / 5)) / 12)

let ctx, master, dry, wet, noiseBuffer
let music // <audio> element with the track
let drone // generated stand-in if the track cannot be loaded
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

  music = new Audio()
  music.loop = true
  music.preload = 'auto'
  music.addEventListener('error', () => {
    // no track: fall back to the generated drone
    drone ||= new Ambient()
    if (on) drone.start()
  })
  music.src = MUSIC_URL
  const level = ctx.createGain()
  level.gain.value = MUSIC_LEVEL
  ctx.createMediaElementSource(music).connect(level)
  level.connect(master)
}

export function start() {
  if (!ctx) build()
  on = true
  clearTimeout(sleep)
  ctx.resume()
  music.play().catch(() => {})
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
    music.pause()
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

// hovering links and buttons: a tiny high note, a different one each time
let turn = 0
export function tick() {
  tone({ from: freq(20 + [0, 2, 1, 3, 4][turn++ % 5]), time: 0.09, gain: 0.022, send: 0.5 })
}

// pressing one: a soft pluck, C with its fifth
export function click() {
  tone({ type: 'triangle', from: freq(11), time: 0.2, gain: 0.07, send: 0.3 })
  tone({ type: 'sine', from: freq(14), time: 0.28, gain: 0.04, send: 0.4, at: 0.02 })
  noise({ time: 0.03, gain: 0.03, filter: { type: 'highpass', from: 4000 } })
}

// moons and thumbnails: a plucked note per project
export function pluck(step) {
  const f = freq(step)
  tone({ type: 'triangle', from: f, time: 0.7, gain: 0.06, send: 0.6, filter: { from: 3200, to: 500 } })
  tone({ from: f * 2, time: 0.35, gain: 0.02, send: 0.6 })
}

// A planet under the cursor holds a soft chord for as long as it is hovered.
// Each planet has its own root; the cursor's height opens the sound, its
// left-right position moves it between the speakers.
const ROOTS = [6, 8, 9, 7, 5, 11] // C4 E4 G4 D4 A3 C5
let pad = null
let mx = 0.5
let my = 0.5
const brightness = () => 450 + (1 - my) * 2600

export function planet(index) {
  if (!ctx) return
  const t = ctx.currentTime
  if (pad) {
    pad.amp.gain.cancelScheduledValues(t)
    pad.amp.gain.setTargetAtTime(0, t, 0.3)
    pad.oscs.forEach((o) => o.stop(t + 2))
    pad = null
  }
  if (index < 0 || !live()) return
  const root = freq(ROOTS[index % ROOTS.length])
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.Q.value = 2
  filter.frequency.value = brightness()
  const amp = ctx.createGain()
  amp.gain.value = 0
  amp.gain.setTargetAtTime(0.05, t, 0.3)
  filter.connect(amp)
  const panner = ctx.createStereoPanner?.()
  if (panner) {
    panner.pan.value = (mx - 0.5) * 1.4
    amp.connect(panner)
  }
  const end = panner || amp
  end.connect(dry)
  const share = ctx.createGain()
  share.gain.value = 0.7
  end.connect(share)
  share.connect(wet)

  const oscs = []
  // root, an octave below, the fifth, the octave above
  for (const [ratio, level] of [[0.5, 0.6], [1, 1], [1.5, 0.5], [2, 0.3]]) {
    for (const cents of [-7, 7]) {
      const osc = ctx.createOscillator()
      osc.type = ratio < 1 ? 'triangle' : 'sawtooth'
      osc.frequency.value = root * ratio
      osc.detune.value = cents
      const g = ctx.createGain()
      g.gain.value = level * 0.5
      osc.connect(g)
      g.connect(filter)
      osc.start(t)
      oscs.push(osc)
    }
  }
  pad = { amp, filter, panner, oscs }
  // and a small bell on top as the cursor arrives
  tone({ from: root * 4, time: 0.9, gain: 0.025, send: 0.8 })
}

// cursor position, 0..1 from the top left
export function mouse(x, y) {
  mx = x
  my = y
  if (!pad) return
  const t = ctx.currentTime
  pad.filter.frequency.setTargetAtTime(brightness(), t, 0.08)
  pad.panner?.pan.setTargetAtTime((x - 0.5) * 1.4, t, 0.1)
}

// camera moves: 'planet' (to a page), 'dive' (into a project), 'back' (to the overview)
export function swoosh(kind) {
  if (kind === 'dive') {
    noise({ time: 1.2, gain: 0.16, attack: 0.5, filter: { type: 'bandpass', from: 220, to: 5200, q: 1.4 }, send: 0.5 })
    tone({ from: 55, to: 220, time: 1.1, gain: 0.12, attack: 0.6 })
    tone({ type: 'triangle', from: freq(10), to: freq(20), time: 1.1, gain: 0.03, attack: 0.7, send: 0.8 })
  } else if (kind === 'back') {
    noise({ time: 0.8, gain: 0.1, attack: 0.1, filter: { type: 'bandpass', from: 2600, to: 240, q: 1.2 }, send: 0.5 })
    tone({ from: 165, to: 55, time: 0.7, gain: 0.07, attack: 0.1 })
  } else {
    noise({ time: 0.9, gain: 0.11, attack: 0.35, filter: { type: 'bandpass', from: 320, to: 2600, q: 1.2 }, send: 0.5 })
    tone({ from: 82.4, to: 165, time: 0.8, gain: 0.07, attack: 0.4 })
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
    ;[11, 13, 16].forEach((step, i) => tone({ type: 'triangle', from: freq(step), time: 0.25, gain: 0.06, at: i * 0.06, send: 0.5 }))
  },
  // planet discovered: the chord opens upwards
  found() {
    ;[6, 8, 9, 11, 13, 14].forEach((step, i) => tone({ type: 'triangle', from: freq(step), time: 1.4, gain: 0.055, at: i * 0.09, send: 0.9, filter: { from: 4000, to: 900 } }))
    tone({ type: 'sawtooth', from: freq(1), time: 2, gain: 0.05, attack: 0.5, filter: { from: 300, to: 900 }, send: 0.6 })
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
    tone({ type: 'triangle', from: freq(-4), time: 3.5, gain: 0.1, at: at + 0.05, attack: 0.3, send: 1 })
    tone({ type: 'triangle', from: freq(-1), time: 3.5, gain: 0.07, at: at + 0.05, attack: 0.3, send: 1 })
  },
  // own ship destroyed
  lost() {
    GAME.boom()
    noise({ time: 1.6, gain: 0.25, at: 0.1, filter: { from: 1500, to: 60 }, send: 0.7 })
    ;[14, 13, 11, 9, 6].forEach((step, i) => tone({ type: 'triangle', from: freq(step), time: 0.7, gain: 0.04, at: 0.2 + i * 0.16, send: 0.8 }))
  },
  // all planets found
  win() {
    ;[6, 7, 8, 9, 11, 13, 14, 16].forEach((step, i) => tone({ type: 'triangle', from: freq(step), time: 1.6, gain: 0.05, at: i * 0.11, send: 0.9 }))
  },
  // Start pressed: the dark layer is drawn into the button
  start() {
    noise({ time: 0.95, gain: 0.16, attack: 0.7, filter: { type: 'bandpass', from: 4500, to: 160, q: 1.5 }, send: 0.4 })
    tone({ from: 440, to: 55, time: 0.95, gain: 0.1, attack: 0.6 })
    tone({ from: 55, to: 30, time: 0.6, gain: 0.3, at: 0.9 })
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

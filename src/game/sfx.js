// Tiny synthesised sound effects for the game (no audio files).
let ctx

function tone({ type = 'square', from, to, time, gain = 0.08 }) {
  const t = ctx.currentTime
  const osc = ctx.createOscillator()
  const amp = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(from, t)
  osc.frequency.exponentialRampToValueAtTime(to, t + time)
  amp.gain.setValueAtTime(gain, t)
  amp.gain.exponentialRampToValueAtTime(0.0001, t + time)
  osc.connect(amp).connect(ctx.destination)
  osc.start(t)
  osc.stop(t + time)
}

const SOUNDS = {
  laser: { type: 'sawtooth', from: 880, to: 180, time: 0.12, gain: 0.035 },
  boom: { type: 'triangle', from: 160, to: 35, time: 0.4, gain: 0.16 },
  hit: { type: 'sawtooth', from: 90, to: 30, time: 0.6, gain: 0.2 },
  pickup: { type: 'sine', from: 520, to: 1560, time: 0.22, gain: 0.1 },
}

export function playSound(name) {
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)()
    if (ctx.state === 'suspended') ctx.resume()
    tone(SOUNDS[name])
  } catch {
    // no sound, no problem
  }
}

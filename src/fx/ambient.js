// Ambient space drone, made with the Web Audio API (no sound file).
// A few slowly swelling, slightly detuned tones plus some filtered noise,
// with a long echo behind them.
export class Ambient {
  constructor() {
    this.ctx = null
  }

  build() {
    const Ctx = window.AudioContext || window.webkitAudioContext
    const ctx = (this.ctx = new Ctx())

    this.master = ctx.createGain()
    this.master.gain.value = 0
    this.master.connect(ctx.destination)

    const tone = ctx.createBiquadFilter()
    tone.type = 'lowpass'
    tone.frequency.value = 750
    tone.Q.value = 0.3
    tone.connect(this.master)

    // echo
    const delay = ctx.createDelay(1)
    delay.delayTime.value = 0.52
    const feedback = ctx.createGain()
    feedback.gain.value = 0.45
    const wet = ctx.createGain()
    wet.gain.value = 0.5
    tone.connect(delay)
    delay.connect(feedback)
    feedback.connect(delay)
    delay.connect(wet)
    wet.connect(this.master)

    // A1 with fifths and octaves above it
    const notes = [55, 82.41, 110, 164.81, 220, 329.63]
    notes.forEach((freq, i) => {
      const level = 0.06 / (1 + i * 0.6)
      const gain = ctx.createGain()
      gain.gain.value = level
      gain.connect(tone)

      // each note swells at its own slow pace
      const lfo = ctx.createOscillator()
      lfo.frequency.value = 0.03 + Math.random() * 0.07
      const depth = ctx.createGain()
      depth.gain.value = level * 0.7
      lfo.connect(depth)
      depth.connect(gain.gain)
      lfo.start()

      for (const cents of [-6, 6]) {
        const osc = ctx.createOscillator()
        osc.type = i < 2 ? 'sine' : 'triangle'
        osc.frequency.value = freq
        osc.detune.value = cents + (Math.random() - 0.5) * 4
        osc.connect(gain)
        osc.start()
      }
    })

    // "air": looped noise through a slowly moving band-pass
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const noise = ctx.createBufferSource()
    noise.buffer = buffer
    noise.loop = true
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = 520
    band.Q.value = 0.6
    const sweep = ctx.createOscillator()
    sweep.frequency.value = 0.05
    const sweepDepth = ctx.createGain()
    sweepDepth.gain.value = 280
    sweep.connect(sweepDepth)
    sweepDepth.connect(band.frequency)
    sweep.start()
    const air = ctx.createGain()
    air.gain.value = 0.03
    noise.connect(band)
    band.connect(air)
    air.connect(tone)
    noise.start()
  }

  // must be called from a click / tap, browsers block sound otherwise
  start() {
    if (!this.ctx) this.build()
    clearTimeout(this.sleep)
    this.ctx.resume()
    const t = this.ctx.currentTime
    this.master.gain.cancelScheduledValues(t)
    this.master.gain.setTargetAtTime(0.55, t, 1.2)
  }

  stop() {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.master.gain.cancelScheduledValues(t)
    this.master.gain.setTargetAtTime(0, t, 0.3)
    this.sleep = setTimeout(() => this.ctx.suspend(), 1500)
  }
}

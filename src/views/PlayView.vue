<script setup>
// The game page: start screen, the game itself (src/game/game.js), then the
// score with a form for the leaderboard.
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { loadScores, saveScore } from '../game/scores'
import { gameSound, playSound } from '../game/sfx'
import { sound } from '../fx/sound'
import { reveal } from '../fx/reveal'

const site = inject('site')

// Ship models in public/content/game. "rotationY" turns the nose forward
// (our ship flies towards -z, enemies look along +z). They start loading as
// soon as this page opens, i.e. when "Let's play" is pressed.
const base = `${import.meta.env.BASE_URL}content/game/`
const MODELS = {
  ship: { url: `${base}x-wing.glb`, rotationY: Math.PI / 2, length: 9 },
  enemy: { url: `${base}tie-fighter.glb`, rotationY: 0, length: 8 },
}
const CREDITS = [
  { text: '"X-wing" by Todor', url: 'https://sketchfab.com/3d-models/x-wing-6328fb720c9b47288ce453bc8d96fb8a' },
  { text: '"Low Poly Tie Fighter" by tolotedesign', url: 'https://sketchfab.com/3d-models/low-poly-tie-fighter-star-wars-4cf6cb507ba54533a50e608f2aadb47c' },
]

const canvas = ref(null)
const section = ref(null)
const panel = ref(null)
const bottom = ref(null)
const sucking = ref(false)
const veil = ref(null)
const veilOn = ref(false)
const card = ref(null)
const layer = ref(null)
const state = ref('intro') // intro | loading | playing | over
const hud = ref({ score: 0, shields: 5, multiplier: 1, found: 0, planets: 6, edge: false, danger: false, scan: null })
const ENDINGS = { complete: 'All planets found', hole: 'Lost in a black hole', destroyed: 'Ship lost' }
const message = ref('')
const stick = ref(null) // touch joystick, drawn where the finger went down
let messageTimer
const result = ref(null)
const flash = ref(false)
const failed = ref(false)

const board = ref({ scores: [], remote: true })
const name = ref('')
const comment = ref('')
const saving = ref(false)
const saved = ref(false)
const rank = ref(null)
const error = ref('')

const touch = window.matchMedia('(hover: none)').matches
const number = new Intl.NumberFormat('de-DE')
const best = computed(() => board.value.scores[0]?.score || 0)
// the ten best, lowest on the left and the best on the right, like the
// project timeline runs from old to new
const top = computed(() => board.value.scores.slice(0, 10).map((s, i) => ({ ...s, place: i + 1 })).reverse())
const day = (date) => (date ? date.split('-').reverse().join('.') : '') // 2026-11-27 -> 27.11.2026
let game
let models

onMounted(async () => {
  loadScores().then((data) => (board.value = data))
  try {
    name.value = localStorage.getItem('player') || ''
  } catch {
    // private mode
  }
  try {
    const { Game } = await import('../game/game.js')
    if (!canvas.value) return
    game = new Game(canvas.value, {
      planets: site.planets,
      layer: layer.value,
      on: {
        hud: (values) => (hud.value = values),
        stick: (value) => (stick.value = value),
        hit: () => {
          flash.value = true
          setTimeout(() => (flash.value = false), 180)
        },
        sound: (which) => sound.playing && playSound(which),
        state: gameSound,
        message: (text) => {
          message.value = text
          clearTimeout(messageTimer)
          messageTimer = setTimeout(() => (message.value = ''), 2600)
        },
        over: (values) => {
          result.value = values
          saved.value = false
          rank.value = null
          error.value = ''
          state.value = 'over'
          // the score builds up line by line, the leaderboard step by step
          nextTick(() => {
            reveal(card.value, 'in')
            reveal(panel.value, 'in')
            reveal(bottom.value, 'in')
          })
        },
      },
    })
    models = game.loadModels(MODELS)
  } catch (err) {
    console.warn('Game is off:', err)
    failed.value = true
  }
})

onBeforeUnmount(() => {
  clearTimeout(messageTimer)
  game?.dispose()
  gameSound(null)
  game = null
})

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
const SUCK = 650 // ms until the dark layer has gone into the button
const BURST = 1000 // ms the stars then take to spread out
const SHADE = [0, 0, 0, 0.72] // the dark layer, also ".shade" below
const STARS = [[255, 255, 255], [157, 184, 255], [255, 178, 122], [255, 102, 0], [111, 230, 255]]

// The dark layer breaks into blocks, like the header images. The blocks are
// drawn into the point (x, y) on spiral paths, the near ones first, and take
// on colour on the way. Then they burst out of that point again as stars and
// spread into space. Resolves when the layer is in; done() is called when the
// last star has gone.
function suckVeil(canvas, x, y, done) {
  const w = window.innerWidth, h = window.innerHeight
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = w * dpr
  canvas.height = h * dpr
  const ctx = canvas.getContext('2d')
  ctx.scale(dpr, dpr)
  const cell = Math.max(18, Math.round(Math.max(w, h) / 64))
  const far = Math.hypot(Math.max(x, w - x), Math.max(y, h - y))
  const blocks = []
  for (let cy = cell / 2; cy < h + cell; cy += cell) {
    for (let cx = cell / 2; cx < w + cell; cx += cell) {
      const dist = Math.hypot(cx - x, cy - y)
      blocks.push({
        dist,
        angle: Math.atan2(cy - y, cx - x),
        delay: (dist / far) * 0.3 + Math.random() * 0.15,
        turn: (1.2 + Math.random() * 1.8) * (Math.random() < 0.85 ? 1 : -1),
        color: STARS[Math.floor(Math.random() * STARS.length)].join(','),
        // as a star: its own direction, reach, size and moment
        out: Math.random() * Math.PI * 2,
        reach: far * (0.25 + Math.random() * 1.1),
        size: 1.2 + Math.random() ** 3 * 4,
        wait: Math.random() * 0.25,
      })
    }
  }
  return new Promise((collapsed) => {
    const begin = performance.now()
    let handed = false
    const frame = (now) => {
      const ms = now - begin
      ctx.clearRect(0, 0, w, h)
      if (ms < SUCK) {
        const t = ms / SUCK
        const gap = 1 - 0.14 * Math.min(1, t * 8) // the grid shows first
        for (const b of blocks) {
          const k = Math.min(1, Math.max(0, (t - b.delay) / 0.55))
          if (k >= 1) continue
          const e = k * k * k // slow at first, then torn in
          const r = b.dist * (1 - e)
          const a = b.angle + e * b.turn
          const size = cell * gap * (1 - 0.8 * e)
          const px = x + Math.cos(a) * r - size / 2
          const py = y + Math.sin(a) * r - size / 2
          ctx.fillStyle = `rgba(${SHADE[0]},${SHADE[1]},${SHADE[2]},${SHADE[3] * (1 - e)})`
          ctx.fillRect(px, py, size, size)
          if (e > 0.02) {
            // the faster it falls, the more it glows
            ctx.fillStyle = `rgba(${b.color},${Math.min(1, e * 1.4)})`
            ctx.fillRect(px + size * 0.2, py + size * 0.2, size * 0.6, size * 0.6)
          }
        }
      } else {
        if (!handed) {
          handed = true
          collapsed()
        }
        const t = Math.min(1, (ms - SUCK) / BURST)
        ctx.globalCompositeOperation = 'lighter'
        // a short flash where everything went in
        if (t < 0.35) {
          const glow = ctx.createRadialGradient(x, y, 0, x, y, 160)
          glow.addColorStop(0, `rgba(255,220,190,${0.9 * (1 - t / 0.35)})`)
          glow.addColorStop(1, 'rgba(255,102,0,0)')
          ctx.fillStyle = glow
          ctx.fillRect(x - 160, y - 160, 320, 320)
        }
        for (const b of blocks) {
          const k = Math.min(1, Math.max(0, (t - b.wait) / (1 - b.wait)))
          if (k <= 0 || k >= 1) continue
          const e = 1 - (1 - k) ** 3 // thrown out fast, then drifting
          const r = b.reach * e
          const size = b.size * (1 - 0.6 * k)
          ctx.fillStyle = `rgba(${b.color},${(1 - k) ** 1.5})`
          ctx.fillRect(x + Math.cos(b.out) * r - size / 2, y + Math.sin(b.out) * r - size / 2, size, size)
        }
        ctx.globalCompositeOperation = 'source-over'
        if (t >= 1) return done()
      }
      if (canvas.isConnected) requestAnimationFrame(frame)
      else {
        if (!handed) collapsed()
        done()
      }
    }
    requestAnimationFrame(frame)
  })
}
let starting = false

async function start(event) {
  if (!game || starting) return
  starting = true
  const button = event?.currentTarget
  // usually the models are there long before Start is pressed
  if (state.value === 'intro') state.value = 'loading'
  await models
  if (!reduced && section.value) {
    // The dark layer is drawn into the pressed button.
    const rect = button?.getBoundingClientRect?.()
    const x = rect ? rect.left + rect.width / 2 : window.innerWidth / 2
    const y = rect ? rect.top + rect.height / 2 : window.innerHeight / 2
    sucking.value = true
    playSound('start')
    // the type and the leaderboard clear away line by line, as pages do
    reveal(panel.value, 'out')
    reveal(bottom.value, 'out')
    await nextTick()
    veilOn.value = true
    await nextTick()
    if (veil.value) await suckVeil(veil.value, x, y, () => (veilOn.value = false))
    else veilOn.value = false
  }
  sucking.value = false
  starting = false
  if (!game) return // the page was left meanwhile
  state.value = 'playing'
  game.start()
}

async function submit() {
  if (saving.value || saved.value || !name.value.trim()) return
  saving.value = true
  error.value = ''
  try {
    const { score, time, kills } = result.value
    const data = await saveScore({ name: name.value.trim(), comment: comment.value.trim(), score, time, kills })
    board.value = data
    rank.value = data.rank ?? null
    saved.value = true
    try {
      localStorage.setItem('player', name.value.trim())
    } catch {
      // private mode
    }
  } catch (err) {
    error.value = err.message
  }
  saving.value = false
}
</script>

<template>
  <section ref="section" class="play" :class="[state, { sucking }]">
    <canvas ref="canvas" class="game" aria-hidden="true"></canvas>
    <div ref="layer" class="markers" aria-hidden="true"></div>
    <div class="flash" :class="{ on: flash }"></div>
    <!-- the dark layer on its way into the Start button, then the stars it turns into -->
    <canvas v-show="veilOn" ref="veil" class="veil" aria-hidden="true"></canvas>

    <template v-if="state === 'playing'">
      <div class="aim" aria-hidden="true"></div>
      <div v-if="stick" class="stick" :style="{ left: `${stick.x}px`, top: `${stick.y}px`, '--reach': `${stick.reach}px` }" aria-hidden="true">
        <i :style="{ transform: `translate(${stick.dx}px, ${stick.dy}px)` }"></i>
      </div>
      <div class="hud" aria-live="off">
        <p class="shields" :aria-label="`${hud.shields} shields`"><i v-for="n in 5" :key="n" :class="{ lost: n > hud.shields }"></i></p>
        <p class="score">{{ number.format(hud.score) }}</p>
        <p class="multi" :class="{ up: hud.multiplier > 1 }">× {{ hud.multiplier }}</p>
      </div>
      <p class="status">Planets {{ hud.found }} / {{ hud.planets }}</p>
      <p v-if="hud.danger" class="toast bad">Black hole, pull away</p>
      <p v-else-if="hud.edge" class="toast">Edge of the map, turning back</p>
      <p v-else-if="message" class="toast good">{{ message }}</p>
      <p v-else-if="hud.scan != null" class="toast scan">Scanning planet {{ hud.scan }} %</p>
    </template>

    <template v-else>
      <div v-if="!sucking" class="shade"></div>
      <div ref="panel" class="panel">
        <div v-if="state === 'intro' || state === 'loading'" class="intro">
          <h1 v-letters>Signal Run</h1>
          <p class="lead" v-letters>Find the planets. Survive the enemies and the black holes.</p>
          <p v-if="failed" class="error">The game needs WebGL, which this browser does not offer.</p>
          <button v-else class="launch" :disabled="state === 'loading'" @click="start">
            <span v-letters>{{ state === 'loading' ? 'Loading' : 'Start' }}</span>
          </button>
          <ul v-if="touch" class="keys">
            <li><kbd>Drag</kbd><span>steer</span></li>
            <li><kbd>Auto</kbd><span>fire</span></li>
          </ul>
          <ul v-else class="keys">
            <li><kbd>Mouse</kbd><kbd>WASD</kbd><span>steer</span></li>
            <li><kbd>Space</kbd><span>shoot</span></li>
            <li><kbd>Shift</kbd><span>boost</span></li>
          </ul>
        </div>

        <div v-else ref="card" class="card">
          <p v-letters class="eyebrow">{{ ENDINGS[result.reason] }}</p>
          <p v-letters class="final">{{ number.format(result.score) }}</p>
          <p class="stats">
            {{ result.planets }} of {{ hud.planets }} planets · {{ result.kills }} hits<template v-if="result.score > best && !saved"> · new high score</template>
          </p>

          <form v-if="!saved" @submit.prevent="submit">
            <label>
              <span>Name</span>
              <input v-model="name" maxlength="20" required autocomplete="nickname" placeholder="Your name" />
            </label>
            <label>
              <span>Comment <small>(optional)</small></span>
              <input v-model="comment" maxlength="100" placeholder="A few words" />
            </label>
            <p v-if="error" class="error">{{ error }}</p>
            <div class="actions">
              <button class="button" type="submit" :disabled="saving"><span v-letters>Save score</span></button>
              <button class="button ghost" type="button" @click="start"><span v-letters>Play again</span></button>
            </div>
          </form>
          <div v-else class="actions done">
            <p>{{ rank ? `Saved. You are number ${rank}.` : 'Saved.' }}</p>
            <button class="button" @click="start"><span v-letters>Play again</span><span class="arrow" aria-hidden="true">→</span></button>
          </div>
        </div>

        <p class="credit">
          Ship models, CC BY 4.0:
          <template v-for="(c, i) in CREDITS" :key="c.url"><template v-if="i">, </template><a :href="c.url" target="_blank" rel="noopener">{{ c.text }}</a></template>
        </p>
      </div>

      <!-- the leaderboard: a line along the bottom like the project timeline, best score on the right -->
      <div ref="bottom" class="bottom">
        <p class="boardhead">
          <b v-letters>Leaderboard</b>
          <span v-if="!top.length">Nobody yet. The first place is free.</span>
          <span v-else-if="!board.remote">Only saved in this browser at the moment</span>
        </p>
        <nav class="timeline" aria-label="Leaderboard">
          <ol class="line" :style="{ minWidth: `${top.length * 84}px` }">
            <li v-for="(s, n) in top" :key="s.place" class="entry" :class="{ best: s.place === 1, me: saved && rank === s.place }" :style="{ '--n': n }" tabindex="0">
              <p class="tip">
                <b>{{ s.name }}</b>
                <span v-if="s.comment">{{ s.comment }}</span>
                <small>{{ number.format(s.score) }}<template v-if="s.date"> · {{ day(s.date) }}</template></small>
              </p>
              <span class="tile">{{ number.format(s.score) }}</span>
              <i></i>
              <b>{{ s.place }} · {{ s.name }}</b>
            </li>
          </ol>
        </nav>
      </div>
    </template>
  </section>
</template>

<style scoped>
.play {
  position: relative;
  min-height: calc(100svh - 64px);
}
.game {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: -1;
}
/* target markers, placed by the game (src/game/game.js -> updateMarkers) */
.markers {
  position: fixed;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  overflow: hidden;
}
.markers :deep(.marker) {
  position: absolute;
  top: 0;
  left: 0;
  width: 0;
  height: 0;
  color: var(--c, var(--accent));
}
.markers :deep(.marker i) {
  position: absolute;
  left: -13px;
  top: -13px;
  width: 26px;
  height: 26px;
  border: 1.5px solid currentColor;
  border-radius: 50%;
  opacity: 0.85;
}
.markers :deep(.planet) {
  color: #6fe6ff;
}
.markers :deep(.cell) {
  color: #5ff0c8;
}
.markers :deep(.cell i) {
  left: -7px;
  top: -7px;
  width: 14px;
  height: 14px;
}
/* enemies: red rings running outwards, like the ones around the ship on
   the start page */
.markers :deep(.enemy) {
  color: #ff3b30;
}
.markers :deep(.enemy i) {
  left: -15px;
  top: -15px;
  width: 30px;
  height: 30px;
  border-width: 1.5px;
  box-shadow: 0 0 10px rgba(255, 59, 48, 0.6);
}
.markers :deep(.enemy:not(.off) i::before),
.markers :deep(.enemy:not(.off) i::after) {
  content: '';
  position: absolute;
  inset: -1.5px;
  border: 1px solid currentColor;
  border-radius: 50%;
  opacity: 0;
  animation: threat 1.6s ease-out infinite;
}
.markers :deep(.enemy:not(.off) i::after) {
  animation-delay: 0.8s;
}
@keyframes threat {
  from {
    opacity: 0.8;
    transform: scale(1);
  }
  to {
    opacity: 0;
    transform: scale(2.2);
  }
}
.markers :deep(.hole) {
  color: #d9b3ff;
}
.markers :deep(.hole i) {
  border-style: dashed;
}
/* visited planets: a pin that says so */
.markers :deep(.marker.found) {
  color: var(--accent);
}
.markers :deep(.marker.found i) {
  left: -8px;
  top: -8px;
  width: 16px;
  height: 16px;
  border: 2px solid #fff;
  background: currentColor;
  box-shadow: 0 0 18px currentColor;
  opacity: 1;
}
/* a short line up to the label */
.markers :deep(.marker.found i::before) {
  content: '';
  position: absolute;
  left: calc(50% - 0.5px);
  bottom: calc(100% + 2px);
  width: 1px;
  height: 22px;
  background: currentColor;
}
/* a ring that keeps running outwards */
.markers :deep(.marker.found i::after) {
  content: '';
  position: absolute;
  inset: -5px;
  border: 1px solid currentColor;
  border-radius: 50%;
  animation: found 2s ease-out infinite;
}
.markers :deep(.marker.found span) {
  top: auto;
  bottom: 32px;
  padding: 6px 10px 6px 12px;
  border-radius: 999px;
  background: var(--accent);
  box-shadow: 0 0 16px rgba(255, 102, 0, 0.55);
  color: #05070f;
  font-size: 11px;
  font-weight: 700;
  text-shadow: none;
}
@keyframes found {
  from {
    opacity: 0.9;
    transform: scale(1);
  }
  to {
    opacity: 0;
    transform: scale(2.6);
  }
}
/* off screen: an arrow at the edge pointing the way */
.markers :deep(.off i) {
  left: -7px;
  top: -7px;
  width: 0;
  height: 0;
  border: 7px solid transparent;
  border-left: 12px solid currentColor;
  border-radius: 0;
  transform: rotate(var(--turn));
  transform-origin: 7px 7px;
}
.markers :deep(.marker span) {
  position: absolute;
  top: 18px;
  left: 0;
  transform: translateX(-50%);
  white-space: nowrap;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  text-shadow: 0 0 6px var(--bg);
}
.aim {
  position: fixed;
  left: 50%;
  top: 50%;
  width: 28px;
  height: 28px;
  margin: -14px;
  border: 1px solid rgba(255, 255, 255, 0.35);
  border-radius: 50%;
  pointer-events: none;
}
.aim::after {
  content: '';
  position: absolute;
  left: 50%;
  top: 50%;
  width: 3px;
  height: 3px;
  margin: -1.5px;
  border-radius: 50%;
  background: #fff;
}
/* touch joystick: a ring where the finger landed, a knob that follows it */
.stick {
  position: fixed;
  width: 0;
  height: 0;
  pointer-events: none;
}
.stick::before {
  content: '';
  position: absolute;
  left: calc(var(--reach) * -1);
  top: calc(var(--reach) * -1);
  width: calc(var(--reach) * 2);
  height: calc(var(--reach) * 2);
  border: 1px solid rgba(255, 255, 255, 0.25);
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.04);
}
.stick i {
  position: absolute;
  left: -22px;
  top: -22px;
  width: 44px;
  height: 44px;
  border: 1.5px solid var(--accent);
  border-radius: 50%;
  background: rgba(255, 102, 0, 0.2);
}
.status {
  position: fixed;
  top: 76px;
  right: var(--gutter);
  text-align: right;
  font-size: 11px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--muted);
  pointer-events: none;
}
.status {
  margin: 0;
}
.toast {
  position: fixed;
  left: 50%;
  bottom: 14%;
  margin: 0;
  padding: 8px 18px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: rgba(5, 7, 15, 0.6);
  transform: translateX(-50%);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.24em;
  text-transform: uppercase;
  white-space: nowrap;
  pointer-events: none;
}
.toast.good {
  border-color: #6fe6ff;
  color: #6fe6ff;
}
.toast.scan {
  border-color: rgba(111, 230, 255, 0.5);
  color: #bdf3ff;
  font-variant-numeric: tabular-nums;
}
.toast.bad {
  border-color: #ff3b30;
  color: #ff6a5f;
}
@keyframes alarm {
  50% {
    opacity: 0.45;
  }
}
/* a dark veil over the scene, so the type and the leaderboard read well */
.shade {
  position: fixed;
  inset: 0;
  z-index: -1;
  background: rgba(0, 0, 0, 0.72);
  pointer-events: none;
}
/* the same layer as blocks while it is drawn into the button (suckVeil) */
.veil {
  position: fixed;
  inset: 0;
  z-index: -1;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
/* Start pressed: the type and the leaderboard clear away (reveal 'out'),
   the dark layer is drawn into the button (suckVeil) */
.sucking .panel,
.sucking .bottom {
  pointer-events: none;
}
.sucking .bottom * {
  pointer-events: none;
}

/* start screen: no box, just type over the scene */
.intro {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}
.lead {
  margin: 14px 0 0;
  font-family: 'Playfair Display', Georgia, serif;
  font-style: italic;
  font-size: clamp(16px, 2vw, 21px);
  color: #c9cddb;
}
/* same round button as Enter at the very beginning */
.launch {
  position: relative;
  width: 132px;
  height: 132px;
  margin: 46px 0 40px;
  border: 1px solid rgba(255, 255, 255, 0.5);
  border-radius: 50%;
  background: rgba(5, 7, 15, 0.4);
  color: var(--text);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.42em;
  text-transform: uppercase;
  cursor: pointer;
  transition: transform 0.35s cubic-bezier(0.3, 1.6, 0.5, 1), border-color 0.25s, background 0.25s;
}
.launch span {
  margin-right: -0.42em;
}
.launch::before,
.launch::after {
  content: '';
  position: absolute;
  inset: -1px;
  border: 1px solid var(--accent);
  border-radius: 50%;
  opacity: 0;
  animation: orbit 2.6s ease-out infinite;
}
.launch::after {
  animation-delay: 1.3s;
}
.launch:hover,
.launch:focus-visible {
  transform: scale(1.12);
  border-color: var(--accent);
  background: rgba(255, 102, 0, 0.16);
  outline: none;
}
.launch:disabled {
  opacity: 0.6;
  pointer-events: none;
}
@keyframes orbit {
  from {
    opacity: 0.7;
    transform: scale(1);
  }
  to {
    opacity: 0;
    transform: scale(1.7);
  }
}
.keys {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px 26px;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 11px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--muted);
}
.keys li {
  display: flex;
  align-items: center;
  gap: 6px;
}
.keys kbd {
  padding: 5px 9px;
  border: 1px solid rgba(255, 255, 255, 0.28);
  border-radius: 6px;
  background: rgba(5, 7, 15, 0.45);
  color: var(--text);
  font: inherit;
  font-weight: 600;
}
.keys span {
  margin-left: 2px;
}
.credit {
  width: 100%;
  margin: 28px 0 0;
  font-size: 11px;
  text-align: center;
  color: var(--muted);
}
.credit a {
  color: var(--muted);
}
.credit a:hover {
  color: var(--text);
}
.play.playing {
  cursor: crosshair;
  touch-action: none;
  user-select: none;
}
.flash {
  position: fixed;
  inset: 0;
  z-index: -1;
  background: var(--accent);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.4s ease;
}
.flash.on {
  opacity: 0.3;
  transition: none;
}

.hud {
  position: fixed;
  top: 76px;
  left: 0;
  right: 0;
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 28px;
  pointer-events: none;
  font-variant-numeric: tabular-nums;
}
.hud p {
  margin: 0;
  /* the instruments come up one after the other when the game begins */
  animation: rv-rise 0.8s cubic-bezier(0.16, 1, 0.3, 1) backwards;
}
.hud p:nth-child(1) {
  animation-delay: 0.25s;
}
.hud p:nth-child(2) {
  animation-delay: 0.33s;
}
.hud p:nth-child(3) {
  animation-delay: 0.41s;
}
.status {
  animation: rv-rise 0.8s cubic-bezier(0.16, 1, 0.3, 1) 0.5s backwards;
}
.aim {
  animation: rv-pop 0.7s cubic-bezier(0.3, 1.6, 0.5, 1) 0.3s backwards;
}
/* messages grow in from below */
.toast {
  animation: toast-in 0.45s cubic-bezier(0.3, 1.6, 0.5, 1) backwards;
}
.toast.bad {
  animation: toast-in 0.45s cubic-bezier(0.3, 1.6, 0.5, 1) backwards, alarm 0.5s steps(2) 0.45s infinite;
}
@keyframes toast-in {
  from {
    opacity: 0;
    transform: translate(-50%, 14px) scale(0.85);
  }
}
.score {
  min-width: 6ch;
  font-size: clamp(26px, 4vw, 40px);
  font-weight: 600;
  letter-spacing: 0.08em;
  text-align: center;
}
.multi {
  width: 80px;
  font-size: 15px;
  font-weight: 600;
  color: var(--muted);
}
.multi.up {
  color: var(--accent);
}
.shields {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
  width: 80px;
}
.shields i {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #9db8ff;
  box-shadow: 0 0 8px #9db8ff;
  transition: opacity 0.3s, transform 0.3s;
}
.shields .lost {
  opacity: 0.2;
  transform: scale(0.6);
  box-shadow: none;
}

.panel {
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  min-height: calc(100svh - 64px);
  /* room at the bottom for the leaderboard line */
  padding: 72px var(--gutter) 150px;
}
.card {
  width: min(100%, 420px);
  padding: 28px;
  border: 1px solid var(--line);
  border-radius: 18px;
  background: rgba(5, 7, 15, 0.72);
  backdrop-filter: blur(8px);
}
h1 {
  margin: 0 -0.3em 0 0;
  font-size: clamp(34px, 8.5vw, 104px);
  font-weight: 600;
  line-height: 1.05;
  letter-spacing: 0.3em;
  text-transform: uppercase;
}
.final {
  margin: 0;
  font-size: clamp(44px, 7vw, 68px);
  font-weight: 600;
  line-height: 1.1;
  letter-spacing: 0.06em;
  font-variant-numeric: tabular-nums;
}
.stats {
  margin: 0 0 22px;
  font-size: 13px;
  color: var(--muted);
}
label {
  display: block;
  margin-bottom: 14px;
}
label span {
  display: block;
  margin-bottom: 5px;
  font-size: 11px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--muted);
}
label small {
  letter-spacing: 0.05em;
  text-transform: none;
}
input {
  width: 100%;
  padding: 11px 14px;
  border: 1px solid rgba(255, 255, 255, 0.22);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.04);
  color: var(--text);
  font: inherit;
  font-size: 15px;
}
input:focus {
  border-color: var(--accent);
  outline: none;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-top: 20px;
}
.actions.done p {
  width: 100%;
  margin: 0;
  color: #c9cddb;
}
.button.ghost {
  border-color: transparent;
  background: none;
  color: var(--muted);
}
.button:disabled {
  opacity: 0.5;
  pointer-events: none;
}
.error {
  margin: 0;
  font-size: 14px;
  color: #ff8f6b;
}

/* leaderboard: a line with one mark per score, built like the project
   timeline in WorkView.vue */
.bottom {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  padding-bottom: 14px;
  background: linear-gradient(to top, rgba(5, 7, 15, 0.9) 60px, transparent 150px);
  pointer-events: none;
}
.boardhead {
  position: absolute;
  left: var(--gutter);
  bottom: 96px;
  margin: 0;
  font-size: 10px;
  letter-spacing: 0.24em;
  text-transform: uppercase;
  color: var(--muted);
}
.boardhead b {
  margin-right: 12px;
  font-weight: 600;
  color: var(--text);
}
.timeline {
  /* room above the line for the card of a hovered score */
  padding: 110px calc(var(--gutter) + 30px) 0;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
}
.line {
  position: relative;
  display: flex;
  height: 66px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.line::before {
  content: '';
  position: absolute;
  left: -26px;
  right: -26px;
  bottom: 22px;
  height: 1px;
  background: linear-gradient(to right, transparent, rgba(255, 255, 255, 0.3) 4%, rgba(255, 255, 255, 0.3) 96%, transparent);
}
.entry {
  position: relative;
  flex: 1 1 0;
  min-width: 0;
  outline: none;
}
.entry > i {
  position: absolute;
  left: calc(50% - 0.5px);
  bottom: 19px;
  width: 1px;
  height: 7px;
  background: rgba(255, 255, 255, 0.45);
  transition: background 0.2s, height 0.2s;
}
/* place and name below the line */
.entry > b {
  position: absolute;
  left: 4px;
  right: 4px;
  bottom: 0;
  overflow: hidden;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.12em;
  line-height: 1;
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--muted);
  transition: color 0.2s;
}
/* the score sits on the line like a project tile and blows up the same way */
.tile {
  position: absolute;
  left: 50%;
  bottom: 32px;
  padding: 6px 8px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 4px;
  background: rgba(5, 7, 15, 0.6);
  font-size: 10px;
  font-weight: 600;
  line-height: 1;
  letter-spacing: 0.06em;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  opacity: 0.8;
  transform: translateX(-50%);
  transform-origin: 50% 100%;
  pointer-events: auto;
  transition: transform 0.35s cubic-bezier(0.3, 1.7, 0.5, 1), border-color 0.2s, opacity 0.2s, box-shadow 0.2s;
}
.entry.best .tile,
.entry.me .tile {
  border-color: var(--accent);
  color: var(--accent);
  opacity: 1;
}
.entry.me > b {
  color: var(--text);
}
.entry:hover .tile,
.entry:focus-visible .tile {
  z-index: 2;
  opacity: 1;
  border-color: var(--accent);
  transform: translateX(-50%) scale(1.5);
  box-shadow: 0 0 0 2px rgba(255, 102, 0, 0.2), 0 6px 18px rgba(0, 0, 0, 0.6);
}
.entry:hover > b,
.entry:focus-visible > b {
  color: var(--accent);
}
.entry:hover > i,
.entry:focus-visible > i {
  height: 11px;
  background: var(--accent);
}
/* name, comment and date of the score under the cursor */
.tip {
  position: absolute;
  left: 50%;
  bottom: 80px;
  z-index: 3;
  display: flex;
  flex-direction: column;
  align-items: center;
  width: max-content;
  max-width: 220px;
  margin: 0;
  padding: 7px 12px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 10px;
  background: rgba(5, 7, 15, 0.9);
  text-align: center;
  opacity: 0;
  transform: translate(-50%, 8px) scale(0.9);
  pointer-events: none;
  transition: opacity 0.2s, transform 0.25s cubic-bezier(0.3, 1.6, 0.5, 1);
}
.entry:hover .tip,
.entry:focus-visible .tip {
  opacity: 1;
  transform: translate(-50%, 0);
}
.tip b {
  font-size: 13px;
  font-weight: 600;
  line-height: 1.3;
}
.tip span {
  font-size: 12px;
  line-height: 1.4;
  color: #c9cddb;
  overflow-wrap: anywhere;
}
.tip small {
  margin-top: 2px;
  font-size: 10px;
  letter-spacing: 0.14em;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}
@media (max-width: 760px) {
  .timeline {
    pointer-events: auto; /* scrolls sideways on small screens */
  }
  .keys {
    gap: 10px 16px;
  }
}
@media (max-width: 560px) {
  .card {
    padding: 20px;
  }
  .hud {
    gap: 16px;
  }
}
</style>

<script setup>
// The game page: start screen, the game itself (src/game/game.js), then the
// score with a form for the leaderboard.
import { computed, inject, onBeforeUnmount, onMounted, ref } from 'vue'
import { loadScores, saveScore } from '../game/scores'
import { playSound } from '../game/sfx'
import { sound } from '../fx/sound'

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
})

async function start() {
  if (!game || state.value === 'loading') return
  // usually the models are there long before Start is pressed
  state.value = 'loading'
  await models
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
  <section class="play" :class="state">
    <canvas ref="canvas" class="game" aria-hidden="true"></canvas>
    <div ref="layer" class="markers" aria-hidden="true"></div>
    <div class="flash" :class="{ on: flash }"></div>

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

    <div v-else class="panel">
      <div class="card">
        <template v-if="state === 'intro' || state === 'loading'">
          <h1 v-letters>Signal Run</h1>
          <p class="lead">Find the planets. Survive the enemies and the black holes.</p>
          <p v-if="touch" class="keys"><b>Drag</b> anywhere to steer. The guns fire by themselves when a target is in front of you.</p>
          <p v-else class="keys"><b>Mouse</b> or <b>WASD</b> to steer, <b>space</b> to shoot.</p>
          <p v-if="failed" class="error">The game needs WebGL, which this browser does not offer.</p>
          <button v-else class="button go" :disabled="state === 'loading'" @click="start">
            <span v-letters>{{ state === 'loading' ? 'Loading ships' : 'Start' }}</span><span class="arrow" aria-hidden="true">→</span>
          </button>
        </template>

        <template v-else>
          <p class="eyebrow">{{ ENDINGS[result.reason] }}</p>
          <p class="final">{{ number.format(result.score) }}</p>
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
        </template>
      </div>

      <div class="card board">
        <p class="eyebrow">Leaderboard</p>
        <p v-if="!board.remote" class="note">Scores are only saved in this browser at the moment.</p>
        <ol v-if="board.scores.length">
          <li v-for="(s, i) in board.scores.slice(0, 10)" :key="i">
            <span class="pos">{{ i + 1 }}</span>
            <span class="who">
              <b>{{ s.name }}</b>
              <small v-if="s.comment">{{ s.comment }}</small>
            </span>
            <span class="pts">{{ number.format(s.score) }}</span>
          </li>
        </ol>
        <p v-else class="note">Nobody yet. The first place is free.</p>
        <p class="credit">
          Ship models, CC BY 4.0:
          <template v-for="(c, i) in CREDITS" :key="c.url"><template v-if="i">, </template><a :href="c.url" target="_blank" rel="noopener">{{ c.text }}</a></template>
        </p>
      </div>
    </div>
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
/* enemies: a red square bracket around the ship */
.markers :deep(.enemy) {
  color: #ff3b30;
}
.markers :deep(.enemy i) {
  left: -17px;
  top: -17px;
  width: 34px;
  height: 34px;
  border-width: 2px;
  border-radius: 3px;
  box-shadow: 0 0 10px rgba(255, 59, 48, 0.7);
}
.markers :deep(.hole) {
  color: #d9b3ff;
}
.markers :deep(.hole i) {
  border-style: dashed;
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
  animation: alarm 0.5s steps(2) infinite;
}
@keyframes alarm {
  50% {
    opacity: 0.45;
  }
}
.keys {
  margin: 0 0 24px;
  font-size: 14px;
  color: var(--muted);
}
.keys b {
  color: var(--text);
  font-weight: 600;
}
.credit {
  margin: 18px 0 0;
  font-size: 11px;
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
  flex-wrap: wrap;
  justify-content: center;
  align-items: flex-start;
  gap: 24px;
  padding: 72px var(--gutter) 48px;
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
  margin: 0 0 10px;
  font-size: clamp(26px, 3.4vw, 36px);
  font-weight: 600;
  letter-spacing: 0.2em;
  text-transform: uppercase;
}
.lead {
  margin: 0 0 18px;
  color: #c9cddb;
  font-size: 15px;
}
.how {
  margin: 0 0 26px;
  padding: 0;
  list-style: none;
  font-size: 14px;
  color: var(--muted);
}
.how li {
  padding: 7px 0;
  border-top: 1px solid var(--line);
}
.how b {
  color: var(--text);
  font-weight: 600;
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
.note {
  margin: 0;
  font-size: 13px;
  color: var(--muted);
}
.board ol {
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
}
.board li {
  display: flex;
  align-items: baseline;
  gap: 12px;
  padding: 8px 0;
  border-top: 1px solid var(--line);
  font-size: 14px;
}
.board li:first-child {
  border-top: 0;
}
.board li:first-child b {
  color: var(--accent);
}
.pos {
  width: 2ch;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
  text-align: right;
}
.who {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
.who b {
  font-weight: 600;
}
.who small {
  display: block;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.4;
}
.pts {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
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

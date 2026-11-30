<script setup>
// First thing a visitor sees: a loading bar while fonts and the particle
// universe start, then an Enter button. The click on Enter is what allows the
// browser to play the ambient sound, and it sends the camera into the scene.
import { inject, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { stage } from '../fx/stage'
import { setSound } from '../fx/sound'

const site = inject('site')

const target = ref(0.3) // content is already there when this mounts
const shown = ref(0)
const ready = ref(false)
const leaving = ref(false)
const gone = ref(false)
const enterButton = ref(null)
let fontsReady = false
let frame
let last = performance.now()

const update = () => (target.value = 0.3 + (fontsReady ? 0.2 : 0) + (stage.loaded ? 0.5 : 0))

// the bar runs smoothly towards what has really been loaded
function tick() {
  const now = performance.now()
  shown.value = Math.min(target.value, shown.value + ((now - last) / 1000) * 0.8)
  last = now
  if (shown.value >= 1) {
    ready.value = true
    nextTick(() => enterButton.value?.focus({ preventScroll: true }))
    return
  }
  frame = requestAnimationFrame(tick)
}

function enter(withSound) {
  if (!ready.value || leaving.value) return
  setSound(withSound)
  leaving.value = true
  stage.entered = true
  document.documentElement.classList.add('entered')
  setTimeout(() => (gone.value = true), 1500)
}

onMounted(() => {
  const fonts = document.fonts?.ready || Promise.resolve()
  // a font that hangs must not hold the site back
  Promise.race([fonts, new Promise((r) => setTimeout(r, 4000))]).then(() => {
    fontsReady = true
    update()
  })
  frame = requestAnimationFrame(tick)
})
watch(() => stage.loaded, update)
onBeforeUnmount(() => cancelAnimationFrame(frame))
</script>

<template>
  <div v-if="!gone" class="gate" :class="{ ready, leaving }">
    <p v-letters class="name">{{ site.name }}</p>
    <p v-letters class="role">{{ site.role }}</p>

    <div class="stage">
      <div class="loading" role="progressbar" aria-label="Loading" :aria-valuenow="Math.round(shown * 100)" aria-valuemin="0" aria-valuemax="100">
        <div class="bar"><i :style="{ transform: `scaleX(${shown})` }"></i></div>
        <p>Loading <span>{{ Math.round(shown * 100) }} %</span></p>
      </div>

      <div class="enter">
        <button ref="enterButton" class="go" :disabled="!ready" @click="enter(true)">
          <span v-letters>Enter</span>
        </button>
        <p v-letters class="with">with sound</p>
        <button class="quiet" :disabled="!ready" @click="enter(false)"><span v-letters>Enter without sound</span></button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.gate {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: radial-gradient(circle at 50% 50%, rgba(5, 7, 15, 0.35), rgba(5, 7, 15, 0.85));
  text-align: center;
  transition: opacity 0.9s ease 0.35s, transform 1.1s cubic-bezier(0.6, 0, 0.8, 0.4) 0.35s;
}
/* On Enter the lines leave upwards one after the other (below), then the
   gate itself flies past the viewer. */
.gate.leaving {
  opacity: 0;
  transform: scale(1.6);
  pointer-events: none;
}

/* Build-up, step by step: name and role come up from behind an edge, then
   the loading bar; once loaded the Enter button grows in and its two lines
   follow. The keyframes are the site-wide ones in style.css. */
.name,
.role,
.ready .with {
  animation: rv-unmask 1.1s cubic-bezier(0.16, 1, 0.3, 1) backwards;
}
.name {
  animation-delay: 0.15s;
}
.role {
  animation-delay: 0.3s;
}
.loading {
  animation: rv-rise 0.9s cubic-bezier(0.16, 1, 0.3, 1) 0.45s backwards;
}
.ready .go {
  animation: rv-pop 0.8s cubic-bezier(0.3, 1.6, 0.5, 1) 0.2s backwards;
}
.ready .with {
  animation-delay: 0.4s;
}
.ready .quiet {
  animation: rv-rise 0.8s cubic-bezier(0.16, 1, 0.3, 1) 0.55s backwards;
}
/* ... and the way out, in the same order */
.leaving .name,
.leaving .role,
.leaving .with,
.leaving .quiet {
  animation: rv-mask-out 0.45s cubic-bezier(0.6, 0, 0.9, 0.3) forwards;
}
.leaving .role {
  animation-delay: 0.06s;
}
.leaving .with {
  animation-delay: 0.12s;
}
.leaving .quiet {
  animation-delay: 0.18s;
}
.name {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.42em;
  margin-right: -0.42em;
  text-transform: uppercase;
}
.role {
  margin: 8px 0 0;
  font-family: 'Playfair Display', Georgia, serif;
  font-style: italic;
  font-size: 16px;
  color: var(--muted);
}
.stage {
  position: relative;
  width: min(100%, 260px);
  height: 200px;
  margin-top: 44px;
}
.loading,
.enter {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  transition: opacity 0.5s ease, transform 0.6s ease;
}
.loading {
  justify-content: center;
}
.bar {
  width: 100%;
  height: 2px;
  background: var(--line);
  overflow: hidden;
}
.bar i {
  display: block;
  height: 100%;
  background: linear-gradient(to right, #ffb27a, var(--accent));
  transform-origin: 0 50%;
}
.loading p {
  margin: 14px 0 0;
  font-size: 11px;
  letter-spacing: 0.3em;
  text-transform: uppercase;
  color: var(--muted);
}
.loading span {
  display: inline-block;
  min-width: 5ch;
  text-align: right;
  color: var(--text);
  font-variant-numeric: tabular-nums;
}
.enter {
  opacity: 0;
  transform: scale(0.85);
  pointer-events: none;
}
.ready .loading {
  opacity: 0;
  transform: scale(0.9);
}
.ready .enter {
  opacity: 1;
  transform: none;
  pointer-events: auto;
}

.go {
  position: relative;
  width: 124px;
  height: 124px;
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
.go span {
  margin-right: -0.42em;
}
/* two rings drifting outwards, like something in orbit */
.go::before,
.go::after {
  content: '';
  position: absolute;
  inset: -1px;
  border: 1px solid var(--accent);
  border-radius: 50%;
  opacity: 0;
  animation: ring 2.6s ease-out infinite;
}
.go::after {
  animation-delay: 1.3s;
}
.go:hover,
.go:focus-visible {
  transform: scale(1.12);
  border-color: var(--accent);
  background: rgba(255, 102, 0, 0.16);
  outline: none;
}
.with {
  margin: 16px 0 0;
  font-family: 'Playfair Display', Georgia, serif;
  font-style: italic;
  font-size: 14px;
  color: var(--muted);
}
.quiet {
  margin-top: 6px;
  padding: 6px 10px;
  border: 0;
  background: none;
  color: var(--muted);
  font: inherit;
  font-size: 11px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  text-decoration: underline;
  text-underline-offset: 4px;
  cursor: pointer;
}
.quiet:hover {
  color: var(--text);
}
@keyframes ring {
  0% {
    opacity: 0.7;
    transform: scale(1);
  }
  100% {
    opacity: 0;
    transform: scale(1.7);
  }
}
@media (prefers-reduced-motion: reduce) {
  .go::before,
  .go::after {
    animation: none;
  }
  .gate.leaving {
    transform: none;
  }
}
</style>

<script setup>
// Section page (Work, Labs): the camera dives into the planet and every
// project is a labelled moon (see UniverseCanvas.vue). The timeline at the
// bottom is a filter: drag the handle to a year and only its moons stay.
import { computed, inject, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { stage, yearOf } from '../fx/stage'

const site = inject('site')
const projects = inject('projects')
const route = useRoute()

const planet = computed(() => site.planets.find((p) => p.to === route.path))
const all = computed(() => projects.filter((p) => `/${(p.category || '').toLowerCase()}` === route.path))
const noun = computed(() => (route.path === '/work' ? 'case' : 'project'))

// timeline runs from the first to the last year that has a project
const years = computed(() => {
  const found = all.value.map(yearOf).filter(Boolean)
  if (!found.length) return []
  const min = Math.min(...found), max = Math.max(...found)
  return Array.from({ length: max - min + 1 }, (_, i) => min + i)
})
const counts = computed(() => {
  const map = {}
  for (const p of all.value) map[yearOf(p)] = (map[yearOf(p)] || 0) + 1
  return map
})

const picked = ref(null) // null = all years
const dragging = ref(false)
const slider = computed({
  get: () => (picked.value == null ? years.value.at(-1) : picked.value),
  set: (v) => (picked.value = Number(v)),
})
// where the handle sits, 0..1
const position = computed(() => {
  const span = years.value.length - 1
  return span < 1 ? 1 : (slider.value - years.value[0]) / span
})
const summary = computed(() => {
  const plural = (n) => `${n} ${noun.value}${n === 1 ? '' : 's'}`
  if (picked.value == null) return `Showing all ${plural(all.value.length)}`
  const n = counts.value[picked.value] || 0
  return n ? `${plural(n)} of ${all.value.length}` : `No ${noun.value}s this year`
})

function grab() {
  dragging.value = true
  picked.value ??= years.value.at(-1)
  window.addEventListener('pointerup', () => (dragging.value = false), { once: true })
}

watch(
  picked,
  (year) => {
    stage.year = year
    stage.yearPosition = year == null ? 0 : position.value
  },
  { immediate: true },
)
onBeforeUnmount(() => (stage.year = null))
</script>

<template>
  <section class="section" :class="{ diving: stage.dive }">
    <div class="panel">
      <RouterLink v-letters to="/" class="back">← Overview</RouterLink>
      <h1 v-letters>{{ planet?.label }}</h1>
      <p v-if="planet?.hint" class="hint">{{ planet.hint }}</p>
    </div>

    <!-- only without WebGL: the moons are missing, so list the projects -->
    <ol v-if="stage.loaded && !stage.ready" class="plain">
      <li v-for="p in all" :key="p.slug" v-show="picked == null || yearOf(p) === picked">
        <RouterLink :to="`/projects/${p.slug}`">{{ p.title }} <small>{{ p.year }}</small></RouterLink>
      </li>
    </ol>

    <div v-if="years.length > 1" class="timeline" :class="{ picked: picked != null, dragging }">
      <div class="readout">
        <p class="help">
          <strong>Time travel</strong>
          Drag the handle to a year. Only the {{ noun }}s from that year stay in orbit.
        </p>
        <div class="now">
          <p v-letters class="year" :class="{ all: picked == null }">{{ picked ?? 'All years' }}</p>
          <p class="count">{{ summary }}</p>
        </div>
      </div>

      <div class="rail">
        <div class="track">
          <div class="ticks" aria-hidden="true">
            <span v-for="y in years" :key="y" :class="{ on: y === picked, empty: !counts[y] }">
              <i :style="{ height: `${4 + (counts[y] || 0) * 6}px` }"></i>
              <b>{{ y }}</b>
            </span>
          </div>
          <div class="handle" :style="{ left: `${position * 100}%` }" aria-hidden="true">
            <span>‹</span>
            <b>{{ picked ?? 'Drag' }}</b>
            <span>›</span>
          </div>
          <input
            v-model="slider"
            type="range"
            :min="years[0]"
            :max="years.at(-1)"
            step="1"
            aria-label="Filter by year"
            :aria-valuetext="picked == null ? 'All years' : `${picked}, ${summary}`"
            @pointerdown="grab"
            @keydown.once="picked ??= years.at(-1)"
          />
        </div>
        <button class="reset" :disabled="picked == null" @click="picked = null">Show all</button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.section {
  position: relative;
  height: calc(100svh - 64px);
  min-height: 460px;
  padding: 32px var(--gutter) 0;
  pointer-events: none;
  transition: opacity 0.4s ease;
}
.section.diving {
  opacity: 0;
}
.panel {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}
.back {
  margin-bottom: 20px;
  font-size: 12px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--muted);
  pointer-events: auto;
}
.back:hover {
  color: var(--text);
}
h1 {
  margin: 0;
  font-size: clamp(26px, 3.4vw, 40px);
  font-weight: 600;
  letter-spacing: 0.42em;
  text-transform: uppercase;
}
.hint {
  margin: 6px 0 0;
  font-family: 'Playfair Display', Georgia, serif;
  font-style: italic;
  color: var(--muted);
}

.plain {
  max-height: calc(100% - 300px);
  margin: 24px 0 0;
  padding: 0;
  list-style: none;
  overflow-y: auto;
  pointer-events: auto;
  font-size: 15px;
}
.plain a {
  display: inline-block;
  padding: 4px 0;
  color: var(--text);
}
.plain a:hover {
  color: var(--accent);
}
.plain small {
  color: var(--muted);
}

/* timeline */
.timeline {
  position: absolute;
  left: var(--gutter);
  right: var(--gutter);
  bottom: 18px;
}
.readout {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 24px;
  margin-bottom: 10px;
}
.help {
  max-width: 34ch;
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--muted);
}
.help strong {
  display: block;
  margin-bottom: 2px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.3em;
  text-transform: uppercase;
  color: var(--text);
}
.now {
  text-align: right;
}
.year {
  margin: 0;
  font-size: clamp(34px, 5vw, 64px);
  font-weight: 600;
  line-height: 1;
  letter-spacing: 0.08em;
  margin-right: -0.08em;
  font-variant-numeric: tabular-nums;
}
.year.all {
  font-family: 'Playfair Display', Georgia, serif;
  font-style: italic;
  font-weight: 400;
  font-size: 22px;
  letter-spacing: 0;
  margin-right: 0;
  color: var(--muted);
}
.count {
  margin: 4px 0 0;
  font-size: 11px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--muted);
}
.picked .count {
  color: var(--accent);
}

.rail {
  display: flex;
  align-items: center;
  gap: 20px;
  padding: 0 14px 0 52px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: rgba(5, 7, 15, 0.55);
  backdrop-filter: blur(6px);
  pointer-events: auto;
}
.track {
  position: relative;
  flex: 1;
  height: 62px;
  margin-right: 32px;
}
.ticks {
  position: absolute;
  inset: 0 0 8px;
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
}
.ticks span {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  width: 0;
  font-size: 10px;
  color: var(--muted);
  transition: color 0.2s;
}
.ticks i {
  width: 3px;
  border-radius: 2px;
  background: currentColor;
}
.ticks b {
  font-weight: 500;
  letter-spacing: 0.06em;
}
.ticks .empty {
  opacity: 0.35;
}
.ticks .on {
  color: var(--accent);
}
.ticks .on b {
  visibility: hidden; /* the handle shows the year */
}

/* what you drag: the real control is the invisible slider on top */
.handle {
  position: absolute;
  bottom: 2px;
  display: flex;
  align-items: center;
  gap: 7px;
  height: 26px;
  padding: 0 9px;
  border: 1.5px solid var(--accent);
  border-radius: 999px;
  background: var(--bg);
  color: var(--accent);
  font-size: 12px;
  line-height: 1;
  white-space: nowrap;
  transform: translateX(-50%);
  transition: left 0.25s cubic-bezier(0.3, 1.4, 0.5, 1), background 0.2s, color 0.2s, box-shadow 0.2s;
  box-shadow: 0 0 0 0 rgba(255, 102, 0, 0.5);
}
.handle b {
  font-weight: 600;
  letter-spacing: 0.1em;
  color: var(--text);
  font-variant-numeric: tabular-nums;
}
.handle::before {
  content: '';
  position: absolute;
  left: 50%;
  bottom: 100%;
  width: 1.5px;
  height: 30px;
  background: linear-gradient(to top, var(--accent), transparent);
}
/* nothing picked yet: the handle asks to be moved */
.timeline:not(.picked) .handle {
  animation: nudge 2.2s ease-in-out infinite;
}
.timeline:not(.picked) .handle b {
  text-transform: uppercase;
  font-size: 10px;
  letter-spacing: 0.2em;
}
.track:hover .handle,
.dragging .handle,
.track:focus-within .handle {
  background: var(--accent);
  color: #fff;
  box-shadow: 0 0 0 6px rgba(255, 102, 0, 0.18);
  animation: none;
}
@keyframes nudge {
  0%,
  100% {
    transform: translateX(-50%);
    box-shadow: 0 0 0 0 rgba(255, 102, 0, 0.45);
  }
  50% {
    transform: translateX(calc(-50% - 12px));
    box-shadow: 0 0 0 8px rgba(255, 102, 0, 0);
  }
}

input[type='range'] {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  appearance: none;
  background: transparent;
  opacity: 0;
  cursor: grab;
}
.dragging input[type='range'] {
  cursor: grabbing;
}
/* a 1px thumb, so a year sits exactly under the pointer */
input[type='range']::-webkit-slider-runnable-track {
  height: 100%;
}
input[type='range']::-webkit-slider-thumb {
  appearance: none;
  width: 1px;
  height: 100%;
}
input[type='range']::-moz-range-thumb {
  width: 1px;
  height: 100%;
  border: 0;
}

.reset {
  flex: none;
  padding: 7px 14px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: none;
  color: var(--text);
  font: inherit;
  font-size: 10px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  cursor: pointer;
  transition: transform 0.25s ease, border-color 0.2s, color 0.2s, opacity 0.2s;
}
.reset:disabled {
  opacity: 0.3;
  cursor: default;
}
.reset:not(:disabled):hover {
  border-color: var(--accent);
  color: var(--accent);
  transform: scale(1.08);
}

@media (max-width: 760px) {
  .section {
    padding-top: 12px;
  }
  .help {
    font-size: 11px;
  }
  .year {
    font-size: 30px;
  }
  .rail {
    flex-direction: column;
    align-items: stretch;
    gap: 6px;
    padding: 4px 34px 10px;
    border-radius: 18px;
  }
  .track {
    flex: none;
    margin-right: 0;
  }
  .reset {
    align-self: center;
  }
  /* too many years for the width: label every second one */
  .ticks span:nth-child(even) b {
    visibility: hidden;
  }
}
@media (prefers-reduced-motion: reduce) {
  .timeline:not(.picked) .handle {
    animation: none;
  }
}
</style>

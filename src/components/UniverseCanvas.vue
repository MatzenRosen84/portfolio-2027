<script setup>
// Full-screen particle universe.
// Planets (site.json -> planets) are the sections, moons are the projects.
// The HTML links below are invisible hit areas that follow them on screen.
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { projectAsset } from '../content'
import { stage, yearOf } from '../fx/stage'
import { diveInto } from '../fx/dive'
import { planet as planetSound } from '../fx/audio'

const site = inject('site')
const projects = inject('projects')
const route = useRoute()
const router = useRouter()

const canvas = ref(null)
const planetEls = ref([])
const moonEls = ref([])
const pinEl = ref(null)
const ringEls = ref([])
const shipEl = ref(null)
// the small ship on the start page: same model as in the game, nose turned to +z
const SHIP = { url: `${import.meta.env.BASE_URL}content/game/x-wing.glb`, rotationY: -Math.PI / 2, length: 2.6 }

const planetOf = (path) => site.planets.findIndex((p) => p.to === path)
const sectionPath = (project) => `/${(project?.category || 'work').toLowerCase()}`

// one orbit per year around each section planet; same order as in universe.js
const rings = site.planets.flatMap((planet) =>
  [...new Set(projects.filter((p) => sectionPath(p) === planet.to).map(yearOf))].sort((a, b) => (b || 0) - (a || 0)).map((year) => ({ to: planet.to, year })),
)
// the five most recent cases get a bigger moon and a ring around it
const featured = new Set(
  projects
    .filter((p) => p.category === 'Work')
    .sort((a, b) => (yearOf(b) || 0) - (yearOf(a) || 0))
    .slice(0, site.featuredCases ?? 5)
    .map((p) => p.slug),
)
// Moons only carry a short name (the client), so a full section stays readable.
// The whole title shows on hover, or for all moons once a year is picked.
const shortName = (p) => (p.title.includes(' – ') ? p.title.split(' – ')[0] : p.client || p.title)
// a planet with "pin" in site.json shows a map marker on its own page
const pin = site.planets.find((p) => p.pin)?.pin
const degrees = (value, plus, minus) => `${Math.abs(value).toFixed(2)}° ${value >= 0 ? plus : minus}`
let universe
// a hovered planet lights up and holds its chord (audio.js)
const hoverPlanet = (i) => {
  universe?.setHoverPlanet(i)
  planetSound(i)
}


// what the camera should look at for the current page
const view = computed(() => {
  if (route.name === 'home') return { mode: 'home', planet: -1 }
  if (route.name === 'section') return { mode: 'section', planet: planetOf(route.path) }
  if (route.name === 'project') {
    const project = projects.find((p) => p.slug === route.params.slug)
    return { mode: 'project', planet: planetOf(sectionPath(project)), slug: project?.slug }
  }
  const planet = planetOf(route.path)
  return { mode: planet >= 0 ? 'page' : 'other', planet }
})

// header images start as a swarm at the moon (project) or planet (other pages)
function syncImage() {
  if (!universe) return
  const image = stage.image
  if (!image) return universe.hideImage()
  const source = view.value.slug ? { slug: view.value.slug } : { planet: view.value.planet }
  universe.showImage(image.el, image.src, source, { variant: image.variant, cell: image.cell })
}

onMounted(async () => {
  try {
    const { Universe } = await import('../fx/universe.js')
    if (!canvas.value) return // unmounted while the chunk was loading
    universe = new Universe(canvas.value, {
      planets: site.planets,
      sun: site.sun,
      moons: projects.map((p, index) => ({ index, slug: p.slug, to: sectionPath(p), tile: projectAsset(p.slug, p.tile), year: yearOf(p), featured: featured.has(p.slug) })),
      getPlanetEls: () => planetEls.value,
      getMoonEls: () => moonEls.value,
      getPinEl: () => pinEl.value,
      getRingEls: () => ringEls.value,
      getShipEl: () => shipEl.value,
    })
    universe.setEntered(stage.entered)
    universe.paused = route.name === 'play'
    universe.setView(view.value, true)
    stage.ready = true
    syncImage()
    fetchShip()
  } catch (err) {
    console.warn('Particle universe is off:', err)
  }
  stage.loaded = true
})

// The ship is 8 MB, so it is fetched only after the visitor has entered and
// the page has had a moment to settle.
let shipTimer
function fetchShip() {
  if (!universe || !stage.entered) return
  clearTimeout(shipTimer)
  shipTimer = setTimeout(() => universe?.loadShip(SHIP).catch((err) => console.warn('Ship model is off:', err)), 2500)
}

watch(view, (v) => universe?.setView(v))
watch(() => stage.image, syncImage, { flush: 'post' })
watch(() => stage.hover, (slug) => universe?.setHoverMoon(slug))
watch(() => [stage.year, stage.yearPosition], ([year, position]) => universe?.setYear(year, position))
watch(() => stage.dive, (slug) => universe?.setDive(slug))
watch(() => route.name, (name) => universe && (universe.paused = name === 'play'))
watch(() => stage.entered, (entered) => {
  universe?.setEntered(entered)
  fetchShip()
})
watch(() => stage.ringYear, (year) => universe?.setRingYear(year))
watch(() => route.fullPath, () => {
  stage.hover = null
  stage.dive = null
})

onBeforeUnmount(() => {
  clearTimeout(shipTimer)
  stage.ready = false
  universe?.dispose()
})
</script>

<template>
  <canvas ref="canvas" class="universe" aria-hidden="true"></canvas>

  <div v-if="pin" ref="pinEl" class="pin" :class="{ show: view.mode === 'page' && stage.ready }" aria-hidden="true">
    <i></i>
    <p>
      <b>{{ pin.label }}</b>
      <small>{{ degrees(pin.lat, 'N', 'S') }}, {{ degrees(pin.lon, 'E', 'W') }}</small>
    </p>
  </div>

  <nav class="bodies" :class="{ show: view.mode === 'home' && stage.ready }" aria-label="Sections">
    <div v-for="(planet, i) in site.planets" :key="planet.to" ref="planetEls" class="body planet" :style="{ '--n': i }">
      <RouterLink
        :to="planet.to"
        :tabindex="view.mode === 'home' ? 0 : -1"
        @pointerenter="hoverPlanet(i)"
        @pointerleave="hoverPlanet(-1)"
        @focus="hoverPlanet(i)"
        @blur="hoverPlanet(-1)"
      >
        <span v-letters class="name">{{ planet.label }}</span>
        <span v-if="planet.hint" v-letters class="hint">{{ planet.hint }}</span>
      </RouterLink>
    </div>
    <!-- the ship that circles the planets: hover it for the way into the game -->
    <div ref="shipEl" class="body ship">
      <RouterLink
        to="/play"
        tabindex="-1"
        aria-label="Let's play"
        @pointerenter="universe?.setHoverShip(true)"
        @pointerleave="universe?.setHoverShip(false)"
      >
        <span v-letters class="name">Let's play <i aria-hidden="true">→</i></span>
      </RouterLink>
    </div>
  </nav>

  <div class="rings" :class="{ show: view.mode === 'section' && stage.ready }" aria-hidden="true">
    <span v-for="ring in rings" :key="ring.to + ring.year" ref="ringEls"><i>{{ String(ring.year || '').slice(0, 2) }}</i>{{ String(ring.year || '').slice(2) }}</span>
  </div>

  <!-- one label per moon; they are also the keyboard path through a section -->
  <nav class="bodies" :class="{ show: view.mode === 'section' && stage.ready, dive: stage.dive, full: stage.year != null }" aria-hidden="true">
    <div
      v-for="project in projects"
      :key="project.slug"
      ref="moonEls"
      class="body moon"
      :class="{ active: stage.hover === project.slug, featured: featured.has(project.slug) }"
    >
      <a
        :href="`/projects/${project.slug}`"
        tabindex="-1"
        @click="diveInto(router, project.slug, $event)"
        @pointerenter="stage.hover = project.slug"
        @pointerleave="stage.hover = null"
        @focus="stage.hover = project.slug"
        @blur="stage.hover = null"
      >
        <span class="name">
          <span class="short">{{ shortName(project) }}</span>
          <span class="full">{{ project.title }}</span>
          <small v-if="project.year">{{ project.year }}</small>
        </span>
      </a>
    </div>
  </nav>
</template>

<style scoped>
.universe {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 0;
  pointer-events: none;
}
.bodies {
  position: fixed;
  inset: 0;
  /* same layer as <main>, which comes later and so stays on top: lists and the
     timeline win over moons that pass behind them */
  z-index: 1;
  pointer-events: none;
  opacity: 0;
  visibility: hidden;
  transition: opacity 0.6s ease, visibility 0.6s;
}
.bodies.show {
  opacity: 1;
  visibility: visible;
}
.bodies:not(.show) .body {
  visibility: hidden !important;
}
.body {
  position: absolute;
  top: 0;
  left: 0;
  width: 0;
  height: 0;
  will-change: transform;
}
/* round hit area the size of the planet / moon, label underneath */
.body a {
  position: absolute;
  left: calc(var(--r, 40px) * -1.15);
  top: calc(var(--r, 40px) * -1.15);
  width: calc(var(--r, 40px) * 2.3);
  height: calc(var(--r, 40px) * 2.3);
  border-radius: 50%;
  color: var(--text);
  text-align: center;
}
.bodies.show .body a {
  pointer-events: auto;
}
.name,
.hint {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  white-space: nowrap;
}
/* When the overview appears, the planet names come up from behind an edge,
   one planet after the other, each followed by its hint. */
.bodies.show .planet .name,
.bodies.show .planet .hint {
  animation: label-in 1s cubic-bezier(0.16, 1, 0.3, 1) backwards;
  animation-delay: calc(0.5s + var(--n, 0) * 90ms);
}
.bodies.show .planet .hint {
  animation-delay: calc(0.62s + var(--n, 0) * 90ms);
}
@keyframes label-in {
  from {
    opacity: 0;
    clip-path: inset(0 -30% 100% -30%);
    transform: translate(-50%, 70%);
  }
  to {
    clip-path: inset(-30%);
  }
}
.planet .name {
  top: calc(100% + 6px);
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.42em;
  margin-right: -0.42em;
  text-transform: uppercase;
  transition: letter-spacing 0.4s ease, color 0.3s;
}
.hint {
  top: calc(100% + 30px);
  font-family: 'Playfair Display', Georgia, serif;
  font-style: italic;
  font-size: 14px;
  color: var(--muted);
  opacity: 0;
  transition: opacity 0.3s;
}
.planet a:hover .name,
.planet a:focus-visible .name {
  letter-spacing: 0.6em;
  color: var(--accent);
}
.planet a:hover .hint,
.planet a:focus-visible .hint {
  opacity: 1;
}
/* The ship is marked as clickable: a steady ring with a soft glow around
   it, and two rings that keep running outwards from it. While it is hovered
   the running rings stop and the label takes over. */
.ship a {
  border: 1px solid rgba(255, 102, 0, 0.55);
  background: radial-gradient(circle, rgba(255, 102, 0, 0.16), rgba(255, 102, 0, 0) 68%);
  box-shadow: 0 0 22px rgba(255, 102, 0, 0.3), inset 0 0 14px rgba(255, 102, 0, 0.18);
  transition: border-color 0.25s, box-shadow 0.25s, transform 0.35s cubic-bezier(0.3, 1.6, 0.5, 1);
}
.ship a:hover {
  border-color: var(--accent);
  box-shadow: 0 0 30px rgba(255, 102, 0, 0.55), inset 0 0 18px rgba(255, 102, 0, 0.3);
  transform: scale(1.12);
}
.ship a::before,
.ship a::after {
  content: '';
  position: absolute;
  inset: -1px;
  border: 1.5px solid var(--accent);
  border-radius: 50%;
  opacity: 0;
  pointer-events: none;
  animation: beacon 2.4s ease-out infinite;
}
.ship a::after {
  animation-delay: 1.2s;
}
.ship a:hover::before,
.ship a:hover::after {
  animation: none;
}
@keyframes beacon {
  from {
    opacity: 0.95;
    transform: scale(1);
  }
  to {
    opacity: 0;
    transform: scale(2.6);
  }
}
.ship .name {
  top: calc(100% + 2px);
  padding: 7px 14px;
  border: 1px solid var(--accent);
  border-radius: 999px;
  background: rgba(5, 7, 15, 0.7);
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.24em;
  text-transform: uppercase;
  opacity: 0;
  transform: translateX(-50%) scale(0.8);
  transition: opacity 0.25s, transform 0.35s cubic-bezier(0.3, 1.6, 0.5, 1);
}
.ship .name i {
  font-style: normal;
  color: var(--accent);
}
.ship a:hover .name {
  opacity: 1;
  transform: translateX(-50%) scale(1);
}

/* year labels on the orbit rings */
.rings {
  position: fixed;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.6s ease;
}
.rings.show {
  opacity: 1;
}
.rings:not(.show) span {
  visibility: hidden !important;
}
.rings span {
  position: absolute;
  top: -7px;
  left: -14px;
  width: 28px;
  font-size: 10px;
  font-weight: 600;
  line-height: 14px;
  letter-spacing: 0.08em;
  text-align: center;
  color: var(--muted);
  background: var(--bg);
  border-radius: 7px;
  font-variant-numeric: tabular-nums;
  will-change: transform;
  transition: color 0.3s;
}
.rings span i {
  font-style: normal;
}
.rings span.on {
  color: var(--accent);
}
/* small screens: the rings are close together, so the labels shrink to two
   digits and only every second one shows (plus the highlighted one) */
@media (max-width: 760px) {
  .rings span {
    top: -5px;
    left: -8px;
    width: 16px;
    font-size: 8px;
    line-height: 10px;
    letter-spacing: 0;
    border-radius: 5px;
  }
  .rings span i {
    display: none;
  }
  .rings span:nth-child(even):not(.on) {
    display: none;
  }
}

/* moons carry no text; the title shows on hover, or for the few moons that
   remain once a year is picked */
.moon .name {
  top: calc(100% + 2px);
  width: max-content;
  max-width: 150px;
  white-space: normal;
  font-size: 11px;
  font-weight: 500;
  line-height: 1.3;
  color: #c9cddb;
  text-shadow: 0 0 6px var(--bg), 0 0 14px var(--bg);
  transform-origin: 50% 0;
  transition: transform 0.3s cubic-bezier(0.3, 1.6, 0.5, 1), color 0.2s, opacity 0.3s;
}
.moon .short {
  display: none;
}
.moon .name {
  opacity: 0;
}
.moon.active .name,
.bodies.full .moon .name {
  opacity: 1;
}
.moon .short {
  letter-spacing: 0.08em;
  text-transform: uppercase;
  font-size: 10px;
}
/* the latest cases: a thin orange orbit around the moon, brighter label */
.moon.featured a {
  box-shadow: 0 0 0 1px rgba(255, 102, 0, 0.55), 0 0 18px rgba(255, 102, 0, 0.18) inset;
}
.moon.featured .name {
  color: #fff;
  font-weight: 600;
}
.moon.featured .short {
  font-size: 11.5px;
}
.moon.featured .short::before {
  content: '';
  display: inline-block;
  width: 5px;
  height: 5px;
  margin: 0 6px 1px 0;
  border-radius: 50%;
  background: var(--accent);
}
.moon .name small {
  display: block;
  font-size: 10px;
  letter-spacing: 0.1em;
  color: var(--muted);
  opacity: 0;
  transition: opacity 0.2s;
}
.moon.active {
  z-index: 1;
}
.moon.active .name {
  color: #fff;
  transform: translateX(-50%) scale(1.3);
}
.moon.active .name small {
  opacity: 1;
}
/* flying into a moon: labels step aside */
.bodies.dive .moon .name {
  opacity: 0;
}
/* map pin on the globe */
.pin {
  position: fixed;
  top: 0;
  left: 0;
  z-index: 1;
  width: 0;
  height: 0;
  pointer-events: none;
  visibility: hidden;
  transition: opacity 0.5s ease;
}
.pin:not(.show) {
  display: none;
}
.pin i {
  position: absolute;
  left: -5px;
  top: -5px;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--accent);
  box-shadow: 0 0 12px var(--accent);
}
.pin i::after {
  content: '';
  position: absolute;
  inset: -1px;
  border: 1px solid var(--accent);
  border-radius: 50%;
  animation: ping 2.4s ease-out infinite;
}
/* a short line up to the label */
.pin p {
  position: absolute;
  left: 0;
  bottom: 12px;
  margin: 0;
  padding: 0 0 26px 12px;
  border-left: 1px solid var(--accent);
  white-space: nowrap;
  line-height: 1.3;
}
.pin b {
  display: block;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.3em;
  text-transform: uppercase;
}
.pin small {
  font-size: 11px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}
@keyframes ping {
  from {
    transform: scale(1);
    opacity: 0.9;
  }
  to {
    transform: scale(4.5);
    opacity: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .pin i::after {
    animation: none;
  }
}
@media (hover: none) {
  .hint {
    opacity: 1;
  }
}
</style>

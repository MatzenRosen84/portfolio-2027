<script setup>
// Full-screen particle universe.
// Planets (site.json -> planets) are the sections, moons are the projects.
// The HTML links below are invisible hit areas that follow them on screen.
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { projectAsset } from '../content'
import { stage, yearOf } from '../fx/stage'

const site = inject('site')
const projects = inject('projects')
const route = useRoute()
const router = useRouter()

const canvas = ref(null)
const planetEls = ref([])
const moonEls = ref([])
let universe

const planetOf = (path) => site.planets.findIndex((p) => p.to === path)
const sectionPath = (project) => `/${(project?.category || 'work').toLowerCase()}`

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
    universe = new Universe(canvas.value, {
      planets: site.planets,
      sun: site.sun,
      moons: projects.map((p, index) => ({ index, slug: p.slug, to: sectionPath(p), tile: projectAsset(p.slug, p.tile), year: yearOf(p) })),
      getPlanetEls: () => planetEls.value,
      getMoonEls: () => moonEls.value,
    })
    universe.setEntered(stage.entered)
    universe.setView(view.value, true)
    stage.ready = true
    syncImage()
  } catch (err) {
    console.warn('Particle universe is off:', err)
  }
  stage.loaded = true
})

// A click on a moon first flies the camera into it, then opens the project.
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
let diveTimer
function open(e, project) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return // new tab etc.
  e.preventDefault()
  if (stage.dive) return
  const go = () => router.push(`/projects/${project.slug}`)
  if (!universe || reduced) return go()
  stage.dive = project.slug
  diveTimer = setTimeout(go, 900)
}

watch(view, (v) => universe?.setView(v))
watch(() => stage.image, syncImage, { flush: 'post' })
watch(() => stage.hover, (slug) => universe?.setHoverMoon(slug))
watch(() => [stage.year, stage.yearPosition], ([year, position]) => universe?.setYear(year, position))
watch(() => stage.dive, (slug) => universe?.setDive(slug))
watch(() => stage.entered, (entered) => universe?.setEntered(entered))
watch(() => route.fullPath, () => {
  stage.hover = null
  stage.dive = null
})

onBeforeUnmount(() => {
  clearTimeout(diveTimer)
  stage.ready = false
  universe?.dispose()
})
</script>

<template>
  <canvas ref="canvas" class="universe" aria-hidden="true"></canvas>

  <nav class="bodies" :class="{ show: view.mode === 'home' && stage.ready }" aria-label="Sections">
    <div v-for="(planet, i) in site.planets" :key="planet.to" ref="planetEls" class="body planet">
      <RouterLink
        :to="planet.to"
        :tabindex="view.mode === 'home' ? 0 : -1"
        @pointerenter="universe?.setHoverPlanet(i)"
        @pointerleave="universe?.setHoverPlanet(-1)"
        @focus="universe?.setHoverPlanet(i)"
        @blur="universe?.setHoverPlanet(-1)"
      >
        <span v-letters class="name">{{ planet.label }}</span>
        <span v-if="planet.hint" class="hint">{{ planet.hint }}</span>
      </RouterLink>
    </div>
  </nav>

  <!-- one label per moon; they are also the keyboard path through a section -->
  <nav class="bodies" :class="{ show: view.mode === 'section' && stage.ready, dive: stage.dive }" aria-label="Projects">
    <div
      v-for="project in projects"
      :key="project.slug"
      ref="moonEls"
      class="body moon"
      :class="{ active: stage.hover === project.slug }"
    >
      <a
        :href="`/projects/${project.slug}`"
        :tabindex="view.mode === 'section' ? 0 : -1"
        @click="open($event, project)"
        @pointerenter="stage.hover = project.slug"
        @pointerleave="stage.hover = null"
        @focus="stage.hover = project.slug"
        @blur="stage.hover = null"
      >
        <span class="name">{{ project.title }}<small v-if="project.year">{{ project.year }}</small></span>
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
/* every moon carries its project title; the hovered one is blown up */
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
.bodies.dive .name {
  opacity: 0;
}
@media (hover: none) {
  .hint {
    opacity: 1;
  }
}
</style>

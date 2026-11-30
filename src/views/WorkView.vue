<script setup>
// Section page (Work, Labs): the camera dives into the planet and every
// project is a moon on the orbit ring of its year (see UniverseCanvas.vue).
// The timeline at the bottom runs from the oldest year on the left to the
// newest on the right, with every project as a small picture above its year.
// Hovering one lights up its moon, a click flies into it.
import { computed, inject, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { projectAsset } from '../content'
import { diveInto } from '../fx/dive'
import { stage, yearOf } from '../fx/stage'

// label on the timeline: the client, or for older projects the part of the
// title before the dash, or the title itself
const shortName = (p) => p.client || (p.title.includes(' – ') ? p.title.split(' – ')[0] : p.title)

const site = inject('site')
const projects = inject('projects')
const route = useRoute()
const router = useRouter()

const planet = computed(() => site.planets.find((p) => p.to === route.path))
const all = computed(() => projects.filter((p) => `/${(p.category || '').toLowerCase()}` === route.path))

// Every year between the first and the last project, also the empty ones.
// A year gets as much of the line as it has projects ("room"), so its tiles
// fit next to each other.
const years = computed(() => {
  const found = all.value.map(yearOf).filter(Boolean)
  if (!found.length) return []
  const first = Math.min(...found)
  const last = Math.max(...found)
  return Array.from({ length: last - first + 1 }, (_, i) => {
    const year = first + i
    const items = all.value.filter((p) => yearOf(p) === year)
    return { year, items, room: items.length || 0.6 }
  })
})
const room = computed(() => years.value.reduce((sum, y) => sum + y.room, 0))
const hovered = computed(() => all.value.find((p) => p.slug === stage.hover))

// The label of the hovered project sits right above its tile, also when the
// hover comes from the moon. Tiles grow from their bottom edge, so the bottom
// and the middle of a tile stay put while it blows up.
const timeline = ref(null)
const label = ref(null) // { x, y } on screen
const TILE_GROWN = 25 * 2.3
watch(
  () => stage.hover,
  (slug) => {
    const tile = slug && timeline.value?.querySelector(`a[data-slug="${CSS.escape(slug)}"]`)
    if (!tile) return (label.value = null)
    const r = tile.getBoundingClientRect()
    const x = Math.min(Math.max(r.left + r.width / 2, 130), window.innerWidth - 130)
    label.value = { x, y: r.bottom - TILE_GROWN - 12 }
  },
)

function enter(p) {
  stage.hover = p.slug
  stage.ringYear = yearOf(p)
}
function leave() {
  stage.hover = null
  stage.ringYear = null
}
onBeforeUnmount(leave)
</script>

<template>
  <section class="section" :class="{ diving: stage.dive }">
    <div class="panel">
      <h1 v-letters>{{ planet?.label }}</h1>
      <p v-if="planet?.hint" v-letters class="hint">{{ planet.hint }}</p>
    </div>

    <div class="bottom">
      <p v-if="hovered && label" class="label" :style="{ left: `${label.x}px`, top: `${label.y}px` }" aria-hidden="true">
        <b>{{ hovered.title }}</b>
        <span>{{ [hovered.year, hovered.client, hovered.studio].filter(Boolean).join(' · ') }}</span>
      </p>

      <nav ref="timeline" class="timeline" :aria-label="`${planet?.label} projects by year`">
        <div class="line" :style="{ minWidth: `${Math.round(room * 46)}px` }">
          <div v-for="(y, n) in years" :key="y.year" class="year" :class="{ empty: !y.items.length, lit: stage.ringYear === y.year }" :style="{ flexGrow: y.room, '--n': n }">
            <div class="tiles">
              <a
                v-for="(p, m) in y.items"
                :key="p.slug"
                :style="{ '--m': m }"
                :href="`/projects/${p.slug}`"
                :class="{ active: stage.hover === p.slug }"
                :data-slug="p.slug"
                :aria-label="`${p.title}, ${p.year}`"
                @click="diveInto(router, p.slug, $event)"
                @pointerenter="enter(p)"
                @pointerleave="leave"
                @focus="enter(p)"
                @blur="leave"
              >
                <img :src="projectAsset(p.slug, p.tile)" alt="" loading="lazy" decoding="async" />
                <span class="who" aria-hidden="true">{{ shortName(p) }}</span>
              </a>
            </div>
            <i></i>
            <b>{{ y.year }}</b>
          </div>
        </div>
      </nav>
    </div>
  </section>
</template>

<style scoped>
.section {
  position: relative;
  height: calc(100svh - 64px);
  min-height: 460px;
  padding: 72px var(--gutter) 0;
  pointer-events: none;
  transition: opacity 0.4s ease;
}
.section.diving {
  opacity: 0;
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

.bottom {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 14px;
}
/* name of the hovered project, placed above its tile */
.label {
  position: fixed;
  z-index: 5;
  display: flex;
  flex-direction: column;
  align-items: center;
  width: max-content;
  max-width: 250px;
  margin: 0;
  padding: 7px 12px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 10px;
  background: rgba(5, 7, 15, 0.86);
  backdrop-filter: blur(6px);
  text-align: center;
  transform: translate(-50%, -100%);
  pointer-events: none;
  animation: pop 0.25s cubic-bezier(0.3, 1.6, 0.5, 1);
}
.label b {
  font-size: 13px;
  font-weight: 600;
  line-height: 1.3;
}
.label span {
  margin-top: 2px;
  font-size: 10px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--muted);
}
@keyframes pop {
  from {
    opacity: 0;
    transform: translate(-50%, -90%) scale(0.85);
  }
}

/* the line itself, with a tick and a label per year */
.timeline {
  /* extra room at the top, so a blown-up tile is not cut off */
  margin-top: -70px;
  padding: 70px calc(var(--gutter) + 30px) 0;
  overflow-x: auto;
  overflow-y: hidden;
  pointer-events: none;
  scrollbar-width: none;
}
.line {
  position: relative;
  display: flex;
  height: 66px; /* one row of tiles above the line, the year below */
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
.year {
  position: relative;
  flex: 1 1 0;
  min-width: 0;
}
.year > i {
  position: absolute;
  left: calc(50% - 0.5px);
  bottom: 19px;
  width: 1px;
  height: 7px;
  background: rgba(255, 255, 255, 0.45);
  transition: background 0.2s, height 0.2s;
}
.year > b {
  position: absolute;
  left: 50%;
  bottom: 0;
  transform: translateX(-50%);
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.12em;
  line-height: 1;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
  transition: color 0.2s;
}
.year.empty > b,
.year.empty > i {
  opacity: 0.4;
}
.year.lit > b {
  color: var(--accent);
}
.year.lit > i {
  height: 11px;
  background: var(--accent);
}
/* projects of the year, side by side above its tick */
.tiles {
  position: absolute;
  left: 50%;
  bottom: 32px;
  display: flex;
  gap: 4px;
  transform: translateX(-50%);
  pointer-events: auto;
}
.tiles a {
  position: relative;
  display: block;
  flex: none;
  width: 40px;
  height: 25px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.05);
  opacity: 0.8;
  transform-origin: 50% 100%;
  transition: transform 0.35s cubic-bezier(0.3, 1.7, 0.5, 1), border-color 0.2s, opacity 0.2s, box-shadow 0.2s;
}
/* client (or short name) of the project, slanted upwards from its tile so
   neighbours do not run into each other */
.who {
  position: absolute;
  left: 50%;
  bottom: calc(100% + 5px);
  max-width: 84px;
  overflow: hidden;
  font-size: 8px;
  font-weight: 600;
  letter-spacing: 0.1em;
  line-height: 1.2;
  text-overflow: ellipsis;
  text-transform: uppercase;
  white-space: nowrap;
  color: var(--muted);
  transform: rotate(-52deg);
  transform-origin: 0 100%;
  pointer-events: none;
  transition: opacity 0.15s;
}
/* the blown-up tile shows the full card instead */
.tiles a.active .who,
.tiles a:hover .who,
.tiles a:focus-visible .who {
  opacity: 0;
}
.tiles img {
  border-radius: 3px;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
/* hovered here, or its moon is hovered: the tile blows up */
.tiles a.active,
.tiles a:hover,
.tiles a:focus-visible {
  z-index: 2;
  opacity: 1;
  border-color: var(--accent);
  transform: scale(2.3);
  box-shadow: 0 0 0 2px rgba(255, 102, 0, 0.2), 0 6px 18px rgba(0, 0, 0, 0.6);
}

@media (max-width: 760px) {
  .section {
    padding-top: 60px;
  }
  .timeline {
    pointer-events: auto; /* scrolls sideways on small screens */
  }
  .tiles a {
    width: 36px;
    height: 22px;
  }
}
</style>

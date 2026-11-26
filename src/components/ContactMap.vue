<script setup>
// Line map of Cologne for the contact page: the Rhine and the main roads,
// a marker where I live, and a round "lens" with the streets around it.
// The lines come from public/content/site/cologne-map.json (OpenStreetMap).
import { onMounted, ref } from 'vue'
import { loadJson } from '../content'

const map = ref(null)

onMounted(async () => {
  try {
    map.value = await loadJson('site/cologne-map.json')
  } catch (err) {
    console.warn('Map is off:', err)
  }
})
</script>

<template>
  <div class="map">
    <template v-if="map">
      <svg class="city" :viewBox="`0 0 ${map.city.width} ${map.city.height}`" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <path class="roads" :d="map.city.roads" />
        <path class="motorway" :d="map.city.motorway" />
        <path class="river" :d="map.city.river" />
        <text class="place" x="330" y="92">Cologne</text>
        <text class="water" x="540" y="330">Rhine</text>
        <g :transform="`translate(${map.city.home[0]} ${map.city.home[1]})`">
          <circle class="ping" r="5" />
          <circle class="ping late" r="5" />
          <circle class="dot" r="4.5" />
        </g>
      </svg>

      <figure class="lens">
        <svg :viewBox="`0 0 ${map.local.size} ${map.local.size}`" aria-hidden="true">
          <path class="streets" :d="map.local.streets" />
          <path class="street" :d="map.local.street" pathLength="1" />
        </svg>
        <figcaption>{{ map.local.name }}</figcaption>
      </figure>

      <a class="credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">{{ map.attribution }}</a>
    </template>
  </div>
</template>

<style scoped>
.map {
  position: relative;
  height: min(46vh, 420px);
  min-height: 260px;
  overflow: hidden;
  /* fades into the page at the bottom */
  mask-image: linear-gradient(to bottom, #000 72%, transparent);
}
.city {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  animation: appear 1.4s ease both;
}
path {
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
  vector-effect: non-scaling-stroke;
}
.roads {
  stroke: rgba(159, 182, 255, 0.22);
  stroke-width: 1;
}
.motorway {
  stroke: rgba(159, 182, 255, 0.5);
  stroke-width: 1.5;
}
.river {
  stroke: #3f86ff;
  stroke-width: 7;
  opacity: 0.75;
  filter: drop-shadow(0 0 8px rgba(63, 134, 255, 0.8));
}
text {
  fill: var(--muted);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.42em;
  text-transform: uppercase;
}
.water {
  fill: #6fa5ff;
  font-family: 'Playfair Display', Georgia, serif;
  font-style: italic;
  font-weight: 400;
  font-size: 13px;
  letter-spacing: 0.1em;
  text-transform: none;
}
.dot {
  fill: var(--accent);
}
.ping {
  fill: none;
  stroke: var(--accent);
  stroke-width: 1.5;
  vector-effect: non-scaling-stroke;
  transform-box: fill-box;
  transform-origin: center;
  animation: ping 2.6s ease-out infinite;
}
.ping.late {
  animation-delay: 1.3s;
}

/* the neighbourhood, seen through a round lens */
.lens {
  position: absolute;
  top: 50%;
  right: max(var(--gutter), 9%);
  width: min(250px, 34vw);
  aspect-ratio: 1;
  margin: 0;
  border: 1px solid var(--accent);
  border-radius: 50%;
  background: rgba(5, 7, 15, 0.82);
  box-shadow: 0 0 0 6px rgba(255, 102, 0, 0.1), 0 0 40px rgba(5, 7, 15, 0.9);
  transform: translateY(-54%);
  overflow: hidden;
  transition: transform 0.45s cubic-bezier(0.3, 1.6, 0.5, 1);
  animation: appear 1s ease 0.5s both;
}
.lens:hover {
  transform: translateY(-54%) scale(1.12);
}
.lens svg {
  display: block;
  width: 100%;
  height: 100%;
}
.streets {
  stroke: rgba(159, 182, 255, 0.55);
  stroke-width: 1.2;
}
.street {
  stroke: var(--accent);
  stroke-width: 3.5;
  filter: drop-shadow(0 0 5px rgba(255, 102, 0, 0.9));
  stroke-dasharray: 1;
  animation: draw 1.6s ease 1s both;
}
figcaption {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 17%;
  text-align: center;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.3em;
  margin-right: -0.3em;
  text-transform: uppercase;
  color: #fff;
  text-shadow: 0 0 8px var(--bg), 0 0 8px var(--bg);
}
.credit {
  position: absolute;
  right: var(--gutter);
  bottom: 22%;
  font-size: 10px;
  color: var(--muted);
}
.credit:hover {
  color: var(--text);
}
@keyframes appear {
  from {
    opacity: 0;
  }
}
@keyframes draw {
  from {
    stroke-dashoffset: 1;
  }
  to {
    stroke-dashoffset: 0;
  }
}
@keyframes ping {
  from {
    transform: scale(1);
    opacity: 0.9;
  }
  to {
    transform: scale(7);
    opacity: 0;
  }
}
@media (max-width: 700px) {
  .lens {
    top: auto;
    bottom: 26%;
    right: var(--gutter);
    width: 132px;
    transform: none;
  }
  .lens:hover {
    transform: scale(1.1);
  }
  figcaption {
    font-size: 8px;
    bottom: 12%;
  }
  .credit {
    left: var(--gutter);
    right: auto;
  }
}
@media (prefers-reduced-motion: reduce) {
  .ping,
  .street,
  .city,
  .lens {
    animation: none;
  }
}
</style>

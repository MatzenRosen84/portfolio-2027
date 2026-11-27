<script setup>
import { computed, inject, nextTick, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { stage } from './fx/stage'
import { LEAVE, reveal } from './fx/reveal'
import SiteHeader from './components/SiteHeader.vue'
import SiteFooter from './components/SiteFooter.vue'
import UniverseCanvas from './components/UniverseCanvas.vue'
import IntroGate from './components/IntroGate.vue'

const route = useRoute()
const projects = inject('projects')
const main = ref(null)

// Every page builds up element by element and clears away the same way
// (src/fx/reveal.js). The first page does so when the visitor has entered.
function pageIn(el, done) {
  if (stage.entered) reveal(el, 'in')
  done()
}
function pageOut(el, done) {
  reveal(el, 'out')
  setTimeout(done, LEAVE)
}
watch(
  () => stage.entered,
  (entered) => entered && nextTick(() => reveal(main.value, 'in')),
)

// One back button for every page: a project leads back to its section
// (Work or Labs), everything else to the overview.
const back = computed(() => {
  if (route.name === 'home') return null
  if (route.name === 'project') {
    const category = projects.find((p) => p.slug === route.params.slug)?.category || 'Work'
    return { to: `/${category.toLowerCase()}`, label: category }
  }
  return { to: '/', label: 'Overview' }
})
</script>

<template>
  <UniverseCanvas />
  <SiteHeader />
  <main ref="main">
    <RouterLink v-if="back" :to="back.to" class="button back" :class="{ hide: stage.dive }">
      <span class="arrow left" aria-hidden="true">←</span>
      <span v-letters>{{ back.label }}</span>
    </RouterLink>
    <RouterView v-slot="{ Component, route: r }">
      <Transition :css="false" mode="out-in" @enter="pageIn" @leave="pageOut">
        <component :is="Component" :key="r.path" />
      </Transition>
    </RouterView>
  </main>
  <SiteFooter v-if="!['home', 'section', 'play'].includes(route.name)" />
  <IntroGate />
</template>

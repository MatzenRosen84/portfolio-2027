<script setup>
import { computed, inject } from 'vue'
import { useRoute } from 'vue-router'
import { stage } from './fx/stage'
import SiteHeader from './components/SiteHeader.vue'
import SiteFooter from './components/SiteFooter.vue'
import UniverseCanvas from './components/UniverseCanvas.vue'
import IntroGate from './components/IntroGate.vue'

const route = useRoute()
const projects = inject('projects')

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
  <main>
    <RouterLink v-if="back" :to="back.to" class="button back" :class="{ hide: stage.dive }">
      <span class="arrow left" aria-hidden="true">←</span>
      <span v-letters>{{ back.label }}</span>
    </RouterLink>
    <RouterView v-slot="{ Component, route: r }">
      <Transition name="page" mode="out-in">
        <component :is="Component" :key="r.path" />
      </Transition>
    </RouterView>
  </main>
  <SiteFooter v-if="!['home', 'section', 'play'].includes(route.name)" />
  <IntroGate />
</template>

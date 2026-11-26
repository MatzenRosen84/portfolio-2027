<script setup>
import { useRoute } from 'vue-router'
import SiteHeader from './components/SiteHeader.vue'
import SiteFooter from './components/SiteFooter.vue'
import UniverseCanvas from './components/UniverseCanvas.vue'
import IntroGate from './components/IntroGate.vue'

const route = useRoute()
</script>

<template>
  <UniverseCanvas />
  <SiteHeader />
  <main>
    <RouterView v-slot="{ Component, route: r }">
      <Transition name="page" mode="out-in">
        <component :is="Component" :key="r.path" />
      </Transition>
    </RouterView>
  </main>
  <SiteFooter v-if="route.name !== 'home' && route.name !== 'section'" />
  <IntroGate />
</template>

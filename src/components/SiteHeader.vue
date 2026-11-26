<script setup>
import { inject } from 'vue'
import SoundToggle from './SoundToggle.vue'

const site = inject('site')
</script>

<template>
  <header class="site-header">
    <RouterLink to="/" class="brand"><span v-letters>{{ site.name }}</span></RouterLink>
    <nav aria-label="Main">
      <RouterLink v-for="item in site.nav" :key="item.to" v-letters :to="item.to">{{ item.label }}</RouterLink>
    </nav>
    <SoundToggle />
  </header>
</template>

<style scoped>
.site-header {
  position: sticky;
  top: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 24px;
  height: 64px;
  padding: 0 var(--gutter);
  background: linear-gradient(to bottom, rgba(5, 7, 15, 0.85), rgba(5, 7, 15, 0));
  pointer-events: none;
}
.site-header > * {
  pointer-events: auto;
}
.brand {
  margin-right: auto;
  color: var(--text);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.3em;
  text-transform: uppercase;
}
nav {
  display: flex;
  gap: 22px;
  font-size: 11px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
}
nav a {
  color: var(--muted);
  transition: color 0.2s;
}
nav a:hover,
nav a.router-link-active {
  color: var(--text);
}
@media (max-width: 560px) {
  .site-header {
    gap: 12px;
  }
  .brand {
    letter-spacing: 0.12em;
  }
  nav {
    gap: 12px;
    font-size: 10px;
    letter-spacing: 0.1em;
  }
}
</style>

<script setup>
import { inject } from 'vue'

const site = inject('site')
</script>

<template>
  <footer class="site-footer">
    <span>© {{ site.name }} {{ site.year || new Date().getFullYear() }}</span>
    <a :href="`mailto:${site.email}`">{{ site.email }}</a>
    <RouterLink to="/imprint">Imprint</RouterLink>
  </footer>
</template>

<style scoped>
.site-footer {
  position: relative;
  z-index: 1;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px 28px;
  margin-top: 96px;
  padding: 28px var(--gutter);
  font-size: 11px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--muted);
}
a {
  color: var(--muted);
}
a:hover {
  color: var(--text);
}
</style>

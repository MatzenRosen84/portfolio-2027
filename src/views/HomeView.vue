<script setup>
// The start page is the universe itself (see UniverseCanvas.vue).
// This view only adds the greeting on top of it.
import { inject } from 'vue'

const site = inject('site')
</script>

<template>
  <section class="home">
    <div class="greeting">
      <p v-letters class="role">{{ site.role }}</p>
      <h1 v-letters>
        <template v-for="(line, i) in site.hero.headline" :key="i"><br v-if="i" />{{ line }}</template>
      </h1>
    </div>
    <p class="note">{{ site.hero.note }}</p>
    <RouterLink to="/imprint" class="imprint">Imprint</RouterLink>
  </section>
</template>

<style scoped>
.home {
  position: relative;
  height: calc(100svh - 64px);
  min-height: 420px;
  pointer-events: none;
}
.greeting {
  position: absolute;
  left: var(--gutter);
  bottom: 56px;
  max-width: 30ch;
}
.role {
  margin: 0 0 10px;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.42em;
  text-transform: uppercase;
  color: var(--muted);
}
h1 {
  margin: 0;
  font-size: clamp(20px, 2.4vw, 30px);
  font-weight: 400;
  line-height: 1.4;
}
.note {
  position: absolute;
  left: 50%;
  bottom: 24px;
  margin: 0;
  transform: translateX(-50%);
  font-family: 'Playfair Display', Georgia, serif;
  font-style: italic;
  font-size: 15px;
  color: var(--muted);
  animation: breathe 3.5s ease-in-out infinite;
}
.imprint {
  position: absolute;
  right: var(--gutter);
  bottom: 24px;
  font-size: 12px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--muted);
  pointer-events: auto;
}
.imprint:hover {
  color: var(--text);
}
@keyframes breathe {
  50% {
    opacity: 0.35;
  }
}
@media (max-width: 760px) {
  .greeting {
    top: 20px;
    bottom: auto;
  }
  .note {
    left: var(--gutter);
    transform: none;
  }
}
</style>

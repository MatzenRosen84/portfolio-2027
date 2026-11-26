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
    </div>
    <p class="note">{{ site.hero.note }}</p>
    <div class="corner">
      <RouterLink to="/play" class="button play"><span class="arrow" aria-hidden="true">▸</span><span v-letters>Let's play</span></RouterLink>
      <RouterLink v-letters to="/imprint" class="imprint">Imprint</RouterLink>
    </div>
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
  margin: 0;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.42em;
  text-transform: uppercase;
  color: var(--muted);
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
.corner {
  position: absolute;
  right: var(--gutter);
  bottom: 18px;
  display: flex;
  align-items: center;
  gap: 20px;
  pointer-events: auto;
}
.play {
  padding: 8px 14px;
  font-size: 10px;
}
.imprint {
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

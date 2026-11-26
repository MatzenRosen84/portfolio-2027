<script setup>
import { inject } from 'vue'

const site = inject('site')
</script>

<template>
  <section class="container contact">
    <h1 v-letters>{{ site.contact.headline }}</h1>
    <p class="subline">{{ site.contact.subline }}</p>

    <p class="eyebrow">Email</p>
    <p class="mail">
      <a v-letters :href="`mailto:${site.email}`">{{ site.email }}</a>
    </p>

    <p class="eyebrow">Elsewhere</p>
    <ul>
      <li v-for="s in site.social" :key="s.url">
        <a :href="s.url" target="_blank" rel="noopener">{{ s.label }}</a>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.contact {
  padding-top: 96px;
  max-width: 820px;
}
h1 {
  margin: 0;
  font-size: clamp(30px, 4vw, 46px);
  text-transform: uppercase;
}
.subline {
  margin: 4px 0 48px;
  font-size: 20px;
  color: var(--muted);
}
.mail {
  margin: 0 0 40px;
  font-size: clamp(20px, 3vw, 30px);
}
ul {
  display: flex;
  gap: 24px;
  margin: 0;
  padding: 0;
  list-style: none;
}
a:hover {
  text-decoration: underline;
}
</style>

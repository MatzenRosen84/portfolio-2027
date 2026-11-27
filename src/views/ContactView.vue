<script setup>
import { inject } from 'vue'
import ContactMap from '../components/ContactMap.vue'

const site = inject('site')
</script>

<template>
  <div>
    <ContactMap />

    <section class="container contact">
      <h1 v-letters>{{ site.contact.headline }}</h1>
      <p class="subline">{{ site.contact.subline }}</p>

      <div class="grid">
        <div>
          <p v-letters class="eyebrow">Email</p>
          <p class="mail">
            <a v-letters :href="`mailto:${site.email}`">{{ site.email }}</a>
          </p>
        </div>
        <div v-if="site.contact.address">
          <p v-letters class="eyebrow">Address</p>
          <address>
            <template v-for="(line, i) in site.contact.address" :key="i"><br v-if="i" />{{ line }}</template>
          </address>
        </div>
      </div>

      <p v-letters class="eyebrow">Elsewhere</p>
      <ul>
        <li v-for="s in site.social" :key="s.url">
          <a :href="s.url" class="button" target="_blank" rel="noopener">
            <span v-letters>{{ s.label }}</span><span class="arrow" aria-hidden="true">↗</span>
          </a>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.grid {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 72px;
  margin-bottom: 40px;
}
address {
  font-style: normal;
  font-size: 17px;
  line-height: 1.55;
}
.contact {
  padding-top: 24px;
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
  margin: 0;
  font-size: clamp(20px, 3vw, 30px);
}
ul {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  margin: 10px 0 0;
  padding: 0;
  list-style: none;
}
.mail a:hover {
  color: #fff;
}
</style>

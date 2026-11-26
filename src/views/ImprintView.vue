<script setup>
import { onMounted, ref } from 'vue'
import { loadText } from '../content'

// The imprint is kept as plain HTML in public/content/imprint.html
const html = ref('')

onMounted(async () => {
  try {
    html.value = await loadText('imprint.html')
  } catch {
    html.value = '<p>The imprint could not be loaded.</p>'
  }
})
</script>

<template>
  <section class="container imprint">
    <div class="prose" lang="de" v-html="html"></div>
  </section>
</template>

<style scoped>
.imprint {
  padding-top: 72px;
  max-width: 860px;
  font-size: 15px;
}
</style>

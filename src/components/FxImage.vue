<script setup>
// Header image drawn by the particle universe: this component only reserves
// the space and tells the universe which picture to form inside it.
// Without WebGL the plain image is shown.
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { stage } from '../fx/stage'

const props = defineProps({
  src: { type: String, required: true },
  alt: { type: String, default: '' },
  // 'blocks' (default), 'hologram' (glowing dots with scan lines) or
  // 'signal' (dots with rings running outwards)
  variant: { type: String, default: 'blocks' },
  // size of one particle in px, 0 = default
  cell: { type: Number, default: 0 },
})

const el = ref(null)
let entry

onMounted(() => {
  entry = { el: el.value, src: props.src, variant: props.variant, cell: props.cell }
  stage.image = entry
})

onBeforeUnmount(() => {
  if (stage.image === entry) stage.image = null
})
</script>

<template>
  <div ref="el" class="fx-image" :class="{ live: stage.ready }">
    <img :src="src" :alt="alt" />
  </div>
</template>

<style scoped>
.fx-image {
  position: relative;
  overflow: hidden;
}
img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
/* kept in the page for screen readers and search engines, drawn by WebGL */
.live img {
  opacity: 0;
}
</style>

<script setup>
// Renders the "blocks" array of a project from projects.json.
// Block types: text, image, video, youtube, gallery, button
import { projectAsset } from '../content'

const props = defineProps({
  slug: { type: String, required: true },
  blocks: { type: Array, default: () => [] },
})

const src = (file) => projectAsset(props.slug, file)
const isInternal = (href) => href.startsWith('/')
</script>

<template>
  <div class="blocks">
    <template v-for="(block, i) in blocks" :key="i">
      <!-- text comes from your own projects.json, so plain HTML is fine here -->
      <div v-if="block.type === 'text'" class="prose" v-html="block.html"></div>

      <img
        v-else-if="block.type === 'image'"
        :src="src(block.src)"
        :alt="block.alt || ''"
        loading="lazy"
        decoding="async"
      />

      <video
        v-else-if="block.type === 'video' && block.loop"
        :src="src(block.src)"
        autoplay
        muted
        loop
        playsinline
      ></video>
      <video
        v-else-if="block.type === 'video'"
        :src="src(block.src)"
        :poster="src(block.poster)"
        controls
        playsinline
        preload="metadata"
      ></video>

      <div v-else-if="block.type === 'youtube'" class="embed">
        <iframe
          :src="`https://www.youtube-nocookie.com/embed/${block.id}`"
          title="YouTube video"
          loading="lazy"
          allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          allowfullscreen
        ></iframe>
      </div>

      <div
        v-else-if="block.type === 'gallery'"
        class="gallery"
        :style="{ '--cols': block.columns || 2, '--aspect': block.aspect || 'auto' }"
      >
        <template v-for="(item, j) in block.items" :key="j">
          <video v-if="item.type === 'video'" :src="src(item.src)" autoplay muted loop playsinline></video>
          <img v-else :src="src(item.src)" :alt="item.alt || ''" loading="lazy" decoding="async" />
        </template>
      </div>

      <p v-else-if="block.type === 'button'" class="button-row">
        <RouterLink v-if="isInternal(block.href)" :to="block.href" class="button">
          <span v-letters>{{ block.label }}</span><span class="arrow" aria-hidden="true">→</span>
        </RouterLink>
        <a v-else :href="block.href" class="button" target="_blank" rel="noopener">
          <span v-letters>{{ block.label }}</span><span class="arrow" aria-hidden="true">↗</span>
        </a>
      </p>
    </template>
  </div>
</template>

<style scoped>
.blocks > * {
  margin: 0 0 28px;
}
.blocks > img,
.blocks > video {
  display: block;
  width: 100%;
  height: auto;
  background: #000;
}
.embed {
  position: relative;
  aspect-ratio: 16 / 9;
}
.embed iframe {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border: 0;
}
.gallery {
  display: grid;
  grid-template-columns: repeat(var(--cols), 1fr);
  gap: 12px;
}
.gallery img,
.gallery video {
  display: block;
  width: 100%;
  height: 100%;
  aspect-ratio: var(--aspect);
  object-fit: cover;
}
.button-row {
  margin-bottom: 12px;
}
.button-row + .button-row {
  margin-top: -16px;
}
@media (max-width: 760px) {
  .gallery {
    grid-template-columns: repeat(min(var(--cols), 2), 1fr);
  }
}
</style>

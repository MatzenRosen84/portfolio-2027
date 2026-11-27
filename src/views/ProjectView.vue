<script setup>
import { computed, inject, watchEffect } from 'vue'
import ContentBlocks from '../components/ContentBlocks.vue'
import FxImage from '../components/FxImage.vue'
import { projectAsset } from '../content'

const props = defineProps({ slug: { type: String, required: true } })
const site = inject('site')
const projects = inject('projects')

const project = computed(() => projects.find((p) => p.slug === props.slug))
// previous / next stay inside the same category (Work or Labs)
const siblings = computed(() => projects.filter((p) => p.category === project.value?.category))
const index = computed(() => siblings.value.indexOf(project.value))
const prev = computed(() => (index.value > 0 ? siblings.value[index.value - 1] : null))
const next = computed(() => (index.value >= 0 ? siblings.value[index.value + 1] || null : null))
const listPath = computed(() => `/${(project.value?.category || 'work').toLowerCase()}`)

const meta = computed(() => {
  const p = project.value
  if (!p) return []
  return [
    { label: 'Client', values: p.client ? [p.client] : [] },
    { label: 'Studio', values: p.studio ? [p.studio] : [] },
    { label: 'Tech', values: p.tech || [] },
    { label: 'Type', values: p.type || [] },
    { label: 'Year', values: p.year ? [p.year] : [] },
    { label: 'Award', values: p.award ? [p.award] : [] },
  ].filter((m) => m.values.length)
})

watchEffect(() => {
  document.title = project.value ? `${project.value.title} – ${site.name}` : `Not found – ${site.name}`
})
</script>

<template>
  <article v-if="project">
    <FxImage v-if="project.header" :key="project.slug" class="header" :src="projectAsset(project.slug, project.header)" />

    <div class="container layout">
      <aside>
        <div v-for="m in meta" :key="m.label" class="meta">
          <p v-letters class="eyebrow">{{ m.label }}</p>
          <p v-for="v in m.values" :key="v">{{ v }}</p>
        </div>
      </aside>

      <div class="body">
        <p v-letters class="eyebrow">{{ project.category }}</p>
        <h1 v-letters>{{ project.title }}</h1>
        <ContentBlocks :slug="project.slug" :blocks="project.blocks" />
      </div>
    </div>

    <nav class="container pager" aria-label="Projects">
      <RouterLink v-if="prev" :to="`/projects/${prev.slug}`" class="prev">
        <span v-letters class="eyebrow">Previous project</span>
        <strong v-letters>{{ prev.title }}</strong>
      </RouterLink>
      <span v-else></span>
      <RouterLink :to="listPath" class="button all"><span v-letters>All {{ project.category }}</span></RouterLink>
      <RouterLink v-if="next" :to="`/projects/${next.slug}`" class="next">
        <span v-letters class="eyebrow">Next project</span>
        <strong v-letters>{{ next.title }}</strong>
      </RouterLink>
      <span v-else></span>
    </nav>
  </article>

  <div v-else class="container missing">
    <h1 v-letters>Project not found</h1>
  </div>
</template>

<style scoped>
.header {
  height: min(70vh, 640px);
}
.layout {
  display: grid;
  grid-template-columns: 220px minmax(0, 1fr);
  gap: 56px;
  padding-top: 56px;
  max-width: 1180px;
}
aside {
  text-align: right;
  font-size: 14px;
  line-height: 1.6;
}
.meta {
  margin-bottom: 28px;
}
.meta p {
  margin: 0;
}
h1 {
  margin: 0 0 28px;
  font-size: clamp(26px, 3.2vw, 38px);
}
.pager {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 24px;
  margin-top: 72px;
  padding-top: 32px;
  padding-bottom: 8px;
  border-top: 1px solid var(--line);
  max-width: 1180px;
}
.pager a {
  color: var(--text);
}
.pager a:hover strong {
  color: var(--accent);
}
.pager .eyebrow {
  display: block;
}
/* previous / next: the title swells like the other links */
.pager strong {
  display: inline-block;
  font-weight: 500;
  transition: color 0.2s, transform 0.35s cubic-bezier(0.3, 1.6, 0.5, 1);
  transform-origin: 0 50%;
}
.pager .next strong {
  transform-origin: 100% 50%;
}
.pager a:hover strong {
  transform: scale(1.08);
}
.pager .next {
  text-align: right;
}
.missing {
  padding: 120px var(--gutter);
}
@media (max-width: 860px) {
  .layout {
    grid-template-columns: 1fr;
    gap: 32px;
    padding-top: 32px;
  }
  .body {
    order: -1;
  }
  aside {
    text-align: left;
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 0 24px;
  }
  .header {
    height: 42vh;
  }
  .pager {
    grid-template-columns: 1fr 1fr;
  }
  .pager .all {
    grid-column: 1 / -1;
    grid-row: 2;
    justify-self: center;
  }
}
</style>

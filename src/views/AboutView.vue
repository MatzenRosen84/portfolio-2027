<script setup>
import { inject } from 'vue'
import { siteAsset } from '../content'
import FxImage from '../components/FxImage.vue'

const site = inject('site')
const about = site.about
</script>

<template>
  <div>
    <section class="intro">
      <FxImage class="portrait" :src="siteAsset(about.image)" :alt="about.headline" variant="hologram" :cell="4" />
      <div class="container">
        <div class="intro-text">
          <h1 v-letters>{{ about.headline }}</h1>
          <p v-letters class="subline">{{ about.subline }}</p>
          <p v-letters class="lead">{{ about.intro }}</p>
          <dl>
            <template v-for="f in about.facts" :key="f.label">
              <dt>{{ f.label }}</dt>
              <dd>{{ f.value }}</dd>
            </template>
          </dl>
        </div>
      </div>
    </section>

    <section class="container block">
      <h2 v-letters>Career</h2>
      <ol class="career">
        <li v-for="job in about.career" :key="job.period">
          <p class="period">{{ job.period }}<br />{{ job.location }}</p>
          <div>
            <h3 v-letters>{{ job.role }}</h3>
            <p class="company">
              <a v-if="job.url" :href="job.url" target="_blank" rel="noopener">{{ job.company }}</a>
              <template v-else>{{ job.company }}</template>
            </p>
            <p v-if="job.text" class="text">{{ job.text }}</p>
          </div>
        </li>
      </ol>
    </section>

    <section class="container block">
      <h2 v-letters>Skills</h2>
      <div class="skills">
        <div v-for="group in about.skills" :key="group.title">
          <h3 v-letters>{{ group.title }}</h3>
          <ul class="tags">
            <li v-for="item in group.items" :key="item">{{ item }}</li>
          </ul>
        </div>
      </div>
    </section>

    <section class="container block two">
      <div>
        <h2 v-letters>Languages</h2>
        <ul class="plain">
          <li v-for="l in about.languages" :key="l.name">
            <strong>{{ l.name }}</strong><span>{{ l.level }}</span>
          </li>
        </ul>
      </div>
      <div>
        <h2 v-letters>Awards</h2>
        <ul class="plain">
          <li v-for="a in about.awards" :key="a.name">
            <strong>{{ a.name }}</strong><span>{{ a.detail }}</span>
          </li>
        </ul>
      </div>
    </section>
  </div>
</template>

<style scoped>
.intro {
  position: relative;
  display: flex;
  align-items: center;
  min-height: min(80vh, 700px);
  padding: 64px 0;
}
.portrait {
  position: absolute;
  inset: 0;
}
.intro .container {
  position: relative;
  display: flex;
  justify-content: flex-end;
  pointer-events: none;
}
.intro-text {
  width: min(100%, 520px);
}
h1 {
  margin: 0;
  font-size: clamp(30px, 4vw, 46px);
  text-transform: uppercase;
  letter-spacing: 0.02em;
}
.subline {
  margin: 4px 0 24px;
  color: var(--muted);
  font-size: 19px;
}
.lead {
  margin: 0 0 28px;
}
dl {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 8px 20px;
  margin: 0;
  font-size: 15px;
}
dt {
  font-weight: 600;
}
dd {
  margin: 0;
  color: #d6d6d6;
}
.block {
  padding-top: 80px;
  max-width: 1080px;
}
h2 {
  margin: 0 0 32px;
  font-size: 28px;
}
h3 {
  margin: 0;
  font-size: 18px;
}
.career {
  margin: 0;
  padding: 0;
  list-style: none;
}
.career li {
  display: grid;
  grid-template-columns: 200px 1fr;
  gap: 32px;
  padding: 22px 0;
  border-top: 1px solid var(--line);
}
.period {
  margin: 0;
  font-size: 14px;
  color: var(--muted);
}
.company {
  margin: 2px 0 0;
  font-weight: 600;
}
.text {
  margin: 10px 0 0;
  max-width: 62ch;
  font-size: 15px;
  color: #c4c4c4;
}
.skills {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 36px 48px;
}
.skills h3 {
  margin-bottom: 14px;
  font-size: 16px;
  font-weight: 600;
}
.two {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 48px;
}
.plain {
  margin: 0;
  padding: 0;
  list-style: none;
}
.plain li {
  display: flex;
  justify-content: space-between;
  gap: 24px;
  padding: 10px 0;
  border-top: 1px solid var(--line);
  font-size: 15px;
}
.plain strong {
  font-weight: 600;
}
.plain span {
  color: var(--muted);
  text-align: right;
}
@media (max-width: 760px) {
  .intro {
    display: block;
    min-height: 0;
    padding: 0 0 8px;
  }
  .portrait {
    position: relative;
    inset: auto;
    height: 56vh;
    margin-bottom: 32px;
  }
  .career li {
    grid-template-columns: 1fr;
    gap: 8px;
  }
  .skills,
  .two {
    grid-template-columns: 1fr;
  }
  .block {
    padding-top: 56px;
  }
}
</style>

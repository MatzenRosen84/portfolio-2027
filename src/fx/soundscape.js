// Connects what happens on the site to the sounds in audio.js: hovering and
// pressing links, moons and thumbnails, and the camera flights between pages.
// (Planets call audio.planet() themselves, see UniverseCanvas.vue.)
import { watch } from 'vue'
import { stage } from './stage'
import * as audio from './audio'

export function installSoundscape(router, projects) {
  const control = (e) => e.target.closest?.('a, button, .entry')
  let last = null

  document.addEventListener('pointerover', (e) => {
    const el = control(e)
    if (el === last) return
    last = el
    // planets, moons and thumbnails have their own, fuller sound
    if (el && !el.closest('.bodies, .tiles')) audio.tick()
  })
  document.addEventListener('pointerdown', (e) => control(e) && audio.click())
  window.addEventListener('pointermove', (e) => audio.mouse(e.clientX / window.innerWidth, e.clientY / window.innerHeight), { passive: true })

  // a project under the cursor (moon or thumbnail): its own note
  watch(
    () => stage.hover,
    (slug) => {
      const index = projects.findIndex((p) => p.slug === slug)
      if (index >= 0) audio.pluck(5 + (index % 10))
    },
  )

  watch(
    () => stage.dive,
    (slug) => slug && audio.swoosh('dive'),
  )
  router.afterEach((to, from) => {
    if (!from.name || to.path === from.path) return
    if (to.name === 'project' && from.name === 'section') return // the dive has already been heard
    audio.swoosh(to.name === 'home' ? 'back' : 'planet')
  })
}

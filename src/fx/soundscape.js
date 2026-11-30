// Connects what happens on the site to the sounds in audio.js: hovering and
// pressing links, moons and thumbnails, and the camera flights between pages.
// (Planets call audio.planet() themselves, see UniverseCanvas.vue.)
import { watch } from 'vue'
import { stage } from './stage'
import * as audio from './audio'

export function installSoundscape(router, projects) {
  const control = (e) => e.target.closest?.('a, button, .entry')
  let last = null
  let turn = 0

  document.addEventListener('pointerover', (e) => {
    const el = control(e)
    if (el === last) return
    last = el
    // planets, moons and thumbnails are handled below and in UniverseCanvas.vue
    if (el && !el.closest('.bodies, .tiles')) audio.brush(turn++)
  })
  document.addEventListener('pointerdown', (e) => control(e) && audio.click())
  window.addEventListener('pointermove', (e) => audio.mouse(e.clientX / window.innerWidth, e.clientY / window.innerHeight), { passive: true })

  // a project under the cursor (moon or thumbnail): a short breath of air
  watch(
    () => stage.hover,
    (slug) => {
      const index = projects.findIndex((p) => p.slug === slug)
      if (index >= 0) audio.brush(index)
    },
  )

  watch(
    () => stage.dive,
    (slug) => slug && audio.swoosh('dive'),
  )
  router.afterEach((to, from) => {
    // the game has its own music; the two fade into each other
    audio.setMode(to.name === 'play' ? 'game' : 'site')
    if (!from.name || to.path === from.path) return
    if (to.name === 'project' && from.name === 'section') return // the dive has already been heard
    audio.swoosh(to.name === 'home' ? 'back' : 'planet')
  })
}

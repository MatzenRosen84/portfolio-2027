// Small shared state between the pages and the WebGL universe.
import { shallowReactive } from 'vue'

// "2019/2020" counts as 2019
export const yearOf = (project) => parseInt(project.year, 10) || null

export const stage = shallowReactive({
  loaded: false, // the universe has started, or failed and the site runs without it
  ready: false, // true once the universe is running
  entered: false, // the visitor has passed the intro (IntroGate.vue)
  image: null, // { el, src } of the header image the particles should form
  hover: null, // slug of the project whose moon is hovered
  dive: null, // slug of the moon the camera is flying into before its page opens
  year: null, // year picked on the timeline, null = all
  yearPosition: 0, // where that year sits on the timeline, 0..1
})

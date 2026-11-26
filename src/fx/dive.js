// Opening a project from a section page: the camera first flies into the
// project's moon, then the page opens. Used by the moons and the thumbnails.
import { stage } from './stage'

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
let timer

export function diveInto(router, slug, event) {
  if (event) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button) return // new tab etc.
    event.preventDefault()
  }
  if (stage.dive) return
  const go = () => router.push(`/projects/${slug}`)
  if (!stage.ready || reduced) return go()
  stage.dive = slug
  clearTimeout(timer)
  timer = setTimeout(go, 900)
}

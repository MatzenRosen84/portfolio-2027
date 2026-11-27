// Pages build up and clear away element by element: headlines rise out of a
// mask, everything else rises and grows a little, one after the other.
// reveal() only numbers the elements; the motion itself is in style.css
// (".rv-in" / ".rv-out").
const TARGETS = 'h1, h2, h3, h4, p, li, figure, img, video, form, .button, .launch, .keys, .tags, .meta, .card, .timeline'
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

export const LEAVE = reduced ? 0 : 420 // ms a page takes to clear, see ".rv-out"

export function reveal(root, direction = 'in') {
  if (reduced || !root?.querySelectorAll) return
  const picked = []
  for (const el of root.querySelectorAll(TARGETS)) {
    // the outermost match moves as one piece (a card, a list of tags ...)
    if (picked.length && picked[picked.length - 1].contains(el)) continue
    const style = getComputedStyle(el)
    // elements that are placed with a transform keep it, so they are left out
    if (style.transform !== 'none' || style.position === 'fixed' || style.display === 'inline') continue
    picked.push(el)
  }
  // only what can be seen takes a place in the row; the rest follows at once
  let place = 0
  for (const el of picked) {
    // timelines build up piece by piece instead of rising as a block
    el.dataset.rv = el.matches('.timeline') ? 'line' : el.matches('h1, h2') ? 'mask' : 'rise'
    el.style.setProperty('--i', Math.min(place, 14))
    if (el.getBoundingClientRect().top < window.innerHeight * 1.1) place++
  }
  root.classList.remove('rv-in', 'rv-out')
  void root.offsetWidth // start the animations again
  root.classList.add(direction === 'out' ? 'rv-out' : 'rv-in')
  clearTimeout(root._rv)
  if (direction !== 'out') root._rv = setTimeout(() => root.classList.remove('rv-in'), 3600)
}

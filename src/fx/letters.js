// v-letters: the cursor is a small black hole for text.
// Letters close to it are pulled in, shrink and spin; when the cursor moves
// on they jump back into place (the bounce is the CSS transition in style.css).
//
// Text inside a link or button stays where it is, so it can always be read and
// clicked. There the letters under the cursor swell instead.
const RADIUS = 130
const GROW_RADIUS = 90
const roots = new Set()
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

let mx = -9999
let my = -9999
let queued = false

// Turn one text node into word and letter spans. Words stay together so
// lines break as before.
function build(source) {
  const out = []
  const letters = []
  for (const part of source.node.nodeValue.split(/(\s+)/)) {
    if (!part) continue
    if (/^\s+$/.test(part)) {
      out.push(document.createTextNode(' '))
      continue
    }
    const word = document.createElement('span')
    word.className = 'lw'
    for (const ch of Array.from(part)) {
      const span = document.createElement('span')
      span.className = 'lc'
      span.textContent = ch
      word.append(span)
      letters.push({ el: span, on: false, spin: Math.random() < 0.5 ? -1 : 1 })
    }
    out.push(word)
  }
  if (!out.length) out.push(document.createTextNode(''))
  source.value = source.node.nodeValue
  source.out = out
  source.letters = letters
}

const collect = (el) => (el._letters = el._sources.flatMap((s) => s.letters))

// Vue keeps writing to its own text nodes, which are taken out of the page
// here. They are kept as the source, so a changed text can be picked up.
function split(el) {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  const sources = []
  while (walker.nextNode()) if (walker.currentNode.nodeValue.trim()) sources.push({ node: walker.currentNode })
  for (const source of sources) {
    build(source)
    source.node.replaceWith(...source.out)
  }
  el._sources = sources
  el._grow = !!el.closest('a, button')
  collect(el)
}

function refresh(el) {
  let changed = false
  for (const source of el._sources || []) {
    if (source.node.nodeValue === source.value) continue
    const old = source.out
    build(source)
    old[0].before(...source.out)
    old.forEach((node) => node.remove())
    changed = true
  }
  if (changed) collect(el)
}

function release(letter) {
  letter.on = false
  letter.el.classList.remove('pull')
  letter.el.style.transform = ''
  letter.el.style.opacity = ''
}

function frame() {
  queued = false
  for (const el of roots) {
    const radius = el._grow ? GROW_RADIUS : RADIUS
    const r = el.getBoundingClientRect()
    const near = mx > r.left - radius && mx < r.right + radius && my > r.top - radius && my < r.bottom + radius
    if (!near) {
      if (el._hot) el._letters.forEach((l) => l.on && release(l))
      el._hot = false
      continue
    }
    el._hot = true
    // Resting positions come from layout offsets, which ignore transforms.
    // (Measuring the moving letter itself would feed back into the pull.)
    const parent = el._letters[0]?.el.offsetParent
    if (!parent) continue
    const pr = parent.getBoundingClientRect()
    const ox = pr.left + parent.clientLeft
    const oy = pr.top + parent.clientTop
    for (const l of el._letters) {
      const dx = mx - (ox + l.el.offsetLeft + l.el.offsetWidth / 2)
      const dy = my - (oy + l.el.offsetTop + l.el.offsetHeight / 2)
      const d = Math.hypot(dx, dy)
      if (d < radius) {
        const pull = (1 - d / radius) ** 2
        l.on = true
        l.el.classList.add('pull')
        if (el._grow) {
          l.el.style.transform = `translateY(${(-pull * 2).toFixed(1)}px) scale(${(1 + pull * 0.6).toFixed(3)})`
        } else {
          l.el.style.transform = `translate(${(dx * pull * 0.92).toFixed(1)}px, ${(dy * pull * 0.92).toFixed(1)}px) rotate(${(pull * 80 * l.spin).toFixed(1)}deg) scale(${(1 - pull * 0.8).toFixed(3)})`
          l.el.style.opacity = (1 - pull * 0.55).toFixed(2)
        }
      } else if (l.on) {
        release(l)
      }
    }
  }
}

function queue() {
  if (queued) return
  queued = true
  requestAnimationFrame(frame)
}

if (!reduced) {
  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'touch') return
      mx = e.clientX
      my = e.clientY
      queue()
    },
    { passive: true },
  )
  window.addEventListener('scroll', queue, { passive: true })
  document.documentElement.addEventListener('pointerleave', () => {
    mx = my = -9999
    queue()
  })
}

export const letters = {
  mounted(el) {
    if (reduced) return
    split(el)
    roots.add(el)
  },
  updated(el) {
    // the text changed (e.g. another year on the timeline)
    if (!reduced) refresh(el)
  },
  unmounted(el) {
    roots.delete(el)
  },
}

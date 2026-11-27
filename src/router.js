import { createRouter, createWebHistory } from 'vue-router'
import { watch } from 'vue'
import HomeView from './views/HomeView.vue'
import { stage } from './fx/stage'
import { diveInto } from './fx/dive'

export function createSiteRouter(site, projects) {
  const router = createRouter({
    history: createWebHistory(import.meta.env.BASE_URL),
    routes: [
      { path: '/', name: 'home', component: HomeView },
      // one section per project category; add a planet in site.json for each
      { path: '/:section(work|labs)', name: 'section', component: () => import('./views/WorkView.vue') },
      { path: '/projects/:slug', name: 'project', component: () => import('./views/ProjectView.vue'), props: true },
      { path: '/about', name: 'about', component: () => import('./views/AboutView.vue'), meta: { title: 'About' } },
      { path: '/contact', name: 'contact', component: () => import('./views/ContactView.vue'), meta: { title: 'Contact' } },
      { path: '/play', name: 'play', component: () => import('./views/PlayView.vue'), meta: { title: 'Signal Run' } },
      { path: '/imprint', name: 'imprint', component: () => import('./views/ImprintView.vue'), meta: { title: 'Imprint' } },
      { path: '/:rest(.*)*', name: 'not-found', component: () => import('./views/NotFoundView.vue'), meta: { title: 'Not found' } },
    ],
    scrollBehavior(to, from, saved) {
      return saved || { top: 0 }
    },
  })

  router.afterEach((to) => {
    if (to.name === 'project') return // ProjectView sets its own title
    const title = to.meta.title || (to.name === 'section' && to.path[1].toUpperCase() + to.path.slice(2))
    document.title = title ? `${title} – ${site.name}` : `${site.name} – ${site.role}`
  })

  arriveViaOverview(router, projects)
  return router
}

// A link straight to a section or project still begins at the overview: the
// visitor enters, sees the whole system for a second, and is then flown to
// the page the link points at. The address bar shows the linked page all the
// while, so a reload or a copied link keeps working.
function arriveViaOverview(router, projects) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  // search engines never press Enter; they get the linked page right away
  const robot = /bot|crawl|spider|slurp|preview/i.test(navigator.userAgent)
  if (reduced || robot) return

  let first = true
  let target = null
  router.beforeEach((to) => {
    if (!first) return
    first = false
    if (!['section', 'project', 'about', 'contact'].includes(to.name)) return
    target = to
    return { path: '/', replace: true }
  })

  router.isReady().then(() => {
    if (!target) return
    history.replaceState(history.state, '', router.resolve(target.fullPath).href)
    const at = (name) => router.currentRoute.value.name === name // false once the visitor went elsewhere
    const stop = watch(
      () => stage.entered,
      (entered) => {
        if (!entered) return
        stop()
        setTimeout(() => {
          if (!at('home')) return
          const project = target.name === 'project' && projects.find((p) => p.slug === target.params.slug)
          if (!project) return router.replace(target.fullPath)
          // a project: first to its planet, then into its moon
          router.replace(`/${(project.category || 'work').toLowerCase()}`)
          setTimeout(() => at('section') && diveInto(router, project.slug), 1300)
        }, 1000)
      },
    )
  })
}

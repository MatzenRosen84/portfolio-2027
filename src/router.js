import { createRouter, createWebHistory } from 'vue-router'
import HomeView from './views/HomeView.vue'

export function createSiteRouter(site) {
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

  return router
}

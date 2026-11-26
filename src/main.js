import { createApp } from 'vue'
import '@fontsource-variable/montserrat'
import '@fontsource/playfair-display/400-italic.css'
import './style.css'
import App from './App.vue'
import { createSiteRouter } from './router'
import { loadJson } from './content'
import { letters } from './fx/letters'

// All content lives in /public/content. Both files are small, so they are
// loaded once before the app starts and handed to every component.
Promise.all([loadJson('site.json'), loadJson('projects.json')])
  .then(([site, projectData]) => {
    const projects = projectData.projects.filter((p) => !p.hidden)
    const app = createApp(App)
    app.provide('site', site)
    app.provide('projects', projects)
    app.directive('letters', letters)
    app.use(createSiteRouter(site))
    app.mount('#app')
  })
  .catch((err) => {
    console.error(err)
    document.getElementById('app').innerHTML =
      '<p style="padding:2rem;font-family:sans-serif;color:#fff">Content could not be loaded. Check public/content/site.json and projects.json for syntax errors.</p>'
  })

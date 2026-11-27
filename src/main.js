import { createApp } from 'vue'
import '@fontsource-variable/montserrat'
import '@fontsource/playfair-display/400-italic.css'
import './style.css'
import App from './App.vue'
import { createSiteRouter } from './router'
import { loadJson } from './content'
import { letters } from './fx/letters'
import { installSoundscape } from './fx/soundscape'

// All content lives in /public/content. Both files are small, so they are
// loaded once before the app starts and handed to every component.
const show = (text) =>
  (document.getElementById('app').innerHTML = `<p style="padding:2rem;font-family:sans-serif;color:#fff">${text}</p>`)

Promise.all([loadJson('site.json'), loadJson('projects.json')])
  .then(
    ([site, projectData]) => {
      const projects = projectData.projects.filter((p) => !p.hidden)
      const app = createApp(App)
      app.provide('site', site)
      app.provide('projects', projects)
      app.directive('letters', letters)
      const router = createSiteRouter(site, projects)
      app.use(router)
      installSoundscape(router, projects)
      app.mount('#app')
    },
    (err) => {
      console.error(err)
      show('Content could not be loaded. Check public/content/site.json and projects.json for syntax errors.')
    },
  )
  // anything else is a fault in the site itself, not in the content files
  .catch((err) => {
    console.error(err)
    show('The site could not start. The browser console has the details.')
  })

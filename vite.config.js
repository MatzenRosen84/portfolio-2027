import fs from 'node:fs'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// Stand-in for public/api/scores.php while developing (npm run dev has no
// PHP). Same answers, scores go to .scores.dev.json. Not part of the build.
function devScores() {
  const file = '.scores.dev.json'
  const read = () => {
    try {
      return JSON.parse(fs.readFileSync(file, 'utf8'))
    } catch {
      return []
    }
  }
  return {
    name: 'dev-scores',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/scores.php', (req, res) => {
        const send = (data, status = 200) => {
          res.statusCode = status
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify(data))
        }
        if (req.method !== 'POST') return send({ scores: read().slice(0, 20) })
        let body = ''
        req.on('data', (chunk) => (body += chunk))
        req.on('end', () => {
          try {
            const input = JSON.parse(body)
            const name = String(input.name || '').trim().slice(0, 20)
            if (!name) return send({ error: 'Please enter a name' }, 400)
            const entry = { name, comment: String(input.comment || '').trim().slice(0, 100), score: Math.floor(input.score) || 0, date: new Date().toISOString().slice(0, 10) }
            const scores = [...read(), entry].sort((a, b) => b.score - a.score).slice(0, 200)
            fs.writeFileSync(file, JSON.stringify(scores))
            send({ scores: scores.slice(0, 20), rank: scores.indexOf(entry) + 1 })
          } catch {
            send({ error: 'Bad request' }, 400)
          }
        })
      })
    },
  }
}

// "npm run check" compiles the code into a throw-away folder without copying
// the 1 GB of content, and leaves dist alone (it may be mid-upload).
const checkOnly = process.env.CHECK_ONLY === '1'

export default defineConfig({
  plugins: [vue(), devScores()],
  build: checkOnly ? { outDir: 'node_modules/.check', copyPublicDir: false } : {},
})

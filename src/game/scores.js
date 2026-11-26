// Leaderboard. Scores live on the server (public/api/scores.php). If that
// cannot be reached, e.g. on a host without PHP, they are kept in this
// browser only, and the page says so.
const URL = import.meta.env.BASE_URL + 'api/scores.php'
const KEY = 'scores'

function localScores() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || []
  } catch {
    return []
  }
}

async function call(options) {
  const res = await fetch(URL, options)
  const data = await res.json()
  if (!res.ok) throw Object.assign(new Error(data.error || 'Could not save'), { refused: true })
  return data
}

// -> { scores: [{ name, comment, score, date }], remote }
export async function loadScores() {
  try {
    return { ...(await call()), remote: true }
  } catch {
    return { scores: localScores(), remote: false }
  }
}

// entry: { name, comment, score, time, kills }
export async function saveScore(entry) {
  try {
    const data = await call({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(entry) })
    return { ...data, remote: true }
  } catch (err) {
    if (err.refused) throw err // the server answered and said no
    const scores = [...localScores(), { name: entry.name, comment: entry.comment, score: entry.score, date: new Date().toISOString().slice(0, 10) }]
      .sort((a, b) => b.score - a.score)
      .slice(0, 20)
    try {
      localStorage.setItem(KEY, JSON.stringify(scores))
    } catch {
      // private mode: the list just does not survive a reload
    }
    return { scores, remote: false }
  }
}

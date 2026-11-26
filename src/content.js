const base = import.meta.env.BASE_URL + 'content/'
const isExternal = (file) => /^(https?:)?\/\//.test(file)

export async function loadJson(name) {
  const res = await fetch(base + name)
  if (!res.ok) throw new Error(`${name}: ${res.status}`)
  return res.json()
}

export async function loadText(name) {
  const res = await fetch(base + name)
  if (!res.ok) throw new Error(`${name}: ${res.status}`)
  return res.text()
}

// File names in projects.json are relative to public/content/projects/<slug>/
export function projectAsset(slug, file) {
  if (!file) return null
  return isExternal(file) ? file : `${base}projects/${slug}/${encodeURI(file)}`
}

// File names in site.json are relative to public/content/site/
export function siteAsset(file) {
  if (!file) return null
  return isExternal(file) ? file : `${base}site/${encodeURI(file)}`
}

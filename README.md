# matthiasrosenthal.de

Portfolio site. Vue 3 + Vite, no backend. All content sits in `public/content`.

## Run it

```
npm install
npm run dev       # local preview at http://localhost:5173
npm run build     # writes the finished site to dist/
```

Upload the contents of `dist/` to the web server. The included `.htaccess`
makes direct links such as `/projects/wacom` work on Apache.

## Content

```
public/content/
  site.json          name, navigation, planets, hero, about/CV, contact, footer links
  imprint.html       imprint text
  projects.json      all projects, in the order they appear on the site
  site/              hero image, portrait, logo, favicon
  projects/<slug>/   images and videos of one project
```

Content is read when the page loads, so text changes in the JSON files show
up after a reload. They also work directly on the server without a new build.

### Add a project

1. Create a folder `public/content/projects/my-project/` and put the media in it.
2. Add an entry to `projects.json`:

```json
{
  "slug": "my-project",
  "title": "Client – Project name",
  "category": "Work",
  "year": "2026",
  "client": "Client",
  "studio": "Bora Studios",
  "award": "FWA",
  "tech": ["Unity", "Arduino"],
  "type": ["Installation"],
  "tile": "tile.jpg",
  "tileVideo": "teaser.mp4",
  "header": "header.jpg",
  "blocks": [
    { "type": "video", "src": "video.mp4", "poster": "poster.jpg" },
    { "type": "text", "html": "<h2>Headline</h2><p>Some text.</p>" },
    { "type": "image", "src": "image-01.jpg", "alt": "What the picture shows" },
    { "type": "video", "src": "loop.mp4", "loop": true },
    { "type": "gallery", "columns": 2, "aspect": "16/9", "items": [
      { "type": "image", "src": "image-02.jpg" },
      { "type": "video", "src": "loop-2.mp4" }
    ] },
    { "type": "youtube", "id": "m6yJ0TKfDEw" },
    { "type": "button", "label": "See more", "href": "https://example.com" }
  ]
}
```

Only `slug`, `title` and `blocks` are required. File names are relative to the
project folder; full URLs work too. `category` decides which planet it orbits
(`Work` or `Labs`). Set `"hidden": true` to keep a project in
the file without showing it.

Tiles are shown 16:9. Keep images at 2000 px width or less.

### Planets

The start page is a particle universe. Every planet is a link to a section and
is defined in `site.json` under `planets`:

```json
{ "label": "Work", "hint": "Client projects", "to": "/work", "color": "#ffb27a", "radius": 10, "position": [-30, 5, 0], "ring": true }
```

`position` is x, y, z in scene units with the sun at 0, 0, 0. On portrait
screens the layout is turned by 90 degrees automatically.

## WebGL

Everything is in `src/fx/universe.js` (three.js points, motion in the vertex
shaders):

- stars, dust, sun
- planets: the sections. `/work` and `/labs` dive into their planet.
- moons: one per project, orbiting the planet of its `category` and wearing
  the project's tile image. Click a moon or a name in the list to open it.
- timeline: the slider at the bottom of a section picks a year (taken from
  `year` in `projects.json`). Moons of other years fade, and the sky turns
  while you scrub. Projects without a year only show under "All".
- image cloud: on a project page the moon's particles fly out and assemble
  into the header image as small blocks that react to the cursor. Use it on
  any page with `<FxImage src="..." />` (one per page).

Other effects:

- `src/components/IntroGate.vue` – loading bar, then the Enter button. Enter
  starts the ambient sound (browsers need a click for that) and flies the
  camera in. "Enter without sound" skips the sound.
- `src/fx/letters.js` – `v-letters` on any text element: letters near the
  cursor are pulled in and bounce back. Inside a link or button they stay in
  place and swell instead, so links remain readable and clickable.
- Planets and moons keep their shape under the cursor; it only draws a thin
  stream of particles out of them (`uTrail` in `src/fx/universe.js`). Stars
  and dust are still pushed aside.
- Work / Labs: every moon carries its project title. The timeline is a filter,
  drag the handle to a year and the other moons disappear. A click on a moon
  flies the camera into it before the project opens.
- `src/fx/ambient.js` and `src/fx/sound.js` – the ambient drone, generated in
  the browser (no audio file). The icon in the header switches it.
- `<FxImage variant="hologram" :cell="5" />` – header image as glowing dots
  (used for the portrait on the About page).
- The sun's position is `sun.position` in `site.json`.

Without WebGL the site still works: Work and Labs show a plain project list,
header images are normal images. With "reduce motion" switched on, everything
slows down, the image appears at once and the fly-in to a moon is skipped.
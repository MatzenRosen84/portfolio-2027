// Particle universe behind the whole site.
//
//   sun            centre of the start page
//   planets        one per section (site.json -> planets)
//   moons          one per project, orbiting the planet of its category
//   image cloud    square particles that leave a moon / planet and assemble
//                  into the header image of the current page
//
// Everything is drawn as points. Motion happens in the vertex shaders, the
// CPU only moves the camera, the orbits and a few uniforms.
import * as THREE from 'three'
import { isLand, onSphere } from './earth'

const POINT_VERT = /* glsl */ `
uniform float uTime;
uniform vec2 uMouse;      // cursor in normalised device coords
uniform float uForce;     // how hard the cursor pushes
uniform float uAspect;
uniform float uScale;     // world units -> pixels at distance 1
uniform float uMaxSize;
uniform float uDim;
uniform float uTravel;    // timeline position, turns the sky
uniform float uWarp;      // how fast the timeline is being scrubbed
uniform float uOrbit;     // > 0 for stars and dust (slow drift)
uniform float uLit;       // 1 = shade like a sphere lit from one side
uniform float uTrail;     // 1 = solid body: the cursor only draws a stream out of it
uniform float uHover;
uniform float uSizeMul;
uniform vec3 uColor;
uniform vec3 uSun;        // position of the sun, planets are lit from there

attribute float aSeed;
attribute float aSize;
#ifdef MOON
attribute vec2 aUv;
varying vec2 vUv;
#endif

varying float vAlpha;
varying vec3 vColor;

void main() {
  vec3 p = position;
  float sky = min(uOrbit, 1.0);

  float a = (uTime * 0.015 * uOrbit + uTravel * 0.5 * sky) * (0.3 + aSeed);
  float c = cos(a), s = sin(a);
  p.xz = mat2(c, -s, s, c) * p.xz;
  p.y += sin(uTime * 0.25 + aSeed * 40.0) * 0.7 * uOrbit;

  // hovered bodies breathe
  p *= 1.0 + uHover * 0.07 * (0.5 + 0.5 * sin(aSeed * 60.0 + uTime * 3.0));

  vec4 world = modelMatrix * vec4(p, 1.0);
  vec4 mv = viewMatrix * world;
  vec4 clip = projectionMatrix * mv;

  // Stars and dust are pushed away from the cursor in screen space, with a
  // little swirl. Planets and moons (uTrail) hold their shape.
  vec2 ndc = clip.xy / clip.w;
  vec2 d = ndc - uMouse;
  d.x *= uAspect;
  float dist = length(d);
  float f = exp(-dist * dist * 30.0) * uForce * mix(1.0, 0.12, uTrail);
  vec2 dir = d / (dist + 0.0001);
  vec2 push = dir * f * 0.085 + vec2(-dir.y, dir.x) * f * 0.05;
  push.x /= uAspect;
  ndc += push;

  // What they lose instead is a thin stream: about one particle in seven
  // leaves the surface, spirals into the cursor and starts again.
  float stream = 0.0;
  float fade = 1.0;
  if (uTrail > 0.5 && fract(aSeed * 7.31) > 0.86) {
    float reach = smoothstep(0.6, 0.12, dist) * uForce;
    float phase = fract(aSeed * 23.0 + uTime * 0.3);
    stream = phase * phase * reach;
    vec2 side = vec2(-dir.y, dir.x);
    side.x /= uAspect;
    ndc = mix(ndc, uMouse, stream) + side * sin(stream * 9.0 + aSeed * 30.0) * 0.02 * reach * (1.0 - stream);
    fade = 1.0 - reach * smoothstep(0.8, 1.0, phase);
  }
  clip.xy = ndc * clip.w;

  gl_Position = clip;
  float warp = uWarp * sky;
  gl_PointSize = clamp(aSize * uSizeMul * uScale / -mv.z * (1.0 + f * 1.5 + warp * 1.5) * (1.0 - stream * 0.7), 1.0, uMaxSize);

  float light = 1.0;
  if (uLit > 0.5) {
    vec3 n = normalize(mat3(modelMatrix) * position);
    vec3 centre = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    // lean the light a bit towards the viewer so the lit side is always visible
    vec3 toSun = normalize(normalize(uSun - centre) + vec3(0.0, 0.0, 0.55));
    light = 0.18 + 0.95 * pow(max(dot(n, toSun), 0.0), 0.75);
    light = mix(light, 1.0, stream);
  }
  float twinkle = 0.65 + 0.35 * sin(uTime * (0.6 + aSeed * 2.0) + aSeed * 100.0);
  vAlpha = light * twinkle * uDim * fade * (1.0 + uHover * 0.5 + f + warp * 0.6) * (1.0 + uLit * 0.4); // planets and moons a bit brighter than the sky
  vColor = mix(uColor, vec3(1.0), min(1.0, aSeed * aSeed * mix(0.5, 0.28, uLit) + f * 0.6 + stream * 0.5)); // less white in planets, so their colour carries
#ifdef MOON
  vUv = aUv;
#endif
}
`

const POINT_FRAG = /* glsl */ `
precision mediump float;
varying float vAlpha;
varying vec3 vColor;
#ifdef MOON
uniform sampler2D uTex;
uniform float uTexMix;
uniform float uAlpha;
varying vec2 vUv;
#endif
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.05, d);
  vec3 col = vColor;
#ifdef MOON
  // moons wear the tile image of their project
  col = mix(col, texture2D(uTex, vUv, 3.0).rgb * 1.5 + 0.05, uTexMix);
  a *= uAlpha;
#endif
  gl_FragColor = vec4(col * a * vAlpha, 1.0);
}
`

const IMAGE_VERT = /* glsl */ `
uniform vec4 uRect;       // target rectangle: centre xy, half size zw (NDC)
uniform vec3 uFrom;       // where the swarm starts: centre xy, radius z (NDC)
uniform float uMorph;     // 0 = ball at the source, 1 = assembled image
uniform float uTime;
uniform float uAspect;
uniform float uForce;
uniform float uPx;        // size of one block in px
uniform float uImgAspect;
uniform float uRectAspect;
uniform vec2 uMouse;
uniform vec2 uWake;       // where the cursor was a moment ago
uniform float uHolo;      // 1 = hologram look, 2 = signal look
uniform sampler2D uTex;

attribute vec2 aGrid;     // position of the block inside the image, 0..1
attribute float aSeed;

varying vec2 vUv;
varying float vT;
varying float vF;
varying float vWave;

float hash(float n) { return fract(sin(n) * 43758.5453); }

// "background-size: cover"
vec2 cover(vec2 g) {
  vec2 s = uRectAspect > uImgAspect ? vec2(1.0, uImgAspect / uRectAspect) : vec2(uRectAspect / uImgAspect, 1.0);
  return (g - 0.5) * s + 0.5;
}

void main() {
  // Every block leaves a little later than the one before, in one long
  // stream. Until its turn it does not exist: the planet stays as it is.
  float t = clamp(uMorph * 2.3 - aSeed * 1.3, 0.0, 1.0);
  float born = smoothstep(0.0, 0.12, t);
  t = t * t * (3.0 - 2.0 * t);

  // start: a turning ball where the moon / planet is
  float a = uTime * 0.5;
  float c = cos(a), s = sin(a);
  vec3 sp = position;
  sp.xz = mat2(c, -s, s, c) * sp.xz;
  vec2 from = uFrom.xy + vec2(sp.x / uAspect, sp.y) * uFrom.z;

  // end: a grid with slightly bowed edges, like a tube screen
  vec2 g = aGrid * 2.0 - 1.0;
  vec2 b = g * (1.0 - 0.035 * g.yx * g.yx);
  float tick = floor(uTime * 7.0);
  float band = step(0.93, hash(tick)) * step(abs(aGrid.y - hash(tick + 3.0)), 0.02 + 0.03 * hash(tick + 7.0));
  b.x += band * (hash(tick + 11.0) - 0.5) * 0.08;
  vec2 to = uRect.xy + b * uRect.zw;
  if (uHolo > 0.5) {
    // bright parts float in front and shift with the cursor; the picture hovers
    float lum = dot(texture2D(uTex, cover(aGrid)).rgb, vec3(0.299, 0.587, 0.114));
    to += (uMouse - uRect.xy) * lum * 0.035;
    to.y += sin(uTime * 0.9 + aGrid.x * 4.0) * 0.004;
  }

  // fly in an arc
  vec2 p = mix(from, to, t);
  vec2 way = to - from;
  float mid = sin(t * 3.14159);
  p += normalize(vec2(-way.y, way.x) + 0.00001) * mid * (aSeed - 0.5) * 0.5;
  // and wavers on the way, like something carried by a current
  p += vec2(sin(uTime * 1.9 + aSeed * 50.0) / uAspect, cos(uTime * 1.6 + aSeed * 31.0)) * mid * 0.018;

  // The cursor is a small black hole for the image. Blocks keep their size.
  // uWake is the cursor a moment ago: what it let go of settles slowly.
  vec2 d = p - uMouse;
  d.x *= uAspect;
  float dist = length(d);
  float pull = exp(-dist * dist * 16.0) * uForce * t;
  vec2 w = p - uWake;
  w.x *= uAspect;
  float wake = exp(-dot(w, w) * 16.0) * uForce * t;

  // everything nearby is drawn in and swings around the cursor
  float swing = pull * (1.2 + 0.8 * sin(uTime * 0.6 + aSeed * 6.2831));
  vec2 q = vec2(d.x * cos(swing) - d.y * sin(swing), d.x * sin(swing) + d.y * cos(swing));
  q *= 1.0 - pull * 0.45;

  // about a quarter of the blocks are caught and circle it like small
  // planets, each on its own orbit, some of them the other way round
  float held = step(0.72, fract(aSeed * 7.31)) * smoothstep(0.2, 0.75, pull);
  float turn = uTime * (0.7 + 1.5 * fract(aSeed * 3.1)) * (fract(aSeed * 5.7) > 0.5 ? 1.0 : -1.0) + aSeed * 40.0;
  q = mix(q, vec2(cos(turn), sin(turn) * 0.7) * (0.035 + 0.1 * fract(aSeed * 13.7)), held);

  // and whatever has been disturbed drifts a little, like dust in space
  float afloat = max(pull, wake * 0.7);
  q += vec2(sin(uTime * 1.6 + aSeed * 40.0), cos(uTime * 1.3 + aSeed * 27.0)) * afloat * 0.012;
  vec2 moved = q - d;
  moved.x /= uAspect;
  p += moved;

  gl_Position = born > 0.0 ? vec4(p, 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = mix(uPx * 0.35, uPx, t) * born;
  float f = pull * 0.5 + wake * 0.15; // only used for the colour fringe from here on
  vUv = cover(aGrid);
  vT = t;
  vF = f + band * 0.6;
  vWave = 0.0;
  if (uHolo > 1.5) {
    // rings run outwards from the middle of the picture, like a radio signal
    vec2 c = (aGrid - 0.5) * vec2(uRectAspect, 1.0);
    vWave = smoothstep(0.2, 1.0, sin(length(c) * 24.0 - uTime * 2.0));
    gl_PointSize *= 0.5 + 0.6 * vWave;
  }
}
`

const IMAGE_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uTex;
uniform float uTexMix;
uniform float uAlpha;
uniform float uBias;
uniform float uHolo;
uniform float uTime;
uniform vec3 uColor;
varying vec2 vUv;
varying float vT;
varying float vF;
varying float vWave;

void main() {
  vec2 pc = gl_PointCoord;
  // raised block: dark gap around it, light on the top-left edge
  float body = smoothstep(0.0, 0.12, pc.x) * smoothstep(0.0, 0.12, pc.y) * smoothstep(1.0, 0.88, pc.x) * smoothstep(1.0, 0.88, pc.y);
  float split = 0.0015 + vF * 0.012;
  vec3 img = vec3(
    texture2D(uTex, vUv + vec2(split, 0.0), uBias).r,
    texture2D(uTex, vUv, uBias).g,
    texture2D(uTex, vUv - vec2(split, 0.0), uBias).b
  );
  if (uHolo > 1.5) {
    // dots in the blue of the globe; the crest of each ring lights up orange
    float shape = smoothstep(0.5, 0.3, length(pc - 0.5));
    float l = dot(img, vec3(0.299, 0.587, 0.114));
    vec3 tint = mix(vec3(0.3, 0.55, 1.0), vec3(1.0, 0.5, 0.15), vWave);
    vec3 signal = mix(tint * l * 1.7, img, 0.3) * (0.55 + 0.65 * vWave);
    gl_FragColor = vec4(mix(uColor * 0.5, signal, uTexMix), uAlpha * shape * mix(0.6, 1.0, vT));
    return;
  }
  if (uHolo > 0.5) {
    // glowing dots, tinted, with scan lines running through and a slight flicker
    float glow = smoothstep(0.5, 0.1, length(pc - 0.5));
    float l = dot(img, vec3(0.299, 0.587, 0.114));
    float scan = 0.68 + 0.32 * sin(gl_FragCoord.y * 0.9 - uTime * 5.0);
    float flicker = 0.93 + 0.07 * sin(uTime * 37.0);
    vec3 holo = mix(vec3(0.3, 0.85, 1.0) * l * 1.9, img, 0.2) * scan * flicker;
    gl_FragColor = vec4(mix(uColor * 0.5, holo, uTexMix), uAlpha * glow * mix(0.6, 1.0, vT));
    return;
  }
  vec3 col = mix(uColor, img, uTexMix);
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  col *= mix(0.5, 1.06, body);
  col += (1.0 - pc.x) * (1.0 - pc.y) * 0.1 * (0.4 + lum);
  gl_FragColor = vec4(col, uAlpha * (0.3 + 0.7 * body) * mix(0.7, 1.0, vT));
}
`

const BG = 0x05070f
const FOV = 45
const TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2))
const GOLDEN = Math.PI * (3 - Math.sqrt(5))

function pointCloud(positions, sizes, seeds) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1))
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1))
  return g
}

export class Universe {
  // planets: site.json -> planets
  // moons:   [{ index, slug, to, tile, year }] – "to" is the path of its planet
  constructor(canvas, { planets, moons, sun, getPlanetEls, getMoonEls, getPinEl, getRingEls, getShipEl }) {
    this.canvas = canvas
    this.getPlanetEls = getPlanetEls
    this.getMoonEls = getMoonEls
    this.getPinEl = getPinEl
    this.getRingEls = getRingEls
    this.getShipEl = getShipEl
    this.ringYear = null
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    this.small = Math.min(window.innerWidth, window.innerHeight) < 700

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' })
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, this.small ? 1.5 : 1.75)
    this.renderer.setPixelRatio(this.pixelRatio)
    this.renderer.setClearColor(BG, 1)

    this.scene = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 800)

    this.shared = {
      uTime: { value: 0 },
      uMouse: { value: new THREE.Vector2(0, 0) },
      uWake: { value: new THREE.Vector2(0, 0) },
      uForce: { value: 0 },
      uAspect: { value: 1 },
      uScale: { value: 1 },
      uMaxSize: { value: 28 * this.pixelRatio },
      uDim: { value: 1 },
      uTravel: { value: 0 },
      uWarp: { value: 0 },
      uSun: { value: new THREE.Vector3() },
    }
    this.sunBase = new THREE.Vector3(...(sun?.position || [47, 19, -24]))

    this.mouseTarget = new THREE.Vector2(0, 0)
    this.mouse = new THREE.Vector2(0, 0)
    this.forceTarget = 0
    this.view = { mode: 'home', planet: -1, slug: null }
    this.hoverPlanet = -1
    this.hoverMoon = null
    this.year = null
    this.travelTarget = 0
    this.orbitSpeed = 1
    this.moonSize = 0.4
    this.dimTarget = 1
    this.camPos = new THREE.Vector3(0, 4, 90)
    this.camLook = new THREE.Vector3()
    this.look = new THREE.Vector3()
    this.tmp = new THREE.Vector3()
    this.tmp2 = new THREE.Vector3()
    this.tmp3 = new THREE.Vector3()
    this.last = performance.now()
    this.loader = new THREE.TextureLoader()
    this.image = null

    this.buildStars()
    // a little warm and violet dust drifting closer to the camera
    this.buildDust('#a8643a', this.small ? 90 : 180)
    this.buildDust('#7a5eb0', this.small ? 60 : 110)
    this.buildSun()
    this.planets = planets.map((cfg) => this.buildPlanet(cfg))
    this.moons = this.buildMoons(moons)

    // Mouse and pen: the black hole follows the pointer. Fingers are handled
    // below, because the browser stops sending pointer moves once a touch
    // starts to scroll the page.
    this.onMove = (e) => {
      if (e.pointerType === 'touch') return
      this.mouseTarget.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1)
      this.forceTarget = 1
    }
    this.onLeave = () => (this.forceTarget = 0)
    // Touch: the hole is there only while a finger is down or moving.
    this.onTouch = (e) => {
      const finger = e.touches[0]
      if (!finger) return
      this.mouseTarget.set((finger.clientX / window.innerWidth) * 2 - 1, -(finger.clientY / window.innerHeight) * 2 + 1)
      if (e.type === 'touchstart') {
        // it opens under the finger instead of travelling there from the last spot
        this.mouse.copy(this.mouseTarget)
        this.shared.uWake.value.copy(this.mouseTarget)
      }
      this.forceTarget = 1
    }
    this.onTouchEnd = (e) => e.touches.length || (this.forceTarget = 0)
    this.onResize = () => this.resize()
    window.addEventListener('pointermove', this.onMove, { passive: true })
    document.documentElement.addEventListener('pointerleave', this.onLeave)
    window.addEventListener('touchstart', this.onTouch, { passive: true })
    window.addEventListener('touchmove', this.onTouch, { passive: true })
    window.addEventListener('touchend', this.onTouchEnd)
    window.addEventListener('touchcancel', this.onTouchEnd)
    window.addEventListener('resize', this.onResize)

    this.resize()
    this.setView(this.view, true)
    this.frame = requestAnimationFrame(() => this.tick())
  }

  // ---------------------------------------------------------------- building

  material(color, extra = {}, defines = {}) {
    return new THREE.ShaderMaterial({
      vertexShader: POINT_VERT,
      fragmentShader: POINT_FRAG,
      defines,
      uniforms: {
        ...this.shared,
        uColor: { value: new THREE.Color(color) },
        uOrbit: { value: 0 },
        uLit: { value: 0 },
        uTrail: { value: 0 },
        uHover: { value: 0 },
        uSizeMul: { value: 1 },
        ...extra,
      },
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      depthTest: false,
    })
  }

  addPoints(geometry, material, parent = this.scene) {
    const points = new THREE.Points(geometry, material)
    points.frustumCulled = false
    parent.add(points)
    return points
  }

  buildStars() {
    // kept sparse, and away from the middle, so the planets stand out
    const count = this.small ? 3200 : 7000
    const pos = [], size = [], seed = []
    for (let i = 0; i < count; i++) {
      const r = 45 + Math.pow(Math.random(), 0.8) * 230
      const a = Math.random() * Math.PI * 2
      const y = (Math.random() - 0.5) * (40 + r * 0.5)
      pos.push(Math.cos(a) * r, y, Math.sin(a) * r)
      size.push(0.12 + Math.pow(Math.random(), 4) * 0.9)
      seed.push(Math.random())
    }
    this.addPoints(pointCloud(pos, size, seed), this.material('#6578b3', { uOrbit: { value: 1 }, uSizeMul: { value: 0.6 } }))
  }

  buildDust(color, count) {
    const pos = [], size = [], seed = []
    for (let i = 0; i < count; i++) {
      const r = 30 + Math.random() * 100
      const a = Math.random() * Math.PI * 2
      pos.push(Math.cos(a) * r, (Math.random() - 0.5) * 70, Math.sin(a) * r)
      size.push(0.2 + Math.pow(Math.random(), 3) * 0.7)
      seed.push(Math.random())
    }
    this.addPoints(pointCloud(pos, size, seed), this.material(color, { uOrbit: { value: 2.5 }, uSizeMul: { value: 0.5 } }))
  }

  // glow plus two layers of rays; positioned in layout()
  buildSun() {
    const sprite = (canvas, scale) => {
      const s = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true }),
      )
      s.scale.setScalar(scale)
      return s
    }

    const glow = document.createElement('canvas')
    glow.width = glow.height = 256
    const ctx = glow.getContext('2d')
    const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128)
    g.addColorStop(0, 'rgba(255,240,222,1)')
    g.addColorStop(0.1, 'rgba(255,196,138,0.6)')
    g.addColorStop(0.4, 'rgba(255,120,60,0.12)')
    g.addColorStop(1, 'rgba(255,120,60,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 256, 256)

    this.sun = new THREE.Group()
    this.sunGlow = sprite(glow, 50)
    // Thin wedges of different length, fading out towards the tip.
    // Drawn large, as plain light on black (no transparency) and slightly
    // blurred: small or see-through versions show steps when scaled up.
    const rayCanvas = (count, seed) => {
      const size = this.small ? 1024 : 2048
      const c = document.createElement('canvas')
      c.width = c.height = size
      const x = c.getContext('2d')
      x.fillStyle = '#000'
      x.fillRect(0, 0, size, size)
      x.translate(size / 2, size / 2)
      x.scale(size / 512, size / 512)
      x.globalCompositeOperation = 'lighter'
      x.filter = `blur(${size / 1024}px)`
      let n = seed
      const rnd = () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646
      for (let i = 0; i < count; i++) {
        const a = rnd() * Math.PI * 2
        const len = 90 + rnd() * rnd() * 166
        const half = 0.004 + rnd() * 0.03
        const light = 0.1 + rnd() * 0.3
        const fade = x.createRadialGradient(0, 0, 0, 0, 0, len)
        fade.addColorStop(0, `rgb(${255 * light}, ${224 * light}, ${190 * light})`)
        fade.addColorStop(0.5, `rgb(${255 * light * 0.5}, ${197 * light * 0.5}, ${150 * light * 0.5})`)
        fade.addColorStop(1, '#000')
        x.fillStyle = fade
        x.beginPath()
        x.moveTo(0, 0)
        x.lineTo(Math.cos(a - half) * len, Math.sin(a - half) * len)
        x.lineTo(Math.cos(a + half) * len, Math.sin(a + half) * len)
        x.fill()
      }
      return c
    }

    this.sunRays = [sprite(rayCanvas(70, 7), 230), sprite(rayCanvas(40, 99), 150)]
    for (const rays of this.sunRays) {
      rays.material.map.anisotropy = this.renderer.capabilities.getMaxAnisotropy()
    }
    this.sun.add(...this.sunRays, this.sunGlow)
    this.scene.add(this.sun)
  }

  buildPlanet(cfg) {
    const r = cfg.radius || 8
    // "earth": true turns the planet into a globe: many small dots, land in
    // one colour, a thinner layer of sea in another
    const earth = !!cfg.earth
    const count = Math.round(r * r * (this.small ? 30 : 60) * (earth ? 7 : 1))
    const pos = [], size = [], seed = []
    const lpos = [], lsize = [], lseed = []
    for (let i = 0; i < count; i++) {
      // even spread over the sphere, slightly roughened
      const y = 1 - (i / (count - 1)) * 2
      const ring = Math.sqrt(1 - y * y)
      const a = i * GOLDEN
      const x = Math.cos(a) * ring, z = Math.sin(a) * ring
      if (earth) {
        const land = isLand((Math.asin(y) * 180) / Math.PI, (Math.atan2(x, z) * 180) / Math.PI)
        if (land) {
          lpos.push(x * r, y * r, z * r)
          lsize.push(r * (0.009 + Math.random() * 0.008))
          lseed.push(Math.random())
        } else if (i % 3 === 0) {
          pos.push(x * r, y * r, z * r)
          size.push(r * (0.006 + Math.random() * 0.006))
          seed.push(Math.random())
        }
        continue
      }
      const rr = r * (1 + (Math.random() - 0.5) * 0.03)
      pos.push(x * rr, y * rr, z * rr)
      size.push(r * (0.012 + Math.random() * 0.02))
      seed.push(Math.random())
    }
    const color = cfg.color || '#ffffff'
    const group = new THREE.Group()
    const body = () => this.material(color, { uLit: { value: 1 }, uTrail: { value: 1 } })
    const mats = [this.addPoints(pointCloud(pos, size, seed), body(), group).material]
    if (earth) {
      const land = body()
      land.uniforms.uColor.value.set(cfg.land || '#bfe6a0')
      mats.push(this.addPoints(pointCloud(lpos, lsize, lseed), land, group).material)
    }
    // "pin": { lat, lon } marks a place; the globe turns it towards the visitor
    const pin = cfg.pin ? new THREE.Vector3(...onSphere(cfg.pin.lat, cfg.pin.lon, r * 1.01)) : null

    if (cfg.ring) {
      const rp = [], rs = [], rseed = []
      const n = Math.round(count * 0.5)
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2
        const d = r * (1.45 + Math.pow(Math.random(), 1.5) * 0.9)
        rp.push(Math.cos(a) * d, (Math.random() - 0.5) * r * 0.03, Math.sin(a) * d)
        rs.push(r * (0.008 + Math.random() * 0.014))
        rseed.push(Math.random())
      }
      mats.push(this.addPoints(pointCloud(rp, rs, rseed), this.material(color, { uTrail: { value: 1 } }), group).material)
    }

    // "ZXY": spin around the own axis first, then tilt. Moons use the same tilt.
    const tiltX = 0.38 + Math.random() * 0.22
    const tiltZ = (Math.random() - 0.5) * 0.4
    group.rotation.order = 'ZXY'
    group.rotation.set(tiltX, Math.random() * 6, tiltZ)
    const system = new THREE.Group()
    system.rotation.order = 'ZXY'
    system.rotation.set(tiltX, 0, tiltZ)
    const tiltQ = system.quaternion.clone() // the plane the moons orbit in
    this.scene.add(group, system)

    return { cfg, r, color, group, system, tiltQ, mats, pin, home: new THREE.Vector3(), awayDir: new THREE.Vector3(), away: 0, k: 1, hover: 0, spin: 0.04 + Math.random() * 0.05, orbitMax: r * 2, texturesLoaded: false, base: new THREE.Vector3(...(cfg.position || [0, 0, 0])) }
  }

  buildMoons(list) {
    // one unit sphere shared by all moons
    const count = this.small ? 320 : 520
    const pos = [], size = [], seed = [], uv = []
    for (let i = 0; i < count; i++) {
      const y = 1 - (i / (count - 1)) * 2
      const ring = Math.sqrt(1 - y * y)
      const a = i * GOLDEN
      const x = Math.cos(a) * ring, z = Math.sin(a) * ring
      pos.push(x, y, z)
      size.push(0.07 + Math.random() * 0.06)
      seed.push(Math.random())
      uv.push((Math.atan2(z, x) / Math.PI + 1) % 1, y * 0.5 + 0.5) // image wraps twice around
    }
    this.moonGeometry = pointCloud(pos, size, seed)
    this.moonGeometry.setAttribute('aUv', new THREE.Float32BufferAttribute(uv, 2))

    // Every year has its own orbit, the newest closest to the planet. A thin
    // line shows the orbit; its year label is an HTML element (placeLabels).
    const circle = []
    for (let i = 0; i < 160; i++) circle.push(Math.cos((i / 160) * Math.PI * 2), 0, Math.sin((i / 160) * Math.PI * 2))
    const circleGeometry = new THREE.BufferGeometry()
    circleGeometry.setAttribute('position', new THREE.Float32BufferAttribute(circle, 3))

    const moons = []
    this.rings = []
    for (const planet of this.planets) {
      const own = list.filter((m) => m.to === planet.cfg.to)
      const years = [...new Set(own.map((m) => m.year))].sort((x, y) => (y || 0) - (x || 0))
      years.forEach((year, ring) => {
        const orbit = planet.r * (1.75 + 0.42 * ring)
        planet.orbitMax = Math.max(planet.orbitMax, orbit)
        const line = new THREE.LineLoop(
          circleGeometry,
          new THREE.LineBasicMaterial({ color: planet.color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }),
        )
        line.scale.setScalar(orbit)
        line.visible = false
        line.frustumCulled = false
        planet.system.add(line)
        this.rings.push({ planet, year, orbit, line, opacity: 0 })

        const inRing = own.filter((m) => m.year === year)
        inRing.forEach((m, j) => {
          const group = new THREE.Group()
          const mat = this.material(
            planet.color,
            { uLit: { value: 1 }, uTrail: { value: 1 }, uTex: { value: null }, uTexMix: { value: 0 }, uAlpha: { value: 1 } },
            { MOON: 1 },
          )
          this.addPoints(this.moonGeometry, mat, group)
          planet.system.add(group)
          moons.push({
            ...m,
            planet,
            group,
            mat,
            r: planet.r * (0.12 + Math.random() * 0.03) * (m.featured ? 1.4 : 1),
            orbit,
            // spread over the ring, each ring starting somewhere else
            angle: (j / inRing.length) * Math.PI * 2 + ring * 2.4,
            speed: 0.045 / (1 + ring * 0.22),
            hover: 0,
            inYear: 1,
            world: new THREE.Vector3(),
          })
        })
      })
    }
    return moons
  }

  // tile images are only fetched when a visitor dives into the planet
  loadMoonTextures(planet) {
    if (!planet || planet.texturesLoaded) return
    planet.texturesLoaded = true
    for (const moon of this.moons) {
      if (moon.planet !== planet || !moon.tile) continue
      this.loader.load(moon.tile, (tex) => {
        if (this.disposed) return tex.dispose()
        tex.wrapS = THREE.RepeatWrapping
        moon.mat.uniforms.uTex.value = tex
        moon.texReady = true
      })
    }
  }

  // ------------------------------------------------------------------ layout

  // Portrait screens get the same layout turned by 90 degrees.
  layout() {
    const portrait = this.camera.aspect < 0.85
    let maxX = 1, maxY = 1
    for (const p of this.planets) {
      if (portrait) p.group.position.set(p.base.y * 1.1, -p.base.x * 0.95, p.base.z)
      else p.group.position.copy(p.base)
      p.system.position.copy(p.group.position)
      p.home.copy(p.group.position)
      maxX = Math.max(maxX, Math.abs(p.group.position.x) + p.r * 1.6)
      maxY = Math.max(maxY, Math.abs(p.group.position.y) + p.r * 1.9)
    }
    this.homeZ = Math.max(maxX / (TAN * this.camera.aspect), maxY / TAN) * 1.08
    // the sun sits off to the side, partly outside the picture
    const s = this.sunBase
    this.sun.position.set(portrait ? s.y * 1.1 : s.x, portrait ? -s.x * 0.95 : s.y, s.z)
    this.shared.uSun.value.copy(this.sun.position)
    this.portrait = portrait
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.shared.uAspect.value = w / h
    this.shared.uScale.value = (h * this.pixelRatio) / (2 * TAN)
    this.layout()
    this.aimCamera()
    if (this.image && !this.image.closing) {
      const { el, src, source, morph, variant, cell } = this.image
      this.showImage(el, src, source, { morph, variant, cell })
    }
  }

  // ------------------------------------------------------------------- views

  // mode: home | section (dive into a planet, moons are clickable) |
  //       project (follow one moon) | page (planet parked at the edge) | other
  setView(view, instant = false) {
    this.view = view
    const planet = this.planets[view.planet]
    if (view.mode === 'section' || view.mode === 'project') this.loadMoonTextures(planet)
    // on a project page the camera sits close to the planet: keep it in the background
    this.dimTarget = view.mode === 'home' || view.mode === 'section' ? 1 : view.mode === 'project' ? 0.32 : 0.5
    this.aimCamera()
    if (instant) {
      this.camera.position.copy(this.camPos)
      this.look.copy(this.camLook)
      this.shared.uDim.value = this.dimTarget
    }
  }

  // called every frame, because moons move
  aimCamera() {
    this.frameView()
    // before the intro is passed the camera waits far outside
    if (!this.entered) this.camPos.z += 150
  }

  frameView() {
    const { mode } = this.view
    const p = this.planets[this.view.planet]
    const aspect = this.camera.aspect
    if (mode === 'home' || !p) {
      this.camLook.set(0, 0, 0)
      this.camPos.set(0, mode === 'home' ? 4 : 26, this.homeZ * (mode === 'home' ? 1 : 1.35))
      return
    }
    const c = p.group.position
    // a moon was clicked: fly right up to it, its page opens a moment later
    const target = mode === 'section' && this.dive && this.moons.find((m) => m.slug === this.dive)
    if (target) {
      this.camLook.copy(target.world)
      this.camPos.copy(target.world).add(this.tmp.set(0, target.r * 0.6, target.r * 5))
      return
    }
    if (mode === 'section') {
      // whole moon system in view, a little above the middle (timeline below)
      const reach = p.orbitMax + p.r * 0.5
      const z = this.portrait ? (reach * 1.12) / (TAN * aspect) : Math.max((reach * 0.82) / TAN, (reach * 1.12) / (TAN * aspect))
      this.camLook.set(c.x, c.y - z * TAN * 0.1, c.z)
      this.camPos.set(c.x, this.camLook.y + (this.portrait ? 0 : reach * 0.12), c.z + z)
      return
    }
    const moon = mode === 'project' && this.moons.find((m) => m.slug === this.view.slug)
    if (moon) {
      this.camLook.copy(moon.world)
      this.camPos.copy(moon.world).add(this.tmp.set(0, moon.r * 0.8, moon.r * 7))
      return
    }
    // park the planet at the edge of the screen, behind the page content
    if (this.portrait) this.camLook.set(c.x, c.y + p.r * 1.5, c.z)
    else this.camLook.set(c.x - p.r * 1.9, c.y + p.r * 0.35, c.z)
    this.camPos.copy(this.camLook).add(this.tmp.set(0, 0, p.r * (this.portrait ? 6 : 4.4)))
  }

  setHoverPlanet(index) {
    this.hoverPlanet = index
  }

  setHoverMoon(slug) {
    this.hoverMoon = slug
  }

  // year whose orbit ring should stand out, null for none
  setRingYear(year) {
    this.ringYear = year
  }

  setHoverShip(hover) {
    this.hoverShip = hover
  }

  // A small ship that circles the start page. It is the only solid model in
  // the scene, so it brings its own light.
  async loadShip({ url, rotationY = 0, length = 2.6 }) {
    if (this.ship || this.shipLoading) return
    this.shipLoading = true
    const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js')
    const gltf = await new GLTFLoader().loadAsync(url)
    if (this.disposed) return
    const model = gltf.scene
    model.rotation.y = rotationY // nose towards +z, which is where lookAt() points
    const holder = new THREE.Group()
    holder.add(model)
    const box = new THREE.Box3().setFromObject(holder)
    const size = box.getSize(new THREE.Vector3())
    model.position.sub(box.getCenter(new THREE.Vector3()))
    holder.scale.setScalar(length / Math.max(size.x, size.y, size.z))
    const bank = new THREE.Group()
    bank.add(holder)
    const group = new THREE.Group()
    group.add(bank)
    group.visible = false
    const light = new THREE.DirectionalLight(0xffe6cc, 3)
    light.position.copy(this.sun.position)
    this.scene.add(group, light, new THREE.HemisphereLight(0xb9c8ff, 0x1a1420, 1.5))
    this.ship = { group, bank, r: length / 2, t: Math.random() * 6, hover: 0, show: 0 }
  }

  // slug of the moon the camera should fly into, null to let go
  setDive(slug) {
    this.dive = slug
  }

  // the intro has been passed: the camera comes in from far away
  setEntered(entered) {
    this.entered = entered
  }

  // Timeline: year = null shows everything. position (0..1) is where the year
  // sits on the timeline; moving it turns the moon system and the sky.
  setYear(year, position = 0) {
    this.year = year
    if (year != null) this.travelTarget = position * Math.PI * 1.5
  }

  // ------------------------------------------------------------- image cloud

  // el: the element whose box the image fills. source: { slug } or { planet }
  showImage(el, src, source, { morph: startMorph = 0, variant = 'blocks', cell: cellSize = 0 } = {}) {
    this.disposeImage()
    const rect = el.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const look = variant === 'hologram' ? 1 : variant === 'signal' ? 2 : 0
    const holo = look > 0 // drawn as light: dots are added to what is behind
    // 5 px blocks, but never more than about 45,000 of them, however big the screen
    const cell = Math.max(cellSize || (this.small ? 6 : 5), Math.sqrt((rect.width * rect.height) / 45000))
    const cols = Math.max(8, Math.round(rect.width / cell))
    const rows = Math.max(6, Math.round(rect.height / cell))
    const count = cols * rows
    const pos = new Float32Array(count * 3)
    const grid = new Float32Array(count * 2)
    const seed = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      // start shape: points spread over a unit sphere
      const y = 1 - (i / (count - 1)) * 2
      const ring = Math.sqrt(1 - y * y)
      pos.set([Math.cos(i * GOLDEN) * ring, y, Math.sin(i * GOLDEN) * ring], i * 3)
      seed[i] = Math.random()
    }
    // hand the grid cells out in random order, otherwise the ball is striped
    const order = Array.from({ length: count }, (_, i) => i)
    for (let i = count - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[order[i], order[j]] = [order[j], order[i]]
    }
    order.forEach((cellIndex, i) => {
      grid.set([((cellIndex % cols) + 0.5) / cols, (Math.floor(cellIndex / cols) + 0.5) / rows], i * 2)
    })
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geometry.setAttribute('aGrid', new THREE.BufferAttribute(grid, 2))
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))

    const from = source.slug ? this.moons.find((m) => m.slug === source.slug) : this.planets[source.planet]
    const mat = new THREE.ShaderMaterial({
      vertexShader: IMAGE_VERT,
      fragmentShader: IMAGE_FRAG,
      uniforms: {
        uTime: this.shared.uTime,
        uMouse: this.shared.uMouse,
        uWake: this.shared.uWake,
        uForce: this.shared.uForce,
        uAspect: this.shared.uAspect,
        uRect: { value: new THREE.Vector4() },
        uFrom: { value: new THREE.Vector3(0, 0, 0.1) },
        uMorph: { value: startMorph },
        uPx: { value: cell * this.pixelRatio },
        uImgAspect: { value: 16 / 9 },
        uRectAspect: { value: rect.width / rect.height },
        uTex: { value: null },
        uTexMix: { value: 0 },
        uAlpha: { value: 1 },
        uBias: { value: 0 },
        uHolo: { value: look },
        uColor: { value: new THREE.Color(from?.planet?.color || from?.color || '#9fb6ff') },
      },
      blending: holo ? THREE.AdditiveBlending : THREE.NormalBlending,
      transparent: true,
      depthWrite: false,
      depthTest: false,
    })
    const points = new THREE.Points(geometry, mat)
    points.frustumCulled = false
    points.renderOrder = 10
    this.scene.add(points)

    const image = { el, src, source, variant, cell: cellSize, from, points, mat, cols, rows, morph: startMorph, closing: false, texReady: false }
    this.image = image
    this.loader.load(src, (tex) => {
      if (this.image !== image) return tex.dispose()
      tex.minFilter = THREE.LinearMipmapLinearFilter
      tex.generateMipmaps = true
      mat.uniforms.uTex.value = tex
      mat.uniforms.uImgAspect.value = tex.image.width / tex.image.height
      // pick the mip level where one texel is about one block
      mat.uniforms.uBias.value = Math.max(0, Math.log2(tex.image.height / rows) - 0.5)
      image.texReady = true
    })
  }

  // let the image fall apart and fly back
  hideImage() {
    if (this.image) this.image.closing = true
  }

  disposeImage() {
    const image = this.image
    if (!image) return
    this.scene.remove(image.points)
    image.points.geometry.dispose()
    image.mat.uniforms.uTex.value?.dispose()
    image.mat.dispose()
    this.image = null
  }

  updateImage(dt) {
    const image = this.image
    if (!image) return
    if (!image.el.isConnected) image.closing = true
    const u = image.mat.uniforms
    const w = window.innerWidth, h = window.innerHeight

    if (image.closing) {
      image.morph = Math.max(0, image.morph - dt / 0.6)
      u.uAlpha.value = Math.max(0, u.uAlpha.value - dt / 0.5)
      if (u.uAlpha.value <= 0) return this.disposeImage()
    } else {
      image.morph = Math.min(1, image.morph + dt / (this.reduced ? 0.1 : 2.6))
      const r = image.el.getBoundingClientRect()
      u.uRect.value.set(((r.left + r.width / 2) / w) * 2 - 1, 1 - ((r.top + r.height / 2) / h) * 2, r.width / w, r.height / h)
      u.uPx.value = (r.width / image.cols) * this.pixelRatio * 1.02
      u.uRectAspect.value = r.width / r.height
    }
    u.uMorph.value = image.morph
    if (image.texReady) u.uTexMix.value = Math.min(1, u.uTexMix.value + dt / 0.8)

    // start point follows the moon / planet on screen
    const from = image.from
    if (from) {
      const world = from.world || from.group.position
      const v = this.tmp.copy(world).project(this.camera)
      const radius = from.r / (this.camera.position.distanceTo(world) * TAN)
      u.uFrom.value.set(v.x, v.y, Math.max(radius, 0.03))
    }
  }

  // -------------------------------------------------------------------- loop

  tick() {
    this.frame = requestAnimationFrame(() => this.tick())
    const now = performance.now()
    const dt = Math.min((now - this.last) / 1000, 0.05)
    this.last = now
    if (this.paused) return // something else is drawing over it (the game)
    const u = this.shared
    const slow = this.reduced ? 0.2 : 1
    u.uTime.value += dt * (this.reduced ? 0.15 : 1)

    const ease = (rate) => 1 - Math.exp(-dt * rate)
    this.mouse.lerp(this.mouseTarget, ease(7))
    u.uMouse.value.copy(this.mouse)
    u.uWake.value.lerp(this.mouseTarget, ease(1.7)) // trails well behind the cursor
    u.uForce.value += ((this.reduced ? 0.3 : 1) * this.forceTarget - u.uForce.value) * ease(4)
    u.uDim.value += (this.dimTarget - u.uDim.value) * ease(3)

    // time travel: the sky and the moon system turn while the year changes
    const before = u.uTravel.value
    u.uTravel.value += (this.travelTarget - before) * ease(this.reduced ? 30 : 2.5)
    const speed = dt > 0 ? Math.abs(u.uTravel.value - before) / dt : 0
    u.uWarp.value += ((this.reduced ? 0 : Math.min(1, speed * 0.9)) - u.uWarp.value) * ease(6)

    // planets
    const active = this.view.mode === 'section' ? this.planets[this.view.planet] : null
    // while one planet is in focus the others shrink and drift into the distance
    const focus = this.view.mode === 'home' ? null : this.planets[this.view.planet]
    this.planets.forEach((p, i) => {
      const leave = focus && p !== focus
      if (leave) p.awayDir.copy(p.home).sub(focus.home).setZ(0).normalize()
      p.away += ((leave ? 1 : 0) - p.away) * ease(2.2)
      p.k = 1 - p.away * 0.6
      p.group.position.copy(p.home).addScaledVector(p.awayDir, p.away * 45)
      p.group.position.z -= p.away * 80
      p.system.position.copy(p.group.position)
      p.group.scale.setScalar(p.k)
      p.system.scale.setScalar(p.k)
      if (p.pin && this.view.mode === 'page' && this.view.planet === i) {
        // on its own page the globe stops with the pinned place facing the camera
        const facing = this.portrait ? 0 : -0.41
        const target = facing - THREE.MathUtils.degToRad(p.cfg.pin.lon) + Math.sin(u.uTime.value * 0.25) * 0.1
        const turn = Math.PI * 2
        const diff = ((((target - p.group.rotation.y) % turn) + turn + Math.PI) % turn) - Math.PI
        p.group.rotation.y += diff * ease(1.6)
      } else {
        p.group.rotation.y += dt * p.spin * slow
      }
      p.system.rotation.y = u.uTravel.value
      p.hover += ((this.hoverPlanet === i ? 1 : 0) - p.hover) * ease(6)
      for (const m of p.mats) {
        m.uniforms.uHover.value = p.hover
        m.uniforms.uSizeMul.value = p.k * 1.12
      }
    })

    // moons: orbits slow down while one is hovered, and almost stop on a project page
    const speedTarget = this.view.mode === 'project' || this.dive ? 0.03 : this.hoverMoon ? 0.08 : 1
    this.orbitSpeed += (speedTarget - this.orbitSpeed) * ease(4)
    const source = this.image && !this.image.closing ? this.image.from : null
    // moons are small from far away and grow when the camera dives in
    this.moonSize += ((this.view.mode === 'section' || this.view.mode === 'project' ? 1 : 0.4) - this.moonSize) * ease(3)
    for (const moon of this.moons) {
      moon.angle += dt * moon.speed * this.orbitSpeed * slow
      moon.group.position.set(Math.cos(moon.angle) * moon.orbit, 0, Math.sin(moon.angle) * moon.orbit)
      moon.group.rotation.y += dt * 0.3 * slow
      moon.hover += ((this.hoverMoon === moon.slug ? 1 : 0) - moon.hover) * ease(7)
      // with a year picked, moons of other years shrink away
      const picked = moon.planet === active && this.year != null
      const match = !picked || moon.year === this.year
      moon.inYear += ((match ? 1 : 0) - moon.inYear) * ease(5)
      const boost = picked && match ? 1.3 : 1
      const scale = moon.r * this.moonSize * (0.1 + 0.9 * moon.inYear) * boost * (1 + moon.hover * 0.45)
      moon.group.scale.setScalar(scale)
      const mu = moon.mat.uniforms
      mu.uSizeMul.value = scale * moon.planet.k
      mu.uHover.value = moon.hover
      if (moon.texReady) mu.uTexMix.value = Math.min(0.85, mu.uTexMix.value + dt)
      // the moon thins out as its particles leave for the header image
      // (the last one is on its way at morph 0.57, see IMAGE_VERT)
      let alphaTarget = moon.inYear
      if (source === moon) alphaTarget = 1 - Math.min(1, Math.max(0, (this.image.morph - 0.1) / 0.5))
      mu.uAlpha.value += (alphaTarget - mu.uAlpha.value) * ease(6)
    }
    for (const ring of this.rings) {
      const lit = this.year ?? this.ringYear
      const target = ring.planet !== active ? 0 : lit == null ? 0.2 : ring.year === lit ? 0.7 : 0.1
      ring.opacity += (target - ring.opacity) * ease(4)
      ring.line.material.opacity = ring.opacity * (this.dive ? 0.3 : 1)
      ring.line.visible = ring.opacity > 0.01
    }
    this.scene.updateMatrixWorld()
    for (const moon of this.moons) moon.group.getWorldPosition(moon.world)

    // camera glides to its target and leans a little with the cursor
    this.aimCamera()
    const lean = this.reduced ? 0 : this.view.mode === 'home' ? 1 : this.view.mode === 'section' ? 0.6 : 0.3
    this.tmp.copy(this.camPos)
    this.tmp.x += this.mouse.x * 5 * lean
    this.tmp.y += this.mouse.y * 3 * lean
    const glide = ease(this.dive ? 4.5 : 2.2)
    this.camera.position.lerp(this.tmp, glide)
    this.look.lerp(this.camLook, glide)
    this.camera.lookAt(this.look)
    this.camera.updateMatrixWorld()

    // the ship flies a wide figure around the planets, on the start page only
    if (this.ship) {
      const s = this.ship
      s.hover += ((this.hoverShip ? 1 : 0) - s.hover) * ease(5)
      s.show += ((this.view.mode === 'home' && this.entered ? 1 : 0) - s.show) * ease(2)
      s.t += dt * 0.11 * slow * (1 - s.hover * 0.85) // almost stops while hovered
      const at = (t, v) => (this.portrait ? v.set(Math.sin(t * 2) * 9, Math.cos(t) * 36, 14 + Math.sin(t) * 16) : v.set(Math.cos(t) * 40, 4 + Math.sin(t * 2) * 9, 14 + Math.sin(t) * 18))
      at(s.t, s.group.position)
      s.group.lookAt(at(s.t + 0.06, this.tmp))
      s.bank.rotation.z = -0.45 + Math.sin(s.t * 2) * 0.2
      s.group.scale.setScalar(s.show * (1 + s.hover * 0.6))
      s.group.visible = s.show > 0.01
    }

    // sun: the glow breathes, the two ray layers turn against each other
    const pulse = 1 + Math.sin(u.uTime.value * 0.8) * 0.04
    this.sunGlow.scale.setScalar(50 * pulse)
    this.sunGlow.material.opacity = u.uDim.value * 0.42
    this.sunRays.forEach((rays, i) => {
      rays.material.rotation += dt * (i ? -0.03 : 0.018) * slow
      rays.material.opacity = u.uDim.value * (i ? 0.17 : 0.27) * (0.85 + 0.15 * Math.sin(u.uTime.value * (0.6 + i * 0.5)))
    })

    this.updateImage(dt)
    this.renderer.render(this.scene, this.camera)
    this.placeLabels(active)
  }

  // keeps the HTML links glued to their planets and moons
  placeLabels(active) {
    const w = window.innerWidth, h = window.innerHeight
    const place = (el, world, r, minRadius, visible = true) => {
      if (!el) return
      const v = this.tmp.copy(world).project(this.camera)
      if (!visible || v.z >= 1) {
        el.style.visibility = 'hidden'
        return
      }
      const radius = Math.max((r / (this.camera.position.distanceTo(world) * TAN)) * (h / 2), minRadius)
      el.style.visibility = 'visible'
      el.style.transform = `translate3d(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px, 0)`
      el.style.setProperty('--r', `${radius.toFixed(1)}px`)
    }
    const planetEls = this.getPlanetEls() || []
    this.planets.forEach((p, i) => place(planetEls[i], p.group.position, p.r, 20))

    const moonEls = this.getMoonEls() || []
    for (const moon of this.moons) {
      place(moonEls[moon.index], moon.world, moon.r, 14, moon.planet === active && moon.inYear > 0.5)
    }

    const ship = this.ship
    place(this.getShipEl?.(), ship ? ship.group.position : this.look, ship ? ship.r : 1, 22, !!ship && this.view.mode === 'home' && ship.show > 0.5)

    // year labels sit on their ring, all at the same spot of the orbit
    const ringEls = this.getRingEls?.() || []
    this.rings.forEach((ring, i) => {
      const el = ringEls[i]
      if (!el) return
      if (ring.planet !== active || this.dive) {
        el.style.visibility = 'hidden'
        return
      }
      const p = ring.planet
      const v = this.tmp
        .set(Math.cos(2.5) * ring.orbit, 0, Math.sin(2.5) * ring.orbit)
        .multiplyScalar(p.k)
        .applyQuaternion(p.tiltQ)
        .add(p.system.position)
        .project(this.camera)
      el.style.visibility = v.z < 1 ? 'visible' : 'hidden'
      el.style.transform = `translate3d(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px, 0)`
      el.classList.toggle('on', ring.year === (this.year ?? this.ringYear))
    })

    // map pin: only on the page of its planet, and only on the side we can see
    const pinEl = this.getPinEl?.()
    if (pinEl) {
      const p = this.view.mode === 'page' ? this.planets[this.view.planet] : null
      if (!p?.pin) {
        pinEl.style.visibility = 'hidden'
      } else {
        const world = p.group.localToWorld(this.tmp2.copy(p.pin))
        const out = this.tmp.copy(world).sub(p.group.position)
        const front = out.dot(this.tmp3.copy(this.camera.position).sub(world)) > 0
        const v = this.tmp.copy(world).project(this.camera)
        pinEl.style.visibility = 'visible'
        pinEl.style.opacity = front && v.z < 1 ? 1 : 0
        pinEl.style.transform = `translate3d(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px, 0)`
      }
    }
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.frame)
    window.removeEventListener('pointermove', this.onMove)
    document.documentElement.removeEventListener('pointerleave', this.onLeave)
    window.removeEventListener('touchstart', this.onTouch)
    window.removeEventListener('touchmove', this.onTouch)
    window.removeEventListener('touchend', this.onTouchEnd)
    window.removeEventListener('touchcancel', this.onTouchEnd)
    window.removeEventListener('resize', this.onResize)
    this.disposeImage()
    this.scene.traverse((o) => {
      o.geometry?.dispose()
      o.material?.map?.dispose()
      o.material?.uniforms?.uTex?.value?.dispose()
      o.material?.dispose()
    })
    this.renderer.dispose()
  }
}

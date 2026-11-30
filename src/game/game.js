// "Signal Run": free flight through a small version of the site's universe.
//
//   - find the planets: fly close and the ship scans them with a beam
//   - shoot what is red: asteroids, and enemy fighters that shoot back
//   - stay away from the black holes, they pull you in and that is the end
//   - green cells repair one shield
// The run ends when all planets are found, or when the ship is lost.
//
// Planets, rocks and stars are point clouds like on the start page. The two
// ship models are fetched with loadModels(), which the page calls on opening.
import * as THREE from 'three'
import { isLand } from '../fx/earth'

const BG = 0x05070f
const WORLD = 700 // radius of the playing field
const SHIELDS = 5
const RED = '#ff5340'
const GOLDEN = Math.PI * (3 - Math.sqrt(5))
const rand = (a, b) => a + Math.random() * (b - a)
const pick = (list) => list[Math.floor(Math.random() * list.length)]

// two more worlds besides the planets of the site
const EXTRA_PLANETS = [
  { label: 'Bora', color: '#ff8ad0', radius: 5.6 },
  { label: 'Outpost', color: '#ffd27a', radius: 4.8, ring: true },
]
const PLANET_SPOTS = [[-270, 40, -310], [330, -60, -170], [110, 130, 390], [-350, -40, 250], [60, -170, -430], [470, 90, 260]]
const HOLE_SPOTS = [[-90, 80, 250], [170, -40, -330], [-490, 60, -40]]
const HOLE_RADIUS = 15 // size of the black ball in the middle
const HOLE_CATCH = 48 // inside this there is no way back: the ship is torn in
const HOLE_REACH = 180 // where the pull starts
const CRUISE_TURN = 0.2 // rad/s, the idle circle behind the start screen
const FALL_SNATCH = 0.3 // seconds until a caught ship has shrunk to nothing (sound: 'fall' in audio.js)
const FALL_TIME = 1.1 // ... and until the run ends

const VERT = /* glsl */ `
uniform float uTime;
uniform float uScale;
uniform float uLit;
uniform float uAlpha;
uniform float uScan;      // 0..1 while a planet is being scanned
uniform float uWrap;      // > 0: dust that repeats in a box of this size around the ship
uniform vec3 uShip;
uniform vec3 uColor;
uniform vec3 uSunDir;
attribute float aSize;
attribute float aSeed;
varying float vAlpha;
varying vec3 vColor;

void main() {
  vec3 p = position;
  if (uWrap > 0.0) p = mod(p - uShip + uWrap * 0.5, uWrap) - uWrap * 0.5 + uShip;
  vec4 world = modelMatrix * vec4(p, 1.0);
  vec4 mv = viewMatrix * world;
  gl_Position = projectionMatrix * mv;
  float size = aSize * length(modelMatrix[0].xyz);

  float light = 1.0;
  if (uLit > 0.5) {
    vec3 n = normalize(mat3(modelMatrix) * position);
    light = 0.14 + 0.86 * pow(max(dot(n, uSunDir), 0.0), 0.8);
  }
  float twinkle = 0.7 + 0.3 * sin(uTime * (0.6 + aSeed * 2.0) + aSeed * 100.0);
  float fade = uWrap > 0.0 ? smoothstep(uWrap * 0.5, uWrap * 0.3, length(p - uShip)) : 1.0;
  vColor = mix(uColor, vec3(1.0), aSeed * aSeed * 0.5);

  // scan: the whole planet lights up like an x-ray and a bright band runs over it
  if (uScan > 0.0) {
    float sweep = fract(uTime * 0.7) * 2.6 - 1.3;
    float band = smoothstep(0.22, 0.0, abs(position.y - sweep));
    light = mix(light, 0.75, uScan);
    vColor = mix(vColor, vec3(0.45, 0.95, 1.0), min(1.0, uScan * 0.75 + band));
    light *= 1.0 + band * 2.5;
    size *= 1.0 + band * 0.8;
  }
  gl_PointSize = clamp(size * uScale / -mv.z, 1.0, 46.0);
  vAlpha = light * twinkle * uAlpha * fade;
}
`

const FRAG = /* glsl */ `
precision mediump float;
varying float vAlpha;
varying vec3 vColor;
void main() {
  float a = smoothstep(0.5, 0.05, length(gl_PointCoord - 0.5));
  gl_FragColor = vec4(vColor * a * vAlpha, 1.0);
}
`

function cloud(positions, sizes) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1))
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(sizes.map(() => Math.random()), 1))
  return g
}

// points spread evenly over a ball of radius 1; "lumps" makes it a rock
function ball(count, sizeMin, sizeMax, lumps = 0) {
  const pos = [], size = []
  const a1 = rand(0, 6), a2 = rand(0, 6), a3 = rand(0, 6)
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2
    const ring = Math.sqrt(1 - y * y)
    const x = Math.cos(i * GOLDEN) * ring, z = Math.sin(i * GOLDEN) * ring
    const r = 1 + lumps * (Math.sin(x * 3 + a1) + Math.sin(y * 4 + a2) + Math.sin(z * 3.5 + a3)) / 3
    pos.push(x * r, y * r, z * r)
    size.push(rand(sizeMin, sizeMax))
  }
  return cloud(pos, size)
}

let dot
function dotTexture() {
  if (dot) return dot
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const ctx = c.getContext('2d')
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, '#fff')
  g.addColorStop(0.3, 'rgba(255,255,255,0.5)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  return (dot = new THREE.CanvasTexture(c))
}

const glowSprite = (color, scale, opacity) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color, blending: THREE.AdditiveBlending, depthWrite: false, opacity }))
  s.scale.setScalar(scale)
  return s
}

// stand-in ship made of lines, shown until (or if) the model does not load
function lineShip(color) {
  const N = [0, 0, -3.4], T = [0, 0.5, 1.4], B = [0, -0.35, 1.4]
  const pairs = [[N, T], [N, B]]
  for (const s of [1, -1]) {
    const front = [0.6 * s, 0, -0.6], back = [0.65 * s, 0, 1.5], tip = [3.3 * s, -0.2, 1.9], gun = [3.3 * s, -0.2, -1.2]
    pairs.push([N, front], [front, back], [T, back], [B, back], [front, tip], [tip, back], [tip, gun])
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pairs.flat(2), 3))
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color }))
}

// centre a loaded model and bring it to a known size
function fit(scene, { rotationY = 0, length = 9 }) {
  scene.rotation.y = rotationY
  const holder = new THREE.Group()
  holder.add(scene)
  const box = new THREE.Box3().setFromObject(holder)
  const size = box.getSize(new THREE.Vector3())
  scene.position.sub(box.getCenter(new THREE.Vector3()))
  holder.scale.setScalar(length / Math.max(size.x, size.y, size.z))
  return holder
}

export class Game {
  // planets: site.json -> planets (label, color, radius, ring, earth)
  // layer:   element that receives the target markers
  // on:      { hud(values), hit(), over(result), sound(name), message(text), stick(joystick | null) }
  constructor(canvas, { planets, layer, on }) {
    this.canvas = canvas
    this.on = on
    this.layer = layer
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 1.75)
    this.renderer.setPixelRatio(this.pixelRatio)
    this.renderer.setClearColor(BG, 1)
    this.scene = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.5, 5000)

    this.sunDir = new THREE.Vector3(0.75, 0.35, -0.55).normalize()
    this.shared = { uTime: { value: 0 }, uScale: { value: 1 }, uSunDir: { value: this.sunDir }, uShip: { value: new THREE.Vector3() } }

    // light for the ship models
    this.scene.add(new THREE.HemisphereLight(0xb9c8ff, 0x1a1420, 1.6))
    const sun = new THREE.DirectionalLight(0xffe6cc, 3.2)
    sun.position.copy(this.sunDir)
    this.scene.add(sun)

    this.ship = new THREE.Group()
    this.ship.rotation.order = 'YXZ'
    this.hull = new THREE.Group()
    this.hull.add(lineShip(0xdfe8ff))
    this.engines = new THREE.Points(
      cloud([-0.9, 0.5, 3.4, 0.9, 0.5, 3.4, -0.9, -0.5, 3.4, 0.9, -0.5, 3.4], [1, 1, 1, 1]),
      new THREE.PointsMaterial({ color: 0xff7a3a, size: 2.2, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, map: dotTexture() }),
    )
    this.hull.add(this.engines)
    this.ship.add(this.hull)
    this.scene.add(this.ship)

    this.buildSky()
    this.planets = [...planets, ...EXTRA_PLANETS].slice(0, PLANET_SPOTS.length).map((cfg, i) => this.buildPlanet(cfg, i))
    this.holes = HOLE_SPOTS.map((spot) => this.buildHole(spot))
    this.buildPools()
    this.buildBeam()
    this.buildMarkers()

    this.pointer = new THREE.Vector2()
    this.keys = new Set()
    this.running = false
    this.blend = 1 // 0..1: how much of the controls the pilot has (eases in after start)
    this.grace = 0 // seconds during which black holes do not pull
    this.firing = false
    this.yaw = 0
    this.pitch = 0
    this.forward = new THREE.Vector3(0, 0, -1)
    this.pull = new THREE.Vector3()
    this.tmp = new THREE.Vector3()
    this.tmp2 = new THREE.Vector3()
    this.camTarget = new THREE.Vector3()
    this.last = performance.now()

    // Mouse: the pointer's distance from the middle of the screen steers, a
    // click shoots. Touch: the finger is a joystick that starts where it lands,
    // and the guns fire by themselves when a target is in front (see update).
    this.touch = false
    // automatic fire is for phones and tablets only, never for a computer
    // that happens to have a touch screen as well
    this.touchOnly = window.matchMedia('(hover: none) and (pointer: coarse)').matches
    this.stick = null // { id, x, y } where the finger went down
    this.onMove = (e) => {
      if (e.pointerType === 'touch') {
        if (!this.stick || e.pointerId !== this.stick.id) return
        const reach = Math.min(window.innerWidth, window.innerHeight) * 0.2
        const dx = THREE.MathUtils.clamp((e.clientX - this.stick.x) / reach, -1, 1)
        const dy = THREE.MathUtils.clamp((e.clientY - this.stick.y) / reach, -1, 1)
        this.pointer.set(dx, -dy)
        this.on.stick?.({ x: this.stick.x, y: this.stick.y, dx: dx * reach, dy: dy * reach, reach })
        return
      }
      this.pointer.set((e.clientX / window.innerWidth) * 2 - 1, -((e.clientY / window.innerHeight) * 2 - 1))
    }
    this.onDown = (e) => {
      if (e.target.closest?.('a, button, input, textarea, form')) return
      if (e.pointerType === 'touch') {
        this.touch = true
        if (this.stick) return // a second finger does nothing
        this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY }
        this.onMove(e)
        return
      }
      this.touch = false
      this.onMove(e)
      this.firing = true
    }
    this.onUp = (e) => {
      this.firing = false
      if (this.stick && (!e || e.pointerId === this.stick.id)) {
        // finger lifted: fly straight on
        this.stick = null
        this.pointer.set(0, 0)
        this.on.stick?.(null)
      }
    }
    this.onKey = (e) => {
      if (e.target.closest?.('input, textarea')) return
      if (e.type === 'keydown') this.keys.add(e.code)
      else this.keys.delete(e.code)
      if (this.running && ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault()
    }
    this.onResize = () => this.resize()
    window.addEventListener('pointermove', this.onMove)
    window.addEventListener('pointerdown', this.onDown)
    window.addEventListener('pointerup', this.onUp)
    window.addEventListener('pointercancel', this.onUp)
    window.addEventListener('keydown', this.onKey)
    window.addEventListener('keyup', this.onKey)
    window.addEventListener('resize', this.onResize)

    this.resize()
    this.reset()
    this.camera.position.set(0, 4, 16)
    this.frame = requestAnimationFrame(() => this.tick())
  }

  // ---------------------------------------------------------------- building

  material(color, { lit = 0, alpha = 1, wrap = 0 } = {}) {
    return new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { ...this.shared, uColor: { value: new THREE.Color(color) }, uLit: { value: lit }, uAlpha: { value: alpha }, uWrap: { value: wrap }, uScan: { value: 0 } },
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false, // dots never hide each other, but the ships hide what is behind them
    })
  }

  points(geometry, material, parent = this.scene) {
    const p = new THREE.Points(geometry, material)
    p.frustumCulled = false
    parent.add(p)
    return p
  }

  buildSky() {
    // far stars
    const pos = [], size = []
    for (let i = 0; i < 5000; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(rand(1500, 2600))
      pos.push(v.x, v.y, v.z)
      size.push(2 + Math.pow(Math.random(), 4) * 12)
    }
    this.points(cloud(pos, size), this.material('#9fb6ff'))
    // dust close to the ship: this is what makes speed visible
    for (const [color, count] of [['#9fb6ff', 500], ['#ff9a55', 140], ['#b58cff', 100]]) {
      const p = [], s = []
      for (let i = 0; i < count; i++) {
        p.push(rand(0, 360), rand(0, 360), rand(0, 360))
        s.push(rand(0.25, 0.9))
      }
      this.points(cloud(p, s), this.material(color, { wrap: 360, alpha: 0.8 }))
    }
    // the sun, far away
    const glow = glowSprite(0xffd9b0, 900, 0.8)
    glow.position.copy(this.sunDir).multiplyScalar(2800)
    this.scene.add(glow)
  }

  buildPlanet(cfg, index) {
    const r = (cfg.radius || 6) * 5
    const group = new THREE.Group()
    group.position.set(...PLANET_SPOTS[index])
    group.rotation.set(rand(0.2, 0.5), rand(0, 6), rand(-0.2, 0.2))
    const color = cfg.color || '#ffffff'
    const count = Math.round(Math.min(5200, r * r * (cfg.earth ? 6 : 1.4)))
    const mats = []
    if (cfg.earth) {
      const land = [], sea = [], ls = [], ss = []
      for (let i = 0; i < count; i++) {
        const y = 1 - (i / (count - 1)) * 2
        const ring = Math.sqrt(1 - y * y)
        const x = Math.cos(i * GOLDEN) * ring, z = Math.sin(i * GOLDEN) * ring
        if (isLand((Math.asin(y) * 180) / Math.PI, (Math.atan2(x, z) * 180) / Math.PI)) land.push(x, y, z), ls.push(rand(0.02, 0.035))
        else if (i % 3 === 0) sea.push(x, y, z), ss.push(rand(0.014, 0.026))
      }
      mats.push(this.points(cloud(sea, ss), this.material(color, { lit: 1 }), group).material)
      mats.push(this.points(cloud(land, ls), this.material(cfg.land || '#bfe6a0', { lit: 1 }), group).material)
    } else {
      mats.push(this.points(ball(count, 0.022, 0.05), this.material(color, { lit: 1 }), group).material)
    }
    if (cfg.ring) {
      const p = [], s = []
      for (let i = 0; i < count * 0.5; i++) {
        const a = rand(0, Math.PI * 2), d = 1.5 + Math.pow(Math.random(), 1.5) * 0.9
        p.push(Math.cos(a) * d, rand(-0.02, 0.02), Math.sin(a) * d)
        s.push(rand(0.012, 0.03))
      }
      mats.push(this.points(cloud(p, s), this.material(color), group).material)
    }
    group.scale.setScalar(r)
    this.scene.add(group)
    return { cfg, r, group, mats, color, label: cfg.label, found: false, scan: 0, spin: rand(0.02, 0.05) }
  }

  // Black hole: not a ball but a flat whirlpool. A black disc in the middle,
  // spiral arms of glowing dust around it, all in one tilted plane that
  // turns. What comes too close is drawn into that plane and round into
  // the middle (see "caught by a black hole" in update).
  buildHole(spot) {
    const group = new THREE.Group()
    group.position.set(...spot)
    const tilt = new THREE.Group()
    tilt.rotation.set(rand(0.9, 1.4), 0, rand(-0.5, 0.5))
    const disc = new THREE.Group() // turns around the plane's own axis
    const core = new THREE.Mesh(new THREE.CircleGeometry(HOLE_RADIUS, 48), new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide }))
    core.rotation.x = -Math.PI / 2
    disc.add(core)
    // three arms, wound tighter towards the middle; white hot inside, then
    // orange, violet at the rim
    for (const [color, from, to, count] of [['#fff1dd', 0, 0.16, 900], ['#ff9a4a', 0.1, 0.55, 1900], ['#b55cff', 0.45, 1, 1300]]) {
      const p = [], s = []
      for (let i = 0; i < count; i++) {
        const t = from + Math.pow(Math.random(), 1.4) * (to - from)
        const d = HOLE_RADIUS * (1.02 + t * 3.6)
        const a = (i % 3) * ((Math.PI * 2) / 3) - t * 5.5 + rand(-1, 1) * (0.12 + t * 0.45)
        p.push(Math.cos(a) * d, rand(-0.3, 0.3), Math.sin(a) * d)
        s.push(rand(0.35, 0.9))
      }
      this.points(cloud(p, s), this.material(color), disc)
    }
    // a thin bright edge around the black middle
    const edge = [], es = []
    for (let i = 0; i < 500; i++) {
      const a = rand(0, Math.PI * 2), d = HOLE_RADIUS * rand(1, 1.06)
      edge.push(Math.cos(a) * d, rand(-0.1, 0.1), Math.sin(a) * d)
      es.push(rand(0.3, 0.6))
    }
    this.points(cloud(edge, es), this.material('#ffffff'), disc)
    tilt.add(disc)
    group.add(tilt, glowSprite(0xff7a2a, HOLE_RADIUS * 9, 0.16))
    this.scene.add(group)
    const normal = new THREE.Vector3(0, 1, 0).applyEuler(tilt.rotation)
    return { group, disc, normal, position: group.position }
  }

  buildPools() {
    // asteroids: three lumpy shapes, all in red
    const shapes = [ball(110, 0.13, 0.26, 0.42), ball(110, 0.13, 0.26, 0.5), ball(140, 0.12, 0.24, 0.36)]
    const rockMat = this.material(RED, { lit: 1 })
    const bigMat = this.material('#ff2f62', { lit: 1 })
    this.rocks = Array.from({ length: 60 }, (_, i) => {
      const big = i % 6 === 0
      const mesh = this.points(pick(shapes), big ? bigMat : rockMat)
      return { mesh, big, alive: false, r: 1, hp: 1, wait: 0, vel: new THREE.Vector3(), spin: new THREE.Vector3(), color: big ? 0xff2f62 : 0xff5340 }
    })

    // repair cells
    const cellShape = ball(46, 0.22, 0.5)
    const cellMat = this.material('#5ff0c8')
    this.cells = Array.from({ length: 10 }, () => {
      const mesh = this.points(cellShape, cellMat)
      mesh.scale.setScalar(2)
      mesh.add(glowSprite(0x5ff0c8, 9, 0.5))
      return { mesh, alive: false, wait: 0 }
    })

    // enemy fighters: red line ships until their model has arrived
    this.enemies = Array.from({ length: 8 }, () => {
      const group = new THREE.Group()
      const body = new THREE.Group()
      body.add(lineShip(0xff5340))
      body.rotation.y = Math.PI // the line ship points to -z, enemies look along +z
      group.add(body, glowSprite(0xff2a2a, 16, 0.4))
      group.visible = false
      this.scene.add(group)
      return { group, body, alive: false, hp: 2, cooldown: 0, side: 1, dir: new THREE.Vector3(0, 0, 1) }
    })

    // laser bolts: ours are orange, theirs red and slower
    const bolt = new THREE.BoxGeometry(0.14, 0.14, 5)
    const make = (count, color) => {
      const mat = new THREE.MeshBasicMaterial({ color })
      return Array.from({ length: count }, () => {
        const mesh = new THREE.Mesh(bolt, mat)
        mesh.visible = false
        this.scene.add(mesh)
        return { mesh, alive: false, life: 0, vel: new THREE.Vector3() }
      })
    }
    this.bolts = make(40, 0xffc27a)
    this.shots = make(30, 0xff2a2a)
    for (const s of this.shots) s.mesh.scale.set(2.2, 2.2, 1)

    // sparks for explosions
    const n = (this.sparkCount = 900)
    this.sparkPos = new Float32Array(n * 3).fill(99999)
    this.sparkCol = new Float32Array(n * 3)
    this.sparkVel = new Float32Array(n * 3)
    this.sparkLife = new Float32Array(n)
    this.sparkNext = 0
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(this.sparkPos, 3))
    g.setAttribute('color', new THREE.BufferAttribute(this.sparkCol, 3))
    this.sparks = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.6, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, map: dotTexture() }))
    this.sparks.frustumCulled = false
    this.scene.add(this.sparks)
  }

  // scan beam: a cone of light from the ship that opens up to the planet
  buildBeam() {
    const g = new THREE.CylinderGeometry(0.01, 1, 1, 28, 1, true)
    g.translate(0, -0.5, 0) // tip at the origin, opening towards -y
    this.beam = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x6fe6ff, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }))
    this.beam.visible = false
    this.beam.frustumCulled = false
    this.scene.add(this.beam)
  }

  // Fetch the two ship models. { ship, enemy }: { url, rotationY, length }
  async loadModels({ ship, enemy }) {
    if (this.loading) return this.loading
    const one = async (cfg) => {
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js')
      return fit((await new GLTFLoader().loadAsync(cfg.url)).scene, cfg)
    }
    this.loading = Promise.allSettled([
      one(ship).then((model) => {
        if (this.disposed) return
        this.hull.remove(this.hull.children[0]) // the line stand-in
        this.hull.add(model)
      }),
      one(enemy).then((model) => {
        if (this.disposed) return
        // a red glow from inside, so they read as hostile from far away
        model.traverse((o) => o.material?.emissive?.set(0x661111))
        for (const e of this.enemies) {
          e.body.clear()
          e.body.rotation.y = 0
          e.body.add(model.clone())
        }
      }),
    ]).then((results) => {
      for (const r of results) if (r.status === 'rejected') console.warn('Ship model could not be loaded, using the line ship:', r.reason)
    })
    return this.loading
  }

  // ----------------------------------------------------------------- markers

  // Small pointers on screen. Off-screen targets sit at the edge as an arrow.
  buildMarkers() {
    this.markers = []
    if (!this.layer) return
    for (let i = 0; i < this.planets.length + this.holes.length + this.enemies.length + 2; i++) {
      const el = document.createElement('div')
      el.className = 'marker'
      el.innerHTML = '<i></i><span></span>'
      this.layer.append(el)
      this.markers.push({ el, label: el.lastChild, text: '' })
    }
  }

  updateMarkers() {
    if (!this.markers.length) return
    const w = window.innerWidth, h = window.innerHeight
    const ship = this.ship.position
    const targets = []
    if (this.running) {
      for (const e of this.enemies) if (e.alive) targets.push({ pos: e.group.position, kind: 'enemy', text: '' })
      for (const hole of this.holes) if (hole.position.distanceTo(ship) < 380) targets.push({ pos: hole.position, kind: 'hole', text: 'Black hole' })
      // unknown planets get a pointer with their distance, visited ones a pin
      for (const p of this.planets) targets.push(p.found ? { pos: p.group.position, kind: 'found', text: 'Discovered', pin: true } : { pos: p.group.position, kind: 'planet', text: 'Unknown' })
      const near = this.cells.filter((s) => s.alive).sort((a, b) => a.mesh.position.distanceToSquared(ship) - b.mesh.position.distanceToSquared(ship))
      if (this.shields < SHIELDS) for (const s of near.slice(0, 2)) targets.push({ pos: s.mesh.position, kind: 'cell', text: '' })
    }
    this.markers.forEach((m, i) => {
      const t = targets[i]
      if (!t) {
        m.el.style.display = 'none'
        return
      }
      const v = this.tmp.copy(t.pos).project(this.camera)
      const behind = v.z > 1
      let x = v.x, y = v.y
      if (behind) (x = -x), (y = -y)
      const off = behind || Math.abs(x) > 0.92 || Math.abs(y) > 0.86
      if (off) {
        const k = 1 / Math.max(Math.abs(x) / 0.92, Math.abs(y) / 0.86, 0.0001)
        x *= k
        y *= k
      }
      if (off && t.pin) {
        // pins stay on their planet; they are not shown as arrows at the edge
        m.el.style.display = 'none'
        return
      }
      m.el.style.display = ''
      m.el.className = `marker ${t.kind}${off ? ' off' : ''}`
      m.el.style.transform = `translate(${((x + 1) / 2) * w}px, ${((1 - y) / 2) * h}px)`
      m.el.style.setProperty('--turn', `${Math.atan2(-y, x)}rad`)
      const text = t.pin ? t.text : t.text ? `${t.text} · ${Math.round(t.pos.distanceTo(ship) / 10) * 10}` : ''
      if (text !== m.text) m.label.textContent = m.text = text
    })
  }

  // -------------------------------------------------------------------- game

  resize() {
    const w = window.innerWidth, h = window.innerHeight
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.fov = w < h ? 80 : 62
    this.camera.updateProjectionMatrix()
    this.shared.uScale.value = (h * this.pixelRatio) / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)))
  }

  // a free spot: inside the field, clear of planets, black holes and the ship
  place(target, minFromShip = 120, around = null, spread = WORLD * 0.85) {
    for (let i = 0; i < 30; i++) {
      if (around) target.copy(around).add(this.tmp2.randomDirection().multiplyScalar(rand(0.2, 1) * spread))
      else target.randomDirection().multiplyScalar(Math.cbrt(Math.random()) * spread)
      if (target.length() > WORLD * 0.92) continue
      if (target.distanceTo(this.ship.position) < minFromShip) continue
      if (this.planets.some((p) => target.distanceTo(p.group.position) < p.r * 1.35)) continue
      if (this.holes.some((hole) => target.distanceTo(hole.position) < HOLE_RADIUS * 6)) continue
      break
    }
    return target
  }

  spawnRock(rock, centre) {
    rock.r = rock.big ? rand(11, 16) : rand(4, 8)
    rock.hp = rock.big ? 3 : 1
    this.place(rock.mesh.position, 110, centre, centre ? 75 : undefined)
    rock.mesh.scale.setScalar(rock.r)
    rock.vel.randomDirection().multiplyScalar(rand(0.5, 3))
    rock.spin.set(rand(-0.5, 0.5), rand(-0.5, 0.5), 0)
    rock.alive = rock.mesh.visible = true
  }

  // stay: leave the ship where it is, with its heading and speed
  reset(stay = false) {
    if (!stay) {
      this.ship.position.set(0, 0, 0)
      this.yaw = this.pitch = 0
      this.ship.rotation.set(0, 0, 0)
      this.hull.rotation.set(0, 0, 0)
      this.speed = 30
    }
    this.ship.visible = true
    this.ship.scale.setScalar(1)
    this.hull.scale.setScalar(1)
    this.pull.set(0, 0, 0)
    // asteroid fields: one next to each planet, the rest in open space
    this.fields = Array.from({ length: 8 }, (_, i) => {
      const p = this.planets[i]
      const c = new THREE.Vector3()
      if (p) c.copy(p.group.position).add(this.tmp2.randomDirection().multiplyScalar(p.r * 2.8))
      else this.place(c, 180)
      return c
    })
    this.rocks.forEach((rock, i) => this.spawnRock(rock, this.fields[i % this.fields.length]))
    this.cells.forEach((s) => {
      this.place(s.mesh.position, 100)
      s.alive = s.mesh.visible = true
    })
    for (const e of this.enemies) e.alive = e.group.visible = false
    for (const b of [...this.bolts, ...this.shots]) b.alive = b.mesh.visible = false
    for (const p of this.planets) {
      p.found = false
      p.scan = 0
      for (const m of p.mats) m.uniforms.uScan.value = 0
    }
    this.beam.visible = false
    this.sparkPos.fill(99999)
    this.time = 0
    this.score = 0
    this.kills = 0
    this.shields = SHIELDS
    this.multiplier = 1
    this.safe = 0
    this.cooldown = 0
    this.enemyIn = 10
    this.shake = 0
    this.hudIn = 0
    this.edge = false
    this.danger = false
    this.scanning = null
    this.falling = null
  }

  // The ship is never moved when a run begins: it keeps flying from where it
  // is cruising behind the start screen, with the same heading and speed.
  // Steering and speed are then handed over gradually (this.blend).
  start() {
    const ship = this.ship.position
    this.reset(true)
    this.blend = 0
    // a start next to a black hole would be unfair: it lets go for a moment
    this.grace = this.holes.some((hole) => hole.position.distanceTo(ship) < HOLE_REACH + 30) ? 4 : 0
    this.running = true
    this.pointer.set(0, 0)
    this.stick = null
    this.on.stick?.(null)
    this.hud()
  }

  hud() {
    this.on.hud?.({
      score: Math.floor(this.score),
      shields: this.shields,
      multiplier: this.multiplier,
      found: this.planets.filter((p) => p.found).length,
      planets: this.planets.length,
      edge: this.edge,
      danger: this.danger,
      scan: this.scanning ? Math.round(this.scanning.scan * 100) : null,
    })
  }

  burst(pos, count, color, power) {
    const c = new THREE.Color(color)
    for (let i = 0; i < count; i++) {
      const k = (this.sparkNext = (this.sparkNext + 1) % this.sparkCount) * 3
      this.sparkPos.set([pos.x, pos.y, pos.z], k)
      const v = this.tmp2.randomDirection().multiplyScalar(rand(0.2, 1) * power)
      this.sparkVel.set([v.x, v.y, v.z], k)
      this.sparkCol.set([c.r, c.g, c.b], k)
      this.sparkLife[k / 3] = rand(0.4, 1.1)
    }
  }

  // What the guns would hit: the nearest enemy or asteroid in a cone in front
  // of the ship. Used for automatic fire on touch screens.
  targetAhead() {
    const ship = this.ship.position
    let best = null, bestDist = 300
    const check = (pos, cone) => {
      const to = this.tmp.copy(pos).sub(ship)
      const dist = to.length()
      if (dist < bestDist && to.dot(this.forward) / dist > cone) (best = pos), (bestDist = dist)
    }
    for (const e of this.enemies) if (e.alive) check(e.group.position, 0.93)
    for (const r of this.rocks) if (r.alive) check(r.mesh.position, 0.965)
    return best
  }

  // aim: a position the bolts should fly to; without it they go straight ahead
  fire(aim = null) {
    for (const side of [-1, 1]) {
      const bolt = this.bolts.find((b) => !b.alive)
      if (!bolt) return
      bolt.mesh.position.copy(this.ship.position).add(this.tmp.set(3.6 * side, 0, -3).applyQuaternion(this.ship.quaternion))
      bolt.mesh.quaternion.copy(this.ship.quaternion)
      bolt.vel.copy(this.forward).multiplyScalar(520)
      if (aim) {
        bolt.mesh.lookAt(aim)
        bolt.vel.copy(aim).sub(bolt.mesh.position).normalize().multiplyScalar(520)
      }
      bolt.life = 1.3
      bolt.alive = bolt.mesh.visible = true
    }
    this.on.sound?.('laser')
  }

  damage(at) {
    this.burst(at, 60, 0xff6600, 45)
    this.shields--
    this.multiplier = 1
    this.safe = 2.2
    this.shake = 0.5
    this.on.hit?.()
    this.on.sound?.('hit')
    this.hud()
    if (this.shields <= 0) this.end('destroyed')
  }

  update(dt) {
    const ship = this.ship.position
    this.time += dt

    // Caught by a black hole: no more control. The ship is snatched into the
    // middle and shrinks to nothing in a fraction of a second; the hole
    // answers with a burst, and after a short beat the run is over.
    if (this.falling) {
      const f = this.falling
      f.t += dt
      const k = Math.min(1, f.t / FALL_SNATCH)
      ship.lerpVectors(f.from, f.hole.position, k * k)
      this.ship.scale.setScalar((1 - k) ** 2)
      this.hull.rotation.z += dt * 14
      this.shake = 0.2
      if (k >= 1 && !f.gone) {
        f.gone = true
        this.ship.visible = false
        this.burst(f.hole.position, 160, 0xb55cff, 70)
        this.burst(f.hole.position, 80, 0xfff1dd, 40)
        this.shake = 0.7
        this.on.hit?.()
      }
      if (f.t >= FALL_TIME) this.end('hole')
      return
    }

    // steering: the further the pointer is from the middle, the harder the turn
    const key = (...codes) => (codes.some((c) => this.keys.has(c)) ? 1 : 0)
    const curve = (v) => Math.sign(v) * Math.max(0, Math.abs(v) - 0.06) ** 1.4
    let sx = curve(this.pointer.x), sy = curve(this.pointer.y)
    const kx = key('ArrowRight', 'KeyD') - key('ArrowLeft', 'KeyA')
    const ky = key('ArrowUp', 'KeyW') - key('ArrowDown', 'KeyS')
    if (kx) sx = kx * 0.8
    if (ky) sy = ky * 0.8
    // the first moments of a run: the cruise turn fades out, the controls fade in
    this.blend = Math.min(1, this.blend + dt / 1.6)
    const hand = this.blend * this.blend
    sx *= hand
    sy *= hand

    // at the edge of the field the ship turns back by itself
    this.edge = ship.length() > WORLD
    if (this.edge) {
      const home = this.tmp.copy(ship).multiplyScalar(-1).normalize()
      const wantYaw = Math.atan2(-home.x, -home.z)
      const diff = ((((wantYaw - this.yaw) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI
      this.yaw += diff * Math.min(1, dt * 2)
      this.pitch += (Math.asin(home.y) - this.pitch) * Math.min(1, dt * 2)
      sx = THREE.MathUtils.clamp(-diff, -1, 1)
    } else {
      this.yaw += -sx * 1.7 * dt + CRUISE_TURN * (1 - this.blend) * dt
      this.pitch = THREE.MathUtils.clamp(this.pitch + sy * 1.4 * dt, -1.35, 1.35)
    }
    this.ship.rotation.set(this.pitch, this.yaw, 0)
    this.forward.set(0, 0, -1).applyQuaternion(this.ship.quaternion)
    const ease = 1 - Math.exp(-dt * 6)
    this.hull.rotation.z += (-sx * 0.85 - this.hull.rotation.z) * ease // bank into the turn
    this.hull.rotation.x += (sy * 0.25 - this.hull.rotation.x) * ease

    this.boost = key('ShiftLeft', 'ShiftRight') === 1
    this.speed += ((this.boost ? 115 : this.scanning ? 40 : 62) - this.speed) * (1 - Math.exp(-dt * (0.7 + 2.3 * this.blend)))
    ship.addScaledVector(this.forward, this.speed * dt)

    // black holes pull, harder the closer you get
    this.danger = false
    this.near = 0
    this.grace = Math.max(0, this.grace - dt)
    for (const hole of this.holes) {
      if (this.grace > 0) break
      const to = this.tmp.copy(hole.position).sub(ship)
      const d = to.length()
      if (d > HOLE_REACH) continue
      this.danger = true
      this.near = Math.max(this.near, 1 - (d - HOLE_CATCH) / (HOLE_REACH - HOLE_CATCH))
      this.pull.addScaledVector(to.normalize(), Math.min(130, 32000 / (d * d)) * dt)
      this.shake = Math.max(this.shake, 0.12 * (1 - d / HOLE_REACH))
      if (d < HOLE_CATCH) {
        this.falling = { hole, t: 0, from: ship.clone(), gone: false }
        this.firing = false
        this.on.sound?.('fall')
        return
      }
    }
    this.pull.multiplyScalar(Math.exp(-dt * 1.4))
    ship.addScaledVector(this.pull, dt)

    // guns
    this.cooldown -= dt
    if (this.cooldown <= 0) {
      if (this.firing || this.keys.has('Space')) {
        this.cooldown = 0.14
        this.fire()
      } else if (this.touch && this.touchOnly) {
        // touch screens: fire by itself, and straight at the target
        const target = this.targetAhead()
        if (target) {
          this.cooldown = 0.16
          this.fire(this.tmp2.copy(target))
        }
      }
    }
    for (const b of [...this.bolts, ...this.shots]) {
      if (!b.alive) continue
      b.mesh.position.addScaledVector(b.vel, dt)
      b.life -= dt
      if (b.life <= 0) b.alive = b.mesh.visible = false
    }

    this.safe -= dt
    const hitBy = (pos, radius) => {
      for (const b of this.bolts) {
        if (b.alive && b.mesh.position.distanceToSquared(pos) < (radius + 3.2) ** 2) {
          b.alive = b.mesh.visible = false
          return b
        }
      }
      return null
    }

    // asteroids
    for (const rock of this.rocks) {
      if (!rock.alive) {
        rock.wait -= dt
        if (rock.wait <= 0) this.spawnRock(rock, pick(this.fields))
        continue
      }
      const p = rock.mesh.position
      p.addScaledVector(rock.vel, dt)
      rock.mesh.rotation.x += rock.spin.x * dt
      rock.mesh.rotation.y += rock.spin.y * dt
      const bolt = hitBy(p, rock.r)
      if (bolt) {
        rock.hp--
        this.burst(bolt.mesh.position, 8, 0xffb27a, 22)
        if (rock.hp <= 0) {
          rock.alive = rock.mesh.visible = false
          rock.wait = rand(8, 16)
          this.burst(p, Math.round(10 * rock.r), rock.color, 12 + rock.r * 3)
          this.score += (rock.big ? 150 : 40) * this.multiplier
          this.multiplier = Math.min(8, this.multiplier + (rock.big ? 1 : 0))
          this.kills++
          this.on.sound?.('boom')
          continue
        }
      }
      if (this.safe <= 0 && p.distanceToSquared(ship) < (rock.r * 0.7 + 2) ** 2) {
        rock.alive = rock.mesh.visible = false
        rock.wait = rand(8, 16)
        this.damage(p)
        if (!this.running) return
      }
    }

    // repair cells
    for (const s of this.cells) {
      if (!s.alive) {
        s.wait -= dt
        if (s.wait <= 0) {
          this.place(s.mesh.position, 160)
          s.alive = s.mesh.visible = true
        }
        continue
      }
      s.mesh.rotation.y += dt * 1.5
      if (s.mesh.position.distanceToSquared(ship) < 9 ** 2) {
        s.alive = s.mesh.visible = false
        s.wait = rand(6, 10)
        const repaired = this.shields < SHIELDS
        if (repaired) this.shields++
        this.score += 100 * this.multiplier
        this.burst(s.mesh.position, 34, 0x5ff0c8, 26)
        this.on.sound?.('pickup')
        if (repaired) this.on.message?.('Shield repaired')
        this.hud()
      }
    }

    // enemy fighters: more of them the longer the run lasts
    this.enemyIn -= dt
    const allowed = Math.min(this.enemies.length, 2 + Math.floor(this.time / 30))
    if (this.enemyIn <= 0 && this.enemies.filter((e) => e.alive).length < allowed) {
      this.enemyIn = 6
      const enemy = this.enemies.find((e) => !e.alive)
      // they arrive from ahead, so you see them coming
      enemy.group.position.copy(ship).addScaledVector(this.forward, 320).add(this.tmp.randomDirection().multiplyScalar(140))
      enemy.hp = 2
      enemy.cooldown = rand(2, 3.5)
      enemy.side = Math.random() < 0.5 ? -1 : 1
      enemy.dir.copy(ship).sub(enemy.group.position).normalize()
      enemy.alive = enemy.group.visible = true
    }
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue
      const p = enemy.group.position
      const to = this.tmp.copy(ship).sub(p)
      const dist = to.length()
      to.normalize()
      // close in, then circle the ship at a distance
      const around = this.tmp2.crossVectors(to, THREE.Object3D.DEFAULT_UP).normalize().multiplyScalar(enemy.side)
      const want = dist > 170 ? to : dist < 90 ? around.addScaledVector(to, -0.7) : around.addScaledVector(to, 0.15)
      enemy.dir.lerp(want.normalize(), Math.min(1, dt * 0.8)).normalize()
      p.addScaledVector(enemy.dir, 30 * dt)
      enemy.group.lookAt(this.tmp2.copy(p).add(enemy.dir))

      // they aim a little ahead of the ship, and not very well
      enemy.cooldown -= dt
      if (enemy.cooldown <= 0 && dist < 280) {
        enemy.cooldown = rand(2.2, 3.6)
        const shot = this.shots.find((s) => !s.alive)
        if (shot) {
          const lead = dist / 150
          const aim = this.tmp2.copy(ship).addScaledVector(this.forward, this.speed * lead * 0.8).add(new THREE.Vector3().randomDirection().multiplyScalar(7))
          shot.mesh.position.copy(p)
          shot.mesh.lookAt(aim)
          shot.vel.copy(aim).sub(p).normalize().multiplyScalar(150)
          shot.life = 3
          shot.alive = shot.mesh.visible = true
          this.on.sound?.('enemy')
        }
      }
      if (hitBy(p, 6.5)) {
        enemy.hp--
        this.burst(p, 14, 0xff5340, 24)
        if (enemy.hp <= 0) {
          enemy.alive = enemy.group.visible = false
          this.burst(p, 70, 0xff5340, 40)
          this.score += 300 * this.multiplier
          this.multiplier = Math.min(8, this.multiplier + 1)
          this.kills++
          this.on.sound?.('boom')
          this.on.message?.('Enemy down')
        }
      } else if (this.safe <= 0 && dist < 5.5) {
        enemy.alive = enemy.group.visible = false
        this.damage(p)
        if (!this.running) return
      }
    }
    for (const shot of this.shots) {
      if (shot.alive && this.safe <= 0 && shot.mesh.position.distanceToSquared(ship) < 3.2 ** 2) {
        shot.alive = shot.mesh.visible = false
        this.damage(ship)
        if (!this.running) return
      }
    }

    // planets: stay close for a moment and the ship scans them
    this.scanning = null
    for (const planet of this.planets) {
      const c = planet.group.position
      const dist = c.distanceTo(ship)
      if (!planet.found) {
        const inRange = dist < planet.r * 4 + 70
        planet.scan = THREE.MathUtils.clamp(planet.scan + (inRange ? dt / 1.8 : -dt * 0.4), 0, 1)
        if (inRange) this.scanning = planet
        for (const m of planet.mats) m.uniforms.uScan.value = planet.scan
        if (planet.scan >= 1) {
          planet.found = true
          this.scanning = null
          for (const m of planet.mats) m.uniforms.uScan.value = 0
          this.score += 500 * this.multiplier
          this.burst(ship, 40, 0x6fe6ff, 30)
          this.on.sound?.('found')
          this.on.message?.(`New planet found: ${planet.label}`)
          this.hud()
          if (this.planets.every((p) => p.found)) return this.end('complete')
        }
      }
      // Planets cannot be crashed into: close to the surface the ship is
      // pushed outwards and its nose is turned along the surface, so it
      // sweeps around the planet.
      const cushion = planet.r * 0.5 + 30
      if (dist < planet.r + cushion) {
        const normal = this.tmp.copy(ship).sub(c).normalize()
        const depth = 1 - (dist - planet.r) / cushion // 0 at the edge, 1 on the surface
        ship.addScaledVector(normal, depth * depth * 90 * dt)
        const inward = this.forward.dot(normal)
        if (inward < 0) {
          const out = this.tmp2.copy(this.forward).addScaledVector(normal, -inward * Math.min(1, depth * 6 * dt + depth * depth)).normalize()
          this.yaw = Math.atan2(-out.x, -out.z)
          this.pitch = Math.asin(THREE.MathUtils.clamp(out.y, -1, 1))
        }
        if (dist < planet.r + 4) ship.copy(c).addScaledVector(normal, planet.r + 4)
      }
    }
    // the beam: from the nose of the ship, opening up to the size of the planet
    this.beam.visible = !!this.scanning
    if (this.scanning) {
      const c = this.scanning.group.position
      const way = this.tmp.copy(c).sub(ship)
      const length = way.length()
      this.beam.position.copy(ship)
      this.beam.quaternion.setFromUnitVectors(this.tmp2.set(0, -1, 0), way.normalize())
      this.beam.scale.set(this.scanning.r, length, this.scanning.r)
      this.beam.material.opacity = 0.08 + 0.06 * Math.sin(this.time * 30) + 0.05 * this.scanning.scan
    }

    this.ship.visible = this.safe <= 0 || Math.floor(this.safe * 12) % 2 === 0
    this.hudIn -= dt
    if (this.hudIn <= 0) {
      this.hudIn = 0.12
      this.hud()
    }
  }

  // reason: destroyed | hole | complete
  end(reason) {
    if (!this.running) return
    this.running = false
    this.firing = false
    this.stick = null
    this.on.stick?.(null)
    this.falling = null
    this.beam.visible = false
    this.scanning = null
    this.danger = this.edge = false
    if (reason === 'complete') {
      this.score += 1000 + this.shields * 300
      this.on.sound?.('win')
    } else {
      this.ship.visible = false
      if (reason === 'destroyed') this.burst(this.ship.position, 200, 0xdfe8ff, 60)
      if (reason === 'destroyed') this.on.sound?.('lost')
    }
    this.hud()
    this.on.over?.({
      score: Math.floor(this.score),
      time: Math.round(this.time * 10) / 10,
      kills: this.kills,
      planets: this.planets.filter((p) => p.found).length,
      reason,
    })
  }

  tick() {
    this.frame = requestAnimationFrame(() => this.tick())
    const now = performance.now()
    const dt = Math.min((now - this.last) / 1000, 0.05)
    this.last = now
    if (document.hidden) return
    this.shared.uTime.value += dt

    if (this.running) {
      this.update(dt)
      // engine, black hole and scan are heard for as long as they last
      this.on.state?.(this.running ? { speed: this.speed, boost: this.boost, near: this.falling ? 1 : this.near || 0, scan: this.scanning ? this.scanning.scan : null } : null)
    } else {
      // Between games the ship cruises in a wide circle near the middle of
      // the map, clear of the black holes. After a run it first flies back
      // there by itself, so the next run can begin wherever it is.
      const ship = this.ship.position
      if (ship.length() > 240) {
        const home = this.tmp.copy(ship).multiplyScalar(-1).normalize()
        const wantYaw = Math.atan2(-home.x, -home.z)
        const diff = ((((wantYaw - this.yaw) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI
        this.yaw += diff * Math.min(1, dt * 0.8)
        this.pitch += (Math.asin(home.y) - this.pitch) * Math.min(1, dt * 0.8)
      } else {
        this.yaw += dt * CRUISE_TURN
        this.pitch *= 1 - Math.min(1, dt)
      }
      this.ship.rotation.set(this.pitch, this.yaw, 0)
      this.forward.set(0, 0, -1).applyQuaternion(this.ship.quaternion)
      this.hull.rotation.z += (0.25 - this.hull.rotation.z) * Math.min(1, dt * 2)
      this.hull.rotation.x *= 1 - Math.min(1, dt * 2)
      this.speed += (26 - this.speed) * Math.min(1, dt)
      this.ship.position.addScaledVector(this.forward, this.speed * dt)
    }
    this.shared.uShip.value.copy(this.ship.position)
    for (const p of this.planets) p.group.rotation.y += dt * p.spin
    for (const hole of this.holes) hole.disc.rotation.y += dt * 0.9

    // sparks
    for (let i = 0; i < this.sparkCount; i++) {
      if (this.sparkLife[i] <= 0) continue
      this.sparkLife[i] -= dt
      const k = i * 3
      if (this.sparkLife[i] <= 0) {
        this.sparkPos[k] = 99999
        continue
      }
      this.sparkPos[k] += this.sparkVel[k] * dt
      this.sparkPos[k + 1] += this.sparkVel[k + 1] * dt
      this.sparkPos[k + 2] += this.sparkVel[k + 2] * dt
    }
    this.sparks.geometry.attributes.position.needsUpdate = true
    this.sparks.geometry.attributes.color.needsUpdate = true

    // engines flicker and flare with the boost
    this.engines.material.size = (this.boost && this.running ? 3.6 : 2) + Math.random() * 0.8

    // chase camera: behind and a little above, shakes after a hit
    this.shake = Math.max(0, this.shake - dt)
    const j = this.shake * 2
    this.camTarget.set(rand(-j, j), 3.6 + rand(-j, j), 17 + (this.speed - 62) * 0.05).applyQuaternion(this.ship.quaternion).add(this.ship.position)
    if (this.falling) {
      // the camera stays where it is and watches the hole take the ship
      this.camera.lookAt(this.falling.hole.position)
    } else {
      this.camera.position.lerp(this.camTarget, 1 - Math.exp(-dt * 7))
      this.camera.lookAt(this.tmp.copy(this.ship.position).addScaledVector(this.forward, 40))
    }
    this.camera.updateMatrixWorld()

    this.renderer.render(this.scene, this.camera)
    this.updateMarkers()
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.frame)
    window.removeEventListener('pointermove', this.onMove)
    window.removeEventListener('pointerdown', this.onDown)
    window.removeEventListener('pointerup', this.onUp)
    window.removeEventListener('pointercancel', this.onUp)
    window.removeEventListener('keydown', this.onKey)
    window.removeEventListener('keyup', this.onKey)
    window.removeEventListener('resize', this.onResize)
    for (const m of this.markers) m.el.remove()
    this.scene.traverse((o) => {
      o.geometry?.dispose()
      for (const m of [].concat(o.material || [])) {
        for (const value of Object.values(m)) if (value?.isTexture) value.dispose()
        m.dispose()
      }
    })
    dot = null
    this.renderer.dispose()
  }
}

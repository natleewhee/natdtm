// src/components/town/stage.ts
// Draws Money town with three.js. Everything is built from simple shapes in
// code (no model files), and this module is only ever loaded with import()
// from TownView, so three.js never reaches another page's bundle.
//
// What stands where, and how tall, is decided in lib/town/model.ts. This
// file only draws it.

import * as THREE from 'three'
import type { PlotId, Town } from '@/lib/town/model'

const FLOOR_H = 0.48
const PLOTS: Record<Exclude<PlotId, 'car'>, { x: number; z: number; w: number; d: number }> = {
  home: { x: -4.2, z: -2.4, w: 4, d: 2 },
  cpf: { x: 2.7, z: -2.5, w: 5.4, d: 2 },
  cash: { x: -4.5, z: 1.9, w: 2.4, d: 2 },
  invest: { x: 0.2, z: 1.7, w: 2.2, d: 2 },
  cover: { x: 4.2, z: 1.7, w: 4.2, d: 1.4 },
}
const ROAD = { hw: 7.6, hd: 4.9, r: 1.2 }

const DAY = { grass: 0x9dbf7a, road: 0x8d8780, dash: 0xf4efe6, wall: 0xf6efe3, trim: 0xe0763f, window: 0x7fa6bd, scaffold: 0xa9805a, path: 0xe5d8c4, leaf: 0x5f9a55, trunk: 0x8a6444, glow: 0x000000 }
const NIGHT = { grass: 0x3c5638, road: 0x35302c, dash: 0xa89886, wall: 0xa89a8a, trim: 0xe0763f, window: 0xffd98a, scaffold: 0xd0a070, path: 0x6a5d50, leaf: 0x3f7044, trunk: 0x6b4d35, glow: 0xffc860 }

export type StageOptions = {
  canvas: HTMLCanvasElement
  town: Town
  night: boolean
  still: boolean
  labels: Partial<Record<PlotId, HTMLElement | null>>
  onPick: (id: PlotId) => void
}
export type StageHandle = { select: (id: PlotId | null) => void; dispose: () => void }

/** Where the car is, and which way it faces, t (0..1) of the way round the ring road. */
function onRoad(t: number): { x: number; z: number; a: number } {
  const { hw, hd, r } = ROAD
  const w = 2 * (hw - r), d = 2 * (hd - r), q = (Math.PI / 2) * r
  let s = (((t % 1) + 1) % 1) * (2 * w + 2 * d + 4 * q)
  const sides: [number, number, number, number][] = [
    // start x, start z, heading, length; every corner turns left
    [-hw + r, hd, 0, w], [hw, hd - r, Math.PI / 2, d], [hw - r, -hd, Math.PI, w], [-hw, -hd + r, 1.5 * Math.PI, d],
  ]
  for (const [x, z, a, len] of sides) {
    const dx = Math.cos(a), dz = -Math.sin(a)
    if (s <= len) return { x: x + dx * s, z: z + dz * s, a }
    s -= len
    if (s <= q) {
      const th = s / r
      const cx = x + dx * len - Math.sin(a) * r, cz = z + dz * len - Math.cos(a) * r
      return { x: cx + Math.sin(a + th) * r, z: cz + Math.cos(a + th) * r, a: a + th }
    }
    s -= q
  }
  return { x: -hw + r, z: hd, a: 0 }
}

/** Throws when WebGL is unavailable, so the caller can show the list on its own. */
export function createTownStage({ canvas, town, night, still, labels, onPick }: StageOptions): StageHandle {
  const P = night ? NIGHT : DAY
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 120)
  const world = new THREE.Group()
  // On a tall, narrow screen start turned further round, so the town fills it.
  world.rotation.y = canvas.clientWidth < canvas.clientHeight * 1.1 ? -0.8 : -0.42
  scene.add(world)
  scene.add(new THREE.HemisphereLight(night ? 0x8fa3d0 : 0xffffff, night ? 0x2a2430 : 0xc9b79c, night ? 2.2 : 1.9))
  const sun = new THREE.DirectionalLight(night ? 0xb9c8ff : 0xfff0d8, night ? 1.7 : 2.4)
  sun.position.set(7, 14, 9)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 40 })
  sun.shadow.bias = -0.0008
  sun.shadow.normalBias = 0.03
  scene.add(sun)

  const mats = new Map<string, THREE.MeshStandardMaterial>()
  const mat = (color: number, glow = 0) => {
    const key = `${color}|${glow}`
    let m = mats.get(key)
    if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, emissive: glow, emissiveIntensity: glow ? 0.75 : 0 }); mats.set(key, m) }
    return m
  }
  const mesh = (geo: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const o = new THREE.Mesh(geo, m)
    o.position.set(x, y, z)
    o.castShadow = o.receiveShadow = true
    parent.add(o)
    return o
  }
  /** A box standing on y. */
  const box = (parent: THREE.Object3D, w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0) =>
    mesh(new THREE.BoxGeometry(w, h, d), mat(color), parent, x, y + h / 2, z)

  /** Rows of windows on the front and back of a block, one row per whole floor. */
  const windows = (parent: THREE.Object3D, w: number, d: number, floors: number, cols: number, seed = 1) => {
    const rows = Math.floor(floors + 1e-6)
    if (rows < 1) return
    const geo = new THREE.BoxGeometry((w / cols) * 0.56, FLOOR_H * 0.46, 0.04)
    const lit: [number, number, number][] = [], dark: [number, number, number][] = []
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) for (const side of [1, -1]) {
      const at: [number, number, number] = [-w / 2 + (c + 0.5) * (w / cols), (r + 0.55) * FLOOR_H, side * (d / 2 + 0.01)]
      ;(night && (r * 7 + c * 5 + seed * 3 + side) % 4 === 0 ? dark : lit).push(at)
    }
    const put = (list: [number, number, number][], m: THREE.Material) => {
      if (!list.length) return
      const inst = new THREE.InstancedMesh(geo, m, list.length)
      const mx = new THREE.Matrix4()
      list.forEach((p, i) => inst.setMatrixAt(i, mx.makeTranslation(...p)))
      parent.add(inst)
    }
    put(lit, mat(P.window, P.glow))
    put(dark, mat(0x4a4440))
  }

  // ── Ground and the ring road ──
  const slab = new THREE.Shape()
  const gw = ROAD.hw + 1, gd = ROAD.hd + 1, gr = 1.8
  slab.moveTo(-gw + gr, -gd); slab.lineTo(gw - gr, -gd); slab.quadraticCurveTo(gw, -gd, gw, -gd + gr)
  slab.lineTo(gw, gd - gr); slab.quadraticCurveTo(gw, gd, gw - gr, gd)
  slab.lineTo(-gw + gr, gd); slab.quadraticCurveTo(-gw, gd, -gw, gd - gr)
  slab.lineTo(-gw, -gd + gr); slab.quadraticCurveTo(-gw, -gd, -gw + gr, -gd)
  const ground = mesh(new THREE.ExtrudeGeometry(slab, { depth: 0.5, bevelEnabled: false, curveSegments: 8 }), mat(P.grass), world)
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -0.5
  ground.castShadow = false

  const N = 96, half = 0.42, verts: number[] = [], idx: number[] = []
  for (let i = 0; i <= N; i++) {
    const p = onRoad(i / N)
    const nx = Math.sin(p.a), nz = Math.cos(p.a)
    verts.push(p.x + nx * half, 0.012, p.z + nz * half, p.x - nx * half, 0.012, p.z - nz * half)
    if (i < N) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) }
  }
  const roadGeo = new THREE.BufferGeometry()
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3))
  roadGeo.setIndex(idx)
  roadGeo.computeVertexNormals()
  const roadMat = new THREE.MeshStandardMaterial({ color: P.road, roughness: 1, side: THREE.DoubleSide })
  mesh(roadGeo, roadMat, world).castShadow = false
  const dashes = new THREE.InstancedMesh(new THREE.BoxGeometry(0.36, 0.01, 0.05), mat(P.dash), 44)
  {
    const o = new THREE.Object3D()
    for (let i = 0; i < 44; i++) { const p = onRoad(i / 44); o.position.set(p.x, 0.022, p.z); o.rotation.y = p.a; o.updateMatrix(); dashes.setMatrixAt(i, o.matrix) }
    world.add(dashes)
  }

  // ── Plots ──
  const groups = {} as Record<PlotId, THREE.Group>
  const tops = {} as Record<PlotId, number>
  const rings = {} as Partial<Record<PlotId, THREE.Mesh>>
  for (const [id, p] of Object.entries(PLOTS) as [Exclude<PlotId, 'car'>, { x: number; z: number; w: number; d: number }][]) {
    const pad = mesh(new THREE.BoxGeometry(p.w + 0.3, 0.06, p.d + 0.3), mat(P.path), world, p.x, 0.01, p.z)
    pad.castShadow = false
    pad.userData.plot = id
    const ring = mesh(new THREE.BoxGeometry(p.w + 0.56, 0.05, p.d + 0.56), mat(0xe0763f, 0xe0763f), world, p.x, 0, p.z)
    ring.castShadow = false
    ring.visible = false
    rings[id] = ring
    const g = new THREE.Group()
    g.position.set(p.x, 0.04, p.z)
    g.userData.plot = id
    world.add(g)
    groups[id] = g
    tops[id] = 0.5
  }
  /** Pegs and string round a plot that has nothing on it yet. */
  const pegs = (id: Exclude<PlotId, 'car'>) => {
    const { w, d } = PLOTS[id]
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(groups[id], 0.08, 0.34, 0.08, P.scaffold, sx * (w / 2 - 0.15), 0, sz * (d / 2 - 0.15))
    for (const sz of [-1, 1]) box(groups[id], w - 0.3, 0.025, 0.025, P.trim, 0, 0.26, sz * (d / 2 - 0.15))
    for (const sx of [-1, 1]) box(groups[id], 0.025, 0.025, d - 0.3, P.trim, sx * (w / 2 - 0.15), 0.26, 0)
  }

  // Home: an HDB slab block or a narrower condo tower; the loan's floors are scaffolding.
  if (town.home.built) {
    const g = groups.home
    const w = town.home.hdb ? 3.6 : 2, d = town.home.hdb ? 1.1 : 1.5
    const own = town.home.owned * FLOOR_H, loan = town.home.loan * FLOOR_H
    if (own > 0) {
      box(g, w, own, d, P.wall)
      windows(g, w, d, town.home.owned, town.home.hdb ? 9 : 5)
      if (town.home.hdb) for (const x of [-w / 2 + 0.22, w / 2 - 0.22]) box(g, 0.34, own + 0.02, d + 0.06, P.trim, x)
      else for (let f = 1; f <= Math.floor(town.home.owned + 1e-6); f++) box(g, w + 0.18, 0.05, d + 0.18, P.trim, 0, f * FLOOR_H - 0.05)
    }
    if (loan > 0) {
      const ghost = new THREE.MeshStandardMaterial({ color: P.scaffold, transparent: true, opacity: 0.22, depthWrite: false })
      const shell = mesh(new THREE.BoxGeometry(w - 0.06, loan, d - 0.06), ghost, g, 0, own + loan / 2)
      shell.castShadow = false
      const levels = Math.max(1, Math.round(town.home.loan)), bays = town.home.hdb ? 6 : 3
      for (let i = 0; i <= levels; i++) for (const s of [-1, 1]) {
        box(g, w + 0.16, 0.04, 0.04, P.scaffold, 0, own + (loan * i) / levels - 0.02, s * (d / 2 + 0.06))
        box(g, 0.04, 0.04, d + 0.16, P.scaffold, s * (w / 2 + 0.06), own + (loan * i) / levels - 0.02, 0)
      }
      for (let i = 0; i <= bays; i++) for (const s of [-1, 1]) box(g, 0.04, loan, 0.04, P.scaffold, -w / 2 - 0.06 + ((w + 0.12) * i) / bays, own, s * (d / 2 + 0.06))
    }
    tops.home = own + loan
  } else pegs('home')

  // CPF: Ordinary, Special and MediSave, in the site's three signal colours.
  const cpfTotal = town.cpf.oa + town.cpf.sa + town.cpf.ma
  if (cpfTotal > 0) {
    ([['oa', 0x4f8fc0], ['sa', 0x3f9a6b], ['ma', 0xcf6a5e]] as const).forEach(([key, color], i) => {
      const f = town.cpf[key]
      if (f <= 0) return
      const t = new THREE.Group()
      t.position.x = (i - 1) * 1.75
      groups.cpf.add(t)
      box(t, 1.25, f * FLOOR_H, 1.25, color)
      windows(t, 1.25, 1.25, f, 3, i + 2)
      box(t, 1.37, 0.08, 1.37, P.wall, 0, f * FLOOR_H)
      tops.cpf = Math.max(tops.cpf, f * FLOOR_H)
    })
  } else pegs('cpf')

  // Savings: a shophouse kopitiam with tables outside.
  if (town.cash > 0) {
    const g = groups.cash, h = town.cash * FLOOR_H
    box(g, 1.7, h, 1.1, 0xe9b65a, 0, 0, -0.35)
    const w = new THREE.Group(); w.position.z = -0.35; g.add(w)
    windows(w, 1.7, 1.1, town.cash, 4, 3)
    const roof = mesh(new THREE.CylinderGeometry(0.02, 1.02, 0.34, 4, 1), mat(0xb9573a), g, 0, h + 0.17, -0.35)
    roof.rotation.y = Math.PI / 4
    roof.scale.set(1.25, 1, 0.82)
    for (const x of [-0.6, 0.1, 0.8]) {
      box(g, 0.05, 0.16, 0.05, P.trunk, x, 0, 0.68)
      mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.03, 12), mat(0xf6efe3), g, x, 0.17, 0.68)
      box(g, 0.1, 0.1, 0.1, 0xd1503f, x - 0.27, 0, 0.68)
      box(g, 0.1, 0.1, 0.1, 0xd1503f, x + 0.27, 0, 0.68)
    }
    tops.cash = h + 0.34
  } else pegs('cash')

  // Investments: a tree as tall as its money, or a seedling.
  {
    const g = groups.invest
    const h = town.invest > 0 ? Math.max(0.34, town.invest * FLOOR_H) : 0.22
    const spread = Math.min(0.95, 0.2 + h * 0.3)
    mesh(new THREE.CylinderGeometry(0.03 + h * 0.02, 0.05 + h * 0.035, h * 0.6, 8), mat(P.trunk), g, 0, h * 0.3)
    const leaf = new THREE.IcosahedronGeometry(1, 1)
    const blobs: [number, number, number, number][] = [[0, 0.72, 0, 1], [-0.6, 0.58, 0.2, 0.68], [0.6, 0.6, -0.15, 0.7], [0.1, 0.55, 0.6, 0.6], [-0.05, 0.56, -0.6, 0.62]]
    for (const [x, y, z, s] of blobs) {
      const b = mesh(leaf, mat(P.leaf), g, x * spread, h * y, z * spread)
      b.scale.set(spread * s, Math.min(h * 0.28, spread * s), spread * s)
    }
    if (town.invest > 0) for (let i = 0; i < 7; i++) {
      const a = i * 2.4
      mesh(new THREE.SphereGeometry(Math.min(0.09, 0.03 + h * 0.03), 8, 6), mat(0xf0c04f, night ? 0xf0c04f : 0), g, Math.cos(a) * spread * 0.95, h * (0.55 + (i % 3) * 0.12), Math.sin(a) * spread * 0.95)
    }
    tops.invest = h
  }

  // Insurance: ten sections of covered walkway; the score says how many have a roof.
  {
    const g = groups.cover, n = 10, step = 0.4
    box(g, n * step, 0.03, 0.8, P.dash)
    for (let i = 0; i < n; i++) {
      const x = -((n - 1) * step) / 2 + i * step
      const roofed = town.cover != null && i < town.cover
      if (i % 3 === 0) for (const z of [-0.34, 0.34]) box(g, 0.05, roofed ? 0.72 : 0.3, 0.05, P.scaffold, x, 0, z)
      if (roofed) box(g, step + 0.005, 0.07, 1, 0x4f9a78, x, 0.72, 0)
    }
    tops.cover = town.cover ? 0.8 : 0.35
  }

  // Trees on the verge, for looks.
  for (const [x, z, s] of [[-7, 0, 0.5], [6.6, -3.7, 0.5], [-1.1, -3.6, 0.42], [6.7, 3.6, 0.45], [-6.7, 3.7, 0.4], [2.2, 3.6, 0.4], [-2.2, 3.7, 0.46]] as const) {
    mesh(new THREE.CylinderGeometry(0.05, 0.07, s, 6), mat(P.trunk), world, x, s / 2, z)
    mesh(new THREE.IcosahedronGeometry(s, 1), mat(P.leaf), world, x, s * 1.5, z)
  }

  // Two kids passing a ball beside the "no ball games" sign.
  const kids: { body: THREE.Group; leg: THREE.Mesh }[] = []
  const A = new THREE.Vector3(-2.75, 0, 0.5), B = new THREE.Vector3(-1.75, 0, 2.6)
  ;[[A, 0xd1503f], [B, 0x4f8fc0]].forEach(([at, color], i) => {
    const body = new THREE.Group()
    body.position.copy(at as THREE.Vector3)
    const other = i ? A : B
    body.rotation.y = Math.atan2(other.x - body.position.x, other.z - body.position.z)
    body.scale.setScalar(1.3)
    world.add(body)
    mesh(new THREE.CapsuleGeometry(0.1, 0.16, 3, 8), mat(color as number), body, 0, 0.4)
    mesh(new THREE.SphereGeometry(0.11, 12, 10), mat(0xe0b08a), body, 0, 0.66)
    mesh(new THREE.SphereGeometry(0.115, 12, 8, 0, Math.PI * 2, 0, 1.3), mat(0x2b2019), body, 0, 0.675, -0.015)
    const legGeo = new THREE.BoxGeometry(0.07, 0.24, 0.07)
    legGeo.translate(0, -0.12, 0)
    mesh(legGeo, mat(0x2b2019), body, -0.055, 0.25)
    kids.push({ body, leg: mesh(legGeo, mat(0x2b2019), body, 0.055, 0.25) })
  })
  const ball = mesh(new THREE.SphereGeometry(0.085, 12, 10), mat(0xffffff), world)
  {
    const c = document.createElement('canvas')
    c.width = c.height = 128
    const x = c.getContext('2d')
    if (x) {
      x.fillStyle = '#fff'; x.fillRect(0, 0, 128, 128)
      x.fillStyle = '#222'; x.beginPath(); x.arc(64, 64, 26, 0, 7); x.fill()
      x.strokeStyle = '#d1342f'; x.lineWidth = 12
      x.beginPath(); x.arc(64, 64, 48, 0, 7); x.stroke()
      x.beginPath(); x.moveTo(31, 31); x.lineTo(97, 97); x.stroke()
    }
    const tex = new THREE.CanvasTexture(c)
    tex.colorSpace = THREE.SRGBColorSpace
    box(world, 0.05, 0.75, 0.05, P.scaffold, -1.75, 0, 0.1)
    const face = mesh(new THREE.PlaneGeometry(0.42, 0.42), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }), world, -1.75, 0.86, 0.14)
    face.castShadow = false
  }

  // A car if there is one, otherwise the bus.
  {
    const g = new THREE.Group()
    g.userData.plot = 'car'
    world.add(g)
    groups.car = g
    const long = town.car ? 0.95 : 1.5, tall = town.car ? 0.24 : 0.6
    box(g, long, tall, 0.46, town.car ? 0xd1503f : 0x4f9a78, 0, 0.1)
    if (town.car) box(g, 0.5, 0.2, 0.4, P.window, -0.05, 0.34)
    else { box(g, 1.3, 0.2, 0.48, P.window, 0.02, 0.4); box(g, 1.5, 0.05, 0.46, P.wall, 0, 0.7) }
    const wheel = new THREE.CylinderGeometry(0.1, 0.1, 0.08, 12)
    for (const x of [-long * 0.3, long * 0.3]) for (const z of [-0.22, 0.22]) mesh(wheel, mat(0x221b16), g, x, 0.1, z).rotation.x = Math.PI / 2
    if (night) for (const z of [-0.14, 0.14]) mesh(new THREE.BoxGeometry(0.03, 0.07, 0.09), mat(0xffe9b0, 0xffe9b0), g, long / 2, 0.24, z)
    tops.car = town.car ? 0.6 : 0.8
  }

  // ── Camera: fit the whole town whatever the shape of the box ──
  const tallest = Math.max(...Object.values(tops))
  let w = 1, h = 1
  const resize = () => {
    w = canvas.clientWidth || 1; h = canvas.clientHeight || 1
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    const need = Math.max(5.6 + tallest * 0.42, (camera.aspect < 1.1 ? 8.2 : 9) / camera.aspect)
    const dist = need / Math.tan((camera.fov * Math.PI) / 360)
    camera.position.set(0, tallest * 0.3 + dist * 0.52, dist * 0.85)
    camera.lookAt(0, tallest * 0.32, 0)
    camera.updateProjectionMatrix()
  }

  // ── Motion ──
  const t0 = performance.now()
  let hop: { id: PlotId; at: number } | null = null
  const PASS = 1.5
  const v = new THREE.Vector3()
  const draw = (now: number) => {
    const t = still ? 0 : (now - t0) / 1000
    const c = onRoad(still ? 0.13 : 0.1 + t / 26)
    groups.car.position.set(c.x, 0.02, c.z)
    groups.car.rotation.y = c.a
    // The ball goes A to B to A; the one who has just kicked swings a leg.
    const leg = Math.floor(t / PASS), p = (t / PASS) % 1
    const from = leg % 2 ? B : A, to = leg % 2 ? A : B
    const k = still ? 0.25 : Math.min(1, p / 0.72)
    ball.position.lerpVectors(from, to, 0.12 + k * 0.76)
    ball.position.y = 0.085 + Math.sin(Math.PI * k) * 0.5
    kids.forEach((kid, i) => { kid.leg.rotation.x = i === leg % 2 ? -Math.sin(Math.PI * Math.min(1, p / 0.3)) * 1.1 : p > 0.9 ? (p - 0.9) * 5 : 0 })
    if (hop) {
      const u = (now - hop.at) / 520
      const g = groups[hop.id]
      const s = u >= 1 ? 0 : Math.sin(u * Math.PI * 2) * (1 - u) * 0.12
      g.scale.set(1 - s * 0.5, 1 + s, 1 - s * 0.5)
      if (u >= 1) hop = null
    }
    renderer.render(scene, camera)
    const signs: { el: HTMLElement; half: number; tall: number; x: number; y: number }[] = []
    for (const [id, el] of Object.entries(labels) as [PlotId, HTMLElement | null][]) {
      if (!el) continue
      groups[id].getWorldPosition(v)
      v.y += tops[id] + 0.3
      v.project(camera)
      const half = el.offsetWidth / 2
      signs.push({ el, half, tall: el.offsetHeight, x: Math.min(w - half - 4, Math.max(half + 4, ((v.x + 1) / 2) * w)), y: ((1 - v.y) / 2) * h })
    }
    // Lowest first; a sign that would cover one already placed moves up above it.
    signs.sort((a, b) => b.y - a.y)
    signs.forEach((s, i) => {
      for (const o of signs.slice(0, i)) if (Math.abs(s.x - o.x) < s.half + o.half + 3 && s.y > o.y - o.tall - 3 && s.y - s.tall < o.y + 3) s.y = o.y - o.tall - 3
      s.y = Math.max(s.tall + 4, s.y)
      s.el.style.transform = `translate(-50%, -100%) translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px)`
      s.el.style.visibility = 'visible'
    })
  }

  let raf = 0, seen = true, stopped = false
  const loop = (now: number) => { raf = 0; draw(now); if (!still || hop) wake() }
  /** Ask for a frame. With reduced motion this is the only way one happens. */
  const wake = () => { if (!raf && seen && !document.hidden && !stopped) raf = requestAnimationFrame(loop) }

  const ro = new ResizeObserver(() => { resize(); wake() })
  ro.observe(canvas)
  const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; wake() })
  io.observe(canvas)
  document.addEventListener('visibilitychange', wake)

  // ── Drag to turn, tap to pick ──
  let drag: { id: number; x: number; y: number; from: number; moved: boolean } | null = null
  const ray = new THREE.Raycaster()
  const pick = (ev: PointerEvent): PlotId | null => {
    const r = canvas.getBoundingClientRect()
    const px = ev.clientX - r.left, py = ev.clientY - r.top
    ray.setFromCamera(new THREE.Vector2((px / r.width) * 2 - 1, 1 - (py / r.height) * 2), camera)
    for (const hit of ray.intersectObjects(world.children, true)) {
      for (let o: THREE.Object3D | null = hit.object; o; o = o.parent) if (o.userData.plot) return o.userData.plot
    }
    // A tap on a name counts as a tap on its building.
    for (const [id, el] of Object.entries(labels) as [PlotId, HTMLElement | null][]) {
      const b = el?.getBoundingClientRect()
      if (b && ev.clientX > b.left - 8 && ev.clientX < b.right + 8 && ev.clientY > b.top - 8 && ev.clientY < b.bottom + 8) return id
    }
    return null
  }
  const down = (e: PointerEvent) => { if (!drag) drag = { id: e.pointerId, x: e.clientX, y: e.clientY, from: world.rotation.y, moved: false } }
  const move = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return
    const dx = e.clientX - drag.x
    if (!drag.moved && Math.hypot(dx, e.clientY - drag.y) > 7) { drag.moved = true; canvas.setPointerCapture(e.pointerId) }
    if (drag.moved) { world.rotation.y = drag.from + dx * 0.008; wake() }
  }
  const up = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return
    const tap = !drag.moved
    drag = null
    const id = tap ? pick(e) : null
    if (id) onPick(id)
  }
  const cancel = () => { drag = null }
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', up)
  canvas.addEventListener('pointercancel', cancel)

  resize()
  draw(performance.now())
  wake()

  return {
    select(id) {
      for (const [k, r] of Object.entries(rings)) r!.visible = k === id
      if (id && !still) hop = { id, at: performance.now() }
      wake()
    },
    dispose() {
      stopped = true
      cancelAnimationFrame(raf)
      ro.disconnect(); io.disconnect()
      document.removeEventListener('visibilitychange', wake)
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', up)
      canvas.removeEventListener('pointercancel', cancel)
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return
        o.geometry.dispose()
        for (const m of [o.material].flat() as (THREE.Material & { map?: THREE.Texture | null })[]) { m.map?.dispose(); m.dispose() }
      })
      renderer.dispose()
    },
  }
}

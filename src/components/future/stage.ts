// src/components/future/stage.ts
// Draws Future You with three.js: an office desk, or a beach at East Coast
// Park. Which one, and why, is decided in lib/future/model.ts. Loaded only
// with import() from FutureYou, once someone asks to see it.

import * as THREE from 'three'
import type { FutureScene } from '@/lib/future/model'
import type { Look } from '@/lib/shared/look'
import { createKit } from '@/components/stage3d/kit'
import { createPerson, LOUNGE, mix, TYPE } from '@/components/stage3d/person'

export type FutureHandle = { show: (scene: FutureScene, age: number) => void; look: (l: Look) => void; dispose: () => void }

const BEACHWEAR = { top: 0xe0763f, bottom: 0x3f7f8c, shoes: 0xf6efe3, shorts: true }
const WORKWEAR = { top: 0xdfe7ee, bottom: 0x39414d, shoes: 0x241b16, longSleeves: true }

export function createFutureStage({ canvas, night, still, look, scene: firstScene, age: firstAge }: { canvas: HTMLCanvasElement; night: boolean; still: boolean; look: Look; scene: FutureScene; age: number }): FutureHandle {
  const kit = createKit({ canvas, night, still, fov: 28 })
  const { mesh, box, mat } = kit
  kit.light(0, 0, 4.2)
  const world = new THREE.Group()
  world.rotation.y = -0.5
  kit.scene.add(world)
  const beach = new THREE.Group(), office = new THREE.Group()
  world.add(beach, office)

  // ── The beach ──
  const disc = (r: number, h: number, color: number, y: number, x = 0, z = 0) => { const o = mesh(new THREE.CylinderGeometry(r, r, h, 56), mat(color), beach, x, y - h / 2, z); o.castShadow = false; return o }
  disc(2.9, 0.34, night ? 0x24546b : 0x58b3c9, -0.07)
  const sand = mesh(new THREE.SphereGeometry(2.5, 48, 12, 0, Math.PI * 2, 0, 0.5), mat(night ? 0xa8926c : 0xf0dcae), beach, -0.35, -0.845, 0.45)
  sand.castShadow = false
  sand.scale.set(1.5, 0.35, 1.32)
  const foam = mesh(new THREE.TorusGeometry(1, 0.016, 6, 72), mat(night ? 0xb8cdd6 : 0xffffff), beach, -0.35, -0.055, 0.45)
  foam.rotation.x = Math.PI / 2
  foam.castShadow = false
  const palm = (x: number, z: number, h: number, lean: number) => {
    const p = new THREE.Group()
    p.position.set(x, -0.02, z)
    beach.add(p)
    const bits = 7
    for (let i = 0; i < bits; i++) {
      const k = i / bits
      const o = mesh(new THREE.CylinderGeometry(0.06 - k * 0.02, 0.075 - k * 0.02, h / bits + 0.03, 8), mat(0x8f6b48), p, lean * k * k, (i + 0.5) * (h / bits), 0)
      o.rotation.z = -lean * k * 0.9
    }
    const crown = new THREE.Group()
    crown.position.set(lean * 0.86, h, 0)
    p.add(crown)
    const frond = new THREE.SphereGeometry(0.5, 10, 6)
    frond.scale(1, 0.07, 0.24)
    frond.translate(0.45, 0, 0)
    for (let i = 0; i < 7; i++) {
      const f = new THREE.Group()
      f.rotation.y = (i / 7) * Math.PI * 2
      crown.add(f)
      mesh(frond, mat(night ? 0x3f7044 : 0x5f9a55), f).rotation.z = -0.42 - (i % 2) * 0.16
    }
    for (const a of [0, 2.1, 4.2]) mesh(new THREE.SphereGeometry(0.075, 10, 8), mat(0x6d4a2f), crown, Math.cos(a) * 0.09, -0.08, Math.sin(a) * 0.09)
    return crown
  }
  const crowns = [palm(-1.75, -0.35, 2.05, 0.38), palm(-2.0, 0.55, 1.45, -0.22)]

  // Lounger: a seat, a raised back, four legs, a striped towel.
  const bed = new THREE.Group()
  bed.position.set(0.05, 0, 0.5)
  beach.add(bed)
  box(bed, 0.72, 0.06, 1.15, 0xf6efe3, 0, 0.3, 0.42)
  const back = new THREE.Group()
  back.position.set(0, 0.33, -0.13)
  back.rotation.x = -0.95
  bed.add(back)
  box(back, 0.72, 0.95, 0.06, 0xf6efe3, 0, 0, -0.02)
  for (const x of [-0.2, 0.2]) { box(bed, 0.13, 0.012, 1.15, 0xe0763f, x, 0.36, 0.42); box(back, 0.13, 0.95, 0.012, 0xe0763f, x, 0, 0.016) }
  for (const x of [-0.31, 0.31]) for (const z of [-0.08, 0.92]) box(bed, 0.05, 0.32, 0.05, 0xa9805a, x, 0, z)
  // Umbrella, side table with a kopi, and a ball, for old times' sake.
  const brolly = new THREE.Group()
  brolly.position.set(0.82, 0, -0.15)
  brolly.rotation.z = 0.1
  beach.add(brolly)
  box(brolly, 0.045, 1.95, 0.045, 0xf6efe3)
  for (let i = 0; i < 8; i++) mesh(new THREE.ConeGeometry(0.95, 0.36, 4, 1, true, (i / 8) * Math.PI * 2, Math.PI / 4), (() => { const m = mat(i % 2 ? 0xf6efe3 : 0xd1503f); m.side = THREE.DoubleSide; return m })(), brolly, 0, 1.95)
  mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.035, 20), mat(0xa9805a), beach, 0.72, 0.34, 0.62)
  box(beach, 0.05, 0.33, 0.05, 0xa9805a, 0.72, 0, 0.62)
  mesh(new THREE.CylinderGeometry(0.052, 0.042, 0.09, 14), mat(0xf6efe3), beach, 0.68, 0.4, 0.6)
  mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.005, 14), mat(0x5b3a22), beach, 0.68, 0.446, 0.6)
  mesh(new THREE.IcosahedronGeometry(0.13, 2), mat(0xffffff), beach, -0.85, 0.13, 1.25)
  // The ships that always wait off East Coast.
  const ships = [[-0.7, -2.45, 0.5, 0xb9573a], [1.15, -2.2, 0.36, 0x4f8fc0]].map(([x, z, s, c]) => {
    const g = new THREE.Group()
    g.position.set(x, -0.06, z); g.scale.setScalar(s); g.rotation.y = 0.18
    beach.add(g)
    box(g, 1.5, 0.22, 0.34, c)
    box(g, 0.24, 0.36, 0.28, 0xf6efe3, -0.56, 0.22)
    ;[0x4f9a78, 0xe9b65a, 0x4f8fc0, 0xd1503f].forEach((k, i) => box(g, 0.23, i % 2 ? 0.3 : 0.2, 0.28, k, -0.24 + i * 0.25, 0.22))
    return g
  })
  // The cloud: only when the plan is cutting it fine.
  const cloud = new THREE.Group()
  cloud.position.set(-0.35, 2.5, 0.1)
  beach.add(cloud)
  for (const [x, y, z, r] of [[0, 0, 0, 0.36], [-0.38, -0.05, 0.03, 0.26], [0.4, -0.04, 0, 0.28], [0.12, 0.14, -0.1, 0.3], [-0.16, 0.1, 0.08, 0.26]]) mesh(new THREE.SphereGeometry(r, 16, 12), mat(night ? 0x6f7686 : 0x9aa3b2), cloud, x, y, z)
  const drops = Array.from({ length: 12 }, (_, i) => { const o = mesh(new THREE.CapsuleGeometry(0.012, 0.07, 2, 6), mat(0x6fb3d6), cloud, ((i * 0.37) % 1) * 0.9 - 0.45, 0, ((i * 0.61) % 1) * 0.4 - 0.2); o.castShadow = false; return o })

  // ── The office ──
  {
    const floor = mesh(new THREE.BoxGeometry(4, 0.2, 3.4), mat(night ? 0x6b5a4a : 0xd9c3a3), office, 0, -0.1, 0)
    floor.castShadow = false
    const wall = night ? 0x5a5563 : 0xeae2d6
    // A back wall with a window in it, and the flats across the road.
    box(office, 4, 0.75, 0.1, wall, 0, 0, -1.65)
    box(office, 4, 0.5, 0.1, wall, 0, 1.9, -1.65)
    box(office, 0.55, 1.15, 0.1, wall, -1.725, 0.75, -1.65)
    box(office, 1.35, 1.15, 0.1, wall, 1.325, 0.75, -1.65)
    for (const x of [-1.45, -0.4, 0.65]) box(office, 0.05, 1.15, 0.06, 0xf6efe3, x, 0.75, -1.62)
    const sky = mesh(new THREE.PlaneGeometry(2.1, 1.15), new THREE.MeshBasicMaterial({ color: night ? 0x26304f : 0xbfe0ee }), office, -0.4, 1.325, -1.72)
    sky.castShadow = false
    ;[[-1.05, 0.8, 0.5], [-0.35, 0.55, 0.62], [0.3, 0.95, 0.42]].forEach(([x, h, w], i) => {
      const b = mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: night ? 0x3b4262 : [0xf3e6d2, 0xe7cdb8, 0xdde6ea][i] }), office, x, 0.75 + h / 2, -1.715 + i * 0.002)
      b.castShadow = false
      for (let r = 0; r < Math.floor(h / 0.14) - 1; r++) { const s = mesh(new THREE.PlaneGeometry(w * 0.84, 0.05), new THREE.MeshBasicMaterial({ color: night ? 0xffd98a : 0x8fb0c0 }), office, x, 0.86 + r * 0.14, -1.708 + i * 0.002); s.castShadow = false }
    })
    // Desk, laptop, a tower of files, a kopi.
    box(office, 1.9, 0.06, 0.8, 0xa9805a, 0, 0.72, 0.55)
    for (const x of [-0.88, 0.88]) box(office, 0.06, 0.72, 0.72, 0x8a6444, x, 0, 0.55)
    box(office, 0.52, 0.025, 0.34, 0x9aa3ad, 0, 0.78, 0.5)
    const lid = box(office, 0.52, 0.34, 0.02, 0x6d757f, 0, 0.79, 0.68)
    lid.rotation.x = 0.32
    ;[0xe9b65a, 0x4f8fc0, 0xd1503f, 0x4f9a78, 0xf6efe3, 0xe0763f].forEach((c, i) => { box(office, 0.36, 0.055, 0.27, c, -0.66 + (i % 2) * 0.03, 0.78 + i * 0.056, 0.55).rotation.y = (i % 3) * 0.14 - 0.1 })
    mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.1, 14), mat(0xf6efe3), office, 0.5, 0.83, 0.5)
    mesh(new THREE.CylinderGeometry(0.047, 0.047, 0.005, 14), mat(0x5b3a22), office, 0.5, 0.881, 0.5)
    // Chair.
    box(office, 0.5, 0.07, 0.46, 0x39414d, 0, 0.4, -0.06)
    box(office, 0.48, 0.62, 0.06, 0x39414d, 0, 0.56, -0.33)
    box(office, 0.06, 0.34, 0.06, 0x6d757f, 0, 0.06, -0.06)
    for (const r of [0, Math.PI / 2]) box(office, 0.52, 0.05, 0.06, 0x6d757f, 0, 0.02, -0.06).rotation.y = r
    // A plant that has seen some years.
    mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.26, 14), mat(0xb9573a), office, 1.55, 0.13, -1.1)
    for (let i = 0; i < 5; i++) { const l = mesh(new THREE.SphereGeometry(0.16, 10, 8), mat(night ? 0x3f7044 : 0x5f9a55), office, 1.55 + Math.cos(i * 1.3) * 0.12, 0.42 + i * 0.08, -1.1 + Math.sin(i * 1.3) * 0.12); l.scale.set(0.8, 1.2, 0.8) }
  }
  // The wall clock, hands and all.
  const clock = new THREE.Group()
  clock.position.set(1.3, 1.6, -1.57)
  office.add(clock)
  mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.05, 32), mat(0x39414d), clock).rotation.x = Math.PI / 2
  mesh(new THREE.CylinderGeometry(0.235, 0.235, 0.055, 32), mat(0xf6efe3), clock, 0, 0, 0.003).rotation.x = Math.PI / 2
  const hands = [0.13, 0.2].map((l, i) => { const g = new THREE.BoxGeometry(0.022 - i * 0.008, l, 0.012); g.translate(0, l / 2 - 0.02, 0); return mesh(g, mat(0x241b16), clock, 0, 0, 0.04 + i * 0.008) })

  // ── You ──
  const you = createPerson(kit, world, look, BEACHWEAR)
  const shades = new THREE.Group()
  you.face.add(shades)
  for (const s of [-1, 1]) { const l = mesh(new THREE.SphereGeometry(0.046, 12, 8), mat(0x1c1a1f), shades, s * 0.062, 0.02, 0.143); l.scale.set(1, 0.8, 0.45) }
  box(shades, 0.05, 0.012, 0.014, 0x1c1a1f, 0, 0.022, 0.158)
  for (const s of [-1, 1]) box(shades, 0.01, 0.014, 0.15, 0x1c1a1f, s * 0.155, 0.02, 0.075)
  const drink = new THREE.Group()
  you.hand.add(drink)
  drink.position.set(0, -0.06, 0.05)
  drink.rotation.x = 1.9
  mesh(new THREE.SphereGeometry(0.085, 14, 12), mat(0x7fae5a), drink)
  mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 14), mat(0xf6efe3), drink, 0, 0.075)
  mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 6), mat(0xd1503f), drink, 0.02, 0.14).rotation.z = -0.25

  let now = firstScene, pop = -1
  const set = (scene: FutureScene, age: number) => {
    const sunny = scene === 'beach' || scene === 'cloudy'
    now = scene
    beach.visible = shades.visible = drink.visible = sunny
    office.visible = !sunny
    cloud.visible = scene === 'cloudy'
    shades.visible = scene === 'beach'
    you.age(age)
    you.wear(sunny ? BEACHWEAR : WORKWEAR)
    you.root.position.set(sunny ? 0.05 : 0, sunny ? -0.02 : 0, sunny ? 0.42 : -0.03)
  }
  set(firstScene, firstAge)

  let turn = 0
  const t0 = performance.now()
  const frame = (ms: number) => {
    const t = still ? 0.6 : (ms - t0) / 1000
    world.rotation.y = -0.5 + turn + (still ? 0 : Math.sin(t * 0.35) * 0.07)
    const u = pop < 0 || still ? 1 : Math.min(1, (ms - pop) / 420)
    world.scale.setScalar(u >= 1 ? 1 : 0.9 + 0.1 * (1 - Math.pow(1 - u, 3)) + Math.sin(u * Math.PI) * 0.025)
    if (now === 'beach' || now === 'cloudy') {
      const sip = Math.max(0, Math.sin(t * 0.8) - 0.82) / 0.18
      you.pose(mix(LOUNGE, { ...LOUNGE, head: 0.38, armR: { x: -1.15, z: 0.05, bend: 2.0 }, back: 0.12 }, sip))
      crowns.forEach((c, i) => { c.rotation.z = Math.sin(t * 0.9 + i) * 0.045; c.rotation.x = Math.cos(t * 0.7 + i) * 0.03 })
      const w = 1 + Math.sin(t * 0.9) * 0.016
      foam.scale.set(1.86 * w, 1.63 * w, 1)
      ships.forEach((s, i) => { s.position.y = -0.07 + Math.sin(t * 0.8 + i * 2) * 0.015 })
      cloud.position.x = -0.35 + Math.sin(t * 0.3) * 0.18
      drops.forEach((d, i) => { const k = (t * 0.7 + i * 0.083 * 7) % 1; d.position.y = -0.3 - k * 1.1; d.scale.setScalar(1 - k * 0.5) })
    } else {
      const tap = Math.sin(t * 11) * 0.05, slow = Math.sin(t * 0.7) * 0.03
      you.pose({ ...TYPE, back: 0.12 + slow, head: 0.16 + slow, armL: { ...TYPE.armL, bend: 0.95 + tap }, armR: { ...TYPE.armR, bend: 0.95 - tap } })
      hands[1].rotation.z = -t * 1.6 - 0.8
      hands[0].rotation.z = (-t * 1.6) / 12 - 2.4
    }
    return !still
  }

  // Drag to turn it round.
  let drag: { id: number; x: number; from: number } | null = null
  const down = (e: PointerEvent) => { drag ??= { id: e.pointerId, x: e.clientX, from: turn } }
  const move = (e: PointerEvent) => { if (drag?.id === e.pointerId) { turn = Math.max(-0.7, Math.min(0.9, drag.from + (e.clientX - drag.x) * 0.008)); kit.wake() } }
  const up = (e: PointerEvent) => { if (drag?.id === e.pointerId) drag = null }
  canvas.addEventListener('pointerdown', down)
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', up)

  kit.start(frame, (aspect) => {
    const need = Math.max(1.95, 2.95 / aspect)
    const dist = need / Math.tan((kit.camera.fov * Math.PI) / 360)
    kit.camera.position.set(0, 1.0 + dist * 0.36, dist * 0.93)
    kit.camera.lookAt(0, 0.8, 0)
  })

  return {
    show(scene, age) { const changed = scene !== now; set(scene, age); if (changed) pop = performance.now(); kit.wake() },
    look(l) { you.look(l); kit.wake() },
    dispose() {
      canvas.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      kit.dispose()
    },
  }
}

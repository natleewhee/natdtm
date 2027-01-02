// src/components/penalty/stage.ts
// Draws the penalty kick with three.js: a neighbourhood pitch, a keeper and
// the 3D you. What happens to a shot is decided in lib/penalty/model.ts; this
// file reads the swipe and plays the result. Loaded only with import().
//
// The goal line is z = 0 and the ball starts at z = its distance, metres.

import * as THREE from 'three'
import { GOAL_H, GOAL_W, landsAfter, readyAfter, RUN_UP as RUN, spotDistance, swipeAim, type Aim, type Shot } from '@/lib/penalty/model'
import type { Look } from '@/lib/shared/look'
import { createKit } from '@/components/stage3d/kit'
import { CHEER, createPerson, HIP, mix, STAND, type Pose } from '@/components/stage3d/person'

export type PenaltyHandle = { /** Plays a shot, then sets the ball back. */
  play: (shot: Shot) => void; look: (l: Look) => void; dispose: () => void }

const R = 0.13
const READY: Pose = { y: HIP - 0.1, back: 0.22, head: -0.18, armL: { x: -0.5, z: 0.75, bend: 0.5 }, armR: { x: -0.5, z: 0.75, bend: 0.5 }, legL: { x: -0.35, z: 0.25, bend: 0.6 }, legR: { x: -0.35, z: 0.25, bend: 0.6 } }
const DIVE: Pose = { y: HIP, armL: { x: -2.9, z: 0.1, bend: 0.1 }, armR: { x: -2.9, z: 0.1, bend: 0.1 }, legL: { x: 0.1, z: 0.12, bend: 0.3 }, legR: { x: -0.3, z: 0.1, bend: 0.5 } }
const WIND: Pose = { y: HIP, back: 0.12, armL: { x: -0.9, z: 0.5, bend: 0.5 }, armR: { x: 0.7, z: 0.5, bend: 0.4 }, legL: { x: -0.15, bend: 0.15 }, legR: { x: 0.95, bend: 1.1 } }
const STRIKE: Pose = { y: HIP, back: -0.12, armL: { x: 0.6, z: 0.5, bend: 0.4 }, armR: { x: -0.8, z: 0.5, bend: 0.5 }, legL: { x: 0.1, bend: 0.1 }, legR: { x: -1.15, bend: 0.1 } }
const SORRY: Pose = { y: HIP, back: 0.16, head: 0.4, armL: { x: -2.3, z: 0.6, bend: 2.0 }, armR: { x: -2.3, z: 0.6, bend: 2.0 } }

export function createPenaltyStage({ canvas, night, still, look, distance, open, onAim }: { canvas: HTMLCanvasElement; night: boolean; still: boolean; look: Look; distance: number; open: boolean; onAim: (a: Aim) => void }): PenaltyHandle {
  const kit = createKit({ canvas, night, still, fov: 36 })
  const { scene, camera, mesh, box, mat } = kit
  kit.light(0, distance * 0.5, Math.max(8, distance * 0.62))

  // ── The pitch ──
  const long = distance + 26
  for (let i = 0; i < 14; i++) {
    const w = long / 14
    const s = mesh(new THREE.BoxGeometry(60, 0.02, w), mat(night ? (i % 2 ? 0x35512f : 0x3b5a35) : i % 2 ? 0x8fb56b : 0x99bf74), scene, 0, -0.01, -9 + (i + 0.5) * w)
    s.castShadow = false
  }
  const line = (w: number, d: number, x: number, z: number) => { mesh(new THREE.BoxGeometry(w, 0.006, d), mat(0xf6f2ea), scene, x, 0.003, z).castShadow = false }
  line(18, 0.1, 0, 0)
  for (const s of [-1, 1]) line(0.1, 5.5, s * 5.6, 2.75)
  line(11.3, 0.1, 0, 5.5)
  // Where the ball sits at each quarter of the way to the goal.
  for (const q of [0.25, 0.5, 0.75]) {
    const z = spotDistance(q)
    if (z > distance - 0.9) continue
    const c = document.createElement('canvas')
    c.width = 256; c.height = 96
    const x = c.getContext('2d')
    if (!x) continue
    x.fillStyle = '#f6f2ea'; x.font = '700 74px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'
    x.fillText(`${q * 100}%`, 128, 52)
    const tex = new THREE.CanvasTexture(c)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 4
    const o = mesh(new THREE.PlaneGeometry(1.9, 1.5), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.7, depthWrite: false }), scene, 2.5, 0.012, z)
    o.rotation.x = -Math.PI / 2
    o.castShadow = o.receiveShadow = false
    line(0.7, 0.07, 1.2, z)
  }
  mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.008, 20), mat(0xf6f2ea), scene, 0, 0.004, distance).castShadow = false

  // The neighbourhood behind: a fence, rain trees and three blocks.
  for (let i = -9; i <= 9; i++) box(scene, 0.06, 1.5, 0.06, night ? 0x4f6a58 : 0x6fa183, i * 1.6, 0, -4.6)
  for (const y of [0.1, 0.8, 1.45]) box(scene, 29, 0.05, 0.05, night ? 0x4f6a58 : 0x6fa183, 0, y, -4.6)
  ;[[-13.5, 11, 8, 0xe0763f], [0.5, 13, 9.5, 0x4f8fc0], [15, 11, 7.2, 0x4f9a78]].forEach(([x, w, h, trim], n) => {
    const c = document.createElement('canvas')
    c.width = 256; c.height = 192
    const g = c.getContext('2d')
    if (g) {
      g.fillStyle = night ? '#4d4a58' : '#f3ebde'; g.fillRect(0, 0, 256, 192)
      for (let r = 0; r < 9; r++) for (let k = 0; k < 14; k++) {
        g.fillStyle = night ? ((r * 7 + k * 5 + n) % 3 ? '#ffd98a' : '#3a3744') : '#8fb0c0'
        g.fillRect(8 + k * 17.5, 10 + r * 20, 10, 9)
      }
    }
    const tex = new THREE.CanvasTexture(c)
    tex.colorSpace = THREE.SRGBColorSpace
    const b = mesh(new THREE.BoxGeometry(w, h, 1.6), new THREE.MeshStandardMaterial({ map: tex, roughness: 1, emissive: night ? 0xffffff : 0, emissiveMap: night ? tex : null, emissiveIntensity: night ? 0.35 : 0 }), scene, x, h / 2, -13)
    b.castShadow = false
    for (const s of [-1, 1]) box(scene, 0.9, h + 0.3, 1.7, trim, x + s * (w / 2 - 0.45), 0, -13)
  })
  for (const [x, z, s] of [[-7.5, -6.6, 1.3], [-4, -7.6, 1], [5.6, -6.8, 1.25], [9.4, -7.4, 1.05]]) {
    box(scene, 0.2, s * 1.4, 0.2, 0x8a6444, x, 0, z)
    for (const [dx, dy, dz, k] of [[0, 2, 0, 1], [-0.7, 1.7, 0.2, 0.7], [0.75, 1.75, -0.1, 0.72]]) mesh(new THREE.IcosahedronGeometry(s * k, 1), mat(night ? 0x3f7044 : 0x5f9a55), scene, x + dx * s, s * dy, z + dz * s)
  }

  // ── The goal ──
  const half = GOAL_W / 2, deep = 1.7
  const post = (len: number) => new THREE.CylinderGeometry(0.06, 0.06, len, 12)
  for (const s of [-1, 1]) mesh(post(GOAL_H), mat(0xffffff), scene, s * half, GOAL_H / 2)
  mesh(post(GOAL_W + 0.12), mat(0xffffff), scene, 0, GOAL_H).rotation.z = Math.PI / 2
  const pts: number[] = []
  const seg = (...p: number[]) => { pts.push(...p) }
  const slope = (y: number) => -deep + (y / GOAL_H) * 0.8
  for (let i = 0; i <= 24; i++) { const x = -half + (i / 24) * GOAL_W; seg(x, 0, -deep, x, GOAL_H, slope(GOAL_H)); seg(x, GOAL_H, 0, x, GOAL_H, slope(GOAL_H)) }
  for (let i = 0; i <= 8; i++) { const y = (i / 8) * GOAL_H; seg(-half, y, slope(y), half, y, slope(y)); for (const s of [-1, 1]) seg(s * half, y, 0, s * half, y, slope(y)) }
  for (let i = 1; i < 5; i++) for (const s of [-1, 1]) seg(s * half, 0, (-deep * i) / 5, s * half, GOAL_H, (slope(GOAL_H) * i) / 5)
  const netGeo = new THREE.BufferGeometry()
  netGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
  const net = new THREE.LineSegments(netGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: night ? 0.35 : 0.6 }))
  scene.add(net)

  // ── Players and the ball ──
  const keeper = createPerson(kit, scene, { skin: 0xc9946a, hair: 0x1f1713, style: 'short' }, { top: 0xe9b65a, bottom: 0x39414d, shoes: 0x241b16, longSleeves: true })
  const you = createPerson(kit, scene, look, { top: 0xd1503f, bottom: 0xf6efe3, shoes: 0x241b16, shorts: true })
  const ball = mesh(new THREE.SphereGeometry(R, 20, 16), mat(0xffffff), scene)
  for (let i = 0; i < 12; i++) {
    // The dark patches, at the points of an icosahedron.
    const y = 1 - (2 * (i + 0.5)) / 12, a = i * 2.39996, r = Math.sqrt(1 - y * y)
    const p = mesh(new THREE.CircleGeometry(R * 0.3, 5), mat(0x2b2724), ball, r * Math.cos(a) * R * 1.005, y * R * 1.005, r * Math.sin(a) * R * 1.005)
    p.lookAt(p.getWorldPosition(new THREE.Vector3()).multiplyScalar(2))
    p.castShadow = false
  }
  const confetti = Array.from({ length: 48 }, (_, i) => {
    const o = mesh(new THREE.PlaneGeometry(0.11, 0.17), (() => { const m = mat([0xe0763f, 0xe9b65a, 0x4f8fc0, 0x4f9a78, 0xd1503f][i % 5]); m.side = THREE.DoubleSide; return m })(), scene)
    o.castShadow = false; o.visible = false
    return { o, vx: ((i * 0.618) % 1) * 6 - 3, vy: 3.2 + ((i * 0.377) % 1) * 3, vz: ((i * 0.811) % 1) * 2.4 }
  })

  let aspectNow = 1
  let shot: Shot | null = null, at = 0
  const ease = (k: number) => 1 - (1 - k) * (1 - k)
  /** Everything, `t` seconds after the kick was asked for; t < 0 is waiting. */
  const place = (t: number, idle: number) => {
    const s = shot
    const flight = s ? Math.max(0.3, s.time) : 1
    const f = s ? (t - RUN) / flight : -1
    const late = s ? t - RUN - flight : -1
    const good = s?.outcome === 'goal'

    // You: a short run-up, the strike, then joy or a hand on the head.
    const run = s ? Math.min(1, Math.max(0, t / RUN)) : 0
    you.root.position.set((aspectNow < 1 ? -0.8 : -0.95) * (1 - run) - 0.28 * run, 0, distance + 1.25 - run * 0.98)
    you.root.rotation.y = Math.PI - 0.5 * (1 - run * 0.5)
    if (!s) you.pose(mix(STAND, { ...STAND, y: HIP - 0.015, back: 0.06 }, (Math.sin(idle * 2.2) + 1) / 2))
    else if (t < RUN * 0.7) { const g = Math.sin(t * 22) * 0.6; you.pose({ y: HIP, back: 0.2, armL: { x: g, z: 0.2, bend: 1 }, armR: { x: -g, z: 0.2, bend: 1 }, legL: { x: -g, bend: Math.max(0, g) }, legR: { x: g, bend: Math.max(0, -g) } }) }
    else if (t < RUN) you.pose(WIND)
    else if (late < 0.1) you.pose(mix(WIND, STRIKE, Math.min(1, (t - RUN) / 0.12)))
    else {
      you.pose(mix(STRIKE, good ? CHEER : SORRY, Math.min(1, (late - 0.1) / 0.25)))
      if (good && !still) you.root.position.y = Math.abs(Math.sin((late - 0.1) * 7)) * 0.28
    }

    // The keeper: on their toes, then the dive. At a reached goal, stands aside.
    if (open) {
      keeper.root.position.set(half + 1.5, 0, 0.4)
      keeper.root.rotation.set(0, -0.5, 0)
      keeper.pose(good && late > 0 ? CHEER : STAND)
    } else {
      const d = s ? ease(Math.min(1, Math.max(0, (t - RUN + 0.08) / (flight + 0.08)))) : 0
      const side = s ? Math.sign(s.keeperX) : 0
      const flat = s ? Math.min(1.25, Math.abs(s.keeperX) * 0.5) : 0
      const lean = flat * d
      keeper.root.position.set((s ? s.keeperX * d : Math.sin(idle * 1.6) * 0.25) - side * Math.sin(lean) * 0.95, (s ? s.keeperY * d * (late > 0 ? Math.max(0, 1 - late * 3) : 1) : 0) * 0.7 + (lean > 0.5 ? 0.12 * d : 0), 0.25)
      keeper.root.rotation.set(0, 0, -side * lean)
      keeper.pose(mix({ ...READY, y: READY.y! + (s || still ? 0 : Math.abs(Math.sin(idle * 4)) * 0.04) }, DIVE, d))
    }

    // The ball.
    net.scale.z = 1
    if (!s || f <= 0) { ball.position.set(0, R, distance); ball.rotation.set(0, 0, 0) }
    else if (f < 1) {
      ball.position.set(s.x * f, R + (s.y - R) * f + 4 * f * (1 - f) * distance * 0.016, distance * (1 - f))
      ball.rotation.x = -t * 14
    } else {
      const e = late
      if (good) {
        // Into the net, then down.
        const k = Math.min(1, e / 0.12)
        ball.position.set(s.x, Math.max(R, s.y - 4.9 * Math.max(0, e - 0.08) ** 2), -1.25 * k + Math.min(0.35, Math.max(0, e - 0.12) * 0.5))
        net.scale.z = 1 + 0.22 * Math.sin(Math.min(1, e / 0.5) * Math.PI)
      } else if (s.outcome === 'saved' || s.outcome === 'post') {
        const away = Math.sign(s.x || 1)
        ball.position.set(s.x + away * e * (s.outcome === 'saved' ? 2.4 : 1.2), Math.max(R, s.y + 1.2 * e - 4.9 * e * e), 0.35 + e * 3)
      } else {
        const v = distance / flight
        ball.position.set(s.x * (1 + (e * v) / distance), Math.max(R, s.y + (s.outcome === 'over' ? 1.5 : 0) * e - 2.4 * e * e), Math.max(-4.4, -e * v * 0.7))
      }
    }
    for (const c of confetti) {
      c.o.visible = good && late > 0 && !still
      if (c.o.visible) { c.o.position.set((s!.x) * 0.5 + c.vx * late, Math.max(0.02, 1 + c.vy * late - 3 * late * late), 0.8 + c.vz * late); c.o.rotation.set(late * 5 + c.vx, late * 4 * c.vx, c.vy) }
    }
    return s != null && t > readyAfter(s)
  }

  const t0 = performance.now()
  const frame = (now: number) => {
    if (still) { place(shot ? landsAfter(shot) + 0.35 : -1, 0.4); return false }
    if (place(shot ? (now - at) / 1000 : -1, (now - t0) / 1000)) shot = null
    return true
  }

  // ── The swipe ──
  const v = new THREE.Vector3()
  const toScreen = (x: number, y: number, z: number) => { v.set(x, y, z).project(camera); return { x: ((v.x + 1) / 2) * canvas.clientWidth, y: ((1 - v.y) / 2) * canvas.clientHeight } }
  let swipe: { id: number; x: number; y: number; t: number } | null = null
  const down = (e: PointerEvent) => {
    if (shot && !still) return
    swipe = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp }
    canvas.setPointerCapture(e.pointerId)
  }
  const up = (e: PointerEvent) => {
    if (!swipe || swipe.id !== e.pointerId) return
    const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y, ms = e.timeStamp - swipe.t
    swipe = null
    // Carry the swipe's line on from the ball to the goal line.
    const b = toScreen(0, R, distance), mid = toScreen(0, 1, 0), one = toScreen(1, 1, 0)
    const aim = dy < 0 ? swipeAim({ dx, dy, ms, height: canvas.clientHeight, x: (b.x + (dx / -dy) * (b.y - mid.y) - mid.x) / (one.x - mid.x) }) : null
    if (aim) onAim(aim)
  }
  const cancel = () => { swipe = null }
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointerup', up)
  canvas.addEventListener('pointercancel', cancel)

  kit.start(frame, (aspect) => {
    aspectNow = aspect
    camera.fov = aspect < 1 ? 48 : 38
    const tan = Math.tan((camera.fov * Math.PI) / 360)
    // Far enough back for the whole goal, and for you beside the ball.
    const from = Math.max(distance + 5.6, (GOAL_W + (open ? 4.6 : 1.6)) / (2 * tan * aspect))
    const back = from - distance
    const tall = 1.1 + back * 0.24
    camera.position.set(0.55, tall, from)
    // Split the difference between the ball and the crossbar.
    const low = Math.atan2(tall, back), high = Math.atan2(tall - GOAL_H, from)
    const pitch = (low + high) / 2 - 0.02
    camera.lookAt(0.1, tall - Math.tan(pitch) * 10, from - 10)
  })

  return {
    play(s) { shot = s; at = performance.now(); kit.wake() },
    look(l) { you.look(l); kit.wake() },
    dispose() {
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointerup', up)
      canvas.removeEventListener('pointercancel', cancel)
      kit.dispose()
    },
  }
}

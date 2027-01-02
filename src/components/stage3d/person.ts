// src/components/stage3d/person.ts
// The one 3D person the fun scenes share: Future You, and both players in the
// penalty kick. Built from simple shapes, about 1.7 units tall, feet on y = 0,
// facing +z. Poses are plain numbers, so scenes can blend between them.

import * as THREE from 'three'
import type { Look } from '@/lib/shared/look'
import type { Kit } from './kit'

type Limb = { x?: number; z?: number; bend?: number }
/** Angles in radians. For limbs, a negative x swings forward; bend folds the knee back or the elbow forward. */
export type Pose = {
  y?: number; lean?: number; tilt?: number; turn?: number; back?: number; head?: number; nod?: number
  armL?: Limb; armR?: Limb; legL?: Limb; legR?: Limb
}
const LIMBS = ['armL', 'armR', 'legL', 'legR'] as const
const PARTS = ['lean', 'tilt', 'turn', 'back', 'head', 'nod'] as const
export const HIP = 0.84

export const STAND: Pose = { y: HIP, armL: { z: 0.12, bend: 0.15 }, armR: { z: 0.12, bend: 0.15 } }
export const CHEER: Pose = { y: HIP, back: -0.12, head: -0.2, armL: { x: -2.7, z: 0.35, bend: 0.25 }, armR: { x: -2.7, z: 0.35, bend: 0.25 }, legL: { z: 0.14 }, legR: { z: 0.14 } }
/** On a chair, hands on a desk. */
export const TYPE: Pose = { y: 0.56, back: 0.12, head: 0.16, armL: { x: -0.75, z: 0.05, bend: 0.95 }, armR: { x: -0.75, z: 0.05, bend: 0.95 }, legL: { x: -1.5, z: 0.06, bend: 1.45 }, legR: { x: -1.5, z: 0.06, bend: 1.45 } }
/** Lying back on a lounger, one arm behind the head and a drink in the other. */
export const LOUNGE: Pose = { y: 0.5, lean: -0.95, back: 0.1, head: 0.3, armL: { x: -2.75, z: 0.5, bend: 1.9 }, armR: { x: -0.75, z: 0.3, bend: 1.1 }, legL: { x: -0.62, z: 0.06, bend: 0.1 }, legR: { x: -1.0, z: 0.06, bend: 0.85 } }

export function mix(a: Pose, b: Pose, k: number): Pose {
  const m = (p = 0, q = 0) => p + (q - p) * k
  const out: Pose = { y: m(a.y ?? HIP, b.y ?? HIP) }
  for (const p of PARTS) out[p] = m(a[p], b[p])
  for (const l of LIMBS) out[l] = { x: m(a[l]?.x, b[l]?.x), z: m(a[l]?.z, b[l]?.z), bend: m(a[l]?.bend, b[l]?.bend) }
  return out
}

export type Outfit = { top: number; bottom: number; shoes: number; longSleeves?: boolean; shorts?: boolean }
export type Person = {
  root: THREE.Group
  hand: THREE.Group
  face: THREE.Group
  pose: (p: Pose) => void
  wear: (o: Outfit) => void
  look: (l: Look) => void
  /** Greys the hair and rounds the shoulders a little. */
  age: (years: number) => void
}

export function createPerson(kit: Kit, parent: THREE.Object3D, first: Look, outfit: Outfit): Person {
  // Each person has its own materials, so changing one never repaints another.
  const own = (roughness = 0.8) => new THREE.MeshStandardMaterial({ roughness })
  const skin = own(0.7), hair = own(0.9), top = own(), bottom = own(), shoes = own(), sleeve = own(), calf = own(0.7), cloth = own()
  const dark = new THREE.MeshStandardMaterial({ color: 0x241b16, roughness: 0.5 })
  const capsule = (r: number, len: number) => { const g = new THREE.CapsuleGeometry(r, len, 4, 12); g.translate(0, -len / 2, 0); return g }
  const joint = (p: THREE.Object3D, x: number, y: number, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g }

  const root = new THREE.Group()
  parent.add(root)
  const hips = joint(root, 0, HIP)
  kit.mesh(new THREE.SphereGeometry(0.165, 16, 12), bottom, hips, 0, 0.01).scale.set(1, 0.8, 0.78)
  const spine = joint(hips, 0, 0.05)
  const trunk = kit.mesh(new THREE.CapsuleGeometry(0.17, 0.27, 6, 16), top, spine, 0, 0.24)
  trunk.scale.set(1.08, 1, 0.76)
  const neck = joint(spine, 0, 0.55)
  kit.mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.12, 10), skin, neck, 0, 0)
  const face = joint(neck, 0, 0.2)
  const skull = kit.mesh(new THREE.SphereGeometry(0.165, 24, 18), skin, face)
  skull.scale.set(0.94, 1.06, 0.96)
  for (const s of [-1, 1]) {
    const eye = kit.mesh(new THREE.SphereGeometry(0.018, 8, 8), dark, face, s * 0.058, 0.015, 0.15)
    eye.castShadow = false
    kit.mesh(new THREE.SphereGeometry(0.032, 8, 8), skin, face, s * 0.155, 0, 0)
  }
  const smile = kit.mesh(new THREE.TorusGeometry(0.045, 0.008, 6, 14, 2.2), dark, face, 0, -0.045, 0.143)
  smile.rotation.set(0.25, 0, -Math.PI / 2 - 1.1)
  smile.castShadow = false

  const limbs = {} as Record<(typeof LIMBS)[number], { a: THREE.Group; b: THREE.Group; side: number; fold: number }>
  const hands: THREE.Group[] = []
  for (const side of [-1, 1]) {
    // The person's own left is +x, as they face +z.
    const arm = joint(spine, side * 0.205, 0.42)
    kit.mesh(capsule(0.058, 0.24), top, arm)
    const fore = joint(arm, 0, -0.27)
    kit.mesh(capsule(0.046, 0.2), sleeve, fore)
    const hand = joint(fore, 0, -0.25)
    kit.mesh(new THREE.SphereGeometry(0.056, 10, 8), skin, hand)
    hands.push(hand)
    limbs[side > 0 ? 'armL' : 'armR'] = { a: arm, b: fore, side, fold: -1 }
    const leg = joint(hips, side * 0.088, -0.02)
    kit.mesh(capsule(0.08, 0.34), bottom, leg)
    const shin = joint(leg, 0, -0.39)
    kit.mesh(capsule(0.06, 0.3), calf, shin)
    const foot = kit.mesh(new THREE.BoxGeometry(0.1, 0.08, 0.24), shoes, shin, 0, -0.385, 0.05)
    foot.geometry.translate(0, 0, 0)
    limbs[side > 0 ? 'legL' : 'legR'] = { a: leg, b: shin, side, fold: 1 }
  }

  const styles = new THREE.Group()
  face.add(styles)
  let current = first, years = 35
  const grey = new THREE.Color(0xe3dfd9)
  const paintHair = () => hair.color.set(current.hair).lerp(grey, Math.min(1, Math.max(0, (years - 42) / 30)) * 0.95)
  const drawHair = () => {
    for (const o of [...styles.children]) { styles.remove(o); (o as THREE.Mesh).geometry.dispose() }
    const cap = (m: THREE.Material, r: number, down: number, tip = -0.3) => {
      const o = kit.mesh(new THREE.SphereGeometry(r, 24, 14, 0, Math.PI * 2, 0, down), m, styles, 0, 0.018, -0.012)
      o.rotation.x = tip
      return o
    }
    const s = current.style
    if (s === 'tudung') {
      cloth.color.set(current.cloth ?? 0x3f7f8c)
      // A hood open at the face, and the drape over the shoulders.
      const hood = kit.mesh(new THREE.SphereGeometry(0.192, 28, 20, 0, Math.PI * 2, 0, 2.15), cloth, styles, 0, 0.005, -0.022)
      hood.rotation.x = -0.95
      const drape = kit.mesh(new THREE.CylinderGeometry(0.115, 0.25, 0.25, 20, 1, true), cloth, styles, 0, -0.245, -0.012)
      drape.scale.z = 0.86
      cloth.side = THREE.DoubleSide
    } else if (s === 'turban') {
      cloth.color.set(current.cloth ?? 0xc9642f)
      const wrap = kit.mesh(new THREE.SphereGeometry(0.2, 24, 16), cloth, styles, 0, 0.115, -0.02)
      wrap.scale.set(0.98, 0.68, 1)
      const band = kit.mesh(new THREE.TorusGeometry(0.155, 0.042, 10, 28), cloth, styles, 0, 0.085, -0.005)
      band.rotation.x = Math.PI / 2 - 0.12
      const beard = kit.mesh(new THREE.SphereGeometry(0.15, 20, 12, 0, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.38), hair, styles, 0, -0.018, 0.022)
      beard.scale.set(0.98, 1.12, 1)
    } else {
      cap(hair, 0.18, 1.55)
      if (s === 'long') {
        const back = kit.mesh(new THREE.CapsuleGeometry(0.135, 0.2, 6, 16), hair, styles, 0, -0.1, -0.075)
        back.scale.set(1.12, 1, 0.58)
      }
      if (s === 'bun') kit.mesh(new THREE.SphereGeometry(0.075, 14, 12), hair, styles, 0, 0.1, -0.19)
    }
    skin.color.set(current.skin)
    paintHair()
  }
  let worn = outfit
  const dress = () => {
    top.color.set(worn.top); bottom.color.set(worn.bottom); shoes.color.set(worn.shoes)
    const covered = current.style === 'tudung'
    sleeve.color.set(worn.longSleeves || covered ? worn.top : current.skin)
    calf.color.set(worn.shorts && !covered ? current.skin : worn.bottom)
  }
  drawHair(); dress()

  const person: Person = {
    root, face, hand: hands[0],
    pose(p) {
      // Older shoulders round forward a little, whatever the pose.
      const stoop = Math.min(1, Math.max(0, (years - 62) / 28)) * 0.14
      hips.position.y = p.y ?? HIP
      hips.rotation.set(p.lean ?? 0, p.turn ?? 0, p.tilt ?? 0)
      spine.rotation.x = (p.back ?? 0) + stoop
      neck.rotation.set((p.head ?? 0) - stoop * 0.6, 0, p.nod ?? 0)
      for (const l of LIMBS) {
        const { a, b, side, fold } = limbs[l], q = p[l] ?? {}
        a.rotation.set(q.x ?? 0, 0, side * (q.z ?? 0))
        b.rotation.x = fold * (q.bend ?? 0)
      }
    },
    wear(o) { worn = o; dress() },
    look(l) { current = l; drawHair(); dress() },
    age(n) { years = n; paintHair() },
  }
  person.pose(STAND)
  return person
}

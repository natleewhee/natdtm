// src/components/stage3d/kit.ts
// What the small 3D scenes share: a renderer, lights, cached materials, a
// draw loop that stops when nobody is looking, and clean-up. Imports three,
// so only a stage module that is itself loaded with import() may use it.

import * as THREE from 'three'

export type Kit = ReturnType<typeof createKit>

/** Throws when WebGL is unavailable, so the caller can fall back to words. */
export function createKit({ canvas, night, still, fov = 32 }: { canvas: HTMLCanvasElement; night: boolean; still: boolean; fov?: number }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 200)
  scene.add(new THREE.HemisphereLight(night ? 0xb4b9d6 : 0xffffff, night ? 0x3d3236 : 0xc9b79c, night ? 2.6 : 1.9))
  const sun = new THREE.DirectionalLight(night ? 0xd6dbff : 0xfff0d8, night ? 1.7 : 2.4)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.bias = -0.0008
  sun.shadow.normalBias = 0.03
  scene.add(sun, sun.target)
  /** Lights a square `half` units each way around a point. */
  const light = (x: number, z: number, half: number) => {
    sun.target.position.set(x, 0, z)
    sun.position.set(x + half * 0.6, half * 1.5, z + half)
    Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 0.5, far: half * 5 })
    sun.shadow.camera.updateProjectionMatrix()
  }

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

  let raf = 0, seen = true, stopped = false
  let frame: (now: number) => boolean = () => false
  let fit: (aspect: number) => void = () => {}
  /** Draws one frame now. */
  const draw = (now = performance.now()) => { const more = frame(now); renderer.render(scene, camera); return more }
  const loop = (now: number) => { raf = 0; if (draw(now)) wake() }
  /** Asks for a frame. With reduced motion this is the only way one happens. */
  const wake = () => { if (!raf && seen && !document.hidden && !stopped) raf = requestAnimationFrame(loop) }
  const resize = () => {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    fit(camera.aspect)
    camera.updateProjectionMatrix()
  }
  const ro = new ResizeObserver(() => { resize(); wake() })
  const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; wake() })

  return {
    scene, camera, canvas, still, night, light, mat, mesh, box, wake, resize,
    /** `onFrame` moves things and says whether another frame is needed; `onFit` places the camera for a shape of canvas. */
    start(onFrame: (now: number) => boolean, onFit: (aspect: number) => void) {
      frame = onFrame; fit = onFit
      resize(); draw()
      ro.observe(canvas); io.observe(canvas)
      document.addEventListener('visibilitychange', wake)
      wake()
    },
    dispose() {
      stopped = true
      cancelAnimationFrame(raf)
      ro.disconnect(); io.disconnect()
      document.removeEventListener('visibilitychange', wake)
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh || o instanceof THREE.LineSegments)) return
        o.geometry.dispose()
        for (const m of [o.material].flat() as (THREE.Material & { map?: THREE.Texture | null })[]) { m.map?.dispose(); m.dispose() }
      })
      renderer.dispose()
    },
  }
}

import React, { useLayoutEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Html, Lightformer, Line, RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import type { MotionValue } from 'framer-motion'
import { SiGithubactions, SiGitlab, SiJenkins } from 'react-icons/si'
import { FRAMES, TOTAL, at, clamp01, localT, type FrameCode } from './timeline'
import { Drawer, Laptop, Monitor, ServerBody, drawScreen, drawShippingLabel, makeTexture } from './models'

type Spring = { x: number; v: number; a: number }
const makeSpring = (x = 0): Spring => ({ x, v: 0, a: 0 })
const stepSpring = (s: Spring, target: number, dt: number, k: number, c: number) => {
  const h = dt / 2
  for (let i = 0; i < 2; i++) {
    s.a = k * (target - s.x) - c * s.v
    s.v += s.a * h
    s.x += s.v * h
  }
}

const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const easeIn = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a))
  return t * t
}
const lerp = THREE.MathUtils.lerp
const vis = (g: number, from: number, to: number, fade = 0.15) => smooth(from - fade, from, g) * (1 - smooth(to, to + fade, g))
const setVis = (el: HTMLElement | null, a: number) => {
  if (!el) return
  el.style.opacity = a.toFixed(3)
  el.style.visibility = a < 0.01 ? 'hidden' : 'visible'
}
const rnd = (i: number) => (((Math.sin(i * 127.1 + 311.7) * 43758.5453) % 1) + 1) % 1

const compileT = (g: number) => clamp01(localT(g, 'B2') / 0.5)
const packT = (g: number) => clamp01((localT(g, 'B2') - 0.45) / 0.55)

type SceneProps = { progress: MotionValue<number>; stage: number }
type Shared = { g: number; time: number; cardY: number }

const LANES = [
  { key: 'darwin', plat: 'darwin/arm64', os: 'macOS', ext: '.dmg', color: '#22d3ee', ci: 'GitHub Actions', src: 'App.swift', y: 1.45 },
  { key: 'windows', plat: 'windows/amd64', os: 'Windows', ext: '.exe', color: '#a78bfa', ci: 'Jenkins', src: 'main.go', y: 0 },
  { key: 'linux', plat: 'linux/amd64', os: 'Linux', ext: '.deb', color: '#fbbf24', ci: 'GitLab CI', src: 'core.rs', y: -1.45 },
] as const

const CI_ICONS = { darwin: SiGithubactions, windows: SiJenkins, linux: SiGitlab } as const

const X = { commit: -6.6, ci: -3.6, compile: -0.2, pack: 2.6, term: 5.0, upPkg: 9.8, hub: 15, qa: 20.6, publish: 26.2, sea: 33, clients: 40.4, download: 48 }
const CARD_HUB = new THREE.Vector3(X.hub, 1.55, 0)
const CARD_PUBLISH = new THREE.Vector3(28.6, 1.1, 0)
const SEA_Y = -2.2
const CARD_SUNK = new THREE.Vector3(X.sea, -2.9, 0)
const CARD_CLIENTS = new THREE.Vector3(35.4, 0.6, 0)
const VAULT = new THREE.Vector3(X.hub, -1.55, 0)
const DRAWER_Y = [0.48, 0, -0.48]
const drawerPos = (i: number) => new THREE.Vector3(VAULT.x, VAULT.y + DRAWER_Y[i], 0.68)
const QA_BUTTON = new THREE.Vector3(17.7, -0.15, 0.4)
const QA_SCALE = 1.35

type View = { look: [number, number, number]; dir: [number, number, number]; pts: [number, number, number][]; panels?: [number, number, number, number][] }
const box = (x0: number, y0: number, x1: number, y1: number, z = 0): [number, number, number][] => [[x0, y0, z], [x1, y0, z], [x0, y1, z], [x1, y1, z]]

const VIEWS: Record<FrameCode, View> = {
  B1: { look: [-4.7, 0, 0], dir: [0.2, 0.15, 1], pts: box(-7.7, -2.0, -2.4, 2.0), panels: [[-6.6, 0, 1.0, 0.4], [-3.6, 1.45, 1.15, 0.4], [-3.6, -1.45, 1.15, 0.4]] },
  B2: { look: [-0.6, 0, 0], dir: [0.2, 0.15, 1], pts: box(-4.8, -2.4, 3.6, 2.1), panels: [[-3.6, 1.45, 1.15, 0.4], [-3.6, -1.45, 1.15, 0.4]] },
  B3: { look: [2.6, 0.2, 0], dir: [0.2, 0.15, 1], pts: box(1.6, -2.1, 3.6, 2.7), panels: [[2.6, 2.55, 1.2, 0.2]] },
  U1: { look: [6.4, 0, 0], dir: [0.2, 0.15, 1], pts: box(2.0, -2.0, 10.5, 2.3), panels: [[5.0, 1.45, 2.75, 0.8], [5.0, -1.45, 2.75, 0.35]] },
  U2: { look: [12.8, 0.1, 0], dir: [0.2, 0.15, 1], pts: box(9.0, -3.0, 16.5, 3.3), panels: [[15, 1.55, 1.4, 0.9], [15, 3.05, 1.3, 0.3], [15, -2.8, 1.3, 0.3]] },
  T1: { look: [19.2, 0.4, 0], dir: [0.2, 0.15, 1], pts: box(16.2, -1.0, 21.8, 2.2), panels: [[18.1, 0.15, 1.35, 0.55]] },
  T2: { look: [15, 0.4, 0], dir: [0.2, 0.15, 1], pts: box(12.0, -2.7, 18.0, 3.1), panels: [[15, 1.55, 1.4, 0.9], [12.4, 2.3, 0.45, 0.16], [17.6, 2.3, 0.55, 0.16], [12.4, 1.2, 0.6, 0.16], [17.6, 1.2, 0.65, 0.16], [15, 2.85, 1.7, 0.16], [16.35, 0.75, 0.75, 0.85]] },
  P1: { look: [27.2, 0.6, 0], dir: [0.2, 0.15, 1], pts: box(24.0, -1.3, 30.0, 2.6), panels: [[25.6, -0.5, 1.55, 0.6], [28.6, 1.1, 1.4, 0.9]] },
  P2: { look: [33, -1.3, 0], dir: [0, 0.32, 1], pts: [...box(28, -2.2, 38, 1.9), [28, -2.2, 3], [38, -2.2, 3]] },
  P3: { look: [32.4, SEA_Y, 0.2], dir: [0, 1, 0.3], pts: [[25.6, SEA_Y, -5], [38, SEA_Y, -5], [25.6, SEA_Y, 5], [38, SEA_Y, 5]] },
  C1: { look: [39.4, 0.1, 0], dir: [0.2, 0.15, 1], pts: box(36.0, -2.2, 43.2, 2.2), panels: [[35.9, 0.6, 0.5, 0.9], [43.0, 1.5, 0.5, 0.15], [43.0, -1.4, 0.5, 0.15]] },
  C2: { look: [48.4, 0.2, 0], dir: [0.2, 0.15, 1], pts: box(44.8, -2.6, 52.0, 2.4), panels: [[46.1, 0.2, 1.3, 1.05], [50.2, 1.75, 1.9, 0.38]] },
  C3: { look: [48.4, 0.2, 0], dir: [0.2, 0.15, 1], pts: box(44.8, -2.6, 52.0, 2.4), panels: [[46.1, 0.2, 1.3, 1.05], [50.2, 1.75, 1.9, 0.38]] },
}

const fitCam = new THREE.PerspectiveCamera(35, 1, 0.1, 500)
const ndc = new THREE.Vector3()
const fitCache = new Map<string, number>()
const fitDistance = (code: FrameCode, aspect: number, dfScale: number) => {
  const key = `${code}:${aspect.toFixed(2)}:${dfScale.toFixed(2)}`
  const cached = fitCache.get(key)
  if (cached) return cached
  const view = VIEWS[code]
  const pts = [...view.pts]
  view.panels?.forEach(([cx, cy, hw, hh]) => pts.push(...box(cx - hw * dfScale, cy - hh * dfScale, cx + hw * dfScale, cy + hh * dfScale)))
  const dir = new THREE.Vector3(...view.dir).normalize()
  const look = new THREE.Vector3(...view.look)
  fitCam.aspect = aspect
  fitCam.updateProjectionMatrix()
  let lo = 2
  let hi = 260
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2
    fitCam.position.copy(look).addScaledVector(dir, mid)
    fitCam.lookAt(look)
    fitCam.updateMatrixWorld()
    const ok = pts.every((p) => {
      ndc.set(p[0], p[1], p[2]).project(fitCam)
      return ndc.z < 1 && Math.abs(ndc.x) <= (aspect < 0.8 ? 0.94 : 0.82) && Math.abs(ndc.y) <= (aspect < 0.8 ? 0.62 : 0.8)
    })
    if (ok) hi = mid
    else lo = mid
  }
  fitCache.set(key, hi)
  return hi
}

const dfScaleFor = (width: number) => THREE.MathUtils.clamp(640 / Math.max(width, 1), 1, 1.8)

const HTML_DF = 4

type HtmlProps = {
  position: [number, number, number]
  children: React.ReactNode
  stageOf: number | number[]
  stage: number
  className?: string
  innerRef?: React.Ref<HTMLDivElement>
}
const near = (stageOf: number | number[], stage: number) => (Array.isArray(stageOf) ? stageOf : [stageOf]).some((s) => Math.abs(s - stage) <= 4)

const useDistanceFactor = () => {
  const width = useThree((state) => state.size.width)
  return HTML_DF * dfScaleFor(width)
}

const Panel = ({ position, children, stageOf, stage, className = '', innerRef }: HtmlProps) => {
  const df = useDistanceFactor()
  if (!near(stageOf, stage)) return null
  return (
    <Html position={position} transform distanceFactor={df} center zIndexRange={[20, 0]} wrapperClass="ro3-html">
      <div ref={innerRef} className={`ro3-panel ${className}`} style={{ opacity: 0, visibility: 'hidden' }}>{children}</div>
    </Html>
  )
}

const Label = ({ position, children, stageOf, stage, className = '', innerRef, screen = false }: HtmlProps & { screen?: boolean }) => {
  const df = useDistanceFactor()
  if (!near(stageOf, stage)) return null
  return (
    <Html position={position} transform={!screen} sprite={!screen} distanceFactor={screen ? undefined : df} center zIndexRange={[20, 0]} wrapperClass="ro3-html">
      <div ref={innerRef} className={`ro3-label ${className}`} style={{ opacity: 0, visibility: 'hidden' }}>{children}</div>
    </Html>
  )
}

const useRefs = <T,>(n: number) => useRef<(T | null)[]>(Array.from({ length: n }, () => null))

const CENTERS = FRAMES.map((frame) => at(frame.code, 0.5))

const CameraRig = ({ shared }: { shared: Shared }) => {
  const look = useRef<THREE.Vector3 | null>(null)
  const dirA = useMemo(() => new THREE.Vector3(), [])
  const dirB = useMemo(() => new THREE.Vector3(), [])
  const lookA = useMemo(() => new THREE.Vector3(), [])
  const lookB = useMemo(() => new THREE.Vector3(), [])
  const target = useMemo(() => new THREE.Vector3(), [])

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 1 / 30)
    const aspect = state.size.width / Math.max(state.size.height, 1)
    const { g } = shared
    let i = 0
    while (i < CENTERS.length - 1 && g >= CENTERS[i + 1]) i++
    const j = Math.min(i + 1, CENTERS.length - 1)
    const span = CENTERS[j] - CENTERS[i]
    const edge = span > 0 ? (at(FRAMES[j].code, 0) - CENTERS[i]) / span : 1
    const m = g <= CENTERS[0] || span <= 0 ? (g <= CENTERS[0] ? 0 : 1) : smooth(edge - 0.06, edge + 0.4, (g - CENTERS[i]) / span)
    const a = FRAMES[i].code
    const b = FRAMES[j].code
    lookA.set(...VIEWS[a].look)
    lookB.set(...VIEWS[b].look)
    dirA.set(...VIEWS[a].dir).normalize()
    dirB.set(...VIEWS[b].dir).normalize()
    const drift = 1.03 - 0.06 * localT(g, FRAMES[m < 0.5 ? i : j].code)
    const dfs = dfScaleFor(state.size.width)
    const dist = lerp(fitDistance(a, aspect, dfs), fitDistance(b, aspect, dfs), m) * drift
    lookA.lerp(lookB, m)
    dirA.lerp(dirB, m).normalize()
    target.copy(lookA).addScaledVector(dirA, dist)

    if (!look.current) {
      look.current = lookA.clone()
      state.camera.position.copy(target)
    }
    const cam = state.camera.position
    cam.set(THREE.MathUtils.damp(cam.x, target.x, 5, dt), THREE.MathUtils.damp(cam.y, target.y, 5, dt), THREE.MathUtils.damp(cam.z, target.z, 5, dt))
    const l = look.current
    l.set(THREE.MathUtils.damp(l.x, lookA.x, 5, dt), THREE.MathUtils.damp(l.y, lookA.y, 5, dt), THREE.MathUtils.damp(l.z, lookA.z, 5, dt))
    state.camera.lookAt(l)
    if (cam.distanceTo(target) > 1e-3 || l.distanceTo(lookA) > 1e-3) state.invalidate()
  })
  return null
}

let shadowTexture: THREE.CanvasTexture | null = null
const getShadowTexture = () => {
  if (shadowTexture) return shadowTexture
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
    gradient.addColorStop(0, 'rgba(0, 0, 0, 0.9)')
    gradient.addColorStop(0.45, 'rgba(0, 0, 0, 0.4)')
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 128, 128)
  }
  shadowTexture = new THREE.CanvasTexture(canvas)
  return shadowTexture
}

const GroundShadow = ({ position, size, opacity = 0.55, matRef }: { position: [number, number, number]; size: [number, number]; opacity?: number; matRef?: React.Ref<THREE.MeshBasicMaterial> }) => (
  <mesh position={position} rotation-x={-Math.PI / 2} renderOrder={1}>
    <planeGeometry args={size} />
    <meshBasicMaterial ref={matRef} map={getShadowTexture()} transparent opacity={opacity} depthWrite={false} toneMapped={false} />
  </mesh>
)

const curvePoints = (a: THREE.Vector3, b: THREE.Vector3, lift: THREE.Vector3, n = 32) => {
  const mid = a.clone().lerp(b, 0.5).add(lift)
  return new THREE.QuadraticBezierCurve3(a, mid, b).getPoints(n)
}

type LineRef = { material: { opacity: number; dashOffset: number } } | null

const BuildStation = ({ shared, stage }: { shared: Shared; stage: number }) => {
  const commitRef = useRef<HTMLDivElement>(null)
  const ciRefs = useRefs<HTMLDivElement>(3)
  const statusRefs = useRefs<HTMLSpanElement>(3)
  const srcRefs = useRefs<HTMLDivElement>(3)
  const barLabelRefs = useRefs<HTMLDivElement>(3)
  const wireRefs = useRefs<LineRef>(3)
  const chipRefs = useRefs<THREE.Mesh>(12)
  const fillRefs = useRefs<THREE.Mesh>(3)
  const trackRefs = useRefs<THREE.Mesh>(3)

  const wires = useMemo(
    () => LANES.map((lane) => curvePoints(new THREE.Vector3(X.commit + 1.1, 0, 0), new THREE.Vector3(X.ci - 1.2, lane.y, 0), new THREE.Vector3(0, 0, 0.6))),
    []
  )

  useFrame(() => {
    const { g } = shared
    const b1 = localT(g, 'B1')
    const ct = compileT(g)
    const pt = packT(g)

    setVis(commitRef.current, vis(g, -1, at('B2', 0.12)))
    LANES.forEach((lane, i) => {
      setVis(ciRefs.current[i], vis(g, -1, at('U1', 0.08)))
      const status = statusRefs.current[i]
      if (status) {
        const text = pt >= 1 ? '✓ done' : pt > 0.03 ? 'packaging' : ct > 0.02 ? `compile ${lane.key}` : b1 > 0.3 ? 'building…' : 'queued'
        if (status.textContent !== text) status.textContent = text
      }
      const wire = wireRefs.current[i]
      if (wire) {
        wire.material.opacity = 0.9 * vis(g, -1, at('B2', 0.2))
        wire.material.dashOffset = -g * 3
      }
      setVis(srcRefs.current[i], vis(g, at('B2', 0.01), at('B2', 0.42), 0.08))
      setVis(barLabelRefs.current[i], vis(g, at('B2', 0.03), at('B2', 0.58), 0.08))

      for (let k = 0; k < 4; k++) {
        const chip = chipRefs.current[i * 4 + k]
        if (!chip) continue
        const u = (ct * 3 + k / 4 + i * 0.13) % 1
        chip.visible = ct > 0.02 && ct < 0.85
        chip.position.set(lerp(X.ci + 1.2, X.compile - 1.05, u), lane.y + Math.sin(u * Math.PI) * 0.18, 0.1)
        chip.scale.setScalar(Math.sin(u * Math.PI) * (1 - smooth(0.7, 0.85, ct)) + 0.001)
      }

      const progress = smooth(0.1 + i * 0.06, 0.75 + i * 0.05, ct)
      const barVis = vis(g, at('B2', 0), at('B2', 0.56), 0.06)
      const fill = fillRefs.current[i]
      if (fill) {
        fill.scale.set(Math.max(progress, 0.001), 1, 1)
        fill.position.x = X.compile - 0.95 + progress * 0.95
        fill.visible = barVis > 0.01
      }
      const track = trackRefs.current[i]
      if (track) track.visible = barVis > 0.01
    })
  })

  return (
    <group>
      <Panel position={[X.commit, 0, 0]} stageOf={0} stage={stage} innerRef={commitRef} className="ro3-commit">
        <strong>git push · main</strong>
        <code>a1b9f3c feat: sync</code>
      </Panel>
      {LANES.map((lane, i) => (
        <group key={lane.key}>
          <Line
            ref={(el) => { wireRefs.current[i] = el as unknown as LineRef }}
            points={wires[i]}
            color="#22d3ee"
            lineWidth={1.5}
            dashed
            dashSize={0.18}
            gapSize={0.14}
            transparent
            opacity={0}
          />
          <Panel position={[X.ci, lane.y, 0]} stageOf={[0, 1]} stage={stage} innerRef={(el) => { ciRefs.current[i] = el }} className="ro3-ci">
            <span className="ro3-ci-logo">{React.createElement(CI_ICONS[lane.key], { size: 17 })}</span>
            <span className="ro3-ci-text">
              <strong>{lane.ci}</strong>
              <code ref={(el) => { statusRefs.current[i] = el }}>queued</code>
            </span>
          </Panel>
          <Label position={[X.ci + 1.8, lane.y + 0.45, 0]} stageOf={0} stage={stage} innerRef={(el) => { srcRefs.current[i] = el }} className="ro3-chip ro3-secondary">
            {lane.src}
          </Label>
          {[0, 1, 2, 3].map((k) => (
            <mesh key={k} ref={(el) => { chipRefs.current[i * 4 + k] = el }} visible={false}>
              <boxGeometry args={[0.26, 0.16, 0.04]} />
              <meshStandardMaterial color="#c7d2fe" emissive="#c7d2fe" emissiveIntensity={0.25} />
            </mesh>
          ))}
          <mesh ref={(el) => { trackRefs.current[i] = el }} position={[X.compile, lane.y, 0]} visible={false}>
            <boxGeometry args={[1.9, 0.09, 0.09]} />
            <meshStandardMaterial color="#222a52" />
          </mesh>
          <mesh ref={(el) => { fillRefs.current[i] = el }} position={[X.compile - 0.95, lane.y, 0.02]} visible={false}>
            <boxGeometry args={[1.9, 0.11, 0.11]} />
            <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={0.9} toneMapped={false} />
          </mesh>
          <Label position={[X.compile, lane.y + 0.4, 0]} stageOf={0} stage={stage} innerRef={(el) => { barLabelRefs.current[i] = el }} className="ro3-mono">
            {lane.plat}
          </Label>
        </group>
      ))}
    </group>
  )
}

const LAYERS = [
  { name: 'binary', y: -0.2, h: 0.3, color: '#2a3470', metalness: 0.45, roughness: 0.3 },
  { name: 'icons · assets', y: 0.1, h: 0.26, color: '#4f46e5', metalness: 0.2, roughness: 0.15 },
  { name: 'lid', y: 0.28, h: 0.08, color: '', metalness: 0.1, roughness: 0.3 },
] as const
const DROP = 3.2

const PackageActor = ({ index, shared, stage }: { index: number; shared: Shared; stage: number }) => {
  const lane = LANES[index]
  const groupRef = useRef<THREE.Group>(null)
  const layerRefs = useRefs<THREE.Group>(3)
  const lidMat = useRef<THREE.MeshPhysicalMaterial>(null)
  const nameRef = useRef<HTMLDivElement>(null)
  const shadowMat = useRef<THREE.MeshBasicMaterial>(null)
  const labelMap = useMemo(() => makeTexture(512, 160, drawShippingLabel(lane.ext, lane.plat, lane.color)), [lane])
  const springs = useMemo(() => LAYERS.map((layer) => ({ y: makeSpring(layer.y + DROP), x: makeSpring(), r: makeSpring() })), [])
  const pos = useMemo(() => new THREE.Vector3(), [])
  const base = useMemo(() => new THREE.Vector3(X.pack, lane.y, 0), [lane.y])
  const up = useMemo(() => new THREE.Vector3(X.upPkg, lane.y, 0), [lane.y])
  const drawer = useMemo(() => drawerPos(index), [index])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 1 / 30)
    const { g } = shared
    const pt = packT(g)
    const u1 = localT(g, 'U1')
    const u2 = localT(g, 'U2')

    LAYERS.forEach((layer, li) => {
      const start = 0.04 + li * 0.24 + index * 0.05
      const landed = smooth(start, start + 0.2, pt)
      const s = springs[li]
      stepSpring(s.y, layer.y + (1 - landed) * DROP, dt, 260, 32)
      stepSpring(s.x, (1 - landed) * (li % 2 ? 0.5 : -0.5), dt, 200, 28)
      stepSpring(s.r, (1 - landed) * (li % 2 ? -0.4 : 0.4), dt, 200, 28)
      const el = layerRefs.current[li]
      if (!el) return
      el.position.set(s.x.x, s.y.x, 0)
      el.rotation.set(0, s.r.x, 0)
      el.visible = s.y.x < layer.y + DROP - 0.3
    })

    pos.copy(base)
    let scale = 1
    const move = smooth(0, 0.2, u1)
    if (move > 0) {
      pos.lerpVectors(base, up, move)
      pos.y += Math.sin(move * Math.PI) * 0.6
      pos.z += Math.sin(move * Math.PI) * 1.6
      scale = lerp(1, 0, move)
    }
    const w0 = 0.06 + index * 0.27
    const fly = smooth(w0, w0 + 0.24, u2)
    if (u2 > 0) {
      pos.lerpVectors(up, drawer, fly)
      pos.y += Math.sin(fly * Math.PI) * 1.4
      scale = lerp(1.5, 0.45, fly) * smooth(w0 - 0.06, w0, u2)
    }

    const group = groupRef.current
    if (group) {
      group.position.copy(pos)
      group.scale.setScalar(Math.max(scale, 0.001))
      group.visible = scale > 0.01 && fly < 0.995
      group.rotation.y = g < at('U1', 0) ? lerp(-0.35, 0.25, smooth(at('B2', 0.75), at('B3', 1), g)) : 0
    }

    setVis(nameRef.current, vis(g, at('B2', 0.92), at('U1', 0), 0.08))
    if (shadowMat.current) shadowMat.current.opacity = 0.55 * smooth(0.05, 0.35, pt) * (1 - smooth(0, 0.12, u1))
  })

  return (
    <group ref={groupRef} position={[X.pack, lane.y, 0]}>
      <GroundShadow position={[0, -0.4, 0]} size={[1.7, 1.3]} opacity={0} matRef={shadowMat} />
      {LAYERS.map((layer, li) => (
        <group key={layer.name} ref={(el) => { layerRefs.current[li] = el }} position={[0, layer.y + DROP, 0]} visible={false}>
          <RoundedBox args={[1.0, layer.h, 0.8]} radius={Math.min(0.05, layer.h / 2 - 0.005)} smoothness={3}>
            {li === 2 ? (
              <meshPhysicalMaterial ref={lidMat} color={lane.color} emissive={lane.color} emissiveIntensity={0.6} roughness={0.3} clearcoat={1} />
            ) : (
              <meshPhysicalMaterial
                color={layer.color}
                emissive={lane.color}
                emissiveIntensity={li === 1 ? 0.18 : 0.05}
                metalness={layer.metalness}
                roughness={layer.roughness}
                clearcoat={1}
                clearcoatRoughness={0.15}
                transparent={li === 1}
                opacity={li === 1 ? 0.88 : 1}
              />
            )}
          </RoundedBox>
          {li === 1 && (
            <mesh position={[0, 0, 0.402]}>
              <planeGeometry args={[0.74, 0.22]} />
              <meshStandardMaterial map={labelMap} roughness={0.7} metalness={0} />
            </mesh>
          )}
        </group>
      ))}
      <Label position={[0, -0.78, 0]} stageOf={[0, 1]} stage={stage} innerRef={nameRef} className="ro3-file">
        <strong style={{ color: lane.color }}>ExampleApp-1.4.2{lane.ext}</strong>
        <span>{lane.plat}</span>
      </Label>
    </group>
  )
}

const BuildPill = ({ shared, stage }: { shared: Shared; stage: number }) => {
  const ref = useRef<HTMLDivElement>(null)
  useFrame(() => setVis(ref.current, vis(shared.g, at('B3', 0.1), at('U1', 0.04), 0.06)))
  return (
    <Label position={[X.pack, 2.55, 0]} stageOf={0} stage={stage} innerRef={ref} className="ro3-pill ro3-pill-ok">
      three packages, one per platform
    </Label>
  )
}

type Seg = { t: string; c: '' | 'p' | 'h' | 'd' }
const MAIN_SEGS: Seg[][] = [
  [{ t: '$ ', c: 'p' }, { t: 'faynosync-cli upload --app ExampleApp', c: '' }],
  [{ t: '  --version 1.4.2 --channel stable', c: '' }],
  [{ t: '  --platform darwin --arch arm64', c: 'h' }],
  [{ t: '  --file ', c: '' }, { t: 'ExampleApp-1.4.2.dmg', c: 'h' }],
]
const rowSegs = (i: number): Seg[][] => {
  const lane = LANES[i]
  const [os, arch] = lane.plat.split('/')
  return [[{ t: '… ', c: 'd' }, { t: `--platform ${os} --arch ${arch}`, c: 'h' }, { t: ' --file ', c: '' }, { t: `…-1.4.2${lane.ext}`, c: 'h' }]]
}
const TYPE_WINDOWS = [[0.1, 0.38], [0.42, 0.54], [0.58, 0.7]] as const

const UploadStation = ({ shared, stage }: { shared: Shared; stage: number }) => {
  const termRefs = useRefs<HTMLDivElement>(3)
  const segs = useMemo(() => [MAIN_SEGS, rowSegs(1), rowSegs(2)], [])
  const totals = useMemo(() => segs.map((lines) => lines.flat().reduce((n, s) => n + s.t.length, 0)), [segs])
  const spanCache = useRef<(HTMLElement[] | null)[]>([null, null, null])

  useFrame(() => {
    const { g } = shared
    const u1 = localT(g, 'U1')
    LANES.forEach((_, i) => {
      const el = termRefs.current[i]
      setVis(el, vis(g, at('U1', 0.1), at('U2', 0.22), 0.08))
      if (!el) return
      let spans = spanCache.current[i]
      if (!spans || !spans[0]?.isConnected) {
        spans = Array.from(el.querySelectorAll<HTMLElement>('[data-seg]'))
        spanCache.current[i] = spans
      }
      const [a, b] = TYPE_WINDOWS[i]
      const typed = Math.floor(smooth(a, b, u1) * totals[i])
      let offset = 0
      segs[i].flat().forEach((seg, k) => {
        const span = spans?.[k]
        if (!span) return
        const text = seg.t.slice(0, Math.max(0, typed - offset))
        if (span.textContent !== text) span.textContent = text
        offset += seg.t.length
      })
    })
  })

  const segClass = (c: Seg['c']) => (c === 'p' ? 'ro3-prompt' : c === 'd' ? 'ro3-dim' : '')

  return (
    <group>
      {LANES.map((lane, i) => (
        <Panel key={lane.key} position={[X.term, lane.y, 0]} stageOf={1} stage={stage} innerRef={(el) => { termRefs.current[i] = el }} className={i === 0 ? 'ro3-term' : 'ro3-term ro3-term-row'}>
          <div className="ro3-term-bar"><i /><i /><i /><em>{lane.ci}{i === 0 ? ' · faynosync-cli' : ' · same command'}</em></div>
          {segs[i].map((line, li) => (
            <div key={li} className="ro3-term-line">
              {line.map((seg, k) => (
                <span key={k} data-seg className={`${segClass(seg.c)}${seg.c === 'h' ? ' ro3-hl' : ''}`} />
              ))}
            </div>
          ))}
        </Panel>
      ))}
    </group>
  )
}

const Hub = ({ shared, stage }: { shared: Shared; stage: number }) => {
  const vaultLabelRef = useRef<HTMLDivElement>(null)
  const filesCapRef = useRef<HTMLDivElement>(null)
  const metaCapRef = useRef<HTMLDivElement>(null)
  const serverRef = useRef<HTMLDivElement>(null)
  const drawerMats = useRefs<THREE.MeshStandardMaterial>(3)
  const drawerRefs = useRefs<THREE.Group>(3)
  const flowRefs = useRefs<LineRef>(2)
  const springs = useMemo(() => [0, 1, 2].map(() => makeSpring()), [])
  const flows = useMemo(() => [
    curvePoints(new THREE.Vector3(X.upPkg + 0.8, 0.2, 0), new THREE.Vector3(X.hub - 1.45, CARD_HUB.y, 0), new THREE.Vector3(0, 0.5, 0.3)),
    curvePoints(new THREE.Vector3(X.upPkg + 0.8, -0.2, 0), new THREE.Vector3(X.hub - 1.4, VAULT.y, 0), new THREE.Vector3(0, -0.5, 0.3)),
  ], [])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 1 / 30)
    const { g } = shared
    const u2 = localT(g, 'U2')
    setVis(vaultLabelRef.current, vis(g, at('U2', 0), at('T2', 0), 0.12))
    setVis(serverRef.current, vis(g, at('U2', 0), at('T1', 0.15), 0.12))
    const capVis = vis(g, at('U2', 0.04), at('U2', 0.84), 0.06)
    setVis(filesCapRef.current, capVis)
    setVis(metaCapRef.current, capVis)
    flowRefs.current.forEach((f) => {
      if (!f) return
      f.material.opacity = 0.85 * capVis
      f.material.dashOffset = -g * 3
    })
    LANES.forEach((_, i) => {
      const w0 = 0.06 + i * 0.27
      const filled = u2 >= w0 + 0.24 || g >= at('T1', 0)
      const mat = drawerMats.current[i]
      if (mat) mat.emissiveIntensity = filled ? 1.6 : 0.05
      const open = i === 0 ? vis(g, at('T1', 0.22), at('T1', 0.6), 0.06) : 0
      const landing = smooth(w0 + 0.18, w0 + 0.24, u2) * (1 - smooth(w0 + 0.24, w0 + 0.32, u2))
      stepSpring(springs[i], (landing + open) * 0.3, dt, 160, 12)
      const d = drawerRefs.current[i]
      if (d) d.position.z = 0.62 + springs[i].x
    })
  })

  return (
    <group>
      <group position={VAULT.toArray()}>
        <GroundShadow position={[0, -0.92, 0]} size={[4.2, 2.4]} />
        <ServerBody width={2.7} height={1.8} depth={1.2} />
        {LANES.map((lane, i) => (
          <Drawer
            key={lane.key}
            label={`${lane.plat}  ${lane.ext}`}
            y={DRAWER_Y[i] - 0.05}
            z={0.62}
            groupRef={(el) => { drawerRefs.current[i] = el }}
            ledRef={(el) => { drawerMats.current[i] = el }}
          />
        ))}
      </group>
      {flows.map((points, i) => (
        <Line key={i} ref={(el) => { flowRefs.current[i] = el as unknown as LineRef }} points={points} color="#22d3ee" lineWidth={1.6} dashed dashSize={0.16} gapSize={0.12} transparent opacity={0} />
      ))}
      <Label position={[VAULT.x, VAULT.y - 1.25, 0]} stageOf={[1, 2]} stage={stage} innerRef={vaultLabelRef} className="ro3-vault">
        <strong>S3 bucket · your storage</strong>
        <span>AWS · MinIO · DO Spaces · GCS</span>
      </Label>
      <Label position={[X.hub, 3.05, 0]} stageOf={1} stage={stage} innerRef={serverRef} className="ro3-server">
        <span className="ro3-ci-logo ro3-ci-logo-img"><img src="/img/logo-96.png" alt="" width="22" height="22" /></span>
        <span className="ro3-ci-text"><strong>faynoSync server</strong><code>versions · channels · metadata</code></span>
      </Label>
      <Label position={[11.9, -1.45, 0.3]} stageOf={1} stage={stage} innerRef={filesCapRef} className="ro3-caption">files → your bucket</Label>
      <Label position={[11.9, 1.5, 0.3]} stageOf={1} stage={stage} innerRef={metaCapRef} className="ro3-caption">metadata → version</Label>
    </group>
  )
}

const SLOT_STATE = (g: number, i: number) => {
  const u2 = localT(g, 'U2')
  const t2 = localT(g, 'T2')
  const w0 = 0.06 + i * 0.27
  if (g >= at('T2', 0) && t2 > 0.32 + i * 0.14) return 'signed'
  if (u2 >= w0 + 0.24 || g >= at('T1', 0)) return 'ok'
  if (u2 >= w0) return 'arriving'
  return 'empty'
}

const VersionCard = ({ shared, stage }: { shared: Shared; stage: number }) => {
  const contentRef = useRef<HTMLDivElement>(null)
  const objRef = useRef<THREE.Group>(null)
  const matRef = useRef<THREE.MeshPhysicalMaterial>(null)
  const boxRef = useRef<THREE.Mesh>(null)
  const stateRef = useRef<HTMLSpanElement>(null)
  const slotRefs = useRefs<HTMLDivElement>(3)
  const slotStatus = useRefs<HTMLSpanElement>(3)
  const shieldRef = useRef<HTMLDivElement>(null)
  const tagRef = useRef<HTMLDivElement>(null)
  const pop = useMemo(() => makeSpring(), [])
  const pos = useMemo(() => new THREE.Vector3(), [])
  const green = useMemo(() => new THREE.Color('#10b981'), [])
  const indigo = useMemo(() => new THREE.Color('#6366f1'), [])
  const df = useDistanceFactor()

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 1 / 30)
    const { g } = shared
    const p1 = localT(g, 'P1')
    const p2 = localT(g, 'P2')
    const c1 = localT(g, 'C1')
    const t2 = localT(g, 'T2')

    stepSpring(pop, g >= at('U2', 0.02) ? 1 : 0, dt, 150, 11)
    pos.copy(CARD_HUB)
    if (p1 > 0) {
      const m = smooth(0.04, 0.4, p1)
      pos.lerpVectors(CARD_HUB, CARD_PUBLISH, m)
      pos.y += Math.sin(m * Math.PI) * 1.2
    }
    let tilt = 0
    if (p2 > 0) {
      const m = easeIn(0.2, 0.62, p2)
      pos.lerpVectors(CARD_PUBLISH, CARD_SUNK, m)
      pos.y += Math.sin(Math.min(m * 1.6, 1) * Math.PI) * 0.9
      tilt = m * 0.35
    }
    if (c1 > 0) {
      const m = smooth(0, 0.3, c1)
      pos.lerpVectors(CARD_SUNK, CARD_CLIENTS, m)
      tilt = (1 - m) * 0.35
    }

    const obj = objRef.current
    if (obj) {
      obj.position.copy(pos)
      obj.scale.setScalar(Math.max(pop.x, 0.001))
      obj.visible = pop.x > 0.01
      obj.rotation.x = -tilt
    }
    shared.cardY = pos.y

    const published = p1 > 0.5 || g >= at('P2', 0)
    const flash = Math.max(0, 1 - Math.abs(p1 - 0.56) * 7)
    const above = pos.y < SEA_Y + 0.6 ? 0 : 1
    if (boxRef.current) boxRef.current.visible = above === 0
    if (matRef.current) {
      matRef.current.opacity = 0.97 * smooth(SEA_Y - 0.6, SEA_Y + 0.2, pos.y)
      matRef.current.emissive.copy(published ? green : indigo)
      matRef.current.emissiveIntensity = published ? 0.3 : 0.08
    }
    const card = contentRef.current
    if (card) {
      const state = published ? 'true' : 'false'
      if (card.dataset.published !== state) card.dataset.published = state
      card.style.setProperty('--flash', flash.toFixed(3))
    }
    const st = stateRef.current
    if (st) st.style.opacity = g >= at('T2', 0) && g < at('P1', 0.3) ? '0' : '1'
    if (st) {
      const text = published ? 'published' : 'unpublished'
      if (st.textContent !== text) {
        st.textContent = text
        st.dataset.state = text
      }
    }
    LANES.forEach((_, i) => {
      const s = SLOT_STATE(g, i)
      const row = slotRefs.current[i]
      if (row && row.dataset.state !== s) row.dataset.state = s
      const label = slotStatus.current[i]
      const text = s === 'signed' ? 'signed' : s === 'ok' ? '✓' : s === 'arriving' ? 'uploading…' : ''
      if (label && label.textContent !== text) label.textContent = text
    })
    if (shieldRef.current) {
      const sh = g >= at('T2', 0) ? smooth(0.82, 0.92, t2) : 0
      shieldRef.current.style.transform = `scale(${(0.4 + sh * 0.6).toFixed(3)})`
      setVis(shieldRef.current, sh * (1 - smooth(at('P1', 0), at('P1', 0.2), g)))
    }
    const dim = g >= at('T1', 0.1) && g < at('T2', 0) ? 0.4 : 1
    setVis(contentRef.current, dim * above * vis(g, at('U2', 0.02), at('C3', 0), 0.06))
    setVis(tagRef.current, vis(g, at('P2', 0.3), at('C1', 0), 0.06))
  })

  return (
    <group ref={objRef} visible={false}>
      <RoundedBox ref={boxRef} args={[2.75, 1.75, 0.1]} radius={0.06} smoothness={3} visible={false}>
        <meshPhysicalMaterial ref={matRef} color="#151d44" emissive="#6366f1" emissiveIntensity={0.08} roughness={0.25} metalness={0.3} clearcoat={1} transparent opacity={0.55} />
      </RoundedBox>
      {stage >= 1 && (
        <Html position={[0, 0, 0.07]} transform distanceFactor={df} center zIndexRange={[20, 0]} wrapperClass="ro3-html">
          <div ref={contentRef} className="ro3-card" data-published="false" style={{ opacity: 0, visibility: 'hidden' }}>
            <div className="ro3-card-head">
              <span><strong>ExampleApp 1.4.2</strong><code>channel stable</code></span>
              <span ref={stateRef} className="ro3-state" data-state="unpublished">unpublished</span>
            </div>
            {LANES.map((lane, i) => (
              <div key={lane.key} ref={(el) => { slotRefs.current[i] = el }} className="ro3-slot" data-state="empty">
                <i />
                <code>{lane.plat}  {lane.ext}</code>
                <span ref={(el) => { slotStatus.current[i] = el }} />
              </div>
            ))}
            <div ref={shieldRef} className="ro3-shield" style={{ opacity: 0, visibility: 'hidden' }}>
              <svg viewBox="0 0 60 70" aria-hidden="true"><path d="M30 2 L57 12 V33 C57 52 44 63 30 68 C16 63 3 52 3 33 V12 Z" /><path d="M18 35 L27 44 L43 26" className="tick" /></svg>
              TUF
            </div>
          </div>
        </Html>
      )}
      <Label position={[0, 1.25, 0]} stageOf={[3, 4]} stage={stage} innerRef={tagRef} className="ro3-pill ro3-pill-ok ro3-sans" screen>
        ExampleApp 1.4.2 · published
      </Label>
    </group>
  )
}

const QAStation = ({ shared, stage }: { shared: Shared; stage: number }) => {
  const dashRef = useRef<HTMLDivElement>(null)
  const btnRef = useRef<HTMLSpanElement>(null)
  const cursorRef = useRef<HTMLSpanElement>(null)
  const qaLabelRef = useRef<HTMLDivElement>(null)
  const screenMat = useRef<THREE.MeshBasicMaterial>(null)
  const screens = useMemo(() => ({ off: makeTexture(512, 320, drawScreen('off', '#22d3ee', '')), on: makeTexture(512, 320, drawScreen('new', '#22d3ee', 'installed for QA')) }), [])
  const beamRef = useRef<LineRef>(null)
  const dotRef = useRef<THREE.Mesh>(null)
  const laptopRef = useRef<THREE.Group>(null)
  const lidRef = useRef<THREE.Group>(null)
  const beamCurve = useMemo(() => {
    const a = QA_BUTTON.clone()
    const b = new THREE.Vector3(X.qa, 0.55 + 0.6 * QA_SCALE, 0.2)
    return new THREE.QuadraticBezierCurve3(a, a.clone().lerp(b, 0.5).add(new THREE.Vector3(-0.2, 0.9, 0.8)), b)
  }, [])
  const beamPoints = useMemo(() => beamCurve.getPoints(40), [beamCurve])

  useFrame(() => {
    const { g } = shared
    const t1 = localT(g, 'T1')
    const show = vis(g, at('T1', 0), at('T2', 0.08), 0.1)
    setVis(dashRef.current, show)
    setVis(qaLabelRef.current, show)
    if (cursorRef.current) {
      const m = smooth(0.06, 0.2, t1)
      cursorRef.current.style.transform = `translate(${lerp(90, 0, m).toFixed(1)}px, ${lerp(50, 0, m).toFixed(1)}px) scale(${t1 > 0.2 && t1 < 0.27 ? 0.82 : 1})`
    }
    if (btnRef.current) btnRef.current.dataset.pressed = t1 > 0.2 && t1 < 0.3 ? 'true' : 'false'
    const travel = smooth(0.26, 0.55, t1)
    if (beamRef.current) beamRef.current.material.opacity = 0.9 * smooth(0.24, 0.3, t1) * (1 - smooth(0.85, 1, t1)) * (g < at('T2', 0) ? 1 : 0)
    if (dotRef.current) {
      dotRef.current.visible = travel > 0 && travel < 1 && g < at('T2', 0)
      dotRef.current.position.copy(beamCurve.getPoint(travel))
    }
    if (laptopRef.current) laptopRef.current.rotation.y = lerp(0.5, 0.15, t1)
    if (lidRef.current) lidRef.current.rotation.x = lerp(1.4, -0.22, smooth(0, 0.3, g >= at('T1', 0) ? t1 : 0))
    const lit = g >= at('T1', 0.55) && g < at('P1', 0) ? 1 : 0
    if (screenMat.current) {
      const next = lit ? screens.on : screens.off
      if (screenMat.current.map !== next) screenMat.current.map = next
    }
  })

  return (
    <group>
      <group ref={laptopRef} position={[X.qa, 0.55, 0]} scale={QA_SCALE}>
        <GroundShadow position={[0, -0.07, 0.1]} size={[2.4, 1.7]} />
        <Laptop map={screens.off} screenRef={screenMat} lidRef={lidRef} />
      </group>
      <Label position={[X.qa, -0.35, 0.9]} stageOf={2} stage={stage} innerRef={qaLabelRef} className="ro3-mono">QA</Label>
      <Line ref={(el) => { beamRef.current = el as unknown as LineRef }} points={beamPoints} color="#22d3ee" lineWidth={2.2} transparent opacity={0} />
      <mesh ref={dotRef} visible={false}>
        <sphereGeometry args={[0.11, 16, 16]} />
        <meshBasicMaterial color="#a5f3fc" toneMapped={false} />
      </mesh>
      <Panel position={[QA_BUTTON.x + 0.4, 0.15, 0.4]} stageOf={2} stage={stage} innerRef={dashRef} className="ro3-dash">
        <em>faynoSync dashboard</em>
        <div className="ro3-dash-row"><code>ExampleApp 1.4.2 · unpublished</code></div>
        <span className="ro3-btn-wrap">
          <span ref={btnRef} className="ro3-btn" data-pressed="false">⬇ Download build</span>
          <span ref={cursorRef} className="ro3-cursor" />
        </span>
      </Panel>
    </group>
  )
}

const RING_NAMES = ['root', 'targets', 'snapshot', 'timestamp'] as const
const RING_LABEL_POS = [[-2.6, 0.75], [2.6, 0.75], [-2.6, -0.35], [2.6, -0.35]] as const

const TufRings = ({ shared, stage }: { shared: Shared; stage: number }) => {
  const ringRefs = useRefs<THREE.Mesh>(2)
  const labelRefs = useRefs<HTMLDivElement>(4)
  const scanRef = useRef<THREE.Mesh>(null)
  const capRef = useRef<HTMLDivElement>(null)

  useFrame(() => {
    const { g } = shared
    const t2 = localT(g, 'T2')
    const show = vis(g, at('T2', 0), at('P1', 0.05), 0.08)
    const r = lerp(3.0, 2.25, smooth(0.05, 0.8, t2))
    ringRefs.current.forEach((ring, i) => {
      if (!ring) return
      ring.visible = show > 0.01
      ring.scale.set(r * Math.max(show, 0.001) * (i ? 1.12 : 1), r * Math.max(show, 0.001) * (i ? 0.78 : 0.7), 1)
      ring.rotation.set(i ? 0.22 : -0.18, i ? -0.3 : 0.25, g * (i ? -0.5 : 0.6))
    })
    labelRefs.current.forEach((el, i) => setVis(el, show * smooth(0.1 + i * 0.08, 0.2 + i * 0.08, t2)))
    if (scanRef.current) {
      const s = smooth(0.3, 0.78, t2)
      scanRef.current.visible = show > 0.01 && s > 0 && s < 1
      scanRef.current.position.set(CARD_HUB.x, CARD_HUB.y + 0.8 - s * 1.6, 0.12)
    }
    setVis(capRef.current, vis(g, at('T2', 0.3), at('T2', 0.98), 0.06))
  })

  return (
    <group>
      {[0, 1].map((i) => (
        <mesh key={i} ref={(el) => { ringRefs.current[i] = el }} position={[CARD_HUB.x, CARD_HUB.y, -0.4]} visible={false}>
          <torusGeometry args={[1, 0.006, 8, 160]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} transparent opacity={0.2} />
        </mesh>
      ))}
      {RING_NAMES.map((name, i) => (
        <group key={name}>
          <Label position={[CARD_HUB.x + RING_LABEL_POS[i][0], CARD_HUB.y + RING_LABEL_POS[i][1], 0.3]} stageOf={2} stage={stage} innerRef={(el) => { labelRefs.current[i] = el }} className="ro3-tag ro3-tag-neutral">
            <i />{name}
          </Label>
        </group>
      ))}
      <mesh ref={scanRef} visible={false}>
        <planeGeometry args={[2.9, 0.035]} />
        <meshBasicMaterial color="#22d3ee" toneMapped={false} transparent opacity={0.9} />
      </mesh>
      <Label position={[CARD_HUB.x, CARD_HUB.y + 1.3, 0.3]} stageOf={2} stage={stage} innerRef={capRef} className="ro3-caption ro3-caption-cyan">
        sha256 of every platform file → signed into targets
      </Label>
    </group>
  )
}

const PublishStation = ({ shared, stage }: { shared: Shared; stage: number }) => {
  const panelRef = useRef<HTMLDivElement>(null)
  const toggleRef = useRef<HTMLSpanElement>(null)
  const cursorRef = useRef<HTMLSpanElement>(null)
  useFrame(() => {
    const { g } = shared
    const p1 = localT(g, 'P1')
    setVis(panelRef.current, vis(g, at('P1', 0), at('P2', 0.12), 0.08))
    if (toggleRef.current) toggleRef.current.dataset.on = p1 > 0.5 || g >= at('P2', 0) ? 'true' : 'false'
    if (cursorRef.current) {
      const m = smooth(0.15, 0.48, p1)
      cursorRef.current.style.transform = `translate(${lerp(-120, 0, m).toFixed(1)}px, ${lerp(60, 0, m).toFixed(1)}px) scale(${p1 > 0.48 && p1 < 0.56 ? 0.85 : 1})`
    }
  })
  return (
    <group>
      <Panel position={[X.publish - 0.6, -0.5, 0]} stageOf={3} stage={stage} innerRef={panelRef} className="ro3-dash ro3-publish">
        <em>faynoSync dashboard</em>
        <div className="ro3-dash-row"><code>ExampleApp 1.4.2 · stable · 3 platforms</code></div>
        <div className="ro3-toggle-row">
          <span>Published</span>
          <span ref={toggleRef} className="ro3-toggle" data-on="false"><i /></span>
          <span ref={cursorRef} className="ro3-cursor" />
        </div>
      </Panel>
    </group>
  )
}

const waterVertex = /* glsl */ `
  uniform float uTime;
  uniform vec4 uRipples[6];
  varying vec3 vViewNormal;
  varying vec3 vView;
  varying vec2 vXY;
  float heightAt(vec2 p) {
    float h = sin(p.x * 1.1 + uTime * 0.9) * 0.03 + sin(p.y * 1.5 - uTime * 0.7) * 0.025;
    for (int i = 0; i < 6; i++) {
      vec4 r = uRipples[i];
      float t = uTime - r.z;
      if (r.w <= 0.0 || t < 0.0 || t > 8.0) continue;
      float d = length(p - r.xy);
      float front = t * 2.2;
      float packet = exp(-pow((d - front) * 1.1, 2.0)) + exp(-d * 3.0) * exp(-t * 3.0);
      h += r.w * 0.34 * packet * sin(d * 6.5 - t * 12.0) * exp(-t * 0.5) / (1.0 + d * 0.45);
    }
    return h;
  }
  void main() {
    vec2 p = position.xy;
    float h = heightAt(p);
    float e = 0.03;
    vec3 n = normalize(vec3(-(heightAt(p + vec2(e, 0.0)) - h) / e, -(heightAt(p + vec2(0.0, e)) - h) / e, 1.0));
    vViewNormal = normalize(normalMatrix * n);
    vec4 mv = modelViewMatrix * vec4(p, h, 1.0);
    vView = -mv.xyz;
    vXY = p;
    gl_Position = projectionMatrix * mv;
  }
`
const waterFragment = /* glsl */ `
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform vec3 uRim;
  uniform float uRadius;
  varying vec3 vViewNormal;
  varying vec3 vView;
  varying vec2 vXY;
  void main() {
    float r = length(vXY);
    float edge = 1.0 - smoothstep(uRadius * 0.72, uRadius, r);
    if (edge <= 0.001) discard;
    vec3 N = normalize(vViewNormal);
    vec3 V = normalize(vView);
    float fres = pow(1.0 - max(dot(N, V), 0.0), 2.5);
    vec3 L = normalize(vec3(0.35, 0.9, 0.45));
    float spec = pow(max(dot(N, normalize(L + V)), 0.0), 120.0);
    vec3 col = mix(uDeep, uShallow, fres) + uRim * fres * 0.7 + vec3(spec) * 0.35;
    gl_FragColor = vec4(col, mix(0.55, 0.93, fres) * edge);
  }
`

const SEA_RADIUS = 7
const BUOYS = 56
const SPLASH = 24

const Sea = ({ shared, stage }: { shared: Shared; stage: number }) => {
  const seaRef = useRef<THREE.Group>(null)
  const buoysRef = useRef<THREE.InstancedMesh>(null)
  const bodiesRef = useRef<THREE.InstancedMesh>(null)
  const splashRef = useRef<THREE.InstancedMesh>(null)
  const screenGeometry = useMemo(() => new THREE.PlaneGeometry(0.5, 0.32).rotateX(-Math.PI / 2).translate(0, 0.041, 0), [])
  const splash = useMemo(() => Array.from({ length: SPLASH }, (_, i) => ({ a: rnd(i + 401) * Math.PI * 2, v: 0.8 + rnd(i + 77) * 1.6, u: 2.2 + rnd(i + 19) * 2.4 })), [])
  const capRef = useRef<HTMLDivElement>(null)
  const gaugeRef = useRef<HTMLDivElement>(null)
  const gaugeArc = useRef<SVGCircleElement>(null)
  const gaugeText = useRef<SVGTextElement>(null)
  const prevCardY = useRef(10)
  const prevP3 = useRef(0)
  const lastRipple = useRef(-100)

  const water = useMemo(() => ({
    uniforms: {
      uTime: { value: 0 },
      uRipples: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -100, 0)) },
      uDeep: { value: new THREE.Color('#1e1b4b') },
      uShallow: { value: new THREE.Color('#4338ca') },
      uRim: { value: new THREE.Color('#67e8f9').multiplyScalar(0.5) },
      uRadius: { value: SEA_RADIUS },
    },
    next: 0,
  }), [])

  const buoys = useMemo(() => {
    const rings = [[1.9, 7], [2.95, 11], [4.0, 15], [5.0, 18]] as const
    const out: { x: number; z: number; d: number; bucket: number; phase: number; rot: number }[] = []
    rings.forEach(([r, n], ri) => {
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + ri * 0.35
        const i = out.length
        out.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, d: r / 5, bucket: Math.floor(rnd(i + 913) * 100), phase: i * 0.37, rot: -a })
      }
    })
    return out
  }, [])

  const dummy = useMemo(() => new THREE.Object3D(), [])
  const colors = useMemo(() => ({ off: new THREE.Color('#283063'), on: new THREE.Color('#34d399'), added: new THREE.Color('#a7f3d0') }), [])

  useLayoutEffect(() => {
    const mesh = buoysRef.current
    if (!mesh) return
    for (let i = 0; i < BUOYS; i++) mesh.setColorAt(i, colors.off)
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [colors])

  const ripple = (time: number, strength: number) => {
    water.uniforms.uRipples.value[water.next % 6].set(0, 0, time, strength)
    water.next++
    lastRipple.current = time
  }

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 1 / 30)
    const { g, time } = shared
    water.uniforms.uTime.value = time
    if (time - lastRipple.current < 7) state.invalidate()
    const p3 = localT(g, 'P3')

    const appear = smooth(at('P1', 0.8), at('P2', 0.1), g) * (1 - smooth(at('C1', 0.25), at('C1', 0.5), g))
    if (seaRef.current) {
      seaRef.current.visible = appear > 0.01
      seaRef.current.scale.setScalar(Math.max(appear, 0.001))
    }

    const cy = shared.cardY
    const prev = prevCardY.current
    if (g >= at('P2', 0) && g < at('C2', 0) && ((prev > SEA_Y && cy <= SEA_Y) || (prev < SEA_Y && cy >= SEA_Y))) {
      ripple(time, Math.min(Math.abs(cy - prev) / Math.max(dt, 0.001) / 6, 1))
    }
    prevCardY.current = cy

    if ((prevP3.current < 0.12 && p3 >= 0.12) || (prevP3.current < 0.52 && p3 >= 0.52)) ripple(time, 0.8)
    prevP3.current = p3

    const pct = p3 >= 0.52 ? lerp(20, 50, smooth(0.52, 0.62, p3)) : lerp(0, 20, smooth(0.08, 0.18, p3))
    if (gaugeArc.current) {
      const len = 2 * Math.PI * 34
      gaugeArc.current.setAttribute('stroke-dasharray', `${((len * pct) / 100).toFixed(1)} ${len.toFixed(1)}`)
    }
    if (gaugeText.current) gaugeText.current.textContent = `${Math.round(pct)}%`
    setVis(gaugeRef.current, vis(g, at('P3', 0.02), at('C1', 0.05), 0.08))
    setVis(capRef.current, vis(g, at('P2', 0.45), at('P3', 0.08), 0.08))

    const mesh = buoysRef.current
    if (mesh) {
      const after = g >= at('C1', 0)
      buoys.forEach((b, i) => {
        const at20 = b.bucket < 20 && (after || p3 > 0.14 + b.d * 0.22)
        const at50 = b.bucket >= 20 && b.bucket < 50 && (after || p3 > 0.54 + b.d * 0.22)
        dummy.position.set(X.sea + b.x, SEA_Y + 0.08 + (at20 || at50 ? 0.08 : 0) + Math.sin(time * 1.1 + b.phase) * 0.015, b.z)
        dummy.rotation.set(0, b.rot, 0)
        dummy.scale.setScalar(at20 || at50 ? 1.15 : 1)
        dummy.updateMatrix()
        mesh.setMatrixAt(i, dummy.matrix)
        bodiesRef.current?.setMatrixAt(i, dummy.matrix)
        mesh.setColorAt(i, at20 ? colors.on : at50 ? colors.added : colors.off)
      })
      mesh.instanceMatrix.needsUpdate = true
      if (bodiesRef.current) bodiesRef.current.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }

    const sm = splashRef.current
    if (sm) {
      const tt = (localT(g, 'P2') - 0.55) / 0.25
      splash.forEach((d, i) => {
        const t = tt * 0.9
        const y = SEA_Y + d.u * t - 4.9 * t * t
        const alive = tt > 0 && tt < 1 && y > SEA_Y - 0.02
        dummy.position.set(X.sea + Math.cos(d.a) * d.v * t, y, Math.sin(d.a) * d.v * t * 0.7)
        dummy.rotation.set(0, 0, 0)
        dummy.scale.setScalar(alive ? 1 : 0)
        dummy.updateMatrix()
        sm.setMatrixAt(i, dummy.matrix)
      })
      sm.instanceMatrix.needsUpdate = true
    }

  })

  return (
    <group>
      <group ref={seaRef} position={[X.sea, 0, 0]} visible={false}>
        <group position={[-X.sea, 0, 0]}>
          <mesh rotation-x={-Math.PI / 2} position={[X.sea, SEA_Y, 0]} renderOrder={2}>
            <planeGeometry args={[SEA_RADIUS * 2, SEA_RADIUS * 2, 180, 180]} />
            <shaderMaterial vertexShader={waterVertex} fragmentShader={waterFragment} uniforms={water.uniforms} transparent depthWrite={false} />
          </mesh>
          <pointLight position={[X.sea, SEA_Y + 1.2, 0]} intensity={3} distance={8} color="#22d3ee" />
          <instancedMesh ref={bodiesRef} args={[undefined, undefined, BUOYS]} frustumCulled={false}>
            <boxGeometry args={[0.58, 0.08, 0.4]} />
            <meshStandardMaterial color="#1c2350" metalness={0.5} roughness={0.35} />
          </instancedMesh>
          <instancedMesh ref={buoysRef} args={[screenGeometry, undefined, BUOYS]} frustumCulled={false}>
            <meshBasicMaterial toneMapped={false} />
          </instancedMesh>
        </group>
      </group>
      <instancedMesh ref={splashRef} args={[undefined, undefined, SPLASH]} frustumCulled={false}>
        <sphereGeometry args={[0.05, 6, 6]} />
        <meshStandardMaterial color="#cffafe" emissive="#22d3ee" emissiveIntensity={0.6} />
      </instancedMesh>
      <Label position={[X.sea, 1.6, 0]} stageOf={3} stage={stage} innerRef={capRef} className="ro3-caption ro3-caption-big" screen>
        out in the open: every client can now see it
      </Label>
      <Label position={[X.sea - 5.3, SEA_Y, -3.4]} stageOf={3} stage={stage} innerRef={gaugeRef} className="ro3-gauge" screen>
        <svg viewBox="0 0 90 90" aria-hidden="true">
          <circle cx="45" cy="45" r="34" className="track" />
          <circle ref={gaugeArc} cx="45" cy="45" r="34" className="arc" transform="rotate(-90 45 45)" strokeDasharray="0 300" />
          <text ref={gaugeText} x="45" y="51" textAnchor="middle">0%</text>
        </svg>
        <strong>staged rollout</strong>
        <span><i className="on" />got it at 20%</span>
        <span><i className="added" />added at 50%</span>
      </Label>
    </group>
  )
}

const ClientsStation = ({ shared, stage }: { shared: Shared; stage: number }) => {
  const groupRef = useRef<THREE.Group>(null)
  const deviceRefs = useRefs<THREE.Group>(3)
  const laneLabelRefs = useRefs<HTMLDivElement>(3)
  const screenMats = useRefs<THREE.MeshBasicMaterial>(3)
  const particleRefs = useRefs<THREE.Mesh>(15)
  const screens = useMemo(() => LANES.map((lane) => ({
    old: makeTexture(512, 320, drawScreen('old', lane.color, '')),
    fresh: makeTexture(512, 320, drawScreen('new', lane.color, `updated · ${lane.ext}`)),
  })), [])
  const curves = useMemo(() => LANES.map((lane) => {
    const a = CARD_CLIENTS.clone().add(new THREE.Vector3(1.3, 0, 0))
    const b = new THREE.Vector3(X.clients - 0.75, lane.y, 0)
    return new THREE.QuadraticBezierCurve3(a, a.clone().lerp(b, 0.5).add(new THREE.Vector3(0, lane.y * 0.5, 0.8)), b)
  }), [])

  useFrame(() => {
    const { g } = shared
    const c1 = localT(g, 'C1')
    if (groupRef.current) groupRef.current.visible = g >= at('C1', 0)
    LANES.forEach((_, i) => {
      setVis(laneLabelRefs.current[i], vis(g, at('C1', 0.15), at('C2', 0.08), 0.08))
      const device = deviceRefs.current[i]
      if (device) device.rotation.y = (i - 1) * 0.18 * (1 - c1)
      const arrive = 0.45 + i * 0.12
      for (let k = 0; k < 5; k++) {
        const pm = particleRefs.current[i * 5 + k]
        if (!pm) continue
        const u = (c1 - 0.2) * 2.2 - k * 0.12
        pm.visible = u > 0 && u < 1 && c1 < arrive + 0.08
        pm.position.copy(curves[i].getPoint(clamp01(u)))
      }
      const mat = screenMats.current[i]
      if (mat) {
        const next = c1 > arrive || g >= at('C2', 0) ? screens[i].fresh : screens[i].old
        if (mat.map !== next) mat.map = next
      }
    })
  })

  return (
    <group ref={groupRef} visible={false}>
      {LANES.map((lane, i) => (
        <group key={lane.key}>
          {lane.key === 'darwin' ? (
            <group ref={(el) => { deviceRefs.current[i] = el }} position={[X.clients, lane.y - 0.42, 0]} scale={1.05}>
              <GroundShadow position={[0, -0.06, 0.15]} size={[2.4, 1.7]} />
              <Laptop map={screens[i].old} screenRef={(el) => { screenMats.current[i] = el }} />
            </group>
          ) : (
            <group ref={(el) => { deviceRefs.current[i] = el }} position={[X.clients, lane.y, 0]} scale={1.0}>
              <GroundShadow position={[0, -0.66, 0.05]} size={[lane.key === 'linux' ? 3.0 : 2.0, 1.1]} />
              <Monitor map={screens[i].old} screenRef={(el) => { screenMats.current[i] = el }} tower={lane.key === 'linux'} />
            </group>
          )}
          <Label position={[X.clients + 1.95, lane.y + 0.05, 0]} stageOf={4} stage={stage} innerRef={(el) => { laneLabelRefs.current[i] = el }} className="ro3-file ro3-start">
            <strong style={{ color: lane.color }}>{lane.os}</strong>
          </Label>
          {[0, 1, 2, 3, 4].map((k) => (
            <mesh key={k} ref={(el) => { particleRefs.current[i * 5 + k] = el }} visible={false}>
              <sphereGeometry args={[0.06, 10, 10]} />
              <meshBasicMaterial color={lane.color} toneMapped={false} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  )
}

const DownloadStation = ({ shared, stage }: { shared: Shared; stage: number }) => {
  const siteRef = useRef<HTMLDivElement>(null)
  const getRef = useRef<HTMLDivElement>(null)
  const pillRef = useRef<HTMLDivElement>(null)
  const vaultRef = useRef<HTMLDivElement>(null)
  const versionRef = useRef<HTMLSpanElement>(null)
  const btnRef = useRef<HTMLSpanElement>(null)
  const lineRefs = useRefs<LineRef>(2)
  const drawerMat = useRef<THREE.MeshStandardMaterial>(null)
  const lines = useMemo(() => [
    curvePoints(new THREE.Vector3(X.download - 0.7, -0.35, 0.2), new THREE.Vector3(X.download + 0.6, 1.75, 0.2), new THREE.Vector3(-0.2, 0.4, 0.6)),
    curvePoints(new THREE.Vector3(X.download + 2.2, 0.15, 0.2), new THREE.Vector3(X.download + 2.2, -1.05, 0.2), new THREE.Vector3(0.3, 0, 0.4)),
  ], [])

  useFrame(() => {
    const { g } = shared
    const c2 = localT(g, 'C2')
    const show = vis(g, at('C2', 0), at('C3', 0), 0.06)
    setVis(siteRef.current, show)
    setVis(getRef.current, show * smooth(0.2, 0.3, c2))
    setVis(pillRef.current, show * smooth(0.32, 0.42, c2))
    setVis(vaultRef.current, show * smooth(0.4, 0.5, c2))
    if (btnRef.current) btnRef.current.dataset.pressed = c2 > 0.14 && c2 < 0.22 ? 'true' : 'false'
    lineRefs.current.forEach((l, i) => {
      if (!l) return
      l.material.opacity = 0.9 * show * smooth(i ? 0.38 : 0.18, i ? 0.46 : 0.26, c2)
      l.material.dashOffset = -g * 3
    })
    if (drawerMat.current) drawerMat.current.emissiveIntensity = 0.05 + smooth(0.44, 0.52, c2) * 1.6
    if (versionRef.current) {
      const text = c2 > 0.62 ? 'Version 1.4.2 · rollout 100%' : 'Version 1.4.1 · 1.4.2 rolling out at 50%'
      if (versionRef.current.textContent !== text) versionRef.current.textContent = text
    }
  })

  return (
    <group>
      {lines.map((points, i) => (
        <Line key={i} ref={(el) => { lineRefs.current[i] = el as unknown as LineRef }} points={points} color="#22d3ee" lineWidth={1.6} dashed dashSize={0.16} gapSize={0.12} transparent opacity={0} />
      ))}
      <Panel position={[X.download - 1.9, 0.2, 0]} stageOf={4} stage={stage} innerRef={siteRef} className="ro3-site">
        <div className="ro3-site-bar"><i /><i /><i /><em>example-app.com</em></div>
        <strong>ExampleApp</strong>
        <span ref={versionRef} className="ro3-site-version">Version 1.4.1</span>
        <span ref={btnRef} className="ro3-btn" data-pressed="false">⬇ Download</span>
        <span className="ro3-site-alt">all platforms</span>
      </Panel>
      <Panel position={[X.download + 2.2, 1.75, 0]} stageOf={4} stage={stage} innerRef={getRef} className="ro3-get">
        <code>GET /apps/latest?app_name=ExampleApp</code>
        <code className="ro3-get-q">&amp;channel=stable&amp;platform=&lt;os&gt;&amp;arch=&lt;arch&gt;</code>
      </Panel>
      <Label position={[X.download + 2.2, 0.45, 0]} stageOf={4} stage={stage} innerRef={pillRef} className="ro3-pill ro3-pill-ok">
        302 → newest published build
      </Label>
      <group position={[X.download + 2.2, -1.6, 0]}>
        <GroundShadow position={[0, -0.47, 0]} size={[3.2, 1.6]} />
        <ServerBody width={2.2} height={0.9} depth={0.8} />
        <Drawer label="ExampleApp 1.4.2" width={1.8} y={-0.06} z={0.42} ledRef={drawerMat} />
      </group>
      <Label position={[X.download + 2.2, -2.35, 0.4]} stageOf={4} stage={stage} innerRef={vaultRef} className="ro3-vault">
        <strong>S3 bucket</strong>
        <span>newest published build</span>
      </Label>
    </group>
  )
}

const CanvasFade = ({ shared }: { shared: Shared }) => {
  const canvas = useThree((state) => state.gl.domElement)
  useFrame(() => {
    canvas.style.opacity = (1 - smooth(at('C2', 0.85), at('C3', 0.1), shared.g)).toFixed(3)
  })
  return null
}

const Driver = ({ progress, shared }: { progress: MotionValue<number>; shared: Shared }) => {
  const invalidate = useThree((state) => state.invalidate)
  const lastChange = useRef(0)
  useLayoutEffect(() => {
    const kick = () => {
      lastChange.current = performance.now()
      invalidate()
    }
    kick()
    return progress.on('change', kick)
  }, [progress, invalidate])
  useFrame((state) => {
    shared.g = progress.get() * TOTAL
    shared.time = state.clock.elapsedTime
    if (performance.now() - lastChange.current < 1200) state.invalidate()
  }, -1)
  return null
}

const ReleaseScene = ({ progress, stage }: SceneProps) => {
  const shared = useMemo<Shared>(() => ({ g: 0, time: 0, cardY: 10 }), [])
  return (
    <>
      <Driver progress={progress} shared={shared} />
      <CameraRig shared={shared} />
      <fog attach="fog" args={['#0c1030', 26, 70]} />
      <ambientLight intensity={0.25} />
      <directionalLight position={[6, 8, 6]} intensity={1.6} color="#e0e7ff" />
      <directionalLight position={[-4, 3, -6]} intensity={2.2} color="#a5f3fc" />
      <Environment resolution={128} frames={1}>
        <Lightformer intensity={2.2} position={[0, 4, -2]} scale={[8, 2, 1]} color="#a5b4fc" />
        <Lightformer intensity={1.6} position={[-4, 1, 2]} rotation-y={Math.PI / 2} scale={[4, 4, 1]} color="#22d3ee" />
        <Lightformer intensity={1.2} position={[4, 1, 2]} rotation-y={-Math.PI / 2} scale={[4, 4, 1]} color="#8b5cf6" />
        <Lightformer intensity={3} position={[0, 2, -6]} scale={[10, 3, 1]} color="#a5f3fc" />
      </Environment>
      <BuildStation shared={shared} stage={stage} />
      {LANES.map((lane, i) => <PackageActor key={lane.key} index={i} shared={shared} stage={stage} />)}
      <BuildPill shared={shared} stage={stage} />
      <UploadStation shared={shared} stage={stage} />
      <Hub shared={shared} stage={stage} />
      <VersionCard shared={shared} stage={stage} />
      <QAStation shared={shared} stage={stage} />
      <TufRings shared={shared} stage={stage} />
      <PublishStation shared={shared} stage={stage} />
      <Sea shared={shared} stage={stage} />
      <ClientsStation shared={shared} stage={stage} />
      <DownloadStation shared={shared} stage={stage} />
      <CanvasFade shared={shared} />
    </>
  )
}

export default function ReleaseCanvas({ progress, stage, active }: SceneProps & { active: boolean }) {
  return (
    <Canvas
      className="ro-canvas"
      dpr={[1, 1.75]}
      frameloop={active ? 'demand' : 'never'}
      camera={{ fov: 35, position: [-4.7, 0.6, 10.5], near: 0.1, far: 300 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
    >
      <ReleaseScene progress={progress} stage={stage} />
    </Canvas>
  )
}

import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Html, Line, RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { MotionValue } from 'framer-motion'
import { SiGithubactions, SiGitlab, SiJenkins } from 'react-icons/si'
import { FRAMES, TOTAL, at, clamp01, localT, type FrameCode } from './timeline'
import { Drawer, Laptop, Monitor, ServerBody, drawAssetsTile, drawScreen, drawShippingLabel, makeTexture, preloadDevices } from './models'
import { Glow, LightRig, PALETTE, SHADOW_TYPE, ShadowCasters, TIER_SETTINGS, TierProvider, detectTier, getGlowTexture, getMaterials, makeGlass, useTier, type LookState } from './look'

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
type Shared = { g: number; time: number } & LookState

const LANES = [
  { key: 'darwin', plat: 'darwin/arm64', os: 'macOS', ext: '.dmg', color: '#22d3ee', ci: 'GitHub Actions', src: 'App.swift', y: 1.45 },
  { key: 'windows', plat: 'windows/amd64', os: 'Windows', ext: '.exe', color: '#a78bfa', ci: 'Jenkins', src: 'main.go', y: 0 },
  { key: 'linux', plat: 'linux/amd64', os: 'Linux', ext: '.deb', color: '#fbbf24', ci: 'GitLab CI', src: 'core.rs', y: -1.45 },
] as const

const CI_ICONS = { darwin: SiGithubactions, windows: SiJenkins, linux: SiGitlab } as const

const X = { commit: -6.6, ci: -3.6, compile: -0.2, pack: 2.6, term: 5.0, upPkg: 9.8, hub: 15, qa: 20.6, publish: 26.2, sea: 33, clients: 40.4, download: 48 }
const CARD_HUB = new THREE.Vector3(X.hub, 1.55, 0)
const CARD_PUBLISH = new THREE.Vector3(28.6, 1.1, 0)
const FIELD_Y = -2.2
const CARD_DOCK = new THREE.Vector3(X.sea, FIELD_Y + 0.35, 0)
const CARD_CLIENTS = new THREE.Vector3(35.4, 0.6, 0)
const VAULT = new THREE.Vector3(X.hub, -1.55, 0)
const DRAWER_Y = [0.48, 0, -0.48]
const drawerPos = (i: number) => new THREE.Vector3(VAULT.x, VAULT.y + DRAWER_Y[i], 0.68)
const QA_BUTTON = new THREE.Vector3(17.7, -0.15, 0.4)
const QA_SCALE = 1.35
const SIGN_AT = [0.2, 0.32, 0.44]

type View = { look: [number, number, number]; dir: [number, number, number]; pts: [number, number, number][]; panels?: [number, number, number, number][]; narrowPts?: [number, number, number][] }
const box = (x0: number, y0: number, x1: number, y1: number, z = 0): [number, number, number][] => [[x0, y0, z], [x1, y0, z], [x0, y1, z], [x1, y1, z]]

const VIEWS: Record<FrameCode, View> = {
  B1: { look: [-4.7, 0, 0], dir: [0.2, 0.15, 1], pts: box(-7.7, -2.0, -2.4, 2.0), panels: [[-6.6, 0, 1.0, 0.4], [-3.6, 1.45, 1.15, 0.4], [-3.6, -1.45, 1.15, 0.4]], narrowPts: [[-9.1, 0, 0]] },
  B2: { look: [-0.6, 0, 0], dir: [0.2, 0.15, 1], pts: box(-4.8, -2.4, 3.6, 2.1), panels: [[-3.6, 1.45, 1.15, 0.4], [-3.6, -1.45, 1.15, 0.4]] },
  B3: { look: [2.6, 0.2, 0], dir: [0.2, 0.15, 1], pts: box(1.6, -2.1, 3.6, 2.7), panels: [[2.6, 2.55, 1.2, 0.2]] },
  U1: { look: [6.4, 0, 0], dir: [0.2, 0.15, 1], pts: box(2.0, -2.0, 10.5, 2.3), panels: [[5.0, 1.45, 2.75, 0.8], [5.0, -1.45, 2.75, 0.35]] },
  U2: { look: [12.8, 0.1, 0], dir: [0.2, 0.15, 1], pts: box(9.0, -3.0, 16.5, 3.3), panels: [[15, 1.55, 1.4, 0.9], [15, 3.05, 1.3, 0.3], [15, -2.8, 1.3, 0.3]] },
  T1: { look: [19.2, 0.4, 0], dir: [0.2, 0.15, 1], pts: box(16.2, -1.0, 21.8, 2.2), panels: [[18.1, 0.15, 1.35, 0.55]], narrowPts: [[16.0, -2.6, 0], [21.8, -2.6, 0]] },
  T2: { look: [15, 0.5, 0], dir: [0.2, 0.15, 1], pts: box(12.0, -2.7, 18.0, 3.8), panels: [[15, 1.55, 1.4, 0.9], [12.4, 2.3, 0.45, 0.16], [17.6, 2.3, 0.55, 0.16], [12.4, 1.2, 0.6, 0.16], [17.6, 1.2, 0.65, 0.16], [15, 2.85, 1.7, 0.16], [16.35, 0.75, 0.75, 0.85]], narrowPts: [[12.9, -4.15, 0], [17.1, -4.15, 0]] },
  P1: { look: [27.2, 0.6, 0], dir: [0.2, 0.15, 1], pts: box(24.0, -1.3, 30.0, 2.6), panels: [[25.6, -0.5, 1.55, 0.6], [28.6, 1.1, 1.4, 0.9]], narrowPts: [[23.0, -3.1, 0], [30.0, -3.1, 0]] },
  P2: { look: [33, -1.3, 0], dir: [0, 0.32, 1], pts: [...box(28, -2.2, 38, 1.9), [28, -2.2, 3], [38, -2.2, 3]] },
  P3: { look: [32.4, FIELD_Y, 0.2], dir: [0, 1, 0.3], pts: [[25.6, FIELD_Y, -5], [38, FIELD_Y, -5], [25.6, FIELD_Y, 5], [38, FIELD_Y, 5]] },
  C1: { look: [39.4, 0.1, 0], dir: [0.2, 0.15, 1], pts: box(36.0, -2.2, 43.2, 2.2), narrowPts: [[32.9, 0.6, 0]], panels: [[35.9, 0.6, 0.5, 0.9], [43.0, 1.5, 0.5, 0.15], [43.0, -1.4, 0.5, 0.15]] },
  C2: { look: [48.4, 0.2, 0], dir: [0.2, 0.15, 1], pts: box(44.8, -2.6, 52.0, 2.4), panels: [[46.1, 0.2, 1.3, 1.05], [50.2, 1.75, 1.9, 0.38]] },
  C3: { look: [48.4, 0.2, 0], dir: [0.2, 0.15, 1], pts: box(44.8, -2.6, 52.0, 2.4), panels: [[46.1, 0.2, 1.3, 1.05], [50.2, 1.75, 1.9, 0.38]] },
}

preloadDevices()

const fitCam = new THREE.PerspectiveCamera(35, 1, 0.1, 500)
const ndc = new THREE.Vector3()
const fitCache = new Map<string, number>()
const fitDistance = (code: FrameCode, aspect: number, dfScale: number) => {
  const key = `${code}:${aspect.toFixed(2)}:${dfScale.toFixed(2)}`
  const cached = fitCache.get(key)
  if (cached) return cached
  const view = VIEWS[code]
  const pts = [...view.pts, ...(dfScale > 1.2 && view.narrowPts ? view.narrowPts : [])]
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

const useNarrow = () => useThree((state) => dfScaleFor(state.size.width) > 1.2)
const NARROW_QA_DASH = new THREE.Vector3(19.4, -1.55, 0.4)
const NARROW_PUBLISH_DASH = new THREE.Vector3(25.0, -1.95, 0)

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
    shared.look.copy(l)
    shared.distance = dist
    shared.wall = 1 - vis(g, at('P2', 0.1), at('C1', 0.2), 0.4)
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

const RAIL_W = 1.9
const BUILD_GEO = {
  rail: new RoundedBoxGeometry(RAIL_W + 0.24, 0.22, 0.24, 3, 0.06),
  cap: new RoundedBoxGeometry(0.08, 0.28, 0.3, 2, 0.03),
  chip: new RoundedBoxGeometry(0.24, 0.15, 0.06, 2, 0.02),
  plinth: new RoundedBoxGeometry(2.2, 0.14, 0.62, 3, 0.05),
}
let grooveMaterial: THREE.MeshBasicMaterial | null = null
const getGrooveMaterial = () => (grooveMaterial ??= new THREE.MeshBasicMaterial({ color: '#05070f' }))

const BuildStation = ({ shared, stage }: { shared: Shared; stage: number }) => {
  const commitRef = useRef<HTMLDivElement>(null)
  const ciRefs = useRefs<HTMLDivElement>(3)
  const statusRefs = useRefs<HTMLSpanElement>(3)
  const srcRefs = useRefs<HTMLDivElement>(3)
  const barLabelRefs = useRefs<HTMLDivElement>(3)
  const wireRefs = useRefs<LineRef>(3)
  const chipRefs = useRefs<THREE.Mesh>(12)
  const fillRefs = useRefs<THREE.Mesh>(3)
  const railRefs = useRefs<THREE.Group>(3)
  const narrow = useNarrow()
  const headRefs = useRefs<THREE.Sprite>(3)
  const ledMats = useRefs<THREE.MeshBasicMaterial>(3)
  const M = getMaterials()
  const laneMats = useMemo(() => LANES.map((lane) => ({
    fill: new THREE.MeshBasicMaterial({ color: lane.color, toneMapped: false }),
    chip: new THREE.MeshStandardMaterial({ color: '#1d2456', emissive: lane.color, emissiveIntensity: 0.35, metalness: 0.4, roughness: 0.35 }),
  })), [])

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
      const led = ledMats.current[i]
      if (led) {
        const busy = b1 > 0.3 && pt < 1
        const pulse = busy ? 0.55 + 0.45 * Math.sin(shared.time * 5 - i * 1.3) : pt >= 1 ? 1 : 0.18
        led.opacity = pulse * vis(g, -1, at('U1', 0.08))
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
        chip.position.set(lerp(X.ci + 1.2, X.compile - RAIL_W / 2, u), lane.y + Math.sin(u * Math.PI) * 0.22, 0.14)
        chip.rotation.z = (1 - u) * 0.5
        chip.scale.setScalar(Math.sin(u * Math.PI) * (1 - smooth(0.7, 0.85, ct)) + 0.001)
      }

      const progress = smooth(0.1 + i * 0.06, 0.75 + i * 0.05, ct)
      const barVis = vis(g, at('B2', 0), at('B2', 0.56), 0.06)
      const fill = fillRefs.current[i]
      if (fill) {
        fill.scale.set(Math.max(progress, 0.001), 1, 1)
        fill.position.x = -RAIL_W / 2 + (progress * RAIL_W) / 2
      }
      const head = headRefs.current[i]
      if (head) {
        head.position.x = -RAIL_W / 2 + progress * RAIL_W
        head.material.opacity = 0.9 * Math.sin(Math.PI * clamp01(progress * 1.15))
      }
      const rail = railRefs.current[i]
      if (rail) rail.visible = barVis > 0.01
    })
  })

  return (
    <group>
      <Panel position={[narrow ? X.commit - 0.75 : X.commit, 0, 0]} stageOf={0} stage={stage} innerRef={commitRef} className="ro3-commit">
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
            <mesh key={k} ref={(el) => { chipRefs.current[i * 4 + k] = el }} visible={false} geometry={BUILD_GEO.chip} material={laneMats[i].chip} />
          ))}
          <group position={[X.ci, lane.y - 0.5, -0.05]}>
            <mesh geometry={BUILD_GEO.plinth} material={M.shellDeep} />
            <mesh position={[0, 0, 0.312]}>
              <planeGeometry args={[1.9, 0.03]} />
              <meshBasicMaterial ref={(el) => { ledMats.current[i] = el }} color={lane.color} toneMapped={false} transparent opacity={0} />
            </mesh>
          </group>
          <group ref={(el) => { railRefs.current[i] = el }} position={[X.compile, lane.y, 0]} visible={false}>
            <mesh geometry={BUILD_GEO.rail} material={M.shell} />
            {[-1, 1].map((side) => (
              <mesh key={side} geometry={BUILD_GEO.cap} material={M.trim} position={[side * (RAIL_W / 2 + 0.16), 0, 0]} />
            ))}
            <mesh position={[0, 0, 0.121]} material={getGrooveMaterial()}>
              <planeGeometry args={[RAIL_W, 0.08]} />
            </mesh>
            <mesh ref={(el) => { fillRefs.current[i] = el }} position={[-RAIL_W / 2, 0, 0.123]} material={laneMats[i].fill}>
              <planeGeometry args={[RAIL_W, 0.05]} />
            </mesh>
            <sprite ref={(el) => { headRefs.current[i] = el }} position={[-RAIL_W / 2, 0, 0.16]} scale={[0.7, 0.7, 1]} renderOrder={5}>
              <spriteMaterial map={getGlowTexture()} color={lane.color} transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
            </sprite>
          </group>
          <Label position={[X.compile, lane.y + 0.4, 0]} stageOf={0} stage={stage} innerRef={(el) => { barLabelRefs.current[i] = el }} className="ro3-mono">
            {lane.plat}
          </Label>
        </group>
      ))}
    </group>
  )
}

const CASE = { w: 1.0, h: 0.54, d: 0.8 }
const CORE_Y = -CASE.h / 2 + 0.035 + 0.11
const ASSETS_Y = CORE_Y + 0.11 + 0.04
const LID_Y = CASE.h / 2 + 0.045
const LID_HOVER = 0.42

const PackageActor = ({ index, shared, stage }: { index: number; shared: Shared; stage: number }) => {
  const lane = LANES[index]
  const tier = useTier()
  const groupRef = useRef<THREE.Group>(null)
  const shellRef = useRef<THREE.Group>(null)
  const coreRef = useRef<THREE.Group>(null)
  const assetsRef = useRef<THREE.Group>(null)
  const lidRef = useRef<THREE.Group>(null)
  const lidMat = useRef<THREE.MeshPhysicalMaterial>(null)
  const seamRef = useRef<THREE.SpriteMaterial>(null)
  const ventMat = useRef<THREE.MeshBasicMaterial>(null)
  const nameRef = useRef<HTMLDivElement>(null)
  const shadowMat = useRef<THREE.MeshBasicMaterial>(null)
  const labelMap = useMemo(() => makeTexture(512, 160, drawShippingLabel(lane.ext, lane.plat, lane.color)), [lane])
  const assetsMap = useMemo(() => makeTexture(320, 200, drawAssetsTile(lane.color)), [lane])
  const glass = useMemo(() => makeGlass(tier, lane.color), [tier, lane.color])
  const sp = useMemo(() => ({
    shell: makeSpring(),
    coreY: makeSpring(CORE_Y + 1.8),
    assetsX: makeSpring(-1.1),
    assetsY: makeSpring(ASSETS_Y + 0.9),
    assetsR: makeSpring(-0.5),
    lidY: makeSpring(LID_Y + LID_HOVER + 1.2),
    lidR: makeSpring(0.25),
  }), [])
  const pos = useMemo(() => new THREE.Vector3(), [])
  const base = useMemo(() => new THREE.Vector3(X.pack, lane.y, 0), [lane.y])
  const up = useMemo(() => new THREE.Vector3(X.upPkg, lane.y, 0), [lane.y])
  const drawer = useMemo(() => drawerPos(index), [index])

  useEffect(() => () => glass.dispose(), [glass])

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 1 / 30)
    const { g } = shared
    const pt = packT(g)
    const u1 = localT(g, 'U1')
    const u2 = localT(g, 'U2')
    const o = index * 0.05
    let moving = false

    stepSpring(sp.shell, pt > 0.02 + o ? 1 : 0, dt, 240, 14)
    const coreIn = pt > 0.14 + o
    stepSpring(sp.coreY, coreIn ? CORE_Y : CORE_Y + 1.8, dt, 260, 20)
    const assetsIn = pt > 0.36 + o
    stepSpring(sp.assetsX, assetsIn ? 0 : -1.1, dt, 200, 20)
    stepSpring(sp.assetsY, assetsIn ? ASSETS_Y : ASSETS_Y + 0.9, dt, 220, 22)
    stepSpring(sp.assetsR, assetsIn ? 0 : -0.5, dt, 180, 16)
    const lidStage = pt > 0.68 + o ? 2 : pt > 0.56 + o ? 1 : 0
    stepSpring(sp.lidY, lidStage === 2 ? LID_Y : lidStage === 1 ? LID_Y + LID_HOVER : LID_Y + LID_HOVER + 1.2, dt, lidStage === 2 ? 320 : 120, lidStage === 2 ? 18 : 14)
    stepSpring(sp.lidR, lidStage === 2 ? 0 : 0.25, dt, 200, 14)
    for (const s of Object.values(sp)) if (Math.abs(s.v) > 1e-3) moving = true

    const shell = shellRef.current
    if (shell) {
      shell.scale.setScalar(Math.max(sp.shell.x, 0.001))
      shell.visible = sp.shell.x > 0.01
    }
    const core = coreRef.current
    if (core) {
      const squash = THREE.MathUtils.clamp(sp.coreY.a * 0.0012, 0, 0.2)
      const stretch = THREE.MathUtils.clamp(-sp.coreY.v * 0.025, 0, 0.12)
      core.position.y = sp.coreY.x
      core.scale.set(1 + squash * 0.5 - stretch * 0.4, 1 - squash + stretch, 1 + squash * 0.5 - stretch * 0.4)
      core.visible = coreIn || sp.coreY.x < CORE_Y + 1.6
    }
    const assets = assetsRef.current
    if (assets) {
      assets.position.set(sp.assetsX.x, sp.assetsY.x, 0)
      assets.rotation.z = sp.assetsR.x
      assets.visible = assetsIn || sp.assetsX.x > -1.0
    }
    const lid = lidRef.current
    if (lid) {
      lid.position.y = sp.lidY.x + (lidStage === 1 ? Math.sin(state.clock.elapsedTime * 6) * 0.015 : 0)
      lid.rotation.x = sp.lidR.x
      lid.visible = lidStage > 0 || sp.lidY.x < LID_Y + LID_HOVER + 1.0
    }
    const flash = smooth(0.68 + o, 0.71 + o, pt) * (1 - smooth(0.72 + o, 0.9 + o, pt))
    if (seamRef.current) seamRef.current.opacity = flash * 0.9
    if (lidMat.current) lidMat.current.emissiveIntensity = 0.35 + flash * 1.6
    if (ventMat.current) ventMat.current.opacity = 0.35 + 0.65 * smooth(0.14 + o, 0.3 + o, pt)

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
      group.visible = scale > 0.01 && fly < 0.995 && (sp.shell.x > 0.01 || g >= at('U1', 0))
      group.rotation.y = g < at('U1', 0) ? lerp(-0.35, 0.25, smooth(at('B2', 0.75), at('B3', 1), g)) : 0
    }

    setVis(nameRef.current, vis(g, at('B2', 0.92), at('U1', 0), 0.08))
    if (shadowMat.current) shadowMat.current.opacity = 0.55 * smooth(0.05, 0.35, pt) * (1 - smooth(0, 0.12, u1))
    if (moving) state.invalidate()
  })

  return (
    <group ref={groupRef} position={[X.pack, lane.y, 0]}>
      <GroundShadow position={[0, -CASE.h / 2 - 0.06, 0]} size={[1.7, 1.3]} opacity={0} matRef={shadowMat} />
      <group ref={shellRef} visible={false}>
        <RoundedBox args={[CASE.w, CASE.h, CASE.d]} radius={0.07} smoothness={4} material={glass} userData={{ noShadow: true }} renderOrder={3} />
        <mesh position={[0.17, -0.17, CASE.d / 2 + 0.003]} renderOrder={4}>
          <planeGeometry args={[0.56, 0.17]} />
          <meshStandardMaterial map={labelMap} roughness={0.55} metalness={0} />
        </mesh>
      </group>
      <group ref={coreRef} position={[0, CORE_Y + 1.8, 0]} visible={false}>
        <RoundedBox args={[0.72, 0.22, 0.54]} radius={0.04} smoothness={3} material={getMaterials().shell} />
        {[-0.18, 0, 0.18].map((x) => (
          <mesh key={x} position={[x, 0.02, 0.272]}>
            <boxGeometry args={[0.12, 0.022, 0.004]} />
            <meshBasicMaterial ref={x === 0 ? ventMat : undefined} color={lane.color} toneMapped={false} transparent opacity={0.35} />
          </mesh>
        ))}
      </group>
      <group ref={assetsRef} position={[-1.1, ASSETS_Y + 0.9, 0]} visible={false}>
        <RoundedBox args={[0.72, 0.07, 0.54]} radius={0.025} smoothness={3} material={getMaterials().shellDeep} />
        <mesh position={[0, 0.036, 0]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[0.66, 0.48]} />
          <meshBasicMaterial map={assetsMap} toneMapped={false} />
        </mesh>
      </group>
      <group ref={lidRef} position={[0, LID_Y + LID_HOVER + 1.2, 0]} visible={false}>
        <RoundedBox args={[CASE.w + 0.06, 0.09, CASE.d + 0.06]} radius={0.04} smoothness={4}>
          <meshPhysicalMaterial ref={lidMat} color={lane.color} emissive={lane.color} emissiveIntensity={0.35} roughness={0.28} metalness={0.2} clearcoat={1} clearcoatRoughness={0.1} />
        </RoundedBox>
        <Glow color={lane.color} size={[CASE.w * 1.9, 0.5]} opacity={0} position={[0, -0.05, CASE.d / 2]} matRef={seamRef} />
      </group>
      <Label position={[0, -0.74, 0]} stageOf={[0, 1]} stage={stage} innerRef={nameRef} className="ro3-file">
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
const TYPE_WINDOWS = [[0.1, 0.34], [0.36, 0.46], [0.47, 0.57]] as const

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
  const drawerGlows = useRefs<THREE.SpriteMaterial>(3)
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
      const glow = drawerGlows.current[i]
      if (glow) glow.opacity = filled ? 0.8 : 0
      const sign = SIGN_AT[i]
      const open = (i === 0 ? vis(g, at('T1', 0.22), at('T1', 0.6), 0.06) : 0) + vis(g, at('T2', sign - 0.17), at('T2', sign - 0.1), 0.03)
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
            accent={lane.color}
            y={DRAWER_Y[i] - 0.05}
            z={0.62}
            groupRef={(el) => { drawerRefs.current[i] = el }}
            ledRef={(el) => { drawerMats.current[i] = el }}
            glowRef={(el) => { drawerGlows.current[i] = el }}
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
  if (g >= at('T2', 0) && t2 > SIGN_AT[i]) return 'signed'
  if (u2 >= w0 + 0.24 || g >= at('T1', 0)) return 'ok'
  if (u2 >= w0) return 'arriving'
  return 'empty'
}

const VersionCard = ({ shared, stage }: { shared: Shared; stage: number }) => {
  const contentRef = useRef<HTMLDivElement>(null)
  const objRef = useRef<THREE.Group>(null)
  const stateRef = useRef<HTMLSpanElement>(null)
  const slotRefs = useRefs<HTMLDivElement>(3)
  const slotStatus = useRefs<HTMLSpanElement>(3)
  const shieldRef = useRef<HTMLDivElement>(null)
  const tagRef = useRef<HTMLDivElement>(null)
  const pop = useMemo(() => makeSpring(), [])
  const pos = useMemo(() => new THREE.Vector3(), [])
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
      const kick = clamp01((p1 - CLICK) / 0.12)
      pos.y += Math.sin(kick * Math.PI) * (1 - kick) * 0.32
    }
    let tilt = 0
    if (p2 > 0) {
      const m = easeIn(0.08, 0.4, p2)
      pos.lerpVectors(CARD_PUBLISH, CARD_DOCK, m)
      pos.y += Math.sin(Math.min(m * 1.6, 1) * Math.PI) * 0.9
      tilt = m * 0.9
    }
    if (c1 > 0) {
      const m = smooth(0, 0.3, c1)
      pos.lerpVectors(CARD_DOCK, CARD_CLIENTS, m)
      tilt = (1 - m) * 0.9
    }
    const docked = smooth(at('P2', 0.3), at('P2', 0.4), g) * (1 - smooth(at('C1', 0), at('C1', 0.14), g))

    const obj = objRef.current
    if (obj) {
      obj.position.copy(pos)
      obj.position.y += Math.sin(shared.time * 1.3) * 0.035 * (1 - docked)
      obj.scale.setScalar(Math.max(pop.x * (1 - 0.82 * docked), 0.001))
      obj.visible = pop.x > 0.01
      obj.rotation.x = -tilt
    }

    const published = p1 > CLICK || g >= at('P2', 0)
    const flash = Math.max(0, 1 - Math.abs(p1 - CLICK - 0.04) * 7)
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
    setVis(contentRef.current, dim * (1 - docked) * vis(g, at('U2', 0.02), at('C3', 0), 0.06))
    setVis(tagRef.current, vis(g, at('P2', 0.3), at('C1', 0), 0.06))
  })

  return (
    <group ref={objRef} visible={false}>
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
  const narrow = useNarrow()
  const dashPos = narrow ? NARROW_QA_DASH : new THREE.Vector3(QA_BUTTON.x + 0.4, 0.15, 0.4)
  const beamCurve = useMemo(() => {
    const a = narrow ? NARROW_QA_DASH.clone().add(new THREE.Vector3(-0.4, -0.3, 0)) : QA_BUTTON.clone()
    const b = new THREE.Vector3(X.qa, 0.55 + 0.6 * QA_SCALE, 0.2)
    return new THREE.QuadraticBezierCurve3(a, a.clone().lerp(b, 0.5).add(new THREE.Vector3(-0.2, 0.9, 0.8)), b)
  }, [narrow])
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
      <Panel position={dashPos.toArray()} stageOf={2} stage={stage} innerRef={dashRef} className="ro3-dash">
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

const ROLES = [
  { name: 'root · offline', r: 2.2, color: '#6366f1', lit: [-1, -1] },
  { name: 'targets', r: 1.5, color: PALETTE.cyan, lit: [0.18, 1.2] },
  { name: 'snapshot', r: 1.73, color: PALETTE.violet, lit: [0.48, 1.2] },
  { name: 'timestamp', r: 1.96, color: PALETTE.indigo, lit: [0.54, 1.2] },
] as const
const RING_LABEL_POS = [[-2.6, 0.75], [2.6, 0.75], [-2.6, -0.35], [2.6, -0.35]] as const
const RING_LABEL_POS_NARROW = [[-1.05, -4.8], [1.05, -4.8], [-1.05, -5.3], [1.05, -5.3]] as const
const SEAL_Z = -0.45
const ROLE_ARC = [Math.PI * 2, Math.PI * 1.62, Math.PI * 1.44, Math.PI * 1.7]
const ROLE_PHASE = [0, 2.1, 4.4, 0.7]
const ROW_Y = [0.03, -0.23, -0.5]
const HASHES = ['9f2c41…e41a', '3b7d08…c90f', 'e15a6c…27b3']

const drawHashPlate = (hash: string, accent: string) => (ctx: CanvasRenderingContext2D, w: number, h: number) => {
  ctx.clearRect(0, 0, w, h)
  ctx.fillStyle = 'rgba(12, 16, 48, 0.92)'
  ctx.beginPath()
  ctx.roundRect(3, 3, w - 6, h - 6, h * 0.3)
  ctx.fill()
  ctx.lineWidth = 4
  ctx.strokeStyle = accent
  ctx.stroke()
  ctx.font = `600 ${Math.round(h * 0.34)}px "JetBrains Mono", ui-monospace, Menlo, monospace`
  ctx.textBaseline = 'middle'
  ctx.fillStyle = accent
  ctx.fillText('sha256', w * 0.07, h * 0.52)
  ctx.fillStyle = '#e7eaff'
  ctx.fillText(hash, w * 0.36, h * 0.52)
}

const TufSeal = ({ shared, stage }: { shared: Shared; stage: number }) => {
  const sealRef = useRef<THREE.Group>(null)
  const ringRefs = useRefs<THREE.Group>(4)
  const grooveMats = useRefs<THREE.MeshBasicMaterial>(4)
  const ticksRef = useRef<THREE.InstancedMesh>(null)
  const plateRefs = useRefs<THREE.Group>(3)
  const labelRefs = useRefs<HTMLDivElement>(4)
  const capRef = useRef<HTMLDivElement>(null)
  const glowRef = useRef<THREE.SpriteMaterial>(null)
  const appear = useMemo(() => makeSpring(), [])
  const ringSprings = useMemo(() => ROLES.map(() => makeSpring()), [])
  const plates = useMemo(() => LANES.map((lane, i) => makeTexture(512, 96, drawHashPlate(HASHES[i], lane.color))), [])
  const paths = useMemo(() => LANES.map((_, i) => {
    const a = new THREE.Vector3(VAULT.x + 0.2, VAULT.y + DRAWER_Y[i], 0.95)
    const b = new THREE.Vector3(CARD_HUB.x - 0.2, CARD_HUB.y + ROW_Y[i], 0.25)
    return new THREE.QuadraticBezierCurve3(a, new THREE.Vector3(CARD_HUB.x - 2.2 + i * 0.3, (a.y + b.y) / 2, 1.6), b)
  }), [])
  const off = useMemo(() => new THREE.Color('#232a5e'), [])
  const tmp = useMemo(() => new THREE.Color(), [])
  const roleColors = useMemo(() => ROLES.map((role) => new THREE.Color(role.color)), [])
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const narrow = useThree((state) => state.size.width < 560)
  const labelPos = narrow ? RING_LABEL_POS_NARROW : RING_LABEL_POS

  useLayoutEffect(() => {
    const mesh = ticksRef.current
    if (!mesh) return
    for (let k = 0; k < 72; k++) {
      const a = (k / 72) * Math.PI * 2
      dummy.position.set(Math.cos(a) * 2.36, Math.sin(a) * 2.36, 0.03)
      dummy.rotation.set(0, 0, a)
      dummy.scale.set(k % 6 === 0 ? 1.8 : 1, 1, 1)
      dummy.updateMatrix()
      mesh.setMatrixAt(k, dummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  }, [dummy])

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 1 / 30)
    const { g } = shared
    const t2 = localT(g, 'T2')
    const inT2 = g >= at('T2', 0)
    const show = vis(g, at('T2', 0), at('P1', 0.05), 0.08)
    stepSpring(appear, show > 0.5 ? 1 : 0, dt, 170, 13)
    let moving = Math.abs(appear.v) > 1e-3

    const seal = sealRef.current
    if (seal) {
      seal.visible = appear.x > 0.01
      seal.scale.setScalar(Math.max(appear.x, 0.001))
    }
    if (appear.x > 0.01) {
      const pulse = inT2 ? Math.max(...SIGN_AT.map((s) => (t2 >= s ? Math.exp(-(t2 - s) * 18) : 0))) : 0
      ROLES.forEach((role, i) => {
        const arrived = show > 0.5 && t2 > 0.04 + i * 0.04
        stepSpring(ringSprings[i], arrived ? 1 : 0, dt, 200, 12)
        if (Math.abs(ringSprings[i].v) > 1e-3) moving = true
        const ring = ringRefs.current[i]
        if (ring) {
          ring.scale.setScalar(0.7 + 0.3 * ringSprings[i].x)
          ring.rotation.z = ROLE_PHASE[i] + (1 - ringSprings[i].x) * (i % 2 ? 0.8 : -0.8) + g * (i % 2 ? 0.05 : -0.04)
        }
        const mat = grooveMats.current[i]
        if (mat) {
          const lit = i === 0 ? 0.45 : inT2 ? smooth(role.lit[0], role.lit[0] + 0.05, t2) : 0
          const flash = i === 1 ? pulse : 0
          tmp.copy(off).lerp(roleColors[i], Math.min(1, lit + flash))
          if (flash > 0) tmp.lerp(new THREE.Color('#ffffff'), flash * 0.5)
          mat.color.copy(tmp)
        }
      })
      if (ticksRef.current) ticksRef.current.rotation.z = -g * 0.08
      if (glowRef.current) glowRef.current.opacity = 0.15 + pulse * 0.5
    }

    LANES.forEach((_, i) => {
      const plate = plateRefs.current[i]
      if (!plate) return
      const s = SIGN_AT[i]
      const u = inT2 ? smooth(s - 0.14, s, t2) : 0
      plate.visible = u > 0.001 && u < 0.999
      if (!plate.visible) return
      plate.position.copy(paths[i].getPoint(u))
      const scale = Math.sin(Math.min(u * 1.6, 1) * Math.PI * 0.5) * (1 - smooth(0.82, 1, u) * 0.85)
      plate.scale.setScalar(Math.max(scale, 0.001))
      plate.rotation.set(0, (1 - u) * -0.5, (1 - u) * 0.25)
    })

    labelRefs.current.forEach((el, i) => setVis(el, show * smooth(0.06 + i * 0.05, 0.14 + i * 0.05, t2)))
    setVis(capRef.current, vis(g, at('T2', 0.16), at('T2', 0.98), 0.06))
    if (moving) state.invalidate()
  })

  return (
    <group>
      <group ref={sealRef} position={[CARD_HUB.x, CARD_HUB.y, SEAL_Z]} visible={false}>
        <mesh rotation-x={Math.PI / 2} material={getMaterials().shellDeep}>
          <cylinderGeometry args={[2.45, 2.45, 0.04, 96]} />
        </mesh>
        <mesh position={[0, 0, 0.02]} material={getMaterials().trim}>
          <torusGeometry args={[2.45, 0.045, 12, 160]} />
        </mesh>
        <Glow color={PALETTE.cyan} size={6.2} opacity={0.15} position={[0, 0, -0.1]} matRef={glowRef} />
        {ROLES.map((role, i) => (
          <group key={role.name} ref={(el) => { ringRefs.current[i] = el }}>
            <mesh position={[0, 0, 0.03]} material={getMaterials().trim}>
              <torusGeometry args={[role.r, 0.02, 8, 128, ROLE_ARC[i]]} />
            </mesh>
            <mesh position={[0, 0, 0.055]}>
              <torusGeometry args={[role.r, 0.011, 6, 128, ROLE_ARC[i]]} />
              <meshBasicMaterial ref={(el) => { grooveMats.current[i] = el }} color="#232a5e" toneMapped={false} />
            </mesh>
          </group>
        ))}
        <instancedMesh ref={ticksRef} args={[undefined, undefined, 72]} material={getMaterials().trim}>
          <boxGeometry args={[0.09, 0.016, 0.02]} />
        </instancedMesh>
      </group>
      {LANES.map((lane, i) => (
        <group key={lane.key} ref={(el) => { plateRefs.current[i] = el }} visible={false}>
          <mesh renderOrder={6}>
            <planeGeometry args={[2.0, 0.375]} />
            <meshBasicMaterial map={plates[i]} transparent toneMapped={false} depthWrite={false} />
          </mesh>
          <Glow color={lane.color} size={[2.4, 0.75]} opacity={0.35} position={[0, 0, -0.02]} />
        </group>
      ))}
      {ROLES.map((role, i) => (
        <Label key={role.name} position={[CARD_HUB.x + labelPos[i][0], CARD_HUB.y + labelPos[i][1], 0.3]} stageOf={2} stage={stage} innerRef={(el) => { labelRefs.current[i] = el }} className="ro3-tag ro3-tag-neutral">
          <i style={{ background: role.color }} />{role.name}
        </Label>
      ))}
      <Label position={[CARD_HUB.x, CARD_HUB.y + 1.3, 0.3]} stageOf={2} stage={stage} innerRef={capRef} className="ro3-caption ro3-caption-cyan">
        sha256 of every platform file → signed into targets
      </Label>
    </group>
  )
}

const PUBLISHED = '#34d399'
const DAIS = new THREE.Vector3(CARD_PUBLISH.x, CARD_PUBLISH.y - 1.08, 0)
const TOGGLE_POS = new THREE.Vector3(X.publish + 0.35, -0.75, 0.1)
const CLICK = 0.44
const DAIS_GEO = {
  base: new THREE.CylinderGeometry(1.3, 1.38, 0.12, 64),
  rim: new THREE.TorusGeometry(1.3, 0.025, 8, 96),
  ring: new THREE.TorusGeometry(1.06, 0.018, 8, 96),
  wave: new THREE.TorusGeometry(1, 0.012, 6, 96),
}
const IDLE_RING = new THREE.Color(PALETTE.indigo)
const LIVE_RING = new THREE.Color(PUBLISHED)

const PublishDais = ({ shared, narrow }: { shared: Shared; narrow: boolean }) => {
  const groupRef = useRef<THREE.Group>(null)
  const ringMat = useRef<THREE.MeshBasicMaterial>(null)
  const waveRefs = useRefs<THREE.Mesh>(2)
  const burstMat = useRef<THREE.SpriteMaterial>(null)
  const sparkRef = useRef<THREE.Sprite>(null)
  const M = getMaterials()
  const signal = useMemo(() => {
    const from = narrow ? NARROW_PUBLISH_DASH.clone().add(new THREE.Vector3(1.55, -0.4, 0.1)) : TOGGLE_POS
    const to = new THREE.Vector3(DAIS.x, narrow ? -0.45 : DAIS.y + 0.1, 0.6)
    return new THREE.QuadraticBezierCurve3(from, from.clone().lerp(to, 0.5).add(new THREE.Vector3(-0.3, 0.5, 0.9)), to)
  }, [narrow])

  useFrame((state) => {
    const { g } = shared
    const p1 = localT(g, 'P1')
    const show = vis(g, at('P1', 0), at('P2', 0.12), 0.1)
    const group = groupRef.current
    if (!group) return
    const dfs = dfScaleFor(state.size.width)
    group.visible = show > 0.01
    group.position.set(DAIS.x, CARD_PUBLISH.y - 0.9 * dfs - 0.18, 0)
    group.scale.setScalar((0.7 + 0.3 * show) * dfs)
    const live = g >= at('P2', 0) ? 1 : smooth(CLICK, CLICK + 0.04, p1)
    if (ringMat.current) {
      ringMat.current.color.copy(IDLE_RING).lerp(LIVE_RING, live)
      ringMat.current.opacity = (0.35 + 0.65 * live) * show * (0.82 + 0.18 * Math.sin(shared.time * 2.2))
    }
    const k = clamp01((p1 - CLICK) / 0.14)
    waveRefs.current.forEach((wave, i) => {
      if (!wave) return
      const u = clamp01(k * 1.3 - i * 0.25)
      wave.visible = u > 0 && u < 1
      wave.scale.setScalar(1.1 + u * 1.6)
      ;(wave.material as THREE.MeshBasicMaterial).opacity = (1 - u) * 0.8
    })
    if (burstMat.current) burstMat.current.opacity = Math.max(0, 1 - Math.abs(p1 - CLICK - 0.02) * 9) * show
    const spark = sparkRef.current
    if (spark) {
      const u = clamp01((p1 - (CLICK - 0.08)) / 0.08)
      spark.visible = u > 0 && u < 1
      spark.position.copy(signal.getPoint(u)).sub(group.position).divideScalar(group.scale.x)
    }
  })

  return (
    <group ref={groupRef} visible={false}>
      <mesh geometry={DAIS_GEO.base} material={M.shellDeep} />
      <mesh position={[0, 0.061, 0]} rotation-x={-Math.PI / 2} material={getGrooveMaterial()}>
        <circleGeometry args={[1.24, 64]} />
      </mesh>
      <mesh geometry={DAIS_GEO.rim} material={M.trim} position={[0, 0.06, 0]} rotation-x={Math.PI / 2} />
      <mesh geometry={DAIS_GEO.ring} position={[0, 0.062, 0]} rotation-x={Math.PI / 2}>
        <meshBasicMaterial ref={ringMat} color={PALETTE.indigo} toneMapped={false} transparent opacity={0} />
      </mesh>
      {[0, 1].map((i) => (
        <mesh key={i} ref={(el) => { waveRefs.current[i] = el }} geometry={DAIS_GEO.wave} position={[0, 0.07, 0]} rotation-x={Math.PI / 2} visible={false}>
          <meshBasicMaterial color={PUBLISHED} toneMapped={false} transparent opacity={0} depthWrite={false} />
        </mesh>
      ))}
      <Glow color={PUBLISHED} size={[4.2, 2.2]} opacity={0} position={[0, 0.25, 0.2]} matRef={burstMat} />
      <sprite ref={sparkRef} scale={[0.5, 0.5, 1]} renderOrder={6} visible={false}>
        <spriteMaterial map={getGlowTexture()} color={PUBLISHED} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </sprite>
    </group>
  )
}

const PublishStation = ({ shared, stage }: { shared: Shared; stage: number }) => {
  const narrow = useNarrow()
  const panelRef = useRef<HTMLDivElement>(null)
  const toggleRef = useRef<HTMLSpanElement>(null)
  const cursorRef = useRef<HTMLSpanElement>(null)
  useFrame(() => {
    const { g } = shared
    const p1 = localT(g, 'P1')
    setVis(panelRef.current, vis(g, at('P1', 0), at('P2', 0.12), 0.08))
    if (toggleRef.current) toggleRef.current.dataset.on = p1 > CLICK - 0.08 || g >= at('P2', 0) ? 'true' : 'false'
    if (cursorRef.current) {
      const m = smooth(0.15, CLICK - 0.1, p1)
      cursorRef.current.style.transform = `translate(${lerp(-120, 0, m).toFixed(1)}px, ${lerp(60, 0, m).toFixed(1)}px) scale(${p1 > CLICK - 0.1 && p1 < CLICK - 0.04 ? 0.85 : 1})`
    }
  })
  return (
    <group>
      <PublishDais shared={shared} narrow={narrow} />
      <Panel position={narrow ? NARROW_PUBLISH_DASH.toArray() : [X.publish - 0.6, -0.5, 0]} stageOf={3} stage={stage} innerRef={panelRef} className="ro3-dash ro3-publish">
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

const FIELD_RADIUS = 7
const WAVE_REACH = FIELD_RADIUS * 1.05
const WAVES = [
  { from: at('P2', 0.4), to: at('P2', 0.62) },
  { from: at('P3', 0.06), to: at('P3', 0.26) },
  { from: at('P3', 0.32), to: at('P3', 0.54) },
] as const
const waveProgress = (g: number, i: number) => smooth(WAVES[i].from, WAVES[i].to, g)
const waveAlpha = (p: number) => smooth(0, 0.08, p) * (1 - smooth(0.82, 1, p))

const fieldVertex = /* glsl */ `
  varying vec2 vXY;
  void main() {
    vXY = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`
const fieldFragment = /* glsl */ `
  uniform float uRadius;
  uniform vec3 uBase;
  uniform vec3 uLine;
  uniform vec3 uSeen;
  uniform vec3 uLive;
  uniform vec3 uWaveR;
  uniform vec3 uWaveA;
  varying vec2 vXY;
  float band(float r, float c, float w) { float d = (r - c) / w; return exp(-d * d); }
  void main() {
    float r = length(vXY);
    float edge = 1.0 - smoothstep(uRadius * 0.72, uRadius, r);
    if (edge <= 0.001) discard;
    float ring = 1.0 - smoothstep(0.0, 0.035, abs(fract(r / 1.05 + 0.5) - 0.5) * 1.05);
    float ang = atan(vXY.y, vXY.x);
    float spoke = (1.0 - smoothstep(0.0, 0.02, abs(fract(ang / 6.2831853 * 24.0 + 0.5) - 0.5))) * smoothstep(0.9, 1.6, r) * 0.35;
    vec3 col = uBase + uLine * (ring * 0.55 + spoke);
    float w0 = (band(r, uWaveR.x, 0.07) * 0.9 + band(r, uWaveR.x - 0.25, 0.3) * 0.25) * uWaveA.x;
    float w1 = (band(r, uWaveR.y, 0.07) * 0.8 + band(r, uWaveR.y - 0.25, 0.3) * 0.18) * uWaveA.y;
    float w2 = (band(r, uWaveR.z, 0.07) * 0.8 + band(r, uWaveR.z - 0.25, 0.3) * 0.18) * uWaveA.z;
    float trail0 = step(r, uWaveR.x) * uWaveA.x * 0.06;
    float trail1 = step(r, max(uWaveR.y, uWaveR.z)) * max(uWaveA.y, uWaveA.z) * 0.05;
    col += uSeen * (w0 + trail0) + uLive * (w1 + w2 + trail1);
    float core = band(r, 0.0, 1.1) * 0.25;
    col += uSeen * core;
    gl_FragColor = vec4(col, (0.62 + ring * 0.2 + (w0 + w1 + w2) * 0.3) * edge);
    #include <colorspace_fragment>
  }
`

const DEVICE_RINGS = [[1.55, 8], [2.45, 12], [3.35, 16], [4.25, 20], [5.15, 24]] as const
const DEVICES = DEVICE_RINGS.reduce((n, [, c]) => n + c, 0)

let deviceScreenTexture: THREE.CanvasTexture | null = null
const getDeviceScreenTexture = () => {
  if (!deviceScreenTexture) {
    deviceScreenTexture = makeTexture(128, 84, (ctx, w, h) => {
      ctx.fillStyle = 'rgb(70,70,70)'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = 'rgb(150,150,150)'
      ctx.fillRect(0, 0, w, 10)
      ctx.fillStyle = 'rgb(255,255,255)'
      ctx.fillRect(w * 0.2, h * 0.36, w * 0.6, h * 0.2)
      ctx.fillStyle = 'rgb(170,170,170)'
      ctx.fillRect(w * 0.28, h * 0.66, w * 0.44, h * 0.08)
    })
  }
  return deviceScreenTexture
}

const DeviceField = ({ shared, stage }: { shared: Shared; stage: number }) => {
  const fieldRef = useRef<THREE.Group>(null)
  const bodiesRef = useRef<THREE.InstancedMesh>(null)
  const screensRef = useRef<THREE.InstancedMesh>(null)
  const halosRef = useRef<THREE.InstancedMesh>(null)
  const beaconRef = useRef<THREE.Group>(null)
  const beaconMat = useRef<THREE.MeshBasicMaterial>(null)
  const beaconGlow = useRef<THREE.SpriteMaterial>(null)
  const capRef = useRef<HTMLDivElement>(null)
  const gaugeRef = useRef<HTMLDivElement>(null)
  const gaugeArc = useRef<SVGCircleElement>(null)
  const gaugeText = useRef<SVGTextElement>(null)
  const narrow = useThree((state) => state.size.width < 560)

  const geometries = useMemo(() => ({
    body: new RoundedBoxGeometry(0.46, 0.06, 0.3, 2, 0.022),
    screen: new THREE.PlaneGeometry(0.4, 0.24).rotateX(-Math.PI / 2).translate(0, 0.032, 0),
    halo: new THREE.PlaneGeometry(1.15, 1.15).rotateX(-Math.PI / 2).translate(0, -0.02, 0),
  }), [])
  useEffect(() => () => Object.values(geometries).forEach((geometry) => geometry.dispose()), [geometries])

  const field = useMemo(() => ({
    uniforms: {
      uRadius: { value: FIELD_RADIUS },
      uBase: { value: new THREE.Color('#121840') },
      uLine: { value: new THREE.Color('#3b4590') },
      uSeen: { value: new THREE.Color(PALETTE.cyan) },
      uLive: { value: new THREE.Color('#34d399') },
      uWaveR: { value: new THREE.Vector3() },
      uWaveA: { value: new THREE.Vector3() },
    },
  }), [])

  const devices = useMemo(() => {
    const out: { x: number; z: number; r: number; bucket: number; rot: number; s: Spring }[] = []
    DEVICE_RINGS.forEach(([r, n], ri) => {
      for (let k = 0; k < n; k++) {
        const i = out.length
        const a = (k / n) * Math.PI * 2 + ri * 0.31 + (rnd(i + 51) - 0.5) * 0.12
        const rr = r + (rnd(i + 7) - 0.5) * 0.25
        out.push({ x: Math.cos(a) * rr, z: Math.sin(a) * rr, r: rr, bucket: Math.floor(rnd(i + 913) * 100), rot: -a + Math.PI / 2, s: makeSpring(1) })
      }
    })
    return out
  }, [])

  const dummy = useMemo(() => new THREE.Object3D(), [])
  const tmp = useMemo(() => new THREE.Color(), [])
  const colors = useMemo(() => ({
    off: new THREE.Color('#1a2050'),
    seen: new THREE.Color('#4a56c8'),
    wave: new THREE.Color(PALETTE.cyan),
    in20: new THREE.Color('#34d399'),
    in50: new THREE.Color('#a7f3d0'),
    black: new THREE.Color('#000000'),
  }), [])

  useLayoutEffect(() => {
    devices.forEach((d, i) => {
      dummy.position.set(d.x, FIELD_Y + 0.03, d.z)
      dummy.rotation.set(0, d.rot, 0)
      dummy.scale.setScalar(1)
      dummy.updateMatrix()
      bodiesRef.current?.setMatrixAt(i, dummy.matrix)
      screensRef.current?.setColorAt(i, colors.off)
      halosRef.current?.setColorAt(i, colors.black)
    })
    ;[bodiesRef, screensRef, halosRef].forEach((ref) => {
      const mesh = ref.current
      if (!mesh) return
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    })
  }, [devices, dummy, colors])

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 1 / 30)
    const { g } = shared
    const appear = smooth(at('P1', 0.8), at('P2', 0.1), g) * (1 - smooth(at('C1', 0.25), at('C1', 0.5), g))
    const group = fieldRef.current
    if (group) {
      group.visible = appear > 0.01
      group.scale.setScalar(Math.max(appear, 0.001))
    }
    if (appear <= 0.01) return

    const wp = [0, 1, 2].map((i) => waveProgress(g, i))
    const wr = wp.map((p) => p * WAVE_REACH)
    field.uniforms.uWaveR.value.set(wr[0], wr[1], wr[2])
    field.uniforms.uWaveA.value.set(waveAlpha(wp[0]), waveAlpha(wp[1]), waveAlpha(wp[2]))

    const docked = smooth(at('P2', 0.3), at('P2', 0.4), g)
    const pulse = Math.max(...wp.map((p) => (p > 0 ? 1 - smooth(0, 0.35, p) : 0)))
    if (beaconMat.current) beaconMat.current.color.copy(colors.seen).lerp(wp[1] > 0 ? colors.in20 : colors.wave, Math.max(docked * 0.6, pulse))
    if (beaconGlow.current) beaconGlow.current.opacity = (0.25 + docked * 0.35 + pulse * 0.6) * (0.85 + 0.15 * Math.sin(shared.time * 1.8))
    if (beaconRef.current) beaconRef.current.scale.set(1, 1 + pulse * 0.25, 1)

    let moving = false
    devices.forEach((d, i) => {
      const seen = wr[0] > d.r
      const in20 = d.bucket < 20 && wr[1] > d.r
      const in50 = d.bucket >= 20 && d.bucket < 50 && wr[2] > d.r
      const lit = in20 || in50
      stepSpring(d.s, lit ? 1.18 : 1, dt, 260, 12)
      if (Math.abs(d.s.v) > 1e-3) moving = true

      const near0 = waveAlpha(wp[0]) * Math.exp(-Math.pow((d.r - wr[0]) * 2.4, 2))
      tmp.copy(lit ? (in20 ? colors.in20 : colors.in50) : seen ? colors.seen : colors.off)
      if (!lit) tmp.lerp(colors.wave, near0)
      screensRef.current?.setColorAt(i, tmp)

      if (lit) tmp.copy(in20 ? colors.in20 : colors.in50).multiplyScalar(in20 ? 0.55 : 0.4)
      else tmp.copy(colors.wave).multiplyScalar(near0 * 0.6)
      halosRef.current?.setColorAt(i, tmp)

      dummy.position.set(d.x, FIELD_Y + 0.03 + (d.s.x - 1) * 0.35, d.z)
      dummy.rotation.set(0, d.rot, 0)
      dummy.scale.setScalar(d.s.x)
      dummy.updateMatrix()
      bodiesRef.current?.setMatrixAt(i, dummy.matrix)
      screensRef.current?.setMatrixAt(i, dummy.matrix)
      halosRef.current?.setMatrixAt(i, dummy.matrix)
    })
    ;[bodiesRef, screensRef, halosRef].forEach((ref) => {
      const mesh = ref.current
      if (!mesh) return
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    })
    if (moving) state.invalidate()

    const pct = lerp(0, 20, smooth(0.15, 0.85, wp[1])) + lerp(0, 30, smooth(0.15, 0.85, wp[2]))
    if (gaugeArc.current) {
      const len = 2 * Math.PI * 34
      gaugeArc.current.setAttribute('stroke-dasharray', `${((len * pct) / 100).toFixed(1)} ${len.toFixed(1)}`)
    }
    if (gaugeText.current) gaugeText.current.textContent = `${Math.round(pct)}%`
    setVis(gaugeRef.current, vis(g, at('P3', 0.02), at('C1', 0.05), 0.08))
    setVis(capRef.current, vis(g, at('P2', 0.45), at('P3', 0.06), 0.08))
  })

  return (
    <group>
      <group ref={fieldRef} position={[X.sea, 0, 0]} visible={false}>
        <group position={[-X.sea, 0, 0]}>
          <mesh rotation-x={-Math.PI / 2} position={[X.sea, FIELD_Y, 0]} renderOrder={2}>
            <circleGeometry args={[FIELD_RADIUS, 96]} />
            <shaderMaterial vertexShader={fieldVertex} fragmentShader={fieldFragment} uniforms={field.uniforms} transparent depthWrite={false} />
          </mesh>
          <group position={[X.sea, 0, 0]}>
            <instancedMesh ref={bodiesRef} args={[geometries.body, getMaterials().shell, DEVICES]} frustumCulled={false} userData={{ noShadow: true }} />
            <instancedMesh ref={screensRef} args={[geometries.screen, undefined, DEVICES]} frustumCulled={false}>
              <meshBasicMaterial map={getDeviceScreenTexture()} toneMapped={false} />
            </instancedMesh>
            <instancedMesh ref={halosRef} args={[geometries.halo, undefined, DEVICES]} frustumCulled={false} renderOrder={3}>
              <meshBasicMaterial map={getGlowTexture()} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
            </instancedMesh>
          </group>
          <group ref={beaconRef} position={[X.sea, FIELD_Y, 0]}>
            <mesh position={[0, 0.14, 0]} material={getMaterials().shell} userData={{ noShadow: true }}>
              <cylinderGeometry args={[0.5, 0.62, 0.28, 48]} />
            </mesh>
            <mesh position={[0, 0.285, 0]} rotation-x={-Math.PI / 2}>
              <ringGeometry args={[0.3, 0.42, 48]} />
              <meshBasicMaterial ref={beaconMat} color="#4a56c8" toneMapped={false} />
            </mesh>
            <Glow color={PALETTE.cyan} size={2.4} opacity={0.25} position={[0, 0.4, 0]} matRef={beaconGlow} />
          </group>
        </group>
      </group>
      <Label position={[X.sea, 1.6, 0]} stageOf={3} stage={stage} innerRef={capRef} className="ro3-caption ro3-caption-big" screen>
        out in the open: every client can now see it
      </Label>
      <Label position={narrow ? [X.sea, FIELD_Y, 5.4] : [X.sea - 5.3, FIELD_Y, -3.4]} stageOf={3} stage={stage} innerRef={gaugeRef} className="ro3-gauge" screen>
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

const DEVICE_YAW = -0.48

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
      if (device) device.rotation.y = DEVICE_YAW + (i - 1) * 0.18 * (1 - c1)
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
            <group ref={(el) => { deviceRefs.current[i] = el }} position={[X.clients, lane.y - 0.46, 0]} scale={1.2}>
              <GroundShadow position={[0, -0.06, 0.15]} size={[2.4, 1.7]} />
              <Laptop map={screens[i].old} screenRef={(el) => { screenMats.current[i] = el }} />
            </group>
          ) : (
            <group ref={(el) => { deviceRefs.current[i] = el }} position={[X.clients, lane.y + 0.02, 0]} scale={1.14}>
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

const IDLE_FPS = 30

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
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!document.hidden && performance.now() - lastChange.current >= 1200) invalidate()
    }, 1000 / IDLE_FPS)
    return () => window.clearInterval(id)
  }, [invalidate])
  useFrame((state) => {
    shared.g = progress.get() * TOTAL
    shared.time = state.clock.elapsedTime
    if (performance.now() - lastChange.current < 1200) state.invalidate()
  }, -1)
  return null
}

const ReleaseScene = ({ progress, stage }: SceneProps) => {
  const shared = useMemo<Shared>(() => ({ g: 0, time: 0, look: new THREE.Vector3(), distance: 12, wall: 1 }), [])
  return (
    <>
      <Driver progress={progress} shared={shared} />
      <CameraRig shared={shared} />
      <fog attach="fog" args={['#0c1030', 26, 70]} />
      <LightRig state={shared} />
      <ShadowCasters deps={stage} />
      <BuildStation shared={shared} stage={stage} />
      {LANES.map((lane, i) => <PackageActor key={lane.key} index={i} shared={shared} stage={stage} />)}
      <BuildPill shared={shared} stage={stage} />
      <UploadStation shared={shared} stage={stage} />
      <Hub shared={shared} stage={stage} />
      <VersionCard shared={shared} stage={stage} />
      <QAStation shared={shared} stage={stage} />
      <TufSeal shared={shared} stage={stage} />
      <PublishStation shared={shared} stage={stage} />
      <DeviceField shared={shared} stage={stage} />
      <ClientsStation shared={shared} stage={stage} />
      <DownloadStation shared={shared} stage={stage} />
      <CanvasFade shared={shared} />
    </>
  )
}

export default function ReleaseCanvas({ progress, stage, active }: SceneProps & { active: boolean }) {
  const tier = useMemo(detectTier, [])
  return (
    <Canvas
      className="ro-canvas"
      dpr={TIER_SETTINGS[tier].dpr}
      shadows={{ type: SHADOW_TYPE }}
      frameloop={active ? 'demand' : 'never'}
      camera={{ fov: 35, position: [-4.7, 0.6, 10.5], near: 0.1, far: 300 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
    >
      <TierProvider value={tier}>
        <ReleaseScene progress={progress} stage={stage} />
      </TierProvider>
    </Canvas>
  )
}

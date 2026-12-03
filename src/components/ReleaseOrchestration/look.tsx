import React, { createContext, useContext, useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import * as THREE from 'three'

export type Tier = 'high' | 'low'

export const detectTier = (): Tier => {
  const forced = new URLSearchParams(window.location.search).get('ro-quality')
  if (forced === 'low' || forced === 'high') return forced
  const coarse = window.matchMedia('(pointer: coarse)').matches
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
  const cores = navigator.hardwareConcurrency || 4
  if (coarse || (memory !== undefined && memory <= 4) || cores <= 4 || window.innerWidth < 768) return 'low'
  return 'high'
}

export const TIER_SETTINGS = {
  high: { dpr: [1, 1.75] as [number, number], shadowMap: 1024, envResolution: 256 },
  low: { dpr: [1, 1.25] as [number, number], shadowMap: 512, envResolution: 64 },
} as const

const TierContext = createContext<Tier>('high')
export const TierProvider = TierContext.Provider
export const useTier = () => useContext(TierContext)

export const PALETTE = {
  bg: '#0c1030',
  cyan: '#22d3ee',
  indigo: '#a5b4fc',
  violet: '#8b5cf6',
}

let noiseTexture: THREE.DataTexture | null = null
const getNoiseTexture = () => {
  if (noiseTexture) return noiseTexture
  const size = 128
  const raw = new Float32Array(size * size)
  for (let i = 0; i < raw.length; i++) raw[i] = (((Math.sin(i * 12.9898 + 78.233) * 43758.5453) % 1) + 1) % 1
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sum = 0
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) sum += raw[((y + dy + size) % size) * size + ((x + dx + size) % size)]
      const v = Math.round(150 + (sum / 9 - 0.5) * 90)
      const o = (y * size + x) * 4
      data[o] = v
      data[o + 1] = v
      data[o + 2] = v
      data[o + 3] = 255
    }
  }
  noiseTexture = new THREE.DataTexture(data, size, size)
  noiseTexture.wrapS = noiseTexture.wrapT = THREE.RepeatWrapping
  noiseTexture.repeat.set(3, 3)
  noiseTexture.needsUpdate = true
  return noiseTexture
}

const RIM_A = new THREE.Color(PALETTE.cyan)
const RIM_B = new THREE.Color(PALETTE.violet)

const withRim = (material: THREE.MeshPhysicalMaterial, strength: number, key: string) => {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRimA = { value: RIM_A }
    shader.uniforms.uRimB = { value: RIM_B }
    shader.uniforms.uRimStrength = { value: strength }
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform vec3 uRimA;\nuniform vec3 uRimB;\nuniform float uRimStrength;\nvoid main() {')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float rimF = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
        totalEmissiveRadiance += mix(uRimA, uRimB, smoothstep(-0.7, 0.7, normal.x)) * rimF * uRimStrength;`
      )
  }
  material.customProgramCacheKey = () => `ro-rim-${key}`
  return material
}

type MaterialKit = {
  shell: THREE.MeshPhysicalMaterial
  shellDeep: THREE.MeshPhysicalMaterial
  trim: THREE.MeshPhysicalMaterial
  keys: THREE.MeshStandardMaterial
  screw: THREE.MeshStandardMaterial
}

let kit: MaterialKit | null = null
export const getMaterials = (): MaterialKit => {
  if (kit) return kit
  const noise = getNoiseTexture()
  kit = {
    shell: withRim(new THREE.MeshPhysicalMaterial({ color: '#1d2456', metalness: 0.55, roughness: 0.42, roughnessMap: noise, clearcoat: 0.6, clearcoatRoughness: 0.22 }), 0.32, 'shell'),
    shellDeep: withRim(new THREE.MeshPhysicalMaterial({ color: '#121838', metalness: 0.45, roughness: 0.5, roughnessMap: noise, clearcoat: 0.35, clearcoatRoughness: 0.3 }), 0.3, 'deep'),
    trim: withRim(new THREE.MeshPhysicalMaterial({ color: '#a3acd6', metalness: 0.9, roughness: 0.3, roughnessMap: noise, clearcoat: 0.4, clearcoatRoughness: 0.2 }), 0.1, 'trim'),
    keys: new THREE.MeshStandardMaterial({ color: '#10152f', roughness: 0.7, metalness: 0.1 }),
    screw: new THREE.MeshStandardMaterial({ color: '#7480c4', metalness: 0.9, roughness: 0.25 }),
  }
  return kit
}

export const makeGlass = (tier: Tier, tint: string) =>
  new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(tint).lerp(new THREE.Color('#ffffff'), 0.6),
    metalness: 0,
    roughness: 0.1,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    envMapIntensity: 1.8,
    iridescence: tier === 'high' ? 0.7 : 0,
    iridescenceIOR: 1.3,
    iridescenceThicknessRange: [180, 520],
  })

let glowTexture: THREE.CanvasTexture | null = null
export const getGlowTexture = () => {
  if (glowTexture) return glowTexture
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
    gradient.addColorStop(0, 'rgba(255,255,255,1)')
    gradient.addColorStop(0.18, 'rgba(255,255,255,0.55)')
    gradient.addColorStop(0.5, 'rgba(255,255,255,0.12)')
    gradient.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 128, 128)
  }
  glowTexture = new THREE.CanvasTexture(canvas)
  return glowTexture
}

export const Glow = ({ color, size, opacity = 1, position, matRef }: {
  color: string
  size: number | [number, number]
  opacity?: number
  position?: [number, number, number]
  matRef?: React.Ref<THREE.SpriteMaterial>
}) => (
  <sprite position={position} scale={typeof size === 'number' ? [size, size, 1] : [size[0], size[1], 1]} renderOrder={5}>
    <spriteMaterial ref={matRef} map={getGlowTexture()} color={color} transparent opacity={opacity} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
  </sprite>
)

const WALL_Z = -1.7

const wallMaterial = () => {
  const material = new THREE.MeshLambertMaterial({ color: '#2a3358', transparent: true, depthWrite: false })
  const uniforms = {
    uFocus: { value: new THREE.Vector2() },
    uRadius: { value: 6 },
    uStrength: { value: 1 },
    uTint: { value: new THREE.Color(PALETTE.indigo) },
  }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'varying vec2 vWallXY;\nvoid main() {')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWallXY = (modelMatrix * vec4(position, 1.0)).xy;')
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform vec2 uFocus;\nuniform float uRadius;\nuniform float uStrength;\nuniform vec3 uTint;\nvarying vec2 vWallXY;\nvoid main() {')
      .replace(
        '#include <opaque_fragment>',
        `#include <opaque_fragment>
        vec2 wallD = (vWallXY - uFocus) / vec2(uRadius * 1.35, uRadius);
        float pool = exp(-dot(wallD, wallD) * 1.6) * uStrength;
        gl_FragColor.rgb += uTint * pool * 0.025;
        gl_FragColor.a = pool * 0.5;`
      )
  }
  material.customProgramCacheKey = () => 'ro-wall'
  return { material, uniforms }
}

export type LookState = { look: THREE.Vector3; distance: number; wall: number }

export const LightRig = ({ state }: { state: LookState }) => {
  const tier = useTier()
  const settings = TIER_SETTINGS[tier]
  const keyRef = useRef<THREE.DirectionalLight>(null)
  const rimARef = useRef<THREE.DirectionalLight>(null)
  const rimBRef = useRef<THREE.DirectionalLight>(null)
  const wallRef = useRef<THREE.Mesh>(null)
  const wall = useMemo(wallMaterial, [])

  useEffect(() => () => wall.material.dispose(), [wall])

  useFrame(() => {
    const { look, distance } = state
    const key = keyRef.current
    if (key) {
      key.position.set(look.x - 4, look.y + 6, look.z + 8)
      key.target.position.copy(look)
      key.target.updateMatrixWorld()
      const half = Math.max(6, distance * 0.42)
      const cam = key.shadow.camera
      if (cam.right !== half) {
        cam.left = -half
        cam.right = half
        cam.top = half
        cam.bottom = -half
        cam.updateProjectionMatrix()
      }
    }
    rimARef.current?.position.set(look.x - 7, look.y + 3, look.z - 6)
    rimARef.current?.target.position.copy(look)
    rimARef.current?.target.updateMatrixWorld()
    rimBRef.current?.position.set(look.x + 7, look.y + 1.5, look.z - 6)
    rimBRef.current?.target.position.copy(look)
    rimBRef.current?.target.updateMatrixWorld()
    wall.uniforms.uFocus.value.set(look.x, look.y - 0.3)
    wall.uniforms.uRadius.value = Math.max(4, distance * 0.26)
    wall.uniforms.uStrength.value = state.wall
    if (wallRef.current) wallRef.current.visible = state.wall > 0.01
  })

  return (
    <>
      <ambientLight intensity={0.16} />
      <hemisphereLight args={[PALETTE.indigo, PALETTE.bg, 0.35]} />
      <directionalLight
        ref={keyRef}
        intensity={2.1}
        color="#eef2ff"
        castShadow
        shadow-mapSize={[settings.shadowMap, settings.shadowMap]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-radius={tier === 'high' ? 14 : 6}
        shadow-blurSamples={tier === 'high' ? 16 : 8}
        shadow-camera-near={0.5}
        shadow-camera-far={30}
      />
      <directionalLight ref={rimARef} intensity={2.4} color={PALETTE.cyan} />
      <directionalLight ref={rimBRef} intensity={2.0} color={PALETTE.violet} />
      <mesh ref={wallRef} position={[22, 1, WALL_Z]} receiveShadow renderOrder={-1} material={wall.material}>
        <planeGeometry args={[90, 26]} />
      </mesh>
      <Environment resolution={settings.envResolution} frames={1}>
        <Lightformer intensity={2.4} position={[0, 5, 1]} rotation-x={Math.PI / 2} scale={[10, 3, 1]} color="#e0e7ff" />
        <Lightformer intensity={2.8} position={[0, 2, -6]} scale={[12, 2.6, 1]} color="#c7f6ff" />
        <Lightformer intensity={4} position={[0, 4.5, -4]} scale={[10, 0.3, 1]} color="#ffffff" />
        <Lightformer intensity={1.8} position={[-5, 1, 2]} rotation-y={Math.PI / 2} scale={[4, 5, 1]} color={PALETTE.cyan} />
        <Lightformer intensity={1.5} position={[5, 1, 2]} rotation-y={-Math.PI / 2} scale={[4, 5, 1]} color={PALETTE.violet} />
        <Lightformer intensity={0.8} position={[0, -4, 3]} rotation-x={-Math.PI / 2} scale={[10, 4, 1]} color={PALETTE.indigo} />
      </Environment>
    </>
  )
}

const castsShadow = (material: THREE.Material | THREE.Material[]) => {
  const m = Array.isArray(material) ? material[0] : material
  return (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshLambertMaterial) && !m.transparent && m.depthWrite
}

export const ShadowCasters = ({ deps }: { deps: unknown }) => {
  const scene = useThree((s) => s.scene)
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    scene.traverse((object) => {
      const mesh = object as THREE.Mesh
      if (!mesh.isMesh || object.userData.noShadow) return
      if (castsShadow(mesh.material)) mesh.castShadow = true
    })
    invalidate()
  }, [scene, deps, invalidate])
  return null
}

export const SHADOW_TYPE = THREE.VSMShadowMap

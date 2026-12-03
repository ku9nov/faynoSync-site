import React, { Suspense, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef } from 'react'
import { useLoader } from '@react-three/fiber'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { Glow, PALETTE, getMaterials } from './look'

const FONT = '"Inter", "Segoe UI", system-ui, sans-serif'
const MONO = '"JetBrains Mono", ui-monospace, Menlo, monospace'

export const makeTexture = (width: number, height: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) => {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (ctx) draw(ctx, width, height)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

const roundRect = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

export type ScreenState = 'off' | 'idle' | 'old' | 'new'

export const drawScreen = (state: ScreenState, accent: string, caption: string) => (ctx: CanvasRenderingContext2D, w: number, h: number) => {
  const bg = ctx.createLinearGradient(0, 0, 0, h)
  bg.addColorStop(0, state === 'off' ? '#05070f' : '#101634')
  bg.addColorStop(1, state === 'off' ? '#03050b' : '#080c22')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)
  if (state === 'off') return

  ctx.fillStyle = '#151d44'
  ctx.fillRect(0, 0, w, 34)
  ;['#f87171', '#fbbf24', '#34d399'].forEach((c, i) => {
    ctx.fillStyle = c
    ctx.beginPath()
    ctx.arc(20 + i * 18, 17, 5.5, 0, Math.PI * 2)
    ctx.fill()
  })
  ctx.fillStyle = '#9aa3c9'
  ctx.font = `500 16px ${FONT}`
  ctx.textAlign = 'center'
  ctx.fillText('ExampleApp', w / 2, 23)

  ctx.fillStyle = accent
  ctx.fillRect(0, 34, w, 3)

  const version = state === 'new' ? '1.4.2' : '1.4.1'
  ctx.fillStyle = state === 'new' ? '#e7eaff' : '#6b7499'
  ctx.font = `700 ${Math.round(h * 0.26)}px ${FONT}`
  ctx.fillText(version, w / 2, h * 0.6)

  ctx.font = `500 ${Math.round(h * 0.075)}px ${FONT}`
  ctx.fillStyle = state === 'new' ? '#22d3ee' : '#6b7499'
  ctx.fillText(state === 'new' ? caption : state === 'old' ? 'current version' : caption, w / 2, h * 0.78)

  if (state === 'new') {
    const r = h * 0.06
    ctx.fillStyle = 'rgba(34, 211, 238, 0.16)'
    ctx.beginPath()
    ctx.arc(w - 40, h - 36, r + 6, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#22d3ee'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(w - 40 - r * 0.5, h - 36)
    ctx.lineTo(w - 40 - r * 0.1, h - 36 + r * 0.4)
    ctx.lineTo(w - 40 + r * 0.55, h - 36 - r * 0.4)
    ctx.stroke()
  }
}

export const drawShippingLabel = (ext: string, plat: string, accent: string) => (ctx: CanvasRenderingContext2D, w: number, h: number) => {
  ctx.fillStyle = '#eef0fb'
  roundRect(ctx, 2, 2, w - 4, h - 4, 14)
  ctx.fill()
  ctx.fillStyle = accent
  ctx.fillRect(2, 2, 18, h - 4)
  ctx.fillStyle = '#0f1430'
  ctx.textAlign = 'left'
  ctx.font = `800 ${Math.round(h * 0.42)}px ${FONT}`
  ctx.fillText(ext, 38, h * 0.52)
  ctx.font = `500 ${Math.round(h * 0.16)}px ${MONO}`
  ctx.fillStyle = '#3a4370'
  ctx.fillText(plat, 40, h * 0.8)
  for (let i = 0; i < 18; i++) {
    const bw = i % 3 === 0 ? 4 : 2
    ctx.fillStyle = '#0f1430'
    ctx.fillRect(w - 110 + i * 5.5, h * 0.22, bw, h * 0.5)
  }
}

export const drawAssetsTile = (accent: string) => (ctx: CanvasRenderingContext2D, w: number, h: number) => {
  ctx.fillStyle = '#0d1233'
  ctx.fillRect(0, 0, w, h)
  const cols = 5
  const rows = 3
  const cell = Math.min(w / (cols + 1), h / (rows + 1))
  const gapX = (w - cols * cell) / (cols + 1)
  const gapY = (h - rows * cell) / (rows + 1)
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = gapX + c * (cell + gapX)
      const y = gapY + r * (cell + gapY)
      const k = (r * cols + c) % 4
      ctx.globalAlpha = k === 0 ? 1 : 0.55
      ctx.fillStyle = k === 0 ? accent : '#2b3470'
      roundRect(ctx, x, y, cell, cell, cell * 0.24)
      ctx.fill()
      ctx.globalAlpha = 0.9
      ctx.fillStyle = k === 0 ? '#0d1233' : accent
      if (k % 2) {
        ctx.beginPath()
        ctx.arc(x + cell / 2, y + cell / 2, cell * 0.2, 0, Math.PI * 2)
        ctx.fill()
      } else {
        ctx.fillRect(x + cell * 0.3, y + cell * 0.3, cell * 0.4, cell * 0.4)
      }
    }
  }
  ctx.globalAlpha = 1
}

export const drawDrawerLabel = (text: string, accent: string) => (ctx: CanvasRenderingContext2D, w: number, h: number) => {
  const bg = ctx.createLinearGradient(0, 0, 0, h)
  bg.addColorStop(0, '#060920')
  bg.addColorStop(1, '#0f1538')
  ctx.fillStyle = bg
  roundRect(ctx, 2, 2, w - 4, h - 4, h * 0.22)
  ctx.fill()
  ctx.strokeStyle = 'rgba(165, 180, 252, 0.28)'
  ctx.lineWidth = 3
  ctx.stroke()
  ctx.fillStyle = accent
  ctx.beginPath()
  ctx.arc(h * 0.5, h * 0.5, h * 0.12, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#d7defd'
  ctx.font = `600 ${Math.round(h * 0.4)}px ${MONO}`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, h * 0.9, h * 0.53)
}

const DEVICES_URL = '/models/devices.glb'
const withMeshopt = (loader: GLTFLoader) => {
  loader.setMeshoptDecoder(MeshoptDecoder)
}
export const preloadDevices = () => useLoader.preload(GLTFLoader, DEVICES_URL, withMeshopt)

type Part = { geometry: THREE.BufferGeometry; material: string }
type Node = { parts: Part[]; position: THREE.Vector3 }

let bezelMaterial: THREE.MeshBasicMaterial | null = null
let ledMaterial: THREE.MeshBasicMaterial | null = null
const kitMaterial = (name: string): THREE.Material => {
  const M = getMaterials()
  if (name === 'Shell') return M.shell
  if (name === 'Trim') return M.trim
  if (name === 'Keys') return M.keys
  if (name === 'Trackpad') return M.shellDeep
  if (name === 'Led') return (ledMaterial ??= new THREE.MeshBasicMaterial({ color: PALETTE.cyan, toneMapped: false }))
  return (bezelMaterial ??= new THREE.MeshBasicMaterial({ color: '#05070f', toneMapped: false }))
}

const prepared = new WeakMap<THREE.Object3D, Record<string, Node>>()
const useDeviceNodes = () => {
  const gltf = useLoader(GLTFLoader, DEVICES_URL, withMeshopt)
  let nodes = prepared.get(gltf.scene)
  if (!nodes) {
    nodes = {}
    for (const name of ['LaptopBody', 'LaptopLid', 'MonitorBody', 'TowerBody']) {
      const object = gltf.scene.getObjectByName(name)
      if (!object) continue
      const parts: Part[] = []
      object.traverse((child) => {
        const mesh = child as THREE.Mesh
        if (!mesh.isMesh) return
        const material = (mesh.material as THREE.Material).name
        if (material === 'Screen') {
          const uv = mesh.geometry.getAttribute('uv')
          for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - uv.getY(k))
          uv.needsUpdate = true
        }
        parts.push({ geometry: mesh.geometry, material })
      })
      nodes[name] = { parts, position: object.position.clone() }
    }
    prepared.set(gltf.scene, nodes)
  }
  return nodes
}

const Parts = ({ node, map, screenRef }: { node?: Node; map?: THREE.Texture; screenRef?: React.Ref<THREE.MeshBasicMaterial> }) => (
  <>
    {node?.parts.map((part, i) =>
      part.material === 'Screen' ? (
        <mesh key={i} geometry={part.geometry}>
          <meshBasicMaterial ref={screenRef} map={map} toneMapped={false} />
        </mesh>
      ) : (
        <mesh key={i} geometry={part.geometry} material={kitMaterial(part.material)} />
      )
    )}
  </>
)

type DeviceProps = { map: THREE.Texture; screenRef?: React.Ref<THREE.MeshBasicMaterial> }

const LaptopModel = ({ map, screenRef, lidRef }: DeviceProps & { lidRef?: React.Ref<THREE.Group> }) => {
  const nodes = useDeviceNodes()
  return (
    <group>
      <Parts node={nodes.LaptopBody} />
      <group ref={lidRef} position={nodes.LaptopLid?.position} rotation-x={-0.22}>
        <Parts node={nodes.LaptopLid} map={map} screenRef={screenRef} />
      </group>
    </group>
  )
}

const MonitorModel = ({ map, screenRef, tower }: DeviceProps & { tower: boolean }) => {
  const nodes = useDeviceNodes()
  return (
    <group>
      <Parts node={nodes.MonitorBody} map={map} screenRef={screenRef} />
      {tower && (
        <group position={[0.98, -0.32, -0.05]}>
          <Parts node={nodes.TowerBody} />
          <Glow color={PALETTE.cyan} size={0.24} opacity={0.6} position={[0, -0.2, 0.33]} />
        </group>
      )}
    </group>
  )
}

export const Laptop = (props: DeviceProps & { lidRef?: React.Ref<THREE.Group> }) => (
  <Suspense fallback={null}>
    <LaptopModel {...props} />
  </Suspense>
)

export const Monitor = ({ tower = false, ...props }: DeviceProps & { tower?: boolean }) => (
  <Suspense fallback={null}>
    <MonitorModel {...props} tower={tower} />
  </Suspense>
)

export const ServerBody = ({ width, height, depth }: { width: number; height: number; depth: number }) => {
  const M = getMaterials()
  const front = depth / 2
  const recessW = width - 0.22
  const recessH = height - 0.22
  const finsRef = useRef<THREE.InstancedMesh>(null)
  const fins = 7
  useLayoutEffect(() => {
    const mesh = finsRef.current
    if (!mesh) return
    const dummy = new THREE.Object3D()
    let k = 0
    for (const side of [-1, 1]) {
      for (let i = 0; i < fins; i++) {
        dummy.position.set(side * (width / 2 + 0.018), 0, -depth / 2 + 0.16 + i * ((depth - 0.36) / (fins - 1)))
        dummy.updateMatrix()
        mesh.setMatrixAt(k++, dummy.matrix)
      }
    }
    mesh.instanceMatrix.needsUpdate = true
  }, [width, depth])
  const screws = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sy]) => [sx * (recessW / 2 + 0.045), sy * (recessH / 2 + 0.045)] as const)
  return (
    <group>
      <RoundedBox args={[width, height, depth]} radius={0.09} smoothness={4} material={M.shell} />
      <mesh position={[0, 0, front + 0.002]}>
        <planeGeometry args={[recessW, recessH]} />
        <meshStandardMaterial color="#05071a" roughness={0.9} metalness={0.1} />
      </mesh>
      {[
        [0, recessH / 2 + 0.012, recessW + 0.05, 0.024],
        [0, -recessH / 2 - 0.012, recessW + 0.05, 0.024],
        [-recessW / 2 - 0.012, 0, 0.024, recessH],
        [recessW / 2 + 0.012, 0, 0.024, recessH],
      ].map(([x, y, w, h], i) => (
        <RoundedBox key={i} args={[w, h, 0.03]} radius={0.01} smoothness={2} position={[x, y, front + 0.01]} material={M.trim} />
      ))}
      {screws.map(([x, y], i) => (
        <mesh key={i} position={[x, y, front + 0.004]} material={M.screw}>
          <circleGeometry args={[0.018, 16]} />
        </mesh>
      ))}
      <instancedMesh ref={finsRef} args={[undefined, M.trim, fins * 2]}>
        <boxGeometry args={[0.036, height * 0.72, 0.035]} />
      </instancedMesh>
      <RoundedBox args={[width - 0.16, 0.07, depth - 0.12]} radius={0.025} smoothness={3} position={[0, -height / 2 - 0.075, 0]} material={M.trim} />
      <mesh position={[0, -height / 2 - 0.035, front - 0.1]}>
        <boxGeometry args={[width - 0.3, 0.012, 0.01]} />
        <meshBasicMaterial color={PALETTE.cyan} toneMapped={false} />
      </mesh>
      <Glow color={PALETTE.cyan} size={[width * 1.25, 0.32]} opacity={0.4} position={[0, -height / 2 - 0.04, front - 0.05]} />
      <mesh position={[0, height / 2 - 0.035, front - 0.01]}>
        <boxGeometry args={[width - 0.3, 0.016, 0.02]} />
        <meshBasicMaterial color={PALETTE.cyan} toneMapped={false} transparent opacity={0.75} />
      </mesh>
      <Glow color={PALETTE.cyan} size={[width * 1.1, 0.26]} opacity={0.3} position={[0, height / 2 - 0.035, front + 0.02]} />
    </group>
  )
}

export const Drawer = ({ label, accent = PALETTE.cyan, width = 2.3, ledRef, glowRef, groupRef, y, z }: {
  label: string
  accent?: string
  width?: number
  ledRef?: React.Ref<THREE.MeshStandardMaterial>
  glowRef?: React.Ref<THREE.SpriteMaterial>
  groupRef?: React.Ref<THREE.Group>
  y: number
  z: number
}) => {
  const M = getMaterials()
  const h = 0.34
  const map = useMemo(() => makeTexture(1024, 128, drawDrawerLabel(label, accent)), [label, accent])
  const led = useMemo(() => new THREE.MeshStandardMaterial({ color: '#0b1230', emissive: PALETTE.cyan, emissiveIntensity: 0.05, toneMapped: false }), [])
  useImperativeHandle(ledRef, () => led, [led])
  useEffect(() => () => led.dispose(), [led])
  return (
    <group ref={groupRef} position={[0, y, z]}>
      <mesh position={[0, 0, -0.27]} material={M.shellDeep}>
        <boxGeometry args={[width - 0.1, h - 0.06, 0.5]} />
      </mesh>
      <mesh position={[0, 0, -0.012]} material={led} userData={{ noShadow: true }}>
        <planeGeometry args={[width + 0.022, h + 0.022]} />
      </mesh>
      <RoundedBox args={[width, h, 0.06]} radius={0.022} smoothness={3} material={M.shellDeep} />
      <mesh position={[-width * 0.14, 0, 0.032]}>
        <planeGeometry args={[width * 0.62, h * 0.62]} />
        <meshBasicMaterial map={map} toneMapped={false} />
      </mesh>
      <group position={[width * 0.3, 0, 0.03]}>
        {[-0.17, 0.17].map((x) => (
          <mesh key={x} position={[x, 0, 0.025]} rotation-x={Math.PI / 2} material={M.trim}>
            <cylinderGeometry args={[0.014, 0.014, 0.05, 10]} />
          </mesh>
        ))}
        <RoundedBox args={[0.42, 0.036, 0.036]} radius={0.016} smoothness={3} position={[0, 0, 0.05]} material={M.trim} />
      </group>
      <mesh position={[width / 2 - 0.12, 0, 0.034]} material={led}>
        <circleGeometry args={[0.024, 20]} />
      </mesh>
      {glowRef && <Glow color={PALETTE.cyan} size={0.42} opacity={0} position={[width / 2 - 0.12, 0, 0.07]} matRef={glowRef} />}
    </group>
  )
}

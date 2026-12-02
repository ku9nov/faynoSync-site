import React, { useLayoutEffect, useMemo, useRef } from 'react'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'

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

export const drawDrawerLabel = (text: string) => (ctx: CanvasRenderingContext2D, w: number, h: number) => {
  ctx.fillStyle = '#0d1330'
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#1c2552'
  roundRect(ctx, w * 0.06, h * 0.22, w * 0.42, h * 0.56, 8)
  ctx.fill()
  ctx.fillStyle = '#c7d2fe'
  ctx.font = `600 ${Math.round(h * 0.3)}px ${MONO}`
  ctx.textAlign = 'left'
  ctx.fillText(text, w * 0.09, h * 0.6)
}

const Keyboard = ({ width, depth }: { width: number; depth: number }) => {
  const ref = useRef<THREE.InstancedMesh>(null)
  const cols = 13
  const rows = 5
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const dummy = new THREE.Object3D()
    const kw = width / cols
    const kd = depth / rows
    let i = 0
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const wide = r === rows - 1 && c >= 4 && c <= 8
        if (r === rows - 1 && c > 4 && c <= 8) continue
        dummy.position.set(-width / 2 + kw * (wide ? 6.5 : c + 0.5), 0, -depth / 2 + kd * (r + 0.5))
        dummy.scale.set(wide ? 5 : 1, 1, 1)
        dummy.updateMatrix()
        mesh.setMatrixAt(i++, dummy.matrix)
      }
    }
    mesh.count = i
    mesh.instanceMatrix.needsUpdate = true
  }, [width, depth])
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, cols * rows]}>
      <boxGeometry args={[(width / cols) * 0.82, 0.012, (depth / rows) * 0.8]} />
      <meshStandardMaterial color="#141a3a" roughness={0.6} metalness={0.2} />
    </instancedMesh>
  )
}

const aluminium = { color: '#3a4580', metalness: 0.65, roughness: 0.32, clearcoat: 0.4, clearcoatRoughness: 0.3 }

export const Laptop = ({ map, screenRef, lidRef }: { map: THREE.Texture; screenRef?: React.Ref<THREE.MeshBasicMaterial>; lidRef?: React.Ref<THREE.Group> }) => (
  <group>
    <RoundedBox args={[1.5, 0.05, 1.0]} radius={0.022} smoothness={4} position={[0, -0.02, 0.28]}>
      <meshPhysicalMaterial {...aluminium} />
    </RoundedBox>
    <group position={[0, 0.006, 0.2]}>
      <Keyboard width={1.24} depth={0.42} />
    </group>
    <mesh position={[0, 0.006, 0.62]} rotation-x={-Math.PI / 2}>
      <planeGeometry args={[0.46, 0.24]} />
      <meshStandardMaterial color="#323c74" roughness={0.45} metalness={0.4} />
    </mesh>
    <mesh position={[0, 0.0, -0.215]} rotation-z={Math.PI / 2}>
      <cylinderGeometry args={[0.022, 0.022, 1.3, 16]} />
      <meshStandardMaterial color="#232a5a" metalness={0.6} roughness={0.35} />
    </mesh>
    <group ref={lidRef} position={[0, 0.0, -0.22]} rotation-x={-0.22}>
      <RoundedBox args={[1.5, 0.98, 0.035]} radius={0.02} smoothness={4} position={[0, 0.49, 0]}>
        <meshPhysicalMaterial {...aluminium} />
      </RoundedBox>
      <mesh position={[0, 0.5, 0.019]}>
        <planeGeometry args={[1.38, 0.86]} />
        <meshBasicMaterial color="#05070f" toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.5, 0.02]}>
        <planeGeometry args={[1.32, 0.8]} />
        <meshBasicMaterial ref={screenRef} map={map} toneMapped={false} />
      </mesh>
    </group>
  </group>
)

export const Monitor = ({ map, screenRef, tower = false }: { map: THREE.Texture; screenRef?: React.Ref<THREE.MeshBasicMaterial>; tower?: boolean }) => (
  <group>
    <RoundedBox args={[1.42, 0.86, 0.05]} radius={0.022} smoothness={4} position={[0, 0.08, 0]}>
      <meshPhysicalMaterial color="#1c2350" metalness={0.5} roughness={0.35} clearcoat={0.5} />
    </RoundedBox>
    <mesh position={[0, 0.1, 0.026]}>
      <planeGeometry args={[1.32, 0.74]} />
      <meshBasicMaterial ref={screenRef} map={map} toneMapped={false} />
    </mesh>
    <RoundedBox args={[0.1, 0.32, 0.06]} radius={0.02} smoothness={3} position={[0, -0.47, -0.05]}>
      <meshPhysicalMaterial {...aluminium} />
    </RoundedBox>
    <RoundedBox args={[0.62, 0.035, 0.32]} radius={0.015} smoothness={3} position={[0, -0.63, 0]}>
      <meshPhysicalMaterial {...aluminium} />
    </RoundedBox>
    {tower && (
      <group position={[0.98, -0.32, -0.05]}>
        <RoundedBox args={[0.32, 0.66, 0.6]} radius={0.03} smoothness={3}>
          <meshPhysicalMaterial color="#1c2350" metalness={0.5} roughness={0.35} clearcoat={0.5} />
        </RoundedBox>
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh key={i} position={[0, 0.18 - i * 0.06, 0.302]}>
            <boxGeometry args={[0.2, 0.012, 0.004]} />
            <meshBasicMaterial color="#0a0e22" />
          </mesh>
        ))}
        <mesh position={[0, -0.22, 0.303]}>
          <circleGeometry args={[0.025, 16]} />
          <meshBasicMaterial color="#22d3ee" toneMapped={false} />
        </mesh>
      </group>
    )}
  </group>
)

export const ServerBody = ({ width, height, depth }: { width: number; height: number; depth: number }) => {
  const screws = useMemo(() => [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sy]) => [sx * (width / 2 - 0.09), sy * (height / 2 - 0.09)] as const), [width, height])
  return (
    <group>
      <RoundedBox args={[width, height, depth]} radius={0.07} smoothness={4}>
        <meshPhysicalMaterial color="#1a2250" metalness={0.55} roughness={0.32} clearcoat={0.6} clearcoatRoughness={0.25} />
      </RoundedBox>
      <RoundedBox args={[0.08, height * 0.92, 0.06]} radius={0.02} smoothness={3} position={[-width / 2 - 0.02, 0, depth / 2 - 0.04]}>
        <meshPhysicalMaterial {...aluminium} />
      </RoundedBox>
      <RoundedBox args={[0.08, height * 0.92, 0.06]} radius={0.02} smoothness={3} position={[width / 2 + 0.02, 0, depth / 2 - 0.04]}>
        <meshPhysicalMaterial {...aluminium} />
      </RoundedBox>
      {screws.map(([x, y], i) => (
        <mesh key={i} position={[x, y, depth / 2 + 0.002]}>
          <circleGeometry args={[0.022, 16]} />
          <meshStandardMaterial color="#5c67a8" metalness={0.8} roughness={0.3} />
        </mesh>
      ))}
      {Array.from({ length: 14 }, (_, i) => (
        <mesh key={i} position={[-width / 2 + 0.35 + i * ((width - 0.7) / 13), height / 2 - 0.12, depth / 2 + 0.003]}>
          <planeGeometry args={[0.035, 0.1]} />
          <meshBasicMaterial color="#070a1a" />
        </mesh>
      ))}
      <mesh position={[0, height / 2 - 0.035, depth / 2 - 0.01]}>
        <boxGeometry args={[width - 0.3, 0.018, 0.02]} />
        <meshBasicMaterial color="#22d3ee" toneMapped={false} transparent opacity={0.75} />
      </mesh>
    </group>
  )
}

export const Drawer = ({ label, width = 2.3, ledRef, groupRef, y, z }: {
  label: string
  width?: number
  ledRef?: React.Ref<THREE.MeshStandardMaterial>
  groupRef?: React.Ref<THREE.Group>
  y: number
  z: number
}) => {
  const map = useMemo(() => makeTexture(512, 80, drawDrawerLabel(label)), [label])
  return (
    <group ref={groupRef} position={[0, y, z]}>
      <RoundedBox args={[width, 0.36, 0.07]} radius={0.02} smoothness={3}>
        <meshPhysicalMaterial color="#141b3f" metalness={0.5} roughness={0.38} clearcoat={0.4} />
      </RoundedBox>
      <mesh position={[0, 0, 0.037]}>
        <planeGeometry args={[width - 0.1, 0.28]} />
        <meshBasicMaterial map={map} toneMapped={false} />
      </mesh>
      <RoundedBox args={[0.42, 0.05, 0.05]} radius={0.02} smoothness={3} position={[width * 0.22, 0, 0.07]}>
        <meshPhysicalMaterial {...aluminium} />
      </RoundedBox>
      <mesh position={[width / 2 - 0.16, 0, 0.04]}>
        <sphereGeometry args={[0.03, 16, 16]} />
        <meshStandardMaterial ref={ledRef} color="#0b1230" emissive="#22d3ee" emissiveIntensity={0.05} toneMapped={false} />
      </mesh>
    </group>
  )
}

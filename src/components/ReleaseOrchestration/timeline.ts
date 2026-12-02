export const STAGES = [
  { id: 'build', label: 'Build', title: 'Build per platform' },
  { id: 'upload', label: 'Upload', title: 'Upload with faynosync-cli' },
  { id: 'test', label: 'Test', title: 'QA and TUF signing' },
  { id: 'publish', label: 'Publish', title: 'Publish and roll out' },
  { id: 'clients', label: 'Clients', title: 'Deliver to every device' },
] as const

export const FRAMES = [
  { code: 'B1', stage: 0, w: 0.6, text: 'A commit lands. Your existing CI pipelines start building, nothing to change.' },
  { code: 'B2', stage: 0, w: 1, text: 'Each pipeline compiles its own platform, then packs the binary and assets into an installer.' },
  { code: 'B3', stage: 0, w: 0.7, text: 'Three packages, one per platform. They stay separate.' },
  { code: 'U1', stage: 1, w: 1.2, text: 'Each pipeline runs faynosync-cli upload. Only the platform, arch and file differ.' },
  { code: 'U2', stage: 1, w: 1, text: 'Every upload adds its platform to version 1.4.2. Files land in your own S3 bucket.' },
  { code: 'T1', stage: 2, w: 1.1, text: 'QA downloads the exact build from the dashboard while it is still unpublished.' },
  { code: 'T2', stage: 2, w: 1, text: 'TUF signs the hash of every platform file, so clients can verify what they install.' },
  { code: 'P1', stage: 3, w: 0.8, text: 'One click on Publish makes version 1.4.2 live.' },
  { code: 'P2', stage: 3, w: 0.8, text: 'The release is out in the open. Every client can now see it.' },
  { code: 'P3', stage: 3, w: 0.9, text: 'A staged rollout lights up 20%, then 50% of devices. Devices already in stay in.' },
  { code: 'C1', stage: 4, w: 1, text: 'Each device downloads only the file built for its platform and arch.' },
  { code: 'C2', stage: 4, w: 1, text: 'New users get the latest build from one link: /apps/latest redirects to the newest published file.' },
  { code: 'C3', stage: 4, w: 1, text: 'From git push to every device.' },
] as const

export type FrameCode = (typeof FRAMES)[number]['code']

export const TOTAL = FRAMES.reduce((sum, frame) => sum + frame.w, 0)

export const START = FRAMES.reduce<Record<string, number>>((acc, frame, index) => {
  acc[frame.code] = index === 0 ? 0 : acc[FRAMES[index - 1].code] + FRAMES[index - 1].w
  return acc
}, {}) as Record<FrameCode, number>

export const WEIGHT = Object.fromEntries(FRAMES.map((frame) => [frame.code, frame.w])) as Record<FrameCode, number>

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

export const localT = (g: number, code: FrameCode) => clamp01((g - START[code]) / WEIGHT[code])

export const at = (code: FrameCode, t = 0) => START[code] + WEIGHT[code] * t

export const frameIndexAt = (g: number) => {
  for (let i = FRAMES.length - 1; i >= 0; i--) {
    if (g >= START[FRAMES[i].code]) return i
  }
  return 0
}

export const stageStart = (stage: number) => {
  const first = FRAMES.find((frame) => frame.stage === stage)
  return first ? START[first.code] / TOTAL : 0
}

export const HOLD = 2600

export const BUILD = { push: 700, trigger: 1000, run: 1600, pack: 2300, done: [3000, 3350, 3700] } as const
export const UPLOAD = { start: [800, 1250, 1700], done: [2100, 2550, 3000], row: [2750, 3200, 3650], complete: 4000 } as const
export const SIGN = { qa: [800, 1100, 1400], wire: 1900, request: 2500, signed: [3100, 3400, 3700], meta: 4100 } as const
export const PUBLISH = { press: 900, live: 1200, p20: 1800, p50: 3300 } as const
export const DELIVER = {
  p100: 800,
  wires: 1300,
  check: [1900, 2150, 2400],
  fetch: [2200, 2450, 2700],
  updated: [3300, 3550, 3800],
  latestWire: 3700,
  latest: 4300,
} as const

const marks = (group: Record<string, number | readonly number[]>) =>
  Array.from(new Set(Object.values(group).flat())).sort((a, b) => a - b)

export const MARKS = [BUILD, UPLOAD, SIGN, PUBLISH, DELIVER].map(marks)

export const DURATION = MARKS.map((list, i) => list[list.length - 1] + (i === MARKS.length - 1 ? HOLD + 800 : HOLD))

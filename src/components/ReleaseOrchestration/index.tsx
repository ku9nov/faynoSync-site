import React, { Suspense, lazy, useEffect, useRef, useState } from 'react'
import BrowserOnly from '@docusaurus/BrowserOnly'
import { motion, useMotionValueEvent, useScroll, useTransform, type MotionValue } from 'framer-motion'
import { FRAMES, STAGES, START, TOTAL, WEIGHT, at, clamp01, frameIndexAt, stageStart } from './timeline'

const VH_PER_WEIGHT = 60

const OVERVIEW = [
  { name: 'CI', role: 'builds each platform' },
  { name: 'CLI', role: 'uploads packages' },
  { name: 'Storage', role: 'your own bucket' },
  { name: 'QA · TUF', role: 'tests and signs' },
  { name: 'Publish', role: 'staged rollout' },
  { name: 'Devices', role: 'get their build' },
] as const

const C3_START = at('C3', 0) / TOTAL
const C3_SPAN = WEIGHT.C3 / TOTAL

const ReleaseCanvas = lazy(() => import('./Scene'))

const hasWebGL = () => {
  try {
    const canvas = document.createElement('canvas')
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'))
  } catch {
    return false
  }
}

type StageItemProps = {
  index: number
  activeFrame: number
  progress: MotionValue<number>
  onSelect: (index: number) => void
}

const StageItem = ({ index, activeFrame, progress, onSelect }: StageItemProps) => {
  const stage = STAGES[index]
  const from = stageStart(index)
  const to = index + 1 < STAGES.length ? stageStart(index + 1) : 1
  const fill = useTransform(progress, [from, to], [0, 1], { clamp: true })
  const frames = FRAMES.map((frame, i) => ({ ...frame, i })).filter((frame) => frame.stage === index)
  const active = FRAMES[activeFrame].stage === index

  return (
    <li className={`ro-step ${active ? 'is-active' : ''}`}>
      <button type="button" onClick={() => onSelect(index)} aria-current={active ? 'step' : undefined}>
        <span className="ro-step-index">{String(index + 1).padStart(2, '0')}</span>
        <span className="ro-step-label">{stage.label}</span>
        <span className="ro-step-title">{stage.title}</span>
      </button>
      <span className="ro-step-track"><motion.i style={{ scaleX: fill }} /></span>
      <ul className="ro-substeps">
        {frames.map((frame) => (
          <li key={frame.code} className={frame.i === activeFrame ? 'is-current' : frame.i < activeFrame ? 'is-done' : ''}>
            {frame.text}
          </li>
        ))}
      </ul>
    </li>
  )
}

export default function ReleaseOrchestration({ fallback }: { fallback: React.ReactNode }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [activeFrame, setActiveFrame] = useState(0)
  const [reach, setReach] = useState(0)
  const [overviewOpacity, setOverviewOpacity] = useState(0)
  const [mountScene, setMountScene] = useState(false)
  const [inView, setInView] = useState(false)
  const [useFallback, setUseFallback] = useState(false)

  const { scrollYProgress } = useScroll({ target: containerRef, offset: ['start start', 'end end'] })

  useMotionValueEvent(scrollYProgress, 'change', (value) => {
    setActiveFrame(frameIndexAt(Math.min(value, 0.9999) * TOTAL))
    const t = clamp01((value - C3_START) / C3_SPAN)
    const next = Math.round(clamp01((t - 0.05) / 0.45) * (OVERVIEW.length - 1) * 4) / ((OVERVIEW.length - 1) * 4)
    setReach((prev) => (prev === next ? prev : next))
    const opacity = Math.round(clamp01((t - 0.04) / 0.16) * 20) / 20
    setOverviewOpacity((prev) => (prev === opacity ? prev : opacity))
  })

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce || !hasWebGL()) {
      setUseFallback(true)
      return
    }

    const node = containerRef.current
    if (!node) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        setInView(entry.isIntersecting)
        if (entry.isIntersecting) setMountScene(true)
      },
      { rootMargin: '400px 0px' }
    )
    observer.observe(node)

    const root = document.documentElement
    root.classList.add('ro-snap')
    const updateSnap = () => {
      const rect = node.getBoundingClientRect()
      const inside = rect.top <= 1 && rect.bottom >= window.innerHeight - 1
      root.classList.toggle('ro-snap-hard', inside)
    }
    updateSnap()
    window.addEventListener('scroll', updateSnap, { passive: true })
    window.addEventListener('resize', updateSnap)
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', updateSnap)
      window.removeEventListener('resize', updateSnap)
      root.classList.remove('ro-snap', 'ro-snap-hard')
    }
  }, [])

  const scrollToStage = (index: number) => {
    const node = containerRef.current
    if (!node) return
    const top = node.getBoundingClientRect().top + window.scrollY
    const distance = node.offsetHeight - window.innerHeight
    window.scrollTo({ top: top + distance * (stageStart(index) + 0.004), behavior: 'smooth' })
  }

  if (useFallback) return <>{fallback}</>

  const stage = FRAMES[activeFrame].stage

  return (
    <div ref={containerRef} className="ro-scroll" style={{ height: `calc(${Math.round(TOTAL * VH_PER_WEIGHT)}vh + 100vh)` }}>
      <span className="ro-snap-point" style={{ top: 0 }} />
      {FRAMES.map((frame) => (
        <span key={frame.code} className="ro-snap-point" style={{ top: `${(START[frame.code] + WEIGHT[frame.code] * 0.6) * VH_PER_WEIGHT}vh` }} />
      ))}
      <span className="ro-snap-point" style={{ top: '100%' }} />
      <div className="ro-sticky">
        <div className="ro-card">
          <div className="ro-copy">
            <div className="premium-copy-badge">Live release orchestration</div>
            <h2>From CI build to every client endpoint.</h2>
            <p className="ro-lead">
              faynoSync takes the per-platform builds your CI already produces, stores them in your own bucket,
              lets QA test them and TUF sign them, then rolls them out to every device.
            </p>
            <ol className="ro-steps" aria-label="Release pipeline stages">
              {STAGES.map((item, index) => (
                <StageItem key={item.id} index={index} activeFrame={activeFrame} progress={scrollYProgress} onSelect={scrollToStage} />
              ))}
            </ol>
          </div>

          <div className="ro-stage" aria-hidden="true">
            {mountScene && (
              <BrowserOnly>
                {() => (
                  <Suspense fallback={null}>
                    <ReleaseCanvas progress={scrollYProgress} stage={stage} active={inView} />
                  </Suspense>
                )}
              </BrowserOnly>
            )}
            <div className="ro3-overview-wrap" style={{ opacity: overviewOpacity, visibility: overviewOpacity > 0 ? 'visible' : 'hidden' }}>
              <div className="ro3-overview" style={{ ['--reach' as string]: reach }}>
                <ol>
                  {OVERVIEW.map((station, i) => (
                    <li key={station.name} data-lit={reach >= i / (OVERVIEW.length - 1) - 0.001 ? 'true' : 'false'}>
                      <i />
                      <strong>{station.name}</strong>
                      <span>{station.role}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

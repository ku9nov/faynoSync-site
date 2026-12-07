import React, { useEffect, useId, useRef, useState } from 'react'
import Link from '@docusaurus/Link'
import SectionHeader from '../SectionHeader'
import Board from './Board'
import { DURATION } from './timing'
import styles from './flow.module.css'

const STAGES = [
  { label: 'Build', line: <>Your CI builds every platform the way it already does.</> },
  {
    label: 'Upload',
    line: (
      <>
        Each pipeline runs{' '}
        <Link to="/docs/cli">
          <code>faynosync upload</code>
        </Link>
        . Only platform, arch and file change.
      </>
    ),
  },
  {
    label: 'Sign and test',
    line: (
      <>
        QA tests the unpublished files, and <Link to="/docs/api/tuf/tuf-introduction">TUF signs them</Link> so TUF
        clients can verify them.
      </>
    ),
  },
  {
    label: 'Publish',
    line: (
      <>
        Publish 1.4.2 to <Link to="/docs/rollout">20% of devices, then 50%</Link>. Devices already in stay in.
      </>
    ),
  },
  {
    label: 'Deliver',
    line: (
      <>
        Every device gets only its own file. At 100%,{' '}
        <Link to="/docs/api/info/fetch-latest-build">
          <code>/apps/latest</code>
        </Link>{' '}
        links new users to it.
      </>
    ),
  },
]

const usePrefersReducedMotion = () => {
  const [reduce, setReduce] = useState(false)
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduce(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return reduce
}

export default function ReleaseFlow() {
  const reduce = usePrefersReducedMotion()
  const captionId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const stepRefs = useRef<(HTMLButtonElement | null)[]>([])
  const [stage, setStage] = useState(0)
  const [run, setRun] = useState(0)
  const [auto, setAuto] = useState(true)
  const [started, setStarted] = useState(false)
  const [inView, setInView] = useState(false)
  const [pageVisible, setPageVisible] = useState(true)
  const [holding, setHolding] = useState(false)

  useEffect(() => {
    const node = rootRef.current
    if (!node) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        setInView(entry.isIntersecting)
        if (entry.isIntersecting) setStarted(true)
      },
      { threshold: 0.35 }
    )
    observer.observe(node)
    const onVisibility = () => setPageVisible(!document.hidden)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  const playing = auto && !reduce && started && inView && pageVisible && !holding

  const select = (index: number) => {
    setAuto(false)
    setStage(index)
    setRun((n) => n + 1)
  }

  const next = () => {
    setStage((s) => (s + 1) % STAGES.length)
    setRun((n) => n + 1)
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const delta = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -1 : 0
    if (!delta) return
    event.preventDefault()
    const target = (stage + delta + STAGES.length) % STAGES.length
    select(target)
    stepRefs.current[target]?.focus()
  }

  return (
    <div ref={rootRef} className={styles.section}>
      <SectionHeader title="From CI build to every device." />
      <ol className={styles.steps} aria-label="Release pipeline">
        {STAGES.map((item, i) => (
          <li key={item.label}>
            <button
              ref={(el) => {
                stepRefs.current[i] = el
              }}
              type="button"
              className={styles.step}
              aria-current={i === stage ? 'step' : undefined}
              aria-describedby={`${captionId}-${i}`}
              onClick={() => select(i)}
              onKeyDown={onKeyDown}
            >
              <span className={styles.stepNum}>{i + 1}</span>
              <span className={styles.stepLabel}>{item.label}</span>
              {i === stage && auto && !reduce && (
                <span
                  key={run}
                  className={styles.progress}
                  style={{ animationDuration: `${DURATION[i]}ms`, animationPlayState: playing ? 'running' : 'paused' }}
                  onAnimationEnd={next}
                />
              )}
            </button>
          </li>
        ))}
      </ol>
      <div className={styles.visual}>
        <Board stage={stage} run={run} active={started} reduce={reduce} />
        <div
          className={styles.captions}
          onPointerOver={(event) => setHolding(!!(event.target as Element).closest('a'))}
          onPointerLeave={() => setHolding(false)}
          onFocus={() => setHolding(true)}
          onBlur={() => setHolding(false)}
        >
          {STAGES.map((item, i) => (
            <p key={item.label} id={`${captionId}-${i}`} className={styles.caption} data-on={i === stage}>
              <span className={styles.captionLabel}>{item.label}. </span>
              {item.line}
            </p>
          ))}
        </div>
      </div>
    </div>
  )
}

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { SiGithubactions, SiGitlab, SiJenkins } from 'react-icons/si'
import { FaApple, FaLinux, FaWindows } from 'react-icons/fa'
import { Check, Download, GitBranch, Globe, Percent, ShieldCheck } from 'lucide-react'
import { BUILD, DELIVER, MARKS, PUBLISH, SIGN, UPLOAD } from './timing'
import styles from './flow.module.css'

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

const TARGETS = [
  { platform: 'darwin', arch: 'arm64', pkg: 'dmg', ci: 'GitHub Actions', CiIcon: SiGithubactions, job: 'build-macos', device: 'MacBook', DeviceIcon: FaApple },
  { platform: 'windows', arch: 'amd64', pkg: 'exe', ci: 'Jenkins', CiIcon: SiJenkins, job: 'build-windows', device: 'Windows PC', DeviceIcon: FaWindows },
  { platform: 'linux', arch: 'amd64', pkg: 'deb', ci: 'GitLab CI', CiIcon: SiGitlab, job: 'build-linux', device: 'Linux desktop', DeviceIcon: FaLinux },
] as const

const COL_W = [300, 352, 404, 352, 380]
const GAP = 96
const VIEW_W = 900
const COL_LEFT = COL_W.map((_, i) => COL_W.slice(0, i).reduce((sum, w) => sum + w, 0) + i * GAP)
const WINDOWS = [[0, 1], [1, 2], [2, 3], [2, 3], [3, 4]] as const
const PAN = WINDOWS.map(([a, b]) => VIEW_W / 2 - (COL_LEFT[a] + COL_LEFT[b] + COL_W[b]) / 2)

const BUCKETS = (() => {
  const values = Array.from({ length: 50 }, (_, i) => i * 2)
  let seed = 11
  for (let i = values.length - 1; i > 0; i--) {
    seed = (seed * 9301 + 49297) % 233280
    const j = Math.floor((seed / 233280) * (i + 1))
    ;[values[i], values[j]] = [values[j], values[i]]
  }
  return values
})()

type WireDef = { id: string; from: string; to: string }
const WIRES: WireDef[] = [
  ...TARGETS.map((_, i) => ({ id: `c${i}`, from: 'commit', to: `ci${i}` })),
  ...TARGETS.map((_, i) => ({ id: `u${i}`, from: `ci${i}`, to: `row${i}` })),
  { id: 'tuf', from: 'version', to: 'tuf' },
  { id: 'roll', from: 'version', to: 'rollout' },
  ...TARGETS.map((_, i) => ({ id: `d${i}`, from: 'rollout', to: `dev${i}` })),
  { id: 'latest', from: 'rollout', to: 'latest' },
]

const offsetIn = (el: HTMLElement, root: HTMLElement) => {
  let x = 0
  let y = 0
  let node: HTMLElement | null = el
  while (node && node !== root) {
    x += node.offsetLeft
    y += node.offsetTop
    node = node.offsetParent as HTMLElement | null
  }
  return { x, y }
}

const useStageClock = (stage: number, run: number, active: boolean, reduce: boolean) => {
  const [t, setT] = useState(-1)
  useEffect(() => {
    if (reduce) {
      setT(Infinity)
      return
    }
    if (!active) {
      setT(-1)
      return
    }
    setT(0)
    const ids = MARKS[stage].map((mark) => window.setTimeout(() => setT(mark), mark))
    return () => ids.forEach((id) => window.clearTimeout(id))
  }, [stage, run, active, reduce])
  return t
}

const span = (t: number, from: number, to: number) => ({ go: t >= from && t < to, on: t >= to })

type Props = { stage: number; run: number; active: boolean; reduce: boolean }

export default function Board({ stage, run, active, reduce }: Props) {
  const t = useStageClock(stage, run, active, reduce)
  const at = (s: number) => (stage > s ? Infinity : stage < s ? -Infinity : t)
  const [t0, t1, t2, t3, t4] = [0, 1, 2, 3, 4].map(at)

  const stageRef = useRef<HTMLDivElement>(null)
  const planeRef = useRef<HTMLDivElement>(null)
  const boardRef = useRef<HTMLDivElement>(null)
  const nodes = useRef<Record<string, HTMLElement | null>>({})
  const [paths, setPaths] = useState<Record<string, string>>({})
  const [narrow, setNarrow] = useState(false)

  const reg = (key: string) => (el: HTMLElement | null) => {
    nodes.current[key] = el
  }

  useIsoLayoutEffect(() => {
    const stageEl = stageRef.current
    const plane = planeRef.current
    const board = boardRef.current
    if (!stageEl || !plane || !board) return

    const layout = () => {
      const isNarrow = stageEl.clientWidth < 760
      setNarrow(isNarrow)
      if (isNarrow) return
      const fit = Math.min(1, (stageEl.clientWidth * 0.8) / VIEW_W, (stageEl.clientHeight - 110) / board.offsetHeight)
      plane.style.setProperty('--fit', String(Math.max(fit, 0.55)))
      const next: Record<string, string> = {}
      WIRES.forEach((wire) => {
        const from = nodes.current[wire.from]
        const to = nodes.current[wire.to]
        if (!from || !to) return
        const a = offsetIn(from, board)
        const b = offsetIn(to, board)
        const x1 = a.x + from.offsetWidth
        const y1 = a.y + from.offsetHeight / 2
        const x2 = b.x
        const y2 = b.y + to.offsetHeight / 2
        const mx = (x1 + x2) / 2
        next[wire.id] = `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`
      })
      setPaths(next)
    }

    layout()
    const observer = new ResizeObserver(layout)
    observer.observe(stageEl)
    observer.observe(board)
    document.fonts?.ready.then(layout)
    return () => observer.disconnect()
  }, [narrow])

  const onPointerMove = (event: React.PointerEvent) => {
    if (reduce || narrow || event.pointerType !== 'mouse' || !planeRef.current || !stageRef.current) return
    const rect = stageRef.current.getBoundingClientRect()
    planeRef.current.style.setProperty('--px', ((event.clientX - rect.left) / rect.width - 0.5).toFixed(3))
    planeRef.current.style.setProperty('--py', ((event.clientY - rect.top) / rect.height - 0.5).toFixed(3))
  }
  const onPointerLeave = () => {
    planeRef.current?.style.setProperty('--px', '0')
    planeRef.current?.style.setProperty('--py', '0')
  }

  const wireState: Record<string, { go: boolean; on: boolean }> = {
    tuf: span(t2, SIGN.wire, SIGN.request),
    roll: span(t3, PUBLISH.live, PUBLISH.p20),
    latest: span(t4, DELIVER.latestWire, DELIVER.latest),
  }
  TARGETS.forEach((_, i) => {
    wireState[`c${i}`] = span(t0, BUILD.trigger, BUILD.run)
    wireState[`u${i}`] = span(t1, UPLOAD.done[i], UPLOAD.row[i])
    wireState[`d${i}`] = span(t4, DELIVER.wires, DELIVER.check[i])
  })

  const uploaded = UPLOAD.row.filter((mark) => t1 >= mark).length
  const published = t3 >= PUBLISH.live
  const percent = t4 >= DELIVER.p100 ? 100 : t3 >= PUBLISH.p50 ? 50 : t3 >= PUBLISH.p20 ? 20 : 0
  const signing = t2 < SIGN.request ? 'idle' : t2 < SIGN.meta ? 'busy' : 'done'

  const versionNote = published
    ? 'Live on the stable channel.'
    : t2 >= SIGN.qa[0]
      ? 'QA downloads and tests the files before anyone else gets them.'
      : uploaded === 3
        ? '3 of 3 platforms uploaded.'
        : uploaded > 0
          ? `${uploaded} of 3 uploaded to your bucket.`
          : 'Waiting for the first upload.'

  return (
    <div
      ref={stageRef}
      className={styles.stage}
      data-narrow={narrow}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      aria-hidden="true"
    >
      <div ref={planeRef} className={styles.plane}>
        <div
          ref={boardRef}
          className={styles.board}
          data-stage={stage}
          style={narrow ? undefined : { transform: `translateX(${PAN[stage]}px)` }}
        >
          {!narrow && (
            <svg className={styles.wires}>
              {WIRES.map((wire) =>
                paths[wire.id] ? (
                  <g key={wire.id}>
                    <path className={styles.wire} d={paths[wire.id]} data-on={wireState[wire.id].on} />
                    <path className={styles.wireLit} d={paths[wire.id]} pathLength={100} data-go={wireState[wire.id].go} />
                  </g>
                ) : null
              )}
            </svg>
          )}

          <div className={styles.col} style={{ width: COL_W[0] }}>
            <div ref={reg('commit')} className={styles.card} data-stages="0" data-m="0" data-lit={t0 >= BUILD.push}>
              <div className={styles.head}>
                <GitBranch aria-hidden="true" />
                <span className={styles.title}>main</span>
                <span className={styles.status} data-state={t0 >= BUILD.push ? 'done' : 'idle'}>
                  <span className={styles.dot} />
                  {t0 >= BUILD.push ? 'Pushed' : 'Local'}
                </span>
              </div>
              <div className={styles.code}>
                <i>$</i> <b>git push</b> origin main{'\n'}
                {'  '}
                <i>9f2c41e</i> Release 1.4.2
              </div>
              <div className={styles.note} data-on={t0 >= BUILD.trigger}>
                Starts 3 pipelines
              </div>
            </div>
          </div>

          <div className={styles.col} style={{ width: COL_W[1] }}>
            {TARGETS.map((item, i) => {
              const upload = stage >= 1
              const state = upload
                ? t1 < UPLOAD.start[i]
                  ? 'idle'
                  : t1 < UPLOAD.done[i]
                    ? 'busy'
                    : 'done'
                : t0 < BUILD.run
                  ? 'idle'
                  : t0 < BUILD.done[i]
                    ? 'busy'
                    : 'done'
              const label = upload
                ? { idle: 'Queued', busy: 'Uploading', done: 'Uploaded' }[state]
                : { idle: 'Queued', busy: 'Building', done: 'Built' }[state]
              const barMs = upload ? UPLOAD.done[i] - UPLOAD.start[i] : BUILD.done[i] - BUILD.run
              const mark = (from: number, to: number) => (t0 >= to ? '✓' : t0 >= from ? '●' : '○')
              return (
                <div key={item.job} ref={reg(`ci${i}`)} className={`${styles.card} ${styles.ci}`} data-stages="0 1" data-m="0 1">
                  <div className={styles.head}>
                    <item.CiIcon aria-hidden="true" />
                    <span className={styles.title}>{item.ci}</span>
                    <span className={styles.sub}>{item.job}</span>
                    <span className={styles.status} data-state={state}>
                      <span className={styles.dot} />
                      {label}
                    </span>
                  </div>
                  {upload ? (
                    <div className={styles.code}>
                      <i>$</i> <b>faynosync upload</b> --app exampleapp \{'\n'}
                      {'    '}--version 1.4.2 --channel stable \{'\n'}
                      {'    '}--platform <b>{item.platform}</b> --arch <b>{item.arch}</b> \{'\n'}
                      {'    '}--file <b>dist/exampleapp-1.4.2.{item.pkg}</b>
                    </div>
                  ) : (
                    <div className={styles.code}>
                      <i>{mark(BUILD.run, BUILD.run)}</i> checkout{'\n'}
                      <i>{mark(BUILD.run, BUILD.pack)}</i> build {item.platform}/{item.arch}
                      {'\n'}
                      <i>{mark(BUILD.pack, BUILD.done[i])}</i> package{'\n'}
                      {t0 >= BUILD.done[i] ? (
                        <b>
                          {'  '}dist/exampleapp-1.4.2.{item.pkg}
                        </b>
                      ) : (
                        ' '
                      )}
                    </div>
                  )}
                  <div className={styles.bar}>
                    <span
                      data-state={state}
                      style={{ transitionDuration: state === 'busy' ? `${barMs}ms` : '0ms', width: state === 'idle' ? '0%' : '100%' }}
                    />
                  </div>
                </div>
              )
            })}
          </div>

          <div className={styles.col} style={{ width: COL_W[2] }}>
            <div ref={reg('version')} className={`${styles.card} ${styles.version}`} data-stages="1 2 3" data-m="1 2 3">
              <div className={styles.versionHead}>
                <span className={styles.appIcon}>e</span>
                <span className={styles.appName}>exampleapp</span>
                <span className={styles.badge} data-on={published}>
                  {published ? 'Published' : 'Not published'}
                </span>
                <span className={styles.versionNum}>1.4.2</span>
              </div>
              <div className={styles.versionMeta}>Stable channel</div>
              <div className={styles.rows}>
                {TARGETS.map((item, i) => {
                  const on = t1 >= UPLOAD.row[i]
                  return (
                    <div key={item.platform} ref={reg(`row${i}`)} className={styles.row} data-on={on}>
                      <span className={styles.pf}>
                        <b>{item.platform}</b>
                        <span>{item.arch}</span>
                      </span>
                      <span className={styles.rowEnd}>
                        {t2 >= SIGN.qa[i] && (
                          <span className={styles.qa}>
                            <Download aria-hidden="true" />
                            QA
                          </span>
                        )}
                        <span className={styles.pkg}>{on ? `.${item.pkg}` : 'Waiting'}</span>
                        {on && <Check aria-hidden="true" className={styles.tick} />}
                      </span>
                    </div>
                  )
                })}
              </div>
              <div className={styles.versionFoot}>
                <span>{versionNote}</span>
                <span className={styles.publish} data-state={published ? 'done' : t3 >= PUBLISH.press ? 'pressed' : 'idle'}>
                  {published ? (
                    <>
                      <Check aria-hidden="true" />
                      Published
                    </>
                  ) : (
                    'Publish'
                  )}
                </span>
              </div>
            </div>
          </div>

          <div className={styles.col} style={{ width: COL_W[3] }}>
            <div ref={reg('tuf')} className={styles.card} data-stages="2" data-m="2">
              <div className={styles.head}>
                <ShieldCheck aria-hidden="true" />
                <span className={styles.title}>TUF signing</span>
                <span className={styles.status} data-state={signing}>
                  <span className={styles.dot} />
                  {{ idle: 'Not signed', busy: 'Signing', done: 'Signed' }[signing]}
                </span>
              </div>
              <div className={styles.code} data-dim={t2 < SIGN.request}>
                <b>POST</b> /tuf/v1/artifacts/publish{'\n'}
                {'{ '}"app_id": "…", "version": <b>"1.4.2"</b>{' }'}
              </div>
              <div className={styles.rows}>
                {TARGETS.map((item, i) => {
                  const done = t2 >= SIGN.signed[i]
                  return (
                    <div key={item.platform} className={`${styles.row} ${styles.rowSlim}`} data-on={done}>
                      <span className={styles.pf}>
                        <b>{item.platform}</b>
                        <span>{item.arch}</span>
                      </span>
                      <span className={styles.rowEnd}>
                        <span className={styles.pkg}>{done ? 'Signed' : 'Pending'}</span>
                        {done && <Check aria-hidden="true" className={styles.tick} />}
                      </span>
                    </div>
                  )
                })}
              </div>
              <div className={styles.note} data-on={signing === 'done'}>
                {signing === 'done' ? 'Metadata published. TUF clients trust these files.' : 'TUF clients only trust signed files.'}
              </div>
            </div>

            <div ref={reg('rollout')} className={styles.card} data-stages="3 4" data-m="3">
              <div className={styles.head}>
                <Percent aria-hidden="true" />
                <span className={styles.title}>Staged rollout</span>
                <span className={styles.percent} data-on={percent > 0}>
                  {percent}%
                </span>
              </div>
              <div className={styles.grid}>
                {BUCKETS.map((bucket, i) => (
                  <i key={i} data-on={bucket < percent} style={{ transitionDelay: `${(bucket % 20) * 18}ms` }} />
                ))}
              </div>
              <div className={styles.note} data-on={percent > 0}>
                {percent === 0
                  ? 'Starts when 1.4.2 is published.'
                  : percent === 100
                    ? 'Every device is offered 1.4.2.'
                    : `${percent}% of devices are offered 1.4.2.`}
              </div>
            </div>
          </div>

          <div className={styles.col} style={{ width: COL_W[4] }}>
            {TARGETS.map((item, i) => {
              const checked = t4 >= DELIVER.check[i]
              const updated = t4 >= DELIVER.updated[i]
              const state = updated ? 'done' : t4 >= DELIVER.fetch[i] ? 'busy' : 'idle'
              return (
                <div key={item.device} ref={reg(`dev${i}`)} className={`${styles.card} ${styles.device}`} data-stages="4" data-m="4">
                  <div className={styles.head}>
                    <item.DeviceIcon aria-hidden="true" />
                    <span className={styles.title}>{item.device}</span>
                    <span className={styles.status} data-state={state}>
                      <span className={styles.dot} />
                      {updated ? '1.4.2' : state === 'busy' ? 'Downloading' : '1.4.1'}
                    </span>
                  </div>
                  <div className={styles.code} data-dim={!checked}>
                    <b>GET</b> /checkVersion?…&amp;platform=<b>{item.platform}</b>&amp;arch=<b>{item.arch}</b>
                    {'\n'}
                    {checked ? (
                      <>
                        update_available: <b>true</b>
                        {'\n'}
                        update_url_{item.pkg}: <b>…/exampleapp-1.4.2.{item.pkg}</b>
                      </>
                    ) : (
                      '\n '
                    )}
                  </div>
                  <div className={styles.bar}>
                    <span
                      data-state={state}
                      style={{
                        transitionDuration: state === 'busy' ? `${DELIVER.updated[i] - DELIVER.fetch[i]}ms` : '0ms',
                        width: state === 'idle' ? '0%' : '100%',
                      }}
                    />
                  </div>
                </div>
              )
            })}

            <div ref={reg('latest')} className={styles.card} data-stages="4" data-m="4">
              <div className={styles.head}>
                <Globe aria-hidden="true" />
                <span className={styles.title}>Download page</span>
                <span className={styles.status} data-state={t4 >= DELIVER.latest ? 'done' : 'idle'}>
                  <span className={styles.dot} />
                  {t4 >= DELIVER.latest ? '302 Found' : 'New user'}
                </span>
              </div>
              <div className={styles.code} data-dim={t4 < DELIVER.latest}>
                <b>GET</b> /apps/latest?app_name=exampleapp{'\n'}
                {'    '}&amp;channel=stable&amp;owner=admin{'\n'}
                {'    '}&amp;platform=<b>darwin</b>&amp;arch=<b>arm64</b>
                {'\n'}
                {t4 >= DELIVER.latest ? (
                  <>
                    <i>→</i> <b>…/stable/darwin/arm64/exampleapp-1.4.2.dmg</b>
                  </>
                ) : (
                  ' '
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

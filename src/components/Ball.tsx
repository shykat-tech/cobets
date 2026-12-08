import { useEffect, useId, useRef, type CSSProperties } from 'react'

/*
 * The CObets mascot: a solid ball with two pill eyes and a status dot on its edge. Every state is
 * a set of numbers (ball size/offset, each eye's position, size and angle, the loading dots, the
 * "!" stick, the status dot); changing state tweens those numbers with a slight overshoot, so the
 * ball morphs into the loading dots, the alert mark and back without cuts, and the status dot pops
 * and changes colour (colours per state live in app.css, keyed on data-mood).
 *
 * Colours follow the ground: the ball is --ink, the eyes and the dot's ring are --av-bg,
 * the loading dots --mute.
 */

export type BallState = 'idle' | 'think' | 'glance' | 'wink' | 'excited' | 'alert' | 'notify' | 'sleep'

const BASE = {
  x: 0, y: 0, tilt: 0, r: 70, bx: 0, by: 0, d: 0, stick: 0, notify: 1, wave: 0,
  // where the status dot sits on the rim (degrees; -135 top-left, -45 top-right): it slides round to stay clear of the eyes
  da: -135,
  Lx: 8, Ly: -28, Lw: 10, Lh: 24, La: -22, Rx: 30, Ry: -34, Rw: 10, Rh: 24, Ra: -22,
  // continuous motions (0 = off): trembling, celebration bounce, status-dot heartbeat
  jitter: 0, bob: 0, beat: 0,
}
type Params = typeof BASE
type Eye = [x: number, y: number, w: number, h: number, angle: number]
const eyes = (L: Eye, R: Eye) => ({ Lx: L[0], Ly: L[1], Lw: L[2], Lh: L[3], La: L[4], Rx: R[0], Ry: R[1], Rw: R[2], Rh: R[3], Ra: R[4] })
const KEYS = Object.keys(BASE) as (keyof Params)[]

const P: Record<BallState | 'squint' | 'front', Params> = {
  idle: { ...BASE },
  squint: { ...BASE, ...eyes([8, -30, 17, 6, 8], [31, -35, 17, 6, 8]) },
  front: { ...BASE, ...eyes([-14, -2, 14, 34, 18], [16, 2, 14, 34, 18]), da: -45 },
  glance: { ...BASE, ...eyes([14, -36, 9, 22, -28], [36, -40, 9, 22, -28]) },
  wink: { ...BASE, ...eyes([-18, -10, 12, 28, 6], [14, -8, 32, 7, 8]), da: -45 },
  excited: { ...BASE, ...eyes([-12, 16, 24, 56, 14], [22, 20, 20, 52, 18]), jitter: 1, beat: 1, da: -45 },
  notify: { ...BASE, ...eyes([-38, 12, 24, 32, -12], [-4, -2, 30, 32, 0]), bob: 1, da: -45 },
  think: { ...BASE, r: 18, d: 1, wave: 1, notify: 0 },
  alert: { ...BASE, r: 12, by: 60, stick: 1, tilt: 14, notify: 0 },
  sleep: { ...BASE, r: 11, notify: 0 },
}

const backOut = (k: number) => 1 + 2.5 * Math.pow(k - 1, 3) + 1.5 * Math.pow(k - 1, 2)
const inOut = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2)
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

type Els = Record<'scene' | 'clip' | 'd1' | 'd3' | 'stick' | 'ball' | 'eyes' | 'eL' | 'eR' | 'notif', SVGElement>

class Engine {
  els: Els
  root: SVGSVGElement
  cur: Params
  tw: { from: Params; to: Params; dur: number; ease: (k: number) => number; t0: number; res: () => void } | null = null
  token = 0
  lidAt = 0
  nextBlink = 0
  hopAt = -1e9
  popAt = -1e9
  raf = 0
  reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  constructor(root: SVGSVGElement, els: Els, initial: BallState) {
    this.root = root
    this.els = els
    this.cur = { ...P[initial] }
    root.dataset.mood = initial
    const tick = (now: number) => {
      this.frame(now)
      this.raf = requestAnimationFrame(tick)
    }
    this.raf = requestAnimationFrame(tick)
  }
  stop() {
    cancelAnimationFrame(this.raf)
    this.token++
    this.tw?.res()
  }
  go(to: Partial<Params>, dur = 420, ease = backOut) {
    this.tw?.res()
    return new Promise<void>((res) => {
      this.tw = { from: { ...this.cur }, to: { ...BASE, ...to }, dur: this.reduced ? 1 : dur, ease, t0: performance.now(), res }
    })
  }
  wait(ms: number) {
    return new Promise<void>((r) => setTimeout(r, ms))
  }
  hop() {
    this.hopAt = performance.now()
  }
  /** Switch the status dot's colour, with a pop when it actually changes. */
  mood(k: string) {
    if (this.root.dataset.mood === k) return
    this.root.dataset.mood = k
    this.popAt = performance.now()
  }
  /** Morph to a state (with a hop) and keep it alive: idle glances around, alert wobbles, sleep breathes. */
  async hold(k: BallState, hop = true) {
    const my = ++this.token
    const ok = () => my === this.token
    if (hop && k !== 'think' && k !== 'alert' && k !== 'sleep') this.hop()
    this.mood(k)
    await this.go(P[k], 440)
    while (ok() && !this.reduced && (k === 'idle' || k === 'alert' || k === 'sleep')) {
      if (k === 'idle') {
        await this.wait(2600 + Math.random() * 1500); if (!ok()) return
        await this.go(P.glance, 300); if (!ok()) return
        await this.wait(900); if (!ok()) return
        await this.go(P.idle, 360)
      } else if (k === 'alert') {
        await this.go({ ...P.alert, tilt: 22, x: -6 }, 520, inOut); if (!ok()) return
        await this.go({ ...P.alert, tilt: 8, x: 6 }, 520, inOut)
      } else {
        await this.go({ ...P.sleep, r: 14 }, 1100, inOut); if (!ok()) return
        await this.go(P.sleep, 1100, inOut)
      }
    }
  }
  /** The full showreel, used on the sign-in screen. */
  async showreel() {
    const my = ++this.token
    const ok = () => my === this.token
    const step = async (k: BallState, to: Partial<Params>, dur: number, hold: number, ease = backOut, hop = false) => {
      if (!ok()) return false
      if (hop) this.hop()
      this.mood(k)
      await this.go(to, dur, ease)
      if (!ok()) return false
      await this.wait(hold)
      return ok()
    }
    if (this.reduced) return this.hold('idle')
    while (ok()) {
      if (!(await step('idle', P.idle, 420, 1100))) return
      if (!(await step('idle', P.squint, 240, 180))) return
      if (!(await step('idle', P.front, 380, 600))) return
      if (!(await step('think', P.think, 420, 1500))) return
      if (!(await step('idle', P.idle, 460, 400, backOut, true))) return
      if (!(await step('glance', P.glance, 300, 900))) return
      if (!(await step('wink', P.wink, 320, 1100, backOut, true))) return
      if (!(await step('excited', P.excited, 380, 1300))) return
      if (!(await step('alert', { ...P.alert, x: -28, tilt: 20 }, 460, 150))) return
      if (!(await step('alert', { ...P.alert, x: 28, tilt: 12 }, 900, 100, inOut))) return
      if (!(await step('idle', P.idle, 520, 700, backOut, true))) return
      if (!(await step('idle', P.squint, 240, 160))) return
      if (!(await step('notify', P.notify, 420, 1600, backOut, true))) return
      if (!(await step('alert', { ...P.alert, tilt: 0 }, 420, 900))) return
      if (!(await step('idle', P.idle, 460, 500, backOut, true))) return
      if (!(await step('sleep', P.sleep, 460, 900))) return
    }
  }
  frame(now: number) {
    const tw = this.tw
    if (tw) {
      const k = Math.min(1, (now - tw.t0) / tw.dur)
      const e = tw.ease(k)
      for (const key of KEYS) this.cur[key] = tw.from[key] + (tw.to[key] - tw.from[key]) * e
      if (k >= 1) { this.tw = null; tw.res() }
    }
    if (now > this.nextBlink) { this.lidAt = now; this.nextBlink = now + 2200 + Math.random() * 2600 }
    const bt = (now - this.lidAt) / 150
    const lid = this.reduced || bt >= 1 ? 1 : 1 - 0.9 * Math.sin(bt * Math.PI)
    this.draw(now, lid)
  }
  draw(now: number, lid: number) {
    const c = this.cur, g = this.els
    const set = (el: SVGElement, a: Record<string, number | string>) => { for (const k in a) el.setAttribute(k, String(a[k])) }
    const r = Math.max(0, c.r), s = r / 70
    const t = this.reduced ? 0 : now / 1000
    const pulse = (i: number) => (this.reduced ? 0 : Math.max(0, Math.sin((t * Math.PI * 2) / 0.9 - i * 1.2)))
    const off = (i: number) => -c.wave * 7 * pulse(i)
    const d = Math.max(0, c.d)
    const st = clamp(c.stick, 0, 1.2)

    // whole-body motion: a squashy hop on a state change, celebration bounce, nervous trembling
    const ht = (now - this.hopAt) / 360
    const hop = this.reduced || ht >= 1 || ht < 0 ? 0 : Math.sin(ht * Math.PI)
    const bob = c.bob * 8 * Math.abs(Math.sin((t * Math.PI) / 0.42))
    const jx = c.jitter * 1.3 * Math.sin(t * 70)
    set(g.scene, { transform: `translate(${100 + c.x + jx} ${100 + c.y - hop * 12 - bob}) rotate(${c.tilt})` })

    set(g.ball, { cx: c.bx, cy: c.by + off(1), r })
    g.ball.style.opacity = String(1 - c.wave * 0.35 * (1 - pulse(1)))
    set(g.clip, { cx: c.bx, cy: c.by, r })
    set(g.d1, { cx: c.bx - 40 * d, cy: c.by + off(0), r: 15 * d })
    set(g.d3, { cx: c.bx + 40 * d, cy: c.by + off(2), r: 15 * d })
    g.d1.style.opacity = String(0.7 + 0.3 * pulse(0))
    g.d3.style.opacity = String(0.7 + 0.3 * pulse(2))
    set(g.stick, { x1: c.bx, y1: c.by - 30, x2: c.bx, y2: c.by - 30 - 80 * st, 'stroke-width': 24 * clamp(st * 3, 0, 1) })
    g.stick.style.opacity = st > 0.02 ? '1' : '0'
    g.eyes.style.opacity = String(clamp((r - 28) / 22, 0, 1))
    const eye = (el: SVGElement, x: number, y: number, w: number, h: number, a: number) => {
      const W = Math.max(0, w) * s, H = Math.max(0.5, h * lid) * s
      set(el, { x: -W / 2, y: -H / 2, width: W, height: H, rx: Math.min(W, H) / 2, transform: `translate(${c.bx + x * s} ${c.by + y * s}) rotate(${a})` })
    }
    eye(g.eL, c.Lx, c.Ly, c.Lw, c.Lh, c.La)
    eye(g.eR, c.Rx, c.Ry, c.Rw, c.Rh, c.Ra)
    // status dot: pops on a colour change, beats while someone is inside
    const pt = (now - this.popAt) / 420
    const pop = this.reduced || pt >= 1 || pt < 0 ? 0 : Math.sin(pt * Math.PI)
    const beat = c.beat * 0.18 * Math.pow(Math.max(0, Math.sin((t * Math.PI * 2) / 0.8)), 6)
    const n = Math.max(0, c.notify) * (1 + pop * 0.5 + beat)
    set(g.notif, { cx: c.bx + r * Math.cos((c.da * Math.PI) / 180), cy: c.by + r * Math.sin((c.da * Math.PI) / 180), r: 12 * n, 'stroke-width': 5 * Math.min(1, n) })
  }
}

/** The mascot. */
export function Ball({ state = 'idle', size = 160, showreel, className, style }: { state?: BallState; size?: number; showreel?: boolean; className?: string; style?: CSSProperties }) {
  const svg = useRef<SVGSVGElement>(null)
  const eng = useRef<Engine | null>(null)
  const clipId = 'ball' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const first = useRef(state)
  const mounted = useRef(false)
  useEffect(() => {
    const root = svg.current!
    const q = (k: string) => root.querySelector(`[data-k="${k}"]`) as SVGElement
    const keys = ['scene', 'clip', 'd1', 'd3', 'stick', 'ball', 'eyes', 'eL', 'eR', 'notif']
    const els = Object.fromEntries(keys.map((k) => [k, q(k)])) as Els
    eng.current = new Engine(root, els, first.current)
    return () => eng.current?.stop()
  }, [])
  useEffect(() => {
    if (!eng.current) return
    if (showreel) void eng.current.showreel()
    else void eng.current.hold(state, mounted.current) // no hop on first paint
    mounted.current = true
  }, [state, showreel])
  return (
    <svg ref={svg} className={'ball ' + (className ?? '')} width={size} height={size} viewBox="0 0 200 200" aria-hidden style={{ display: 'block', overflow: 'visible', flex: 'none', ...style }}>
      <defs>
        <clipPath id={clipId}><circle data-k="clip" /></clipPath>
      </defs>
      <g data-k="scene">
        <circle data-k="d1" className="ball-dot" />
        <circle data-k="d3" className="ball-dot" />
        <line data-k="stick" className="ball-stick" strokeLinecap="round" />
        <circle data-k="ball" className="ball-body" />
        <g data-k="eyes" clipPath={`url(#${clipId})`}>
          <rect data-k="eL" className="ball-eye" />
          <rect data-k="eR" className="ball-eye" />
        </g>
        <circle data-k="notif" className="ball-notif" />
      </g>
    </svg>
  )
}

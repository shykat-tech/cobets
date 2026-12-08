import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { byId, EMPLOYEES, shortName, type Employee } from '../data/employees'
import { Ball, type BallState } from './Ball'
import { MiniBall } from './Scene'
import { useGame } from '../game/firebaseStore'

/** A person's face: their Google photo once they've signed in to CObets, a coloured mini ball until then. */
/** `live` adds a green dot on the avatar's top-right edge: this person has a bet in the round that's running. */
export function Avatar({ id, size = 40, live }: { id: string; size?: number; live?: boolean }) {
  if (live)
    return (
      <span className="av-wrap" style={{ width: size, height: size, ['--dot' as string]: Math.max(10, Math.round(size * 0.22)) + 'px' }}>
        <Avatar id={id} size={size} />
        <i className="av-live" title="Betting in this round" />
      </span>
    )
  if (id === 'nobody')
    return (
      <span className="avatar nobody" style={{ width: size, height: size, fontSize: size * 0.42 }} aria-hidden>
        ∅
      </span>
    )
  return <PersonAvatar id={id} size={size} />
}

function PersonAvatar({ id, size }: { id: string; size: number }) {
  const player = useGame().players[id]
  const photo = player?.photoURL
  const [broken, setBroken] = useState<string | null>(null)
  if (photo && broken !== photo)
    return (
      <span className="avatar" style={{ width: size, height: size }} aria-hidden>
        <img src={photo} alt="" referrerPolicy="no-referrer" onError={() => setBroken(photo)} />
      </span>
    )
  // signed in but no usable photo: a ball with a "?"; never signed in: the plain ball with eyes
  return <MiniBall seed={id} size={size} unknown={!!player} />
}

/** The CObets mark: a washroom door in outline, drawn in the current text colour. */
export function DoorMark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size * 0.84} height={size} viewBox="0 0 20 24" aria-hidden style={{ flex: 'none' }}>
      <rect x="2" y="2" width="16" height="20" rx="2" fill="none" stroke="currentColor" strokeWidth="2.4" />
      <circle cx="14" cy="12" r="1.6" fill="currentColor" />
    </svg>
  )
}

export const nameOf = (id: string) => (id === 'nobody' ? 'Nobody' : byId(id)?.name ?? 'Unknown')

export function Who({ id, sub, size = 36, me, short }: { id: string; sub?: ReactNode; size?: number; me?: string | null; short?: boolean }) {
  return (
    <span className="who">
      <Avatar id={id} size={size} />
      <span style={{ display: 'grid' }}>
        <b style={{ fontWeight: 700 }}>
          {short ? shortName(nameOf(id)) : nameOf(id)}
          {me === id && <span className="muted"> (you)</span>}
        </b>
        {sub && <span className="small muted">{sub}</span>}
      </span>
    </span>
  )
}

export function Modal({ title, onClose, children, head }: { title: string; onClose: () => void; children: ReactNode; head?: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div className="row between">
            <h2>{title}</h2>
            <button className="btn ghost" onClick={onClose} aria-label="Close">✕</button>
          </div>
          {head}
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  )
}

/** Searchable list of people, styled like the office directory. */
export function PersonPicker({
  title,
  people = EMPLOYEES,
  onPick,
  onClose,
  extra,
  initialQuery = '',
}: {
  title: string
  people?: Employee[]
  onPick: (id: string) => void
  onClose: () => void
  extra?: ReactNode
  initialQuery?: string
}) {
  const [q, setQ] = useState(initialQuery)
  const list = useMemo(() => people.filter((e) => e.name.toLowerCase().includes(q.toLowerCase())), [people, q])
  return (
    <Modal
      title={title}
      onClose={onClose}
      head={<input className="input" autoFocus placeholder="Search employee" value={q} onChange={(e) => setQ(e.target.value)} />}
    >
      {extra}
      {list.map((e) => (
        <button key={e.id} className="pick-row" onClick={() => onPick(e.id)}>
          <Who id={e.id} sub={e.role} />
        </button>
      ))}
      {!list.length && <p className="empty">No one matches “{q}”.</p>}
    </Modal>
  )
}

/** Light card with a stickman scene on the right (stacks above the copy on phones). */
export function Hero({ kicker, title, children, art, className = '', artWidth }: { kicker?: ReactNode; title: ReactNode; children?: ReactNode; art: ReactNode; className?: string; artWidth?: number }) {
  return (
    <section className={'hero hero-x ' + className}>
      <div className="hero-copy">
        {kicker && <span className="label">{kicker}</span>}
        <h1>{title}</h1>
        {children}
      </div>
      <div className="hero-art" style={artWidth ? { width: artWidth } : undefined}>{art}</div>
    </section>
  )
}

/** Empty state: a small ball and one line. */
/**
 * The CObets wordmark: "C", the ball as the "O", then "bets". `d` is the ball's drawn diameter and equals the letters'
 * cap height (Poppins caps are 0.7em, so font-size = d / 0.7); the ball sits on the baseline like a real O.
 * The ball fills 70% of its SVG box, so it overflows a d×d holder whose bottom edge is the O's baseline.
 */
export function Logo({ d = 26, mood = 'idle' }: { d?: number; mood?: BallState }) {
  const box = d / 0.7
  const pad = (box - d) / 2
  const gap = d * 0.07
  return (
    <span className="logo" style={{ fontSize: d / 0.7 }} aria-label="CObets" role="img">
      <span aria-hidden>C</span>
      <span className="logo-o" style={{ width: d, height: d, margin: `0 ${gap}px` }}>
        <Ball size={box} state={mood} style={{ position: 'absolute', left: -pad, top: -pad }} />
      </span>
      <span aria-hidden>bets</span>
    </span>
  )
}

export function Empty({ children, state = 'idle' }: { children: ReactNode; state?: BallState }) {
  return (
    <div className="empty-fig">
      <Ball state={state} size={56} />
      <p>{children}</p>
    </div>
  )
}

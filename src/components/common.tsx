import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { byId, EMPLOYEES, initials, shortName, type Employee } from '../data/employees'
import { useGame } from '../game/firebaseStore'

const TINTS = ['#2f2f2f', '#2d3436', '#33302a', '#2b3330', '#332b31', '#2a2f38']

export function Avatar({ id, size = 40 }: { id: string; size?: number }) {
  if (id === 'nobody')
    return (
      <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.42, background: '#262626', border: '1px dashed #555' }} aria-hidden>
        ∅
      </span>
    )
  return <PersonAvatar id={id} size={size} />
}

function PersonAvatar({ id, size }: { id: string; size: number }) {
  const photo = useGame().players[id]?.photoURL
  const [broken, setBroken] = useState<string | null>(null)
  const e = byId(id)
  const name = e?.name ?? '?'
  const tint = TINTS[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % TINTS.length]
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.3, background: tint }} aria-hidden>
      {photo && broken !== photo ? (
        <img src={photo} alt="" referrerPolicy="no-referrer" onError={() => setBroken(photo)} />
      ) : (
        initials(name)
      )}
    </span>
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

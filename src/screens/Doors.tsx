import { useState } from 'react'
import { Avatar, nameOf, PersonPicker } from '../components/common'
import { EMPLOYEES, shortName } from '../data/employees'
import { useGame } from '../game/firebaseStore'
import { canBeBetOn, WASHROOMS } from '../game/labels'
import { clock, phase } from '../game/rules'
import type { Round, Washroom } from '../game/types'

/** The two office washroom doors (left and right). The watcher taps them to clock people in and out. */
export function Doors({ round, preview }: { round?: Round; preview?: boolean }) {
  const g = useGame()
  const [picking, setPicking] = useState<Washroom | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const act = async (fn: () => Promise<string | null>) => {
    setBusy(true)
    setErr(await fn())
    setBusy(false)
  }
  const ph = round ? phase(round, g.now) : null
  const isRef = !!round && g.me === round.refereeId
  const inside = round ? round.trips.filter((t) => !t.outAt).map((t) => t.personId) : []
  // playEndsAt is the last moment someone can go in and count (the Firestore rules enforce it too)
  const canStart = !!round && g.now < round.playEndsAt
  const targets = EMPLOYEES.filter((e) => canBeBetOn(g.players, e.id) && !inside.includes(e.id))
  const pickingName = WASHROOMS.find((w) => w.n === picking)?.name.toLowerCase()

  return (
    <div className={'doors' + (preview ? ' preview' : '')}>
      {WASHROOMS.map(({ n, name, img }) => {
        const trip = round?.trips.find((t) => t.washroom === n && !t.outAt)
        const occ = !!trip
        return (
          <div key={n} className={'door ' + (occ ? 'occ' : 'vac')}>
            <div className="door-top">
              <span className="plate">{name}</span>
              <span className={'lamp ' + (occ ? 'no' : 'go')}>{occ ? '● BUSY' : '● FREE'}</span>
            </div>
            <div className="door-photo">
              <img src={img} alt={`${name} washroom door`} />
              {!preview && (
                <div className="door-over">
                  {occ ? (
                    <div className="door-occupant">
                      <Avatar id={trip.personId} size={60} />
                      <b className="door-name">{shortName(nameOf(trip.personId))}</b>
                      <span className="mono door-timer">{clock(g.now - trip.inAt)}</span>
                    </div>
                  ) : (
                    <span className="door-free">{ph === 'lobby' ? '🔒 Tracking starts when betting closes' : 'Nobody inside'}</span>
                  )}
                </div>
              )}
            </div>
            {isRef && ph === 'live' && (
              occ ? (
                <button className="btn go block" disabled={busy} onClick={() => act(() => g.tripOut(round!.id, trip.id))}>
                  🚪 Came out
                </button>
              ) : (
                <button className="btn no block" onClick={() => setPicking(n)} disabled={!targets.length || !canStart || busy}>
                  🏃 Someone went in
                </button>
              )
            )}
          </div>
        )
      })}
      {err && <p className="small neg" style={{ gridColumn: '1 / -1' }}>{err}</p>}
      {picking && round && (
        <PersonPicker
          title={`Who went into the ${pickingName} washroom?`}
          people={targets}
          onClose={() => setPicking(null)}
          onPick={(id) => {
            void act(() => g.tripIn(round.id, id, picking))
            setPicking(null)
          }}
        />
      )}
    </div>
  )
}

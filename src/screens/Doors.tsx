import { useState } from 'react'
import { Avatar, nameOf, PersonPicker } from '../components/common'
import { EMPLOYEES, shortName } from '../data/employees'
import { clock, phase } from '../game/rules'
import { useGame } from '../game/store'
import type { Round, Washroom } from '../game/types'

/** The two washroom doors. The watcher taps them to clock people in and out. */
export function Doors({ round, preview }: { round?: Round; preview?: boolean }) {
  const g = useGame()
  const [picking, setPicking] = useState<Washroom | null>(null)
  const ph = round ? phase(round, g.now) : null
  const isRef = !!round && g.me === round.refereeId
  const inside = round ? round.trips.filter((t) => !t.outAt).map((t) => t.personId) : []
  const targets = EMPLOYEES.filter((e) => g.players[e.id]?.optedIn && !inside.includes(e.id))

  return (
    <div className="doors">
      {([1, 2] as Washroom[]).map((n) => {
        const trip = round?.trips.find((t) => t.washroom === n && !t.outAt)
        const occ = !!trip
        return (
          <div key={n} className={'door ' + (occ ? 'occ' : 'vac')}>
            <div className="door-top">
              <span className="plate">Washroom {n}</span>
              <span className={'lamp ' + (occ ? 'no' : 'go')}>{occ ? 'OCCUPIED' : 'VACANT'}</span>
            </div>
            <div className="door-panel">
              {preview ? (
                <span className="door-icon">{n === 1 ? '🚹' : '🚺'}</span>
              ) : occ ? (
                <>
                  <Avatar id={trip.personId} size={64} />
                  <b className="door-name">{shortName(nameOf(trip.personId))}</b>
                  <span className="mono door-timer">{clock(g.now - trip.inAt)}</span>
                </>
              ) : (
                <span className="door-wait muted small">
                  {ph === 'lobby' ? 'Tracking starts when betting closes' : 'Nobody inside'}
                </span>
              )}
              <span className="handle" aria-hidden />
            </div>
            {isRef && ph === 'live' && (
              occ ? (
                <button className="btn go block" onClick={() => g.tripOut(round!.id, trip.id)}>
                  Came out
                </button>
              ) : (
                <button className="btn no block" onClick={() => setPicking(n)} disabled={!targets.length}>
                  Someone went in
                </button>
              )
            )}
          </div>
        )
      })}
      {picking && round && (
        <PersonPicker
          title={`Who went into Washroom ${picking}?`}
          people={targets}
          onClose={() => setPicking(null)}
          onPick={(id) => {
            g.tripIn(round.id, id, picking)
            setPicking(null)
          }}
        />
      )}
    </div>
  )
}

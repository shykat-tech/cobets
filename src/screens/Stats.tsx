import { useMemo, useState } from 'react'
import { Avatar, nameOf, Who } from '../components/common'
import { EMPLOYEES, shortName } from '../data/employees'
import { dateOf, mins, phase, settle, signedTaka, taka, timeOf } from '../game/rules'
import { useGame } from '../game/firebaseStore'
import { canBeBetOn, wrName } from '../game/labels'

function useAggregates() {
  const g = useGame()
  return useMemo(() => {
    const bettors: Record<string, { net: number; bets: number; wins: number }> = {}
    const trips: Record<string, { n: number; sum: number; max: number }> = {}
    for (const r of g.rounds) {
      if (phase(r, g.now) !== 'settled') continue
      const s = settle(r, g.bets, g.now)
      for (const b of g.bets.filter((x) => x.roundId === r.id)) {
        const a = (bettors[b.userId] ??= { net: 0, bets: 0, wins: 0 })
        a.net += s.net[b.id] ?? 0
        a.bets++
        if ((s.net[b.id] ?? 0) > 0) a.wins++
      }
      for (const t of r.trips) {
        if (!t.outAt) continue
        const m = (t.outAt - t.inAt) / 60000
        const a = (trips[t.personId] ??= { n: 0, sum: 0, max: 0 })
        a.n++
        a.sum += m
        a.max = Math.max(a.max, m)
      }
    }
    return { bettors, trips }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g.rounds, g.bets, Math.floor(g.now / 10000)])
}

export function Leaderboard() {
  const g = useGame()
  const { bettors, trips } = useAggregates()
  const L = Object.entries(bettors).sort((a, b) => b[1].net - a[1].net)
  const T = Object.entries(trips).sort((a, b) => b[1].n - a[1].n || b[1].max - a[1].max)
  const podium = L.slice(0, 3)
  return (
    <div className="stack">
      {podium.length > 0 && (
        <div className="podium">
          {[1, 0, 2].map((i) => podium[i] && (
            <div key={podium[i][0]} className={'pod card p' + i}>
              <span className="pod-rank">{['🥇', '🥈', '🥉'][i]}</span>
              <Avatar id={podium[i][0]} size={i === 0 ? 72 : 56} />
              <b>{shortName(nameOf(podium[i][0]))}</b>
              <span className={'mono ' + (podium[i][1].net >= 0 ? 'pos' : 'neg')}>{signedTaka(podium[i][1].net)}</span>
            </div>
          ))}
        </div>
      )}
      <div className="two-col">
        <div className="card">
          <h2 style={{ marginBottom: 8 }}>Money table</h2>
          {L.length ? (
            <table>
              <thead><tr><th>#</th><th>Bettor</th><th className="n">Bets</th><th className="n hide-sm">Wins</th><th className="n">Net</th></tr></thead>
              <tbody>
                {L.map(([id, a], i) => (
                  <tr key={id}>
                    <td className="dim">{i + 1}</td>
                    <td><Who id={id} me={g.me} size={30} /></td>
                    <td className="n mono">{a.bets}</td>
                    <td className="n mono hide-sm">{a.wins}</td>
                    <td className={'n mono ' + (a.net > 0.5 ? 'pos' : a.net < -0.5 ? 'neg' : '')}>{signedTaka(a.net)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="empty">Fills in after the first round.</p>}
        </div>
        <div className="card">
          <h2 style={{ marginBottom: 8 }}>👑 Throne stats</h2>
          {T.length ? (
            <table>
              <thead><tr><th>Player</th><th className="n">Trips</th><th className="n">Avg</th><th className="n">Record</th></tr></thead>
              <tbody>
                {T.map(([id, t]) => (
                  <tr key={id}>
                    <td><Who id={id} me={g.me} size={30} /></td>
                    <td className="n mono">{t.n}</td>
                    <td className="n mono">{mins(t.sum / t.n)}</td>
                    <td className="n mono">{mins(t.max)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="empty">No trips recorded yet.</p>}
        </div>
      </div>
    </div>
  )
}

export function Players() {
  const g = useGame()
  const { trips } = useAggregates()
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const meOn = !!g.me && canBeBetOn(g.players, g.me)
  const list = EMPLOYEES.filter((e) => e.name.toLowerCase().includes(q.toLowerCase()))
  const count = EMPLOYEES.filter((e) => canBeBetOn(g.players, e.id)).length
  return (
    <div className="stack">
      <div className="row between">
        <div>
          <h1>Players</h1>
          <p className="muted">{count} of {EMPLOYEES.length} teammates can be bet on</p>
        </div>
        <input className="input" style={{ maxWidth: 260 }} placeholder="Search employee" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="card optin row between">
        <div>
          <h3>{meOn ? '🎯 You’re in the game' : '🙈 You’re sitting out'}</h3>
          <p className="muted small">
            {meOn
              ? 'Everyone in the office can be bet on by default. Switch this off if you’d rather sit out; you can still place bets.'
              : 'Nobody can bet on your trips right now. Switch this on to join in again.'}
          </p>
          {err && <p className="small neg">{err}</p>}
        </div>
        <button
          className={'toggle' + (meOn ? ' on' : '')}
          role="switch"
          aria-checked={meOn}
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            setErr(await g.setOptIn(!meOn))
            setBusy(false)
          }}
        >
          <i />
        </button>
      </div>
      <div className="dir">
        {list.map((e) => {
          const on = canBeBetOn(g.players, e.id)
          const t = trips[e.id]
          return (
            <div key={e.id} className={'dcard' + (on ? '' : ' off')}>
              <Avatar id={e.id} size={84} />
              <b>{e.name}{e.id === g.me && <span className="muted"> (you)</span>}</b>
              <span className="muted small">{e.role}</span>
              <span className={'badge ' + (on ? 'go' : '')}>{on ? 'In the game' : 'Sitting out'}</span>
              {t && <span className="small dim mono">{t.n} trips · avg {mins(t.sum / t.n)}</span>}
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function History() {
  const g = useGame()
  const done = g.rounds.filter((r) => ['settled', 'cancelled'].includes(phase(r, g.now)))
  return (
    <div className="card">
      <h2 style={{ marginBottom: 8 }}>Past rounds</h2>
      {done.length ? (
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead><tr><th>When</th><th>Result</th><th className="n">Pot</th><th className="hide-sm">Watcher</th><th>Top winner</th></tr></thead>
            <tbody>
              {done.map((r) => {
                const s = settle(r, g.bets, g.now)
                const o = s.outcome
                const top = [...s.winners].sort((a, b) => s.net[b.id] - s.net[a.id])[0]
                return (
                  <tr key={r.id}>
                    <td className="mono small">{dateOf(r.createdAt)}, {timeOf(r.createdAt)}</td>
                    <td>{r.cancelled ? <span className="badge">Cancelled</span> : o?.who === 'nobody' ? 'Nobody went' : <Who id={o!.who} size={28} sub={`${mins(o!.minutes)} · ${wrName(o!.washroom)} door`} />}</td>
                    <td className="n mono gold">{taka(s.pot)}</td>
                    <td className="hide-sm">{shortName(nameOf(r.refereeId))}</td>
                    <td>{r.cancelled ? '—' : s.refunded ? 'Refunded' : top ? <>{shortName(nameOf(top.userId))} <span className="pos mono">{signedTaka(s.net[top.id])}</span></> : '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : <p className="empty">Finished rounds show up here.</p>}
    </div>
  )
}

import { useMemo, useState } from 'react'
import { Avatar, Empty, Hero, nameOf, Who } from '../components/common'
import { Ball } from '../components/Ball'
import { EMPLOYEES, shortName } from '../data/employees'
import { dateOf, mins, phase, settle, signedTaka, taka, timeOf } from '../game/rules'
import { useGame } from '../game/firebaseStore'
import { hasJoined, wrName } from '../game/labels'

function useAggregates() {
  const g = useGame()
  return useMemo(() => {
    const bettors: Record<string, { net: number; bets: number; wins: number }> = {}
    const trips: Record<string, { n: number; sum: number; max: number }> = {}
    let rounds = 0, staked = 0
    for (const r of g.rounds) {
      if (phase(r, g.now) !== 'settled') continue
      const s = settle(r, g.bets, g.now)
      rounds++
      staked += s.pot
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
    return { bettors, trips, rounds, staked }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g.rounds, g.bets, Math.floor(g.now / 10000)])
}

export function Leaderboard() {
  const g = useGame()
  const { bettors, trips, rounds, staked } = useAggregates()
  const L = Object.entries(bettors).sort((a, b) => b[1].net - a[1].net)
  const T = Object.entries(trips).sort((a, b) => b[1].n - a[1].n || b[1].max - a[1].max)
  const podium = L.slice(0, 3)
  const record = Object.entries(trips).sort((a, b) => b[1].max - a[1].max)[0]
  return (
    <>
      <section className="hero board-hero">
        <div className="board-copy">
          <span className="label">Leaderboard</span>
          <h1>{podium.length ? 'Who’s winning' : 'No winners yet'}</h1>
          <div className="board-stats">
            <div><b className="mono">{rounds}</b><span>rounds played</span></div>
            <div><b className="mono">{taka(staked)}</b><span>total staked</span></div>
            <div><b>{L.length}</b><span>bettor{L.length === 1 ? '' : 's'}</span></div>
            <div><b className="mono">{record ? mins(record[1].max) : '—'}</b><span>{record ? `longest trip · ${shortName(nameOf(record[0]))}` : 'longest trip'}</span></div>
          </div>
        </div>
        <div className="board-stage">
          {podium.length ? (
            <div className="podium">
              {[1, 0, 2].map((i) => podium[i] && (
                <div key={podium[i][0]} className={'pod p' + i}>
                  <span className="pod-face">
                    {i === 0 && <Crown />}
                    <Avatar id={podium[i][0]} size={i === 0 ? 76 : 60} />
                  </span>
                  <div className="pod-block">
                    <span className="rank">{i + 1}</span>
                    <b>{shortName(nameOf(podium[i][0])).toUpperCase()}</b>
                    <span className="mono">{signedTaka(podium[i][1].net)}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="board-empty">
              <Ball size={150} state="glance" />
              <p className="muted">The podium fills after the first round.</p>
            </div>
          )}
        </div>
      </section>
      <div className="two-col">
        <div className="card">
          <div className="panel-title" style={{ marginBottom: 8 }}><h2>Money table</h2><span className="muted small">net winnings</span></div>
          {L.length ? (
            <table>
              <thead><tr><th>#</th><th>Bettor</th><th className="n">Bets</th><th className="n hide-sm">Wins</th><th className="n">Net</th></tr></thead>
              <tbody>
                {L.map(([id, a], i) => (
                  <tr key={id}>
                    <td className="dim">{i + 1}</td>
                    <td><Who id={id} me={g.me} size={34} short /></td>
                    <td className="n mono">{a.bets}</td>
                    <td className="n mono hide-sm">{a.wins}</td>
                    <td className={'n mono ' + (a.net > 0.5 ? 'pos' : a.net < -0.5 ? 'neg' : '')}>{signedTaka(a.net)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <Empty state="think">Fills in after the first round.</Empty>}
        </div>
      <div className="card">
        <div className="panel-title" style={{ marginBottom: 8 }}><h2>Throne stats</h2><span className="muted small">who goes, how long</span></div>
        {T.length ? (
          <table>
            <thead><tr><th>Player</th><th className="n">Trips</th><th className="n">Avg</th><th className="n">Record</th></tr></thead>
            <tbody>
              {T.map(([id, t]) => (
                <tr key={id}>
                  <td><Who id={id} me={g.me} size={34} short /></td>
                  <td className="n mono">{t.n}</td>
                  <td className="n mono">{mins(t.sum / t.n)}</td>
                  <td className="n mono">{mins(t.max)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <Empty state="wink">No trips recorded yet.</Empty>}
      </div>
      </div>
    </>
  )
}

function Crown() {
  return (
    <svg width="34" height="22" viewBox="0 0 34 22" aria-hidden style={{ display: 'block', margin: '0 auto -4px', color: 'var(--dark)' }}>
      <path d="M2 20 L4 4 L11 11 L17 1 L23 11 L30 4 L32 20 Z" fill="currentColor" />
    </svg>
  )
}

type Show = 'all' | 'in' | 'out'

export function Players() {
  const g = useGame()
  const { trips } = useAggregates()
  const [q, setQ] = useState('')
  const [show, setShow] = useState<Show>('all')
  const joined = EMPLOYEES.filter((e) => hasJoined(g.players, e.id)).length
  const left = EMPLOYEES.length - joined
  // green dot: has a bet in the round that's running now (a photo already shows who has signed in)
  const round = g.activeRound
  const betting = new Set(round ? g.bets.filter((b) => b.roundId === round.id).map((b) => b.userId) : [])
  // people betting now first, then signed-in people, then everyone else; each group keeps the directory's order
  const rank = (id: string) => (betting.has(id) ? 2 : hasJoined(g.players, id) ? 1 : 0)
  const list = EMPLOYEES.filter((e) => e.name.toLowerCase().includes(q.toLowerCase()))
    .filter((e) => show === 'all' || (show === 'in') === hasJoined(g.players, e.id))
    .sort((a, b) => rank(b.id) - rank(a.id))
  const tabs: [Show, string, number][] = [['all', 'Everyone', EMPLOYEES.length], ['in', 'Signed in', joined], ['out', 'Not yet', left]]
  return (
    <>
      <div className="page-head">
        <h1>Players</h1>
        <span className="badge">{joined} / {EMPLOYEES.length} signed in</span>
      </div>
      <Hero title="Anyone can be bet on" art={<Ball size={170} state="wink" />} artWidth={280}>
        <p className="muted">Every teammate is fair game, signed in or not.</p>
        {round && (
          <p className="small muted legend">
            <i className="legend-dot" aria-hidden /> Betting in this round · {betting.size}
          </p>
        )}
      </Hero>
      <div className="card stack">
        <div className="dir-bar">
          <input className="input" placeholder="Find a teammate" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="seg" role="group" aria-label="Show">
            {tabs.map(([k, label, n]) => (
              <button key={k} type="button" aria-pressed={show === k} onClick={() => setShow(k)}>
                {label} <span className="mono">{n}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="dir">
          {list.map((e) => {
            const on = betting.has(e.id)
            const t = trips[e.id]
            return (
              <div key={e.id} className="dcard">
                <Avatar id={e.id} size={64} live={on} />
                <b>{e.name}{e.id === g.me && <span className="muted"> (you)</span>}</b>
                <span className="muted small">{e.role}</span>
                {t && <span className="small dim mono">{t.n} trip{t.n === 1 ? '' : 's'} · avg {mins(t.sum / t.n)}</span>}
                {on && <span className="sr-only">Betting in this round</span>}
              </div>
            )
          })}
        </div>
        {!list.length && <Empty>{q ? <>No one matches “{q}”.</> : 'No one here yet.'}</Empty>}
      </div>
    </>
  )
}

export function History() {
  const g = useGame()
  const done = g.rounds.filter((r) => ['settled', 'cancelled'].includes(phase(r, g.now)))
  return (
    <>
      <div className="page-head">
        <h1>Past rounds</h1>
        <span className="badge">{done.length} played</span>
      </div>
      <div className="hist-grid">
        <section className="hero">
          <Ball className="scene-ball" size={220} state={done.length ? 'glance' : 'sleep'} />
        </section>
        <div className={'card hist-list' + (done.length ? '' : ' is-empty')}>
          {done.length ? (
            done.map((r) => {
              const s = settle(r, g.bets, g.now)
              const o = s.outcome
              const top = [...s.winners].sort((a, b) => s.net[b.id] - s.net[a.id])[0]
              return (
                <div key={r.id} className="hist-row">
                  <span className="when">{dateOf(r.createdAt)}<br />{timeOf(r.createdAt)}</span>
                  <span>
                    {r.cancelled ? <span className="badge no">Cancelled</span> : o?.who === 'nobody' ? <b>Nobody went</b> : <Who id={o!.who} size={40} short sub={`${mins(o!.minutes)} · ${wrName(o!.washroom)}`} />}
                  </span>
                  <span className="small muted hide-sm">
                    {r.cancelled ? '—' : s.refunded ? 'Refunded' : top ? <>Top: <b style={{ color: 'var(--ink)' }}>{shortName(nameOf(top.userId))}</b> {signedTaka(s.net[top.id])}</> : 'No bets'}
                    <br />Watcher {shortName(nameOf(r.refereeId))}
                  </span>
                  <span className="pot mono">{taka(s.pot)}</span>
                </div>
              )
            })
          ) : <Empty>Finished rounds show up here.</Empty>}
        </div>
      </div>
    </>
  )
}

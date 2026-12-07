import { useMemo, useState } from 'react'
import { Avatar, nameOf, PersonPicker, Who } from '../components/common'
import { EMPLOYEES, shortName } from '../data/employees'
import { clock, firstTrip, mins, phase, settle, signedTaka, taka, timeOf } from '../game/rules'
import { useGame } from '../game/firebaseStore'
import type { Round, Washroom } from '../game/types'
import { Doors } from './Doors'

export function Game() {
  const g = useGame()
  const r = g.activeRound
  const last = g.rounds.find((x) => phase(x, g.now) === 'settled')
  if (!r)
    return (
      <div className="game-grid">
        <OpenRound />
        {last ? <Result round={last} /> : <div className="card empty">No rounds played yet.</div>}
      </div>
    )
  return (
    <div className="stack">
      <RoundBar round={r} />
      <div className="game-grid">
        <Doors round={r} />
        <Side round={r} />
      </div>
      <BetsTable round={r} />
    </div>
  )
}

/* ---------- open a round ---------- */
function OpenRound() {
  const g = useGame()
  const [join, setJoin] = useState(10)
  const [play, setPlay] = useState(30)
  const [ref, setRef] = useState<string | null>(null)
  const [picking, setPicking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const playing = EMPLOYEES.filter((e) => g.players[e.id]?.optedIn).length
  const open = async () => {
    if (!ref) return
    setBusy(true)
    setErr(await g.openRound({ joinMin: join, playMin: play, refereeId: ref }))
    setBusy(false)
  }
  return (
    <div className="card stack">
      <div>
        <h2>Open a new round</h2>
        <p className="muted small">Everyone gets a join window to place bets. Then the watcher tracks both washrooms until the first person comes out.</p>
      </div>
      <label className="field">
        Join window (betting open)
        <Seg value={join} set={setJoin} opts={[5, 10, 15]} fmt={(v) => `${v} min`} />
      </label>
      <label className="field">
        Playing time (someone must go in within)
        <Seg value={play} set={setPlay} opts={[15, 30, 60, 120]} fmt={(v) => (v < 60 ? `${v} min` : `${v / 60} hr`)} />
      </label>
      <div className="field">
        <span>Watcher (referee, can’t bet this round)</span>
        <button className="btn block picker-btn" onClick={() => setPicking(true)}>
          {ref ? <Who id={ref} me={g.me} size={28} /> : <span className="muted">Choose who watches the doors</span>}
        </button>
      </div>
      <div className="timeline small muted">
        <span>Now</span>
        <span className="tl-bar"><i style={{ flex: join }}>Betting</i><b style={{ flex: play }}>Watching</b></span>
        <span>+{join + play} min</span>
      </div>
      <button className="btn gold block" disabled={!ref || playing < 2 || busy} onClick={open}>
        Open round
      </button>
      {!ref && playing >= 2 && <p className="small muted">Choose a watcher to open the round.</p>}
      {playing < 2 && (
        <p className="small neg">
          {playing} of 2 players so far. Signing in isn’t enough: at least 2 people need to turn on “in the game” on
          the <a href="#players" style={{ color: 'inherit' }}>Players tab</a>.
        </p>
      )}
      {err && <p className="small neg">{err}</p>}
      {picking && (
        <PersonPicker
          title="Who will watch the washrooms?"
          onClose={() => setPicking(false)}
          onPick={(id) => { setRef(id); setPicking(false) }}
        />
      )}
    </div>
  )
}

function Seg<T extends number | string>({ value, set, opts, fmt }: { value: T; set: (v: T) => void; opts: T[]; fmt: (v: T) => string }) {
  return (
    <div className="seg">
      {opts.map((o) => (
        <button key={String(o)} type="button" aria-pressed={o === value} onClick={() => set(o)}>
          {fmt(o)}
        </button>
      ))}
    </div>
  )
}

/* ---------- live round header ---------- */
function RoundBar({ round }: { round: Round }) {
  const g = useGame()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const act = async (fn: () => Promise<string | null>) => {
    setBusy(true)
    setErr(await fn())
    setBusy(false)
  }
  const ph = phase(round, g.now)
  const pot = g.bets.filter((b) => b.roundId === round.id).reduce((a, b) => a + b.stake, 0)
  const ft = firstTrip(round)
  const steps = [
    { k: 'lobby', label: 'Betting' },
    { k: 'live', label: 'Watching' },
    { k: 'settled', label: 'Result' },
  ]
  const idx = steps.findIndex((s) => s.k === ph)
  let big = '', sub = ''
  if (ph === 'lobby') { big = clock(round.joinEndsAt - g.now); sub = 'until betting closes' }
  else if (ft) { big = clock((ft.outAt ?? g.now) - ft.inAt); sub = `${shortName(nameOf(ft.personId))} is inside — first one counts` }
  else { big = clock(round.playEndsAt - g.now); sub = 'left for someone to go' }
  return (
    <div className="card roundbar">
      <div className="steps">
        {steps.map((s, i) => (
          <span key={s.k} className={'step' + (i < idx ? ' done' : i === idx ? ' on' : '')}>
            <i>{i + 1}</i>{s.label}
          </span>
        ))}
      </div>
      <div className="rb-main">
        <div>
          <div className="mono rb-big">{big}</div>
          <div className="muted small">{sub}</div>
        </div>
        <div className="rb-meta">
          <div><span className="dim small">Pot</span><b className="gold mono">{taka(pot)}</b></div>
          <div><span className="dim small">Host</span><b>{shortName(nameOf(round.hostId))}</b></div>
          <div><span className="dim small">Watcher</span><b>{shortName(nameOf(round.refereeId))}</b></div>
          <div><span className="dim small">Window</span><b className="mono">{timeOf(round.createdAt)}–{timeOf(round.playEndsAt)}</b></div>
        </div>
      </div>
      {g.me === round.hostId && (
        <div className="row cancel">
          {ph === 'lobby' && <button className="btn small" disabled={busy} onClick={() => act(() => g.closeBetting(round.id))}>Close betting now</button>}
          <button className="btn ghost small" disabled={busy} onClick={() => act(() => g.cancelRound(round.id))}>Cancel round</button>
          {err && <span className="small neg">{err}</span>}
        </div>
      )}
    </div>
  )
}

/* ---------- side panel: bet slip / my bet / watcher note ---------- */
function Side({ round }: { round: Round }) {
  const g = useGame()
  const ph = phase(round, g.now)
  const mine = g.bets.find((b) => b.roundId === round.id && b.userId === g.me)
  if (g.me === round.refereeId)
    return (
      <div className="card stack watcher">
        <span className="badge gold">You’re the watcher</span>
        <h2>Keep an eye on both doors</h2>
        <ol className="muted small steps-list">
          <li>When a player walks into a washroom, tap <b>Someone went in</b> on that door and pick them.</li>
          <li>When they walk out, tap <b>Came out</b>. Time is recorded to the second.</li>
          <li>The first person in decides the round. Others are still timed for the stats.</li>
        </ol>
        {ph === 'lobby' && <p className="small">Buttons unlock when betting closes in <b className="mono">{clock(round.joinEndsAt - g.now)}</b>.</p>}
      </div>
    )
  if (ph === 'lobby') return <BetSlip round={round} />
  return (
    <div className="card stack">
      <span className="badge no">Bets locked</span>
      {mine ? (
        <>
          <h3>Your bet</h3>
          <Who id={mine.pick} sub={mine.pick === 'nobody' ? 'Nobody goes in time' : `${mins(mine.minutes)} · ${mine.washroom ? 'Washroom ' + mine.washroom : 'any washroom'}`} />
          <p className="row between"><span className="muted">Stake</span><b className="mono gold">{taka(mine.stake)}</b></p>
        </>
      ) : (
        <p className="muted">You didn’t bet this round. Watch the doors live.</p>
      )}
    </div>
  )
}

function BetSlip({ round }: { round: Round }) {
  const g = useGame()
  const mine = g.bets.find((b) => b.roundId === round.id && b.userId === g.me)
  const [pick, setPick] = useState<string | null>(mine?.pick ?? null)
  const [minutes, setMinutes] = useState(mine?.minutes || 5)
  const [wr, setWr] = useState<Washroom | null>(mine?.washroom ?? null)
  const [stake, setStake] = useState(mine?.stake ?? 20)
  const [q, setQ] = useState('')
  const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const targets = useMemo(
    () => EMPLOYEES.filter((e) => g.players[e.id]?.optedIn && e.id !== g.me && e.id !== round.refereeId && e.name.toLowerCase().includes(q.toLowerCase())),
    [g.players, g.me, round.refereeId, q],
  )
  const submit = async () => {
    if (!pick) return setMsg({ t: 'Pick someone first.', bad: true })
    if (pick !== 'nobody' && !(minutes > 0 && minutes <= 90)) return setMsg({ t: 'Time guess must be 0.5–90 min.', bad: true })
    if (!(stake >= 5 && stake <= 10000)) return setMsg({ t: 'Stake must be ৳5–৳10,000.', bad: true })
    setBusy(true)
    const err = await g.placeBet({ roundId: round.id, pick, minutes: pick === 'nobody' ? 0 : minutes, washroom: pick === 'nobody' ? null : wr, stake })
    setBusy(false)
    setMsg(err ? { t: err, bad: true } : { t: mine ? 'Bet updated.' : 'Bet placed. Good luck!' })
  }
  return (
    <div className="card stack slip">
      <div className="row between">
        <h2>Your bet slip</h2>
        {mine && <span className="badge go">Bet placed</span>}
      </div>
      <div className="field">
        <span>1. Who goes first?</span>
        <input className="input" placeholder="Search employee" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="pick-grid">
          {!q && (
            <button className={'pcard' + (pick === 'nobody' ? ' sel' : '')} onClick={() => setPick('nobody')}>
              <Avatar id="nobody" size={40} />
              <span>Nobody</span>
            </button>
          )}
          {targets.map((e) => (
            <button key={e.id} className={'pcard' + (pick === e.id ? ' sel' : '')} onClick={() => setPick(e.id)} title={e.name}>
              <Avatar id={e.id} size={40} />
              <span>{shortName(e.name)}</span>
            </button>
          ))}
        </div>
      </div>
      {pick !== 'nobody' && (
        <>
          <label className="field">
            2. How long will they stay?
            <div className="stepper">
              <button type="button" className="btn" onClick={() => setMinutes((m) => Math.max(0.5, +(m - 0.5).toFixed(1)))} aria-label="Less">−</button>
              <input className="input mono" type="number" step="0.5" min="0.5" max="90" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} />
              <span className="muted">min</span>
              <button type="button" className="btn" onClick={() => setMinutes((m) => Math.min(90, +(m + 0.5).toFixed(1)))} aria-label="More">+</button>
            </div>
          </label>
          <label className="field">
            3. Which washroom? <span className="dim small" style={{ fontWeight: 500 }}>Right guess = 1.5× share</span>
            <Seg value={wr ?? 0} set={(v) => setWr(v ? (v as Washroom) : null)} opts={[0, 1, 2]} fmt={(v) => (v ? `Washroom ${v}` : 'Skip')} />
          </label>
        </>
      )}
      <div className="field">
        <span>{pick === 'nobody' ? '2.' : '4.'} Stake</span>
        <div className="row">
          {[10, 20, 50, 100].map((s) => (
            <button key={s} type="button" className="chip" aria-pressed={stake === s} onClick={() => setStake(s)}>৳{s}</button>
          ))}
          <input className="input mono" style={{ width: 110 }} type="number" min="5" step="5" value={stake} onChange={(e) => setStake(Number(e.target.value))} aria-label="Custom stake" />
        </div>
      </div>
      <button className="btn gold block" onClick={submit} disabled={busy}>
        {pick ? `${mine ? 'Update' : 'Bet'} ${taka(stake)} on ${pick === 'nobody' ? 'Nobody' : shortName(nameOf(pick))}` : 'Place bet'}
      </button>
      {msg && <p className={'small ' + (msg.bad ? 'neg' : 'pos')}>{msg.t}</p>}
    </div>
  )
}

/* ---------- bets list & result ---------- */
function BetsTable({ round, result }: { round: Round; result?: boolean }) {
  const g = useGame()
  const s = settle(round, g.bets, g.now)
  const rows = g.bets.filter((b) => b.roundId === round.id).sort((a, b) => (result ? s.net[b.id] - s.net[a.id] : b.at - a.at))
  return (
    <div className="card">
      <div className="row between" style={{ marginBottom: 8 }}>
        <h2>{result ? 'Payouts' : 'Bets this round'}</h2>
        <span className="muted small">{rows.length} bets · pot <b className="gold mono">{taka(s.pot)}</b></span>
      </div>
      {rows.length ? (
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr><th>Bettor</th><th>Picked</th><th className="n hide-sm">Time</th><th className="n hide-sm">Washroom</th><th className="n">Stake</th>{result && <th className="n">Result</th>}</tr>
            </thead>
            <tbody>
              {rows.map((b) => (
                <tr key={b.id}>
                  <td><Who id={b.userId} me={g.me} size={30} short /></td>
                  <td>{b.pick === 'nobody' ? 'Nobody' : shortName(nameOf(b.pick))}</td>
                  <td className="n mono hide-sm">{b.pick === 'nobody' ? '—' : mins(b.minutes)}</td>
                  <td className="n hide-sm">{b.washroom ?? '—'}</td>
                  <td className="n mono">{taka(b.stake)}</td>
                  {result && (
                    <td className={'n mono ' + (s.net[b.id] > 0.5 ? 'pos' : s.net[b.id] < -0.5 ? 'neg' : '')}>
                      {s.refunded ? 'refund' : signedTaka(s.net[b.id])}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="empty">No bets yet{result ? '.' : ' — be the first.'}</p>
      )}
    </div>
  )
}

function Result({ round }: { round: Round }) {
  const g = useGame()
  const s = settle(round, g.bets, g.now)
  const o = s.outcome!
  const top = [...s.winners].sort((a, b) => s.net[b.id] - s.net[a.id])[0]
  return (
    <div className="stack">
      <div className="card result">
        <span className="badge">Last round · {timeOf(round.createdAt)}</span>
        <div className="result-main">
          <Avatar id={o.who} size={84} />
          <div>
            <h1>{o.who === 'nobody' ? 'Nobody went!' : `${nameOf(o.who)} went first`}</h1>
            {o.who !== 'nobody' && (
              <p className="muted">Stayed <b className="mono" style={{ color: 'var(--ink)' }}>{mins(o.minutes)}</b> in Washroom {o.washroom}</p>
            )}
          </div>
        </div>
        <p className="small">
          {s.refunded ? 'No one called it — every stake was refunded.' : top ? <>Top winner: <b>{nameOf(top.userId)}</b> <span className="pos mono">{signedTaka(s.net[top.id])}</span></> : 'No bets were placed.'}
        </p>
      </div>
      <BetsTable round={round} result />
    </div>
  )
}

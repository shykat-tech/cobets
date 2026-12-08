import { useEffect, useMemo, useRef, useState } from 'react'
import { Avatar, Empty, Hero, nameOf, PersonPicker, Who } from '../components/common'
import { Ball, type BallState } from '../components/Ball'
import { Coin, Confetti } from '../components/Scene'
import { EMPLOYEES, shortName } from '../data/employees'
import { clock, firstTrip, mins, phase, settle, signedTaka, taka, timeOf } from '../game/rules'
import { useGame } from '../game/firebaseStore'
import { hasJoined, WASHROOMS, wrName } from '../game/labels'
import type { Round, Washroom } from '../game/types'
import { Doors } from './Doors'

export function Game() {
  const g = useGame()
  const r = g.activeRound
  const last = g.rounds.find((x) => phase(x, g.now) === 'settled')
  const [mood, react] = useMood()
  if (!r)
    return (
      <>
        <div className="game-grid even">
          <section className="hero start-hero">
            <Ball className="scene-ball" size={260} state={mood.state} />
            <div className="hero-copy">
              <span className="label">No round running</span>
              <h1>Roll the<br />doors</h1>
              {mood.line && <p key={mood.n} className="hero-line">{mood.line}</p>}
            </div>
          </section>
          <OpenRound react={react} />
        </div>
        {last && <Result round={last} />}
      </>
    )
  return (
    <>
      <RoundBar round={r} />
      <div className="game-grid">
        <Doors round={r} />
        <Side round={r} />
      </div>
      <BetsTable round={r} />
    </>
  )
}

/* ---------- open a round ---------- */
/** How the start screen's ball answers a choice: a quick reaction, then a calmer mood it holds, plus a line under the title. */
type Reaction = { react: BallState; rest: BallState; line: string }
type Mood = { state: BallState; line: string | null; n: number }
type React = (r: Reaction) => void

function useMood(): [Mood, React] {
  const [mood, setMood] = useState<Mood>({ state: 'idle', line: null, n: 0 })
  const settle = useRef<number | undefined>(undefined)
  useEffect(() => () => clearTimeout(settle.current), [])
  const react: React = ({ react: now, rest, line }) => {
    clearTimeout(settle.current)
    setMood((m) => ({ state: now, line, n: m.n + 1 }))
    if (rest !== now) settle.current = window.setTimeout(() => setMood((m) => ({ ...m, state: rest })), 2200)
  }
  return [mood, react]
}

const JOIN_OPTS = [
  { v: 5, label: 'Quick', react: 'excited', rest: 'wink', line: 'Five minutes. Bet fast!' },
  { v: 10, label: 'Normal', react: 'wink', rest: 'idle', line: 'Ten minutes to place your bets.' },
  { v: 15, label: 'Relaxed', react: 'glance', rest: 'idle', line: 'No rush. Take your time to pick.' },
] as const
const PLAY_OPTS = [
  { v: 15, label: 'Sprint', react: 'alert', rest: 'glance', line: 'Fifteen minutes. Someone better move.' },
  { v: 30, label: 'Standard', react: 'glance', rest: 'idle', line: 'Half an hour. Who cracks first?' },
  { v: 60, label: 'Long haul', react: 'think', rest: 'idle', line: 'A full hour. This could take a while…' },
  { v: 120, label: 'Marathon', react: 'sleep', rest: 'sleep', line: 'Two hours? Wake me when someone goes.' },
] as const
type Opt = (typeof JOIN_OPTS)[number] | (typeof PLAY_OPTS)[number]
const dur = (v: number) => (v < 60 ? `${v} min` : `${v / 60} hr`)

function OpenRound({ react }: { react: React }) {
  const g = useGame()
  const [join, setJoin] = useState(10)
  const [play, setPlay] = useState(30)
  const [ref, setRef] = useState<string | null>(null)
  const [picking, setPicking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  // a watcher has to use the app to record trips, so offer people who have signed in at least once
  const watchers = EMPLOYEES.filter((e) => g.players[e.id])
  const random = () => {
    const pool = watchers.filter((e) => e.id !== ref)
    if (!pool.length) return
    const e = pool[Math.floor(Math.random() * pool.length)]
    setRef(e.id)
    react({ react: 'excited', rest: 'wink', line: `The dice picked ${shortName(e.name)}!` })
  }
  const choose = (id: string) => {
    setRef(id)
    setPicking(false)
    react({ react: 'notify', rest: 'wink', line: `${id === g.me ? 'You’re' : shortName(nameOf(id)) + ' is'} on door duty.` })
  }
  const open = async () => {
    if (!ref) return
    setBusy(true)
    setErr(await g.openRound({ joinMin: join, playMin: play, refereeId: ref }))
    setBusy(false)
  }
  const refEmp = EMPLOYEES.find((e) => e.id === ref)
  return (
    <div className="card open-round">
      <span className="label">Betting open for</span>
      <Tiles value={join} opts={JOIN_OPTS} set={(o) => { setJoin(o.v); react(o) }} />
      <span className="label">Wait for someone to go</span>
      <Tiles value={play} opts={PLAY_OPTS} set={(o) => { setPlay(o.v); react(o) }} />
      <span className="label">Watcher</span>
      <div className="watch-row">
        <button type="button" className={'watch-card' + (ref ? ' set' : '')} onClick={() => { setPicking(true); react({ react: 'think', rest: 'think', line: 'Who’s on door duty?' }) }}>
          {ref ? (
            <>
              <Avatar id={ref} size={50} />
              <span className="watch-txt">
                <b>{nameOf(ref)}{ref === g.me && <span className="muted"> (you)</span>}</b>
                <span className="small muted">{refEmp?.role} · can’t bet</span>
              </span>
              <span className="watch-change">CHANGE</span>
            </>
          ) : (
            <>
              <span className="watch-ph" aria-hidden>?</span>
              <span className="watch-txt">
                <b>Choose a watcher</b>
                <span className="small muted">They clock people in and out.</span>
              </span>
            </>
          )}
        </button>
        <button type="button" className="round-btn" onClick={random} disabled={!watchers.length} title="Pick a random watcher" aria-label="Pick a random watcher">
          ⚄
        </button>
      </div>
      <div className="timeline" aria-hidden>
        <i style={{ flex: join }} />
        <b style={{ flex: play }} />
      </div>
      <div className="tl-legend small muted">
        <span>Betting {dur(join)}</span>
        <span>Watching {dur(play)}</span>
        <span>Done by +{dur(join + play)}</span>
      </div>
      <button className="btn primary block big-cta" disabled={!ref || busy} onClick={open}>
        Open round →
      </button>
      {!ref && <p className="small muted" style={{ textAlign: 'center' }}>Pick a watcher to start.</p>}
      {err && <p className="small lp-err">{err}</p>}
      {picking && (
        <PersonPicker
          title="Who will guard the doors?"
          people={watchers}
          extra={<p className="small muted" style={{ padding: '4px 12px 8px' }}>Only people who have signed in to CObets can be the watcher.</p>}
          onClose={() => { setPicking(false); if (!ref) react({ react: 'glance', rest: 'idle', line: 'Still need a watcher.' }) }}
          onPick={choose}
        />
      )}
    </div>
  )
}

function Tiles<T extends Opt>({ value, set, opts }: { value: number; set: (o: T) => void; opts: readonly T[] }) {
  return (
    <div className="pills">
      {opts.map((o) => (
        <button key={o.v} type="button" className="pill" aria-pressed={o.v === value} onClick={() => set(o)}>
          {dur(o.v)}
          <small>{o.label}</small>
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
  else if (ft) { big = clock((ft.outAt ?? g.now) - ft.inAt); sub = `${shortName(nameOf(ft.personId))} is inside. First one counts.` }
  else { big = clock(round.playEndsAt - g.now); sub = 'left for someone to go' }
  const inside = !!ft && !ft.outAt
  // someone just walked in: show the "!" for a couple of seconds, then go wide-eyed
  const mood = ph === 'lobby' ? 'glance' : inside ? (g.now - ft!.inAt < 2500 ? 'alert' : 'excited') : 'idle'
  const art = (
    <>
      <Ball size={200} state={mood} />
      {ph === 'lobby' && (
        <>
          <Coin size={36} style={{ left: '72%', top: 30 }} />
          <Coin size={28} style={{ left: '16%', top: 70, animationDelay: '.55s' }} />
        </>
      )}
    </>
  )
  return (
    <Hero
      className="roundbar"
      title={<span className="mono rb-big">{big}</span>}
      kicker={
        <span className="steps">
          {steps.map((s, i) => (
            <span key={s.k} className={'step' + (i < idx ? ' done' : i === idx ? ' on' : '')}>
              <i>{i < idx ? '✓' : i + 1}</i>{s.label}
            </span>
          ))}
        </span>
      }
      art={art}
    >
      <p>{sub}</p>
      <div className="rb-meta">
        <span>Pot <b className="mono">{taka(pot)}</b></span>
        <span>Host <b>{shortName(nameOf(round.hostId))}</b></span>
        <span>Watcher <b>{shortName(nameOf(round.refereeId))}</b></span>
        <span>Window <b className="mono">{timeOf(round.createdAt)}–{timeOf(round.playEndsAt)}</b></span>
      </div>
      {g.me === round.hostId && (
        <div className="host-acts">
          {ph === 'lobby' && <button className="btn primary" disabled={busy} onClick={() => act(() => g.closeBetting(round.id))}>Close betting now</button>}
          <button className="btn" disabled={busy} onClick={() => act(() => g.cancelRound(round.id))}>Cancel round</button>
          {err && <span className="small lp-err">{err}</span>}
        </div>
      )}
    </Hero>
  )
}

/* ---------- side panel: bet slip / my bet / watcher note ---------- */
function Side({ round }: { round: Round }) {
  const g = useGame()
  const ph = phase(round, g.now)
  const mine = g.bets.find((b) => b.roundId === round.id && b.userId === g.me)
  const inside = round.trips.some((t) => !t.outAt)
  if (g.me === round.refereeId)
    return (
      <div className="card stack watcher">
        <div className="watcher-fig">
          <Ball size={170} state={inside ? 'excited' : 'glance'} />
        </div>
        <div className="panel-title">
          <h2>Eyes on the doors</h2>
          <span className="badge gold">You’re the watcher</span>
        </div>
        <ol className="muted small steps-list">
          <li>Someone walks in: tap <b>Someone went in</b> on that door and pick them.</li>
          <li>They walk out: tap <b>Came out</b>. Timed to the second.</li>
          <li>The first person in decides the round.</li>
        </ol>
        {ph === 'lobby' && <p className="small">Buttons unlock when betting closes in <b className="mono">{clock(round.joinEndsAt - g.now)}</b>.</p>}
      </div>
    )
  if (ph === 'lobby') return <BetSlip round={round} />
  return (
    <div className="card stack">
      <div className="panel-title">
        <span className="row" style={{ gap: 12 }}>
          <Ball size={44} state={mine ? 'wink' : 'sleep'} />
          <h2>Your bet</h2>
        </span>
        <span className="badge warn">Bets locked</span>
      </div>
      {mine ? (
        <div className="my-bet">
          <Who id={mine.pick} sub={mine.pick === 'nobody' ? 'Nobody goes in time' : `${mins(mine.minutes)} · ${mine.washroom ? wrName(mine.washroom) + ' door' : 'any door'}`} />
          <b className="mono">{taka(mine.stake)}</b>
        </div>
      ) : (
        <Empty>You sat this one out. Watch the doors.</Empty>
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
    () =>
      EMPLOYEES.filter(
        (e) => e.id !== g.me && e.id !== round.refereeId && e.name.toLowerCase().includes(q.toLowerCase()),
      ),
    [g.me, round.refereeId, q],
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
    <div className="card slip">
      <div className="panel-title">
        <h2>Place your bet</h2>
        {mine && <span className="badge bet">Bet placed</span>}
      </div>
      <span className="label">Who goes first?</span>
      <input className="input" placeholder="Search employee" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="pick-grid">
        {!q && (
          <button className={'pcard' + (pick === 'nobody' ? ' sel' : '')} onClick={() => setPick('nobody')} aria-pressed={pick === 'nobody'}>
            <Avatar id="nobody" size={44} />
            <span>Nobody</span>
          </button>
        )}
        {targets.map((e) => (
          <button key={e.id} className={'pcard' + (pick === e.id ? ' sel' : '')} onClick={() => setPick(e.id)} title={e.name} aria-pressed={pick === e.id}>
            <Avatar id={e.id} size={44} live={hasJoined(g.players, e.id)} />
            <span>{shortName(e.name)}</span>
          </button>
        ))}
      </div>
      {pick !== 'nobody' && (
        <>
          <span className="label">How long inside?</span>
          <div className="stepper">
            <button type="button" className="btn" onClick={() => setMinutes((m) => Math.max(0.5, +(m - 0.5).toFixed(1)))} aria-label="Less">−</button>
            <input className="input mono" type="number" step="0.5" min="0.5" max="90" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} aria-label="Minutes inside" />
            <span className="muted">min</span>
            <button type="button" className="btn" onClick={() => setMinutes((m) => Math.min(90, +(m + 0.5).toFixed(1)))} aria-label="More">+</button>
          </div>
          <span className="label">Which door? Right door pays 1.5×</span>
          <div className="pills">
            {WASHROOMS.map((w) => (
              <button key={w.n} type="button" className="pill" aria-pressed={wr === w.n} onClick={() => setWr(w.n)}>{w.name}</button>
            ))}
            <button type="button" className="pill" aria-pressed={wr === null} onClick={() => setWr(null)}>No idea</button>
          </div>
        </>
      )}
      <span className="label">Stake</span>
      <div className="pills">
        {[10, 20, 50, 100].map((v) => (
          <button key={v} type="button" className="pill" aria-pressed={stake === v} onClick={() => setStake(v)}>৳{v}</button>
        ))}
        <input className="input mono" style={{ width: 120, minHeight: 54 }} type="number" min="5" step="5" value={stake} onChange={(e) => setStake(Number(e.target.value))} aria-label="Custom stake" />
      </div>
      <button className="btn primary block big-cta" onClick={submit} disabled={busy}>
        {pick ? `${mine ? 'Update' : 'Bet'} ${taka(stake)} on ${pick === 'nobody' ? 'Nobody' : shortName(nameOf(pick))}` : 'Pick someone'}
      </button>
      {msg && <p className={'small ' + (msg.bad ? 'lp-err' : 'pos')} role="status">{msg.t}</p>}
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
      <div className="panel-title" style={{ marginBottom: 8 }}>
        <h2>{result ? 'Payouts' : 'All bets'}</h2>
        <span className="muted small">{rows.length} bet{rows.length === 1 ? '' : 's'} · pot <b className="gold mono">{taka(s.pot)}</b></span>
      </div>
      {rows.length ? (
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr><th>Bettor</th><th>Picked</th><th className="n hide-sm">Time</th><th className="n hide-sm">Door</th><th className="n">Stake</th>{result && <th className="n">Result</th>}</tr>
            </thead>
            <tbody>
              {rows.map((b) => (
                <tr key={b.id}>
                  <td><Who id={b.userId} me={g.me} size={30} short /></td>
                  <td>{b.pick === 'nobody' ? 'Nobody' : shortName(nameOf(b.pick))}</td>
                  <td className="n mono hide-sm">{b.pick === 'nobody' ? '—' : mins(b.minutes)}</td>
                  <td className="n hide-sm">{b.washroom ? wrName(b.washroom) : '—'}</td>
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
        <Empty>{result ? 'Nobody bet on this one.' : 'No bets yet. Be the first.'}</Empty>
      )}
    </div>
  )
}

function Result({ round }: { round: Round }) {
  const g = useGame()
  const s = settle(round, g.bets, g.now)
  const o = s.outcome!
  const top = [...s.winners].sort((a, b) => s.net[b.id] - s.net[a.id])[0]
  const nobody = o.who === 'nobody'
  return (
    <div className="game-grid">
      <section className="hero result-hero">
        {!nobody && <Confetti n={22} height={520} />}
        <Ball className="result-ball" size={220} state={nobody ? 'sleep' : 'notify'} />
        <div className="hero-copy">
          <span className="label">Last round · {timeOf(round.createdAt)}</span>
          <div className="result-who">
            {!nobody && <Avatar id={o.who} size={56} />}
            <h1>{nobody ? 'Nobody went!' : `${shortName(nameOf(o.who))} went first`}</h1>
          </div>
          <div className="row">
            {!nobody && <span className="badge go mono">⏱ {mins(o.minutes)}</span>}
            {!nobody && <span className="badge">{wrName(o.washroom)} door</span>}
          </div>
          <p className="small">
            {s.refunded ? 'No one called it. Every stake was refunded.' : top ? <>Top winner: <b>{nameOf(top.userId)}</b> <span className="pos mono">{signedTaka(s.net[top.id])}</span></> : 'No bets were placed.'}
          </p>
        </div>
      </section>
      <BetsTable round={round} result />
    </div>
  )
}

import { useState } from 'react'
import { PersonPicker, Who } from '../components/common'
import { EMPLOYEES } from '../data/employees'
import { useGame } from '../game/firebaseStore'
import { firebaseConfigured, OFFICE_DOMAIN } from '../lib/firebase'
import { Doors } from './Doors'

export function Login() {
  const g = useGame()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const checking = g.authStatus === 'starting' || g.authStatus === 'checking'
  const go = async () => {
    setBusy(true)
    setErr(await g.signIn())
    setBusy(false)
  }
  const error = err ?? g.authError
  if (g.authStatus === 'claiming') return <Claim />
  return (
    <div className="login">
      <div className="login-card card">
        <div className="brand-lg">
          <span className="logo">🚻</span>
          <h1>Loo Bets</h1>
        </div>
        {g.deniedEmail ? (
          <>
            <h2>This game is only for COdesign team members</h2>
            <p className="muted">
              <b style={{ color: 'var(--ink)' }}>{g.deniedEmail}</b> isn’t a @{OFFICE_DOMAIN} account. Sign in with your COdesign Google
              account instead.
            </p>
          </>
        ) : (
          <p className="muted">
            COdesign’s office washroom prediction game. Bet on who goes first and how long they stay. Sign in with your @{OFFICE_DOMAIN} Google
            account.
          </p>
        )}
        <div className="login-doors" aria-hidden>
          <Doors preview />
        </div>
        {firebaseConfigured ? (
          <button className="btn primary block" onClick={go} disabled={busy || checking}>
            <GoogleG /> {checking ? 'Signing in…' : g.deniedEmail ? 'Try another Google account' : 'Continue with Google'}
          </button>
        ) : (
          <p className="small neg">Firebase isn’t set up yet. Copy .env.example to .env and fill in the web config.</p>
        )}
        {error && <p className="small neg">{error}</p>}
      </div>
    </div>
  )
}

/** First sign-in: link this Google account to a name on the office list (once). */
function Claim() {
  const g = useGame()
  const [picking, setPicking] = useState(false)
  const [pick, setPick] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const free = EMPLOYEES.filter((e) => !g.claimed.has(e.id))
  const confirm = async () => {
    if (!pick) return
    setBusy(true)
    setErr(await g.claim(pick))
    setBusy(false)
  }
  return (
    <div className="login">
      <div className="login-card card">
        <div className="brand-lg">
          <span className="logo">🚻</span>
          <h1>Loo Bets</h1>
        </div>
        <h2>Welcome! Which one is you?</h2>
        <p className="muted">Pick your name from the office list. This links your Google account to it for good, so choose carefully.</p>
        {pick ? (
          <>
            <div className="card" style={{ background: 'var(--card2)' }}>
              <Who id={pick} sub={EMPLOYEES.find((e) => e.id === pick)?.role} size={48} />
            </div>
            <button className="btn gold block" onClick={confirm} disabled={busy}>Yes, that’s me</button>
            <button className="btn ghost block" onClick={() => { setPick(null); setErr(null) }} disabled={busy}>Pick a different name</button>
          </>
        ) : (
          <button className="btn primary block" onClick={() => setPicking(true)}>Find my name</button>
        )}
        {err && <p className="small neg">{err}</p>}
        <button className="btn ghost small" onClick={() => void g.signOut()}>Use a different Google account</button>
      </div>
      {picking && (
        <PersonPicker
          title="Which one is you?"
          people={free}
          initialQuery={g.googleName?.split(/\s+/)[0] ?? ''}
          onClose={() => setPicking(false)}
          onPick={(id) => { setPick(id); setPicking(false) }}
        />
      )}
    </div>
  )
}

function GoogleG() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}

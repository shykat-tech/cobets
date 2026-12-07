import { useEffect, useState } from 'react'
import { Avatar, nameOf } from './components/common'
import { shortName } from './data/employees'
import { phase } from './game/rules'
import { GameProvider, useGame } from './game/firebaseStore'
import './app.css'
import { Game } from './screens/Game'
import { Login } from './screens/Login'
import { History, Leaderboard, Players } from './screens/Stats'

const TABS = [
  { k: 'game', label: 'Game' },
  { k: 'leaderboard', label: 'Leaderboard' },
  { k: 'players', label: 'Players' },
  { k: 'history', label: 'History' },
] as const
type Tab = (typeof TABS)[number]['k']

function readTab(): Tab {
  const h = location.hash.slice(1)
  return (TABS.some((t) => t.k === h) ? h : 'game') as Tab
}

function Shell() {
  const g = useGame()
  const [tab, setTab] = useState<Tab>(readTab)
  useEffect(() => {
    const on = () => setTab(readTab())
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  const banner = !g.online && <div className="banner" role="status">You’re offline. Showing the last data we had; changes won’t save until you reconnect.</div>
  // While Firebase restores a saved sign-in (and looks up who you are), show a splash, not the login page.
  if (g.authStatus === 'starting' || g.authStatus === 'checking')
    return (
      <>
        {banner}
        <div className="login" role="status" aria-label="Loading">
          <div className="splash">
            <div className="brand-lg">
              <span className="logo">🚻</span>
              <h1>CObets</h1>
            </div>
            <p className="muted small">Loading…</p>
          </div>
        </div>
      </>
    )
  if (!g.me)
    return (
      <>
        {banner}
        <Login />
      </>
    )
  const live = g.activeRound && phase(g.activeRound, g.now)
  return (
    <>
      {banner}
      <header className="top">
        <div className="wrap top-in">
          <a className="brand" href="#game">
            <span className="logo">🚻</span> CObets
          </a>
          <nav className="tabs" aria-label="Sections">
            {TABS.map((t) => (
              <a key={t.k} href={'#' + t.k} aria-current={tab === t.k ? 'page' : undefined}>
                {t.label}
                {t.k === 'game' && live && <i className={'dot ' + live} />}
              </a>
            ))}
          </nav>
          <div className="me">
            <Avatar id={g.me} size={34} />
            <span className="hide-sm">{shortName(nameOf(g.me))}</span>
            <button className="btn ghost small" onClick={() => void g.signOut()}>Sign out</button>
          </div>
        </div>
      </header>
      <main className="wrap page">
        {g.dataStatus !== 'ready' ? (
          <Loading />
        ) : (
          <>
            {tab === 'game' && <Game />}
            {tab === 'leaderboard' && <Leaderboard />}
            {tab === 'players' && <Players />}
            {tab === 'history' && <History />}
          </>
        )}
      </main>
      <footer className="wrap foot small dim">
        <span>The app only keeps score; settle up in cash or cha.</span>
      </footer>
    </>
  )
}

function Loading() {
  const g = useGame()
  if (g.dataStatus === 'loading') return <div className="card empty">Loading the game…</div>
  return (
    <div className="card empty stack" style={{ justifyItems: 'center' }}>
      <p className="neg">{g.dataStatus === 'error' ? g.dataError : 'This is taking longer than usual. Check your connection.'}</p>
      <button className="btn small" onClick={() => location.reload()}>Reload</button>
    </div>
  )
}

export default function App() {
  return (
    <GameProvider>
      <Shell />
    </GameProvider>
  )
}

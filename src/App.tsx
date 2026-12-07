import { useEffect, useState } from 'react'
import { Avatar, nameOf } from './components/common'
import { shortName } from './data/employees'
import { phase } from './game/rules'
import { GameProvider, useGame } from './game/store'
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
  if (!g.me) return <Login />
  const live = g.activeRound && phase(g.activeRound, g.now)
  return (
    <>
      <header className="top">
        <div className="wrap top-in">
          <a className="brand" href="#game">
            <span className="logo">🚻</span> Loo Bets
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
            <button className="btn ghost small" onClick={g.signOut}>Sign out</button>
          </div>
        </div>
      </header>
      <main className="wrap page">
        {tab === 'game' && <Game />}
        {tab === 'leaderboard' && <Leaderboard />}
        {tab === 'players' && <Players />}
        {tab === 'history' && <History />}
      </main>
      <footer className="wrap foot small dim">
        <span>UI preview with sample data — sign-in and sync are simulated. The app only keeps score; settle up in cash or cha.</span>
        <button className="btn ghost small" onClick={g.resetDemo}>Reset sample data</button>
      </footer>
    </>
  )
}

export default function App() {
  return (
    <GameProvider>
      <Shell />
    </GameProvider>
  )
}

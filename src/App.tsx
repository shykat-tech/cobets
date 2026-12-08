import { useEffect, useRef, useState } from 'react'
import { Ball } from './components/Ball'
import { Avatar, Logo, nameOf } from './components/common'
import { EMPLOYEES, shortName } from './data/employees'
import { phase } from './game/rules'
import { GameProvider, useGame } from './game/firebaseStore'
import { useFavicon } from './lib/favicon'
import './app.css'
import { Game } from './screens/Game'
import { Login, LoginSplash } from './screens/Login'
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
  const [menu, setMenu] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const on = () => {
      setTab(readTab())
      setMenu(false)
    }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  const live = g.activeRound && phase(g.activeRound, g.now)
  // the logo and the tab icon react to the game: watching while bets are open, wide-eyed while someone is inside
  const mood = !live ? 'idle' : live === 'lobby' ? 'glance' : g.activeRound!.trips.some((t) => !t.outAt) ? 'excited' : 'idle'
  useFavicon(g.me ? mood : 'idle')
  // phone menu: close on a tap outside it or on Escape
  useEffect(() => {
    if (!menu) return
    const down = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(false)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu(false)
    }
    document.addEventListener('pointerdown', down)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', down)
      document.removeEventListener('keydown', key)
    }
  }, [menu])
  const banner = !g.online && <div className="banner" role="status">You’re offline. Showing the last data we had; changes won’t save until you reconnect.</div>
  // While Firebase restores a saved sign-in (and looks up who you are), show a splash, not the login page.
  if (g.authStatus === 'starting' || g.authStatus === 'checking')
    return (
      <>
        {banner}
        <LoginSplash />
      </>
    )
  if (!g.me)
    return (
      <>
        {banner}
        <Login />
      </>
    )
  return (
    <div className="shell">
      {banner}
      <header className="top">
        <div className="wrap top-in">
          <a className="brand" href="#game">
            <Logo d={26} mood={mood} />
          </a>
          <nav className="tabs" aria-label="Sections">
            {TABS.map((t) => (
              <a key={t.k} href={'#' + t.k} aria-current={tab === t.k ? 'page' : undefined}>
                <TabIcon k={t.k} />
                {t.label}
                {t.k === 'game' && live && <i className={'dot ' + live} aria-label={live === 'live' ? 'Round live' : 'Betting open'} />}
              </a>
            ))}
          </nav>
          <div className="me">
            <Avatar id={g.me} size={40} />
            <span className="hide-sm">{shortName(nameOf(g.me))}</span>
            <button className="btn danger" onClick={() => void g.signOut()}>Sign out</button>
          </div>
          {/* phones: the avatar opens a menu holding the sections and sign-out */}
          <div className="me-menu" ref={menuRef}>
            <button type="button" className="me-btn" aria-expanded={menu} aria-controls="phone-menu" aria-label="Menu" onClick={() => setMenu((m) => !m)}>
              <Avatar id={g.me} size={40} />
              {live && <i className={'dot ' + live} aria-hidden />}
            </button>
            {menu && (
              <div className="menu-panel" id="phone-menu">
                <div className="menu-who">
                  <Avatar id={g.me} size={44} />
                  <span>
                    <b>{nameOf(g.me)}</b>
                    <span className="small muted">{EMPLOYEES.find((e) => e.id === g.me)?.role}</span>
                  </span>
                </div>
                <nav className="menu-nav" aria-label="Sections">
                  {TABS.map((t) => (
                    <a key={t.k} href={'#' + t.k} aria-current={tab === t.k ? 'page' : undefined} onClick={() => setMenu(false)}>
                      <TabIcon k={t.k} />
                      {t.label}
                      {t.k === 'game' && live && <i className={'dot ' + live} aria-label={live === 'live' ? 'Round live' : 'Betting open'} />}
                    </a>
                  ))}
                </nav>
                <button className="btn danger block" onClick={() => void g.signOut()}>Sign out</button>
              </div>
            )}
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
      <footer className="wrap foot small muted">We only keep score. Settle up in cash or cha.</footer>
    </div>
  )
}

/** Line icons for the tabs (shown on the phone bottom bar, and beside the label on desktop). */
function TabIcon({ k }: { k: Tab }) {
  const p = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }
  if (k === 'game') return <svg {...p}><rect x="5" y="3" width="14" height="18" rx="2" /><circle cx="15" cy="12" r="1" fill="currentColor" /></svg>
  if (k === 'leaderboard') return <svg {...p}><path d="M4 20V13h5v7M9 20V8h6v12M15 20v-9h5v9M3 20h18" /></svg>
  if (k === 'players') return <svg {...p}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5" /><circle cx="17" cy="9" r="2.5" /><path d="M17.5 14.5c2 .4 3.4 2 4 4.5" /></svg>
  return <svg {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
}

function Loading() {
  const g = useGame()
  return (
    <div className="hero" style={{ display: 'grid', justifyItems: 'center', gap: 12, padding: '40px 20px' }} role="status">
      <Ball state={g.dataStatus === 'loading' ? 'think' : 'alert'} size={110} />
      {g.dataStatus === 'loading' ? (
        <p className="muted">Loading the game…</p>
      ) : (
        <>
          <p className="muted">{g.dataStatus === 'error' ? g.dataError : 'This is taking longer than usual. Check your connection.'}</p>
          <button className="btn" onClick={() => location.reload()}>Reload</button>
        </>
      )}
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

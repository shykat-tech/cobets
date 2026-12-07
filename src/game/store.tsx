/* eslint-disable react-refresh/only-export-components */
// Mock game store for the UI phase.
// Same actions the Firebase version will expose — only this file changes when we connect Firestore + Auth.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { EMPLOYEES } from '../data/employees'
import type { Bet, PlayerPrefs, Round, Washroom } from './types'
import { phase } from './rules'

interface State {
  players: Record<string, PlayerPrefs>
  rounds: Round[]
  bets: Bet[]
}

const KEY = 'loo-bets-demo-v1'
const ME_KEY = 'loo-bets-me'
const uid = () => Math.random().toString(36).slice(2, 10)
const MIN = 60000

function seed(): State {
  const ids = EMPLOYEES.map((e) => e.id)
  const players: Record<string, PlayerPrefs> = {}
  ids.forEach((id, i) => (players[id] = { optedIn: i % 4 !== 3 }))
  const now = Date.now()
  const rounds: Round[] = []
  const bets: Bet[] = []
  const pick = (n: number) => ids[n % ids.length]
  // three finished sample rounds so the leaderboard and stats have something to show
  const samples = [
    { ago: 26 * 60, goer: pick(6), wr: 1 as Washroom, stay: 4.2, ref: pick(13) },
    { ago: 5 * 60, goer: pick(15), wr: 2 as Washroom, stay: 7.5, ref: pick(16) },
    { ago: 90, goer: pick(6), wr: 2 as Washroom, stay: 3.1, ref: pick(22) },
  ]
  samples.forEach((s, k) => {
    const start = now - s.ago * MIN
    const r: Round = {
      id: 'r' + k,
      hostId: pick(27),
      refereeId: s.ref,
      createdAt: start,
      joinEndsAt: start + 10 * MIN,
      playEndsAt: start + 40 * MIN,
      trips: [{ id: uid(), personId: s.goer, washroom: s.wr, inAt: start + 18 * MIN, outAt: start + (18 + s.stay) * MIN }],
    }
    rounds.push(r)
    const bettors = [27, 1, 9, 24, 29, 18, 3, 11].map(pick).filter((b) => b !== s.ref)
    bettors.forEach((b, i) => {
      const options = [s.goer, pick(6), pick(15), pick(19), 'nobody'].filter((p) => p !== b)
      const p = options[(i + k) % options.length]
      bets.push({
        id: r.id + '_' + b,
        roundId: r.id,
        userId: b,
        pick: p,
        minutes: p === 'nobody' ? 0 : 2 + ((i * 3 + k) % 8),
        washroom: i % 3 === 0 ? null : (((i + k) % 2) + 1) as Washroom,
        stake: [20, 50, 10, 20, 100, 30, 20, 50][i],
        at: start + (2 + i) * MIN,
      })
    })
  })
  return { players, rounds: rounds.reverse(), bets }
}

function load(): State {
  try {
    const s = localStorage.getItem(KEY)
    if (s) return JSON.parse(s)
  } catch { /* storage unavailable */ }
  return seed()
}

interface Store extends State {
  me: string | null
  now: number
  signIn: (employeeId: string) => void
  signOut: () => void
  setOptIn: (on: boolean) => void
  openRound: (o: { joinMin: number; playMin: number; refereeId: string }) => string
  cancelRound: (roundId: string) => void
  closeBetting: (roundId: string) => void
  placeBet: (b: { roundId: string; pick: string; minutes: number; washroom: Washroom | null; stake: number }) => string | null
  tripIn: (roundId: string, personId: string, washroom: Washroom) => void
  tripOut: (roundId: string, tripId: string) => void
  resetDemo: () => void
  activeRound: Round | undefined
}

const Ctx = createContext<Store | null>(null)

export function GameProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(load)
  const [me, setMe] = useState<string | null>(() => {
    try { return localStorage.getItem(ME_KEY) } catch { return null }
  })
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  // persist + sync between browser tabs (stand-in for Firestore realtime)
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* ignore */ }
  }, [state])
  useEffect(() => {
    const on = (e: StorageEvent) => {
      if (e.key === KEY && e.newValue) setState(JSON.parse(e.newValue))
    }
    window.addEventListener('storage', on)
    return () => window.removeEventListener('storage', on)
  }, [])

  const signIn = useCallback((id: string) => {
    setMe(id)
    try { localStorage.setItem(ME_KEY, id) } catch { /* ignore */ }
  }, [])
  const signOut = useCallback(() => {
    setMe(null)
    try { localStorage.removeItem(ME_KEY) } catch { /* ignore */ }
  }, [])

  const activeRound = useMemo(
    () => state.rounds.find((r) => ['lobby', 'live'].includes(phase(r, now))),
    [state.rounds, now],
  )

  const store: Store = {
    ...state,
    me,
    now,
    activeRound,
    signIn,
    signOut,
    setOptIn: (on) => me && setState((s) => ({ ...s, players: { ...s.players, [me]: { optedIn: on } } })),
    openRound: ({ joinMin, playMin, refereeId }) => {
      const t = Date.now()
      const r: Round = {
        id: uid(),
        hostId: me!,
        refereeId,
        createdAt: t,
        joinEndsAt: t + joinMin * MIN,
        playEndsAt: t + (joinMin + playMin) * MIN,
        trips: [],
      }
      setState((s) => ({ ...s, rounds: [r, ...s.rounds] }))
      return r.id
    },
    cancelRound: (id) => setState((s) => ({ ...s, rounds: s.rounds.map((r) => (r.id === id ? { ...r, cancelled: true } : r)) })),
    closeBetting: (id) => setState((s) => ({ ...s, rounds: s.rounds.map((r) => (r.id === id ? { ...r, joinEndsAt: Math.min(r.joinEndsAt, Date.now()) } : r)) })),
    placeBet: (b) => {
      const r = state.rounds.find((x) => x.id === b.roundId)
      if (!me || !r) return 'Not signed in.'
      if (phase(r) !== 'lobby') return 'Betting is closed for this round.'
      if (r.refereeId === me) return 'The watcher can’t bet this round.'
      if (b.pick === me) return 'No betting on yourself.'
      const bet: Bet = { ...b, id: r.id + '_' + me, userId: me, at: Date.now() }
      setState((s) => ({ ...s, bets: [bet, ...s.bets.filter((x) => x.id !== bet.id)] }))
      return null
    },
    tripIn: (roundId, personId, washroom) =>
      setState((s) => ({
        ...s,
        rounds: s.rounds.map((r) =>
          r.id === roundId ? { ...r, trips: [...r.trips, { id: uid(), personId, washroom, inAt: Date.now() }] } : r,
        ),
      })),
    tripOut: (roundId, tripId) =>
      setState((s) => ({
        ...s,
        rounds: s.rounds.map((r) =>
          r.id === roundId ? { ...r, trips: r.trips.map((t) => (t.id === tripId ? { ...t, outAt: Date.now() } : t)) } : r,
        ),
      })),
    resetDemo: () => setState(seed()),
  }

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>
}

export function useGame() {
  const s = useContext(Ctx)
  if (!s) throw new Error('useGame outside GameProvider')
  return s
}

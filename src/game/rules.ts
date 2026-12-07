import type { Bet, Phase, Round, Trip } from './types'

export const WASHROOM_BONUS = 1.5

export function firstTrip(r: Round): Trip | undefined {
  return [...r.trips].sort((a, b) => a.inAt - b.inAt)[0]
}

export function phase(r: Round, now = Date.now()): Phase {
  if (r.cancelled) return 'cancelled'
  if (now < r.joinEndsAt) return 'lobby'
  // someone still inside either washroom → keep the round live so the watcher can clock them out
  if (r.trips.some((t) => !t.outAt)) return 'live'
  if (r.trips.length) return 'settled' // first trip finished
  return now < r.playEndsAt ? 'live' : 'settled'
}

export interface Outcome {
  who: string // employee id or 'nobody'
  minutes: number
  washroom: number | null
}

export function outcome(r: Round, now = Date.now()): Outcome | null {
  if (phase(r, now) !== 'settled') return null
  const ft = firstTrip(r)
  if (!ft || !ft.outAt) return { who: 'nobody', minutes: 0, washroom: null }
  return { who: ft.personId, minutes: (ft.outAt - ft.inAt) / 60000, washroom: ft.washroom }
}

export interface Settlement {
  outcome: Outcome | null
  pot: number
  net: Record<string, number> // bet id -> profit/loss
  winners: Bet[]
  refunded: boolean
}

/**
 * Pot split: only bets on the right person win.
 * Weight = stake ÷ (1 + minutes off) × 1.5 if the washroom guess was right.
 * Nobody right → everyone refunded.
 */
export function settle(r: Round, bets: Bet[], now = Date.now()): Settlement {
  const mine = bets.filter((b) => b.roundId === r.id)
  const pot = mine.reduce((a, b) => a + b.stake, 0)
  const net: Record<string, number> = {}
  mine.forEach((b) => (net[b.id] = 0))
  const o = outcome(r, now)
  if (!o) return { outcome: null, pot, net, winners: [], refunded: false }
  const winners = mine.filter((b) => b.pick === o.who)
  if (!winners.length) return { outcome: o, pot, net, winners, refunded: mine.length > 0 }
  const weight = (b: Bet) =>
    o.who === 'nobody'
      ? b.stake
      : (b.stake / (1 + Math.abs(b.minutes - o.minutes))) * (b.washroom && b.washroom === o.washroom ? WASHROOM_BONUS : 1)
  const total = winners.reduce((a, b) => a + weight(b), 0)
  mine.forEach((b) => (net[b.id] = -b.stake))
  winners.forEach((b) => (net[b.id] += (pot * weight(b)) / total))
  return { outcome: o, pot, net, winners, refunded: false }
}

export const taka = (n: number) => (n < 0 ? '−' : '') + '৳' + Math.abs(Math.round(n)).toLocaleString('en-IN')
export const signedTaka = (n: number) => (Math.round(n) > 0 ? '+' : '') + taka(n)
export const mins = (m: number) => `${Math.round(m * 10) / 10} min`
export function clock(ms: number) {
  ms = Math.max(0, ms)
  const s = Math.floor(ms / 1000)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const x = s % 60
  return (h ? `${h}:${String(m).padStart(2, '0')}` : String(m)) + ':' + String(x).padStart(2, '0')
}
export const timeOf = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
export const dateOf = (t: number) => new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short' })

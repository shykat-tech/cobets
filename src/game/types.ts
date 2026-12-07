// Data shapes. They mirror the Firestore collections we will create later:
//   players/{employeeId}  rounds/{roundId}  bets/{roundId_userId}
export type Washroom = 1 | 2

export interface Trip {
  id: string
  personId: string
  washroom: Washroom
  inAt: number
  outAt?: number
}

export interface Round {
  id: string
  hostId: string
  refereeId: string
  createdAt: number
  joinEndsAt: number // betting closes
  playEndsAt: number // last moment someone can go in and count
  trips: Trip[]
  cancelled?: boolean
}

export interface Bet {
  id: string
  roundId: string
  userId: string
  pick: string // employee id, or 'nobody'
  minutes: number
  washroom: Washroom | null // null = no washroom bonus guess
  stake: number
  at: number
}

export interface PlayerPrefs {
  optedIn: boolean // others may bet on me
}

export type Phase = 'lobby' | 'live' | 'settled' | 'cancelled'

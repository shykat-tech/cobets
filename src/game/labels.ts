// UI labels and helpers shared by the screens (rules.ts stays pure game logic).
import doorLeft from '../assets/door-left.webp'
import doorRight from '../assets/door-right.webp'
import type { PlayerPrefs, Washroom } from './types'

/** The two office washrooms, as seen from the desks. Stored as 1 | 2 in Firestore. */
export const WASHROOMS: { n: Washroom; name: string; img: string }[] = [
  { n: 1, name: 'Left', img: doorLeft },
  { n: 2, name: 'Right', img: doorRight },
]

export const wrName = (w: number | null | undefined) => (w === 1 ? 'Left' : w === 2 ? 'Right' : 'Any')

/** Everyone in the office can be bet on, unless they switched it off on the Players tab. */
export const canBeBetOn = (players: Record<string, PlayerPrefs>, id: string) => players[id]?.optedIn !== false

/* eslint-disable react-refresh/only-export-components */
// Firebase game store: Google Auth + Firestore realtime listeners.
// Same useGame() shape as the old mock store, so the screens barely changed.
//
// Time: every event time is a Firestore serverTimestamp(). The store also measures how far this device's
// clock is from the server's (`skew`), and `now` is server time. So a phone with a wrong clock still sees
// the right countdowns, and rules.ts keeps working with plain millisecond numbers.
import { FirebaseError } from 'firebase/app'
import { onAuthStateChanged, signInWithPopup, signOut as fbSignOut } from 'firebase/auth'
import {
  addDoc,
  collection,
  collectionGroup,
  doc,
  getDoc,
  getDocFromServer,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { EMPLOYEES } from '../data/employees'
import { auth, db, googleProvider, isOfficeEmail } from '../lib/firebase'
import { phase } from './rules'
import type { Bet, PlayerPrefs, Round, Trip, Washroom } from './types'

const MIN = 60000
const LOAD_TIMEOUT = 10000
const WRITE_TIMEOUT = 15000

/** starting → signedOut | checking → in, or claiming (first sign-in: pick who you are) → in */
export type AuthStatus = 'starting' | 'signedOut' | 'checking' | 'claiming' | 'in'
/** loading → ready, or slow (10 s without data) / error (listener failed) */
export type DataStatus = 'loading' | 'slow' | 'ready' | 'error'

/** Actions resolve to null on success, or a short message to show next to the button. */
type Result = Promise<string | null>

interface Store {
  me: string | null
  now: number
  players: Record<string, PlayerPrefs>
  rounds: Round[]
  bets: Bet[]
  activeRound: Round | undefined
  authStatus: AuthStatus
  authError: string | null
  /** Set when a Google account outside the office domain tried to sign in. */
  deniedEmail: string | null
  /** While claiming: the Google name (to pre-fill the search) and employee ids already taken by others. */
  googleName: string | null
  claimed: Set<string>
  /** First sign-in only: link this Google account to an employee. Can't be changed later from the app. */
  claim: (employeeId: string) => Result
  dataStatus: DataStatus
  dataError: string | null
  online: boolean
  signIn: () => Result
  signOut: () => Promise<void>
  setOptIn: (on: boolean) => Result
  openRound: (o: { joinMin: number; playMin: number; refereeId: string }) => Result
  cancelRound: (roundId: string) => Result
  closeBetting: (roundId: string) => Result
  placeBet: (b: { roundId: string; pick: string; minutes: number; washroom: Washroom | null; stake: number }) => Result
  tripIn: (roundId: string, personId: string, washroom: Washroom) => Result
  tripOut: (roundId: string, tripId: string) => Result
}

const Ctx = createContext<Store | null>(null)

function withTimeout<T>(p: Promise<T>, ms: number, code: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new FirebaseError(code, code)), ms)
    p.then(
      (v) => { clearTimeout(t); resolve(v) },
      (e) => { clearTimeout(t); reject(e) },
    )
  })
}

function errorText(e: unknown, denied: string): string {
  const code = e instanceof FirebaseError ? e.code : ''
  if (code === 'permission-denied') return denied
  if (code === 'timeout') return 'No reply from the server yet. Check your connection; it will save when you’re back online.'
  if (code === 'unavailable') return 'Can’t reach the server. Check your connection and try again.'
  if (code === 'failed-precondition')
    return 'The database is still building an index (takes a few minutes after a deploy). Reload in a minute.'
  return 'Something went wrong. Please try again.'
}

/** Firestore Timestamp → millis. Pending serverTimestamp() writes read as null; use the server-clock estimate. */
const ms = (v: unknown, fallback: number) => (v instanceof Timestamp ? v.toMillis() : fallback)

export function GameProvider({ children }: { children: ReactNode }) {
  const skew = useRef(0) // server clock − device clock, in ms
  const serverNow = useCallback(() => Date.now() + skew.current, [])
  const [now, setNow] = useState(() => Date.now())
  const [online, setOnline] = useState(() => navigator.onLine)

  const [authStatus, setAuthStatus] = useState<AuthStatus>('starting')
  const [authError, setAuthError] = useState<string | null>(null)
  const [deniedEmail, setDeniedEmail] = useState<string | null>(null)
  const [me, setMe] = useState<string | null>(null)
  const [googleName, setGoogleName] = useState<string | null>(null)
  const [claimed, setClaimed] = useState<Set<string>>(() => new Set())

  const [players, setPlayers] = useState<Record<string, PlayerPrefs>>({})
  const [roundDocs, setRoundDocs] = useState<Omit<Round, 'trips'>[]>([])
  const [trips, setTrips] = useState<Record<string, Trip[]>>({})
  const [bets, setBets] = useState<Bet[]>([])
  const [loaded, setLoaded] = useState<Record<string, boolean>>({})
  const [slow, setSlow] = useState(false)
  const [dataError, setDataError] = useState<string | null>(null)

  /* ---------- clock + connectivity ---------- */
  useEffect(() => {
    const t = setInterval(() => setNow(serverNow()), 1000)
    return () => clearInterval(t)
  }, [serverNow])

  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])

  /* ---------- auth: any verified Google account on the office domain ---------- */
  useEffect(
    () =>
      onAuthStateChanged(auth, async (user) => {
        setMe(null)
        setLoaded({})
        setSlow(false)
        setDataError(null)
        if (!user) return setAuthStatus('signedOut')
        setAuthStatus('checking')
        setAuthError(null)
        const email = (user.email ?? '').toLowerCase()
        if (!user.emailVerified || !isOfficeEmail(email)) {
          setDeniedEmail(email)
          await fbSignOut(auth) // fires this listener again with user = null → signedOut
          return
        }
        setDeniedEmail(null)
        try {
          // members/{email} links the Google account to an employee id
          const member = await withTimeout(getDoc(doc(db, 'members', email)), LOAD_TIMEOUT, 'timeout')
          let employeeId = member.exists() ? (member.get('employeeId') as string) : null
          // email already listed in employees.ts → link it automatically
          const listed = EMPLOYEES.find((e) => e.email?.trim().toLowerCase() === email)
          if (!employeeId && listed && !(await getDoc(doc(db, 'claims', listed.id))).exists()) {
            await withTimeout(claimWrite(email, listed.id), WRITE_TIMEOUT, 'timeout')
            employeeId = listed.id
          }
          if (!employeeId) {
            setGoogleName(user.displayName)
            setAuthStatus('claiming')
            return
          }
          enter(employeeId, user.photoURL)
        } catch (e) {
          const code = e instanceof FirebaseError ? e.code : ''
          setAuthError(
            code === 'timeout' || code === 'unavailable'
              ? 'Couldn’t reach the game database. Check your connection; if it keeps happening, make sure Firestore is created in the Firebase project.'
              : errorText(e, 'The game database refused access. Make sure the latest rules are deployed.'),
          )
          console.error('Sign-in check failed', e)
          await fbSignOut(auth)
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  function enter(employeeId: string, photoURL: string | null) {
    setMe(employeeId)
    setAuthStatus('in')
    void touchPlayer(employeeId, photoURL)
  }

  /** members/{email} + claims/{employeeId} in one batch: the rules make each employee claimable only once. */
  function claimWrite(email: string, employeeId: string) {
    const b = writeBatch(db)
    b.set(doc(db, 'members', email), { employeeId, claimedAt: serverTimestamp() })
    b.set(doc(db, 'claims', employeeId), { email })
    return b.commit()
  }

  // while picking who you are, show which names are already taken
  useEffect(() => {
    if (authStatus !== 'claiming') return
    return onSnapshot(
      collection(db, 'claims'),
      (s) => setClaimed(new Set(s.docs.map((d) => d.id))),
      (e) => console.error('claims listener', e),
    )
  }, [authStatus])

  /**
   * Stamp players/{me}.updatedAt (and the Google photo) with server time, then read it back
   * to learn how far this device's clock is off. The write commits between t0 and t1.
   */
  async function touchPlayer(employeeId: string, photoURL: string | null) {
    const ref = doc(db, 'players', employeeId)
    try {
      const t0 = Date.now()
      await withTimeout(setDoc(ref, { updatedAt: serverTimestamp(), ...(photoURL ? { photoURL } : {}) }, { merge: true }), WRITE_TIMEOUT, 'timeout')
      const t1 = Date.now()
      const at = (await getDocFromServer(ref)).get('updatedAt')
      if (at instanceof Timestamp) {
        skew.current = at.toMillis() - (t0 + t1) / 2
        setNow(serverNow())
      }
    } catch {
      /* offline: keep the device clock until next sign-in */
    }
  }

  /* ---------- realtime data (only once we know the user is a member; the rules require it) ---------- */
  useEffect(() => {
    if (!me) return
    const done = (k: string) => setLoaded((l) => (l[k] ? l : { ...l, [k]: true }))
    const fail = (e: Error) => {
      console.error('Game data listener failed', e)
      setDataError(errorText(e, 'You don’t have access to the game data.'))
    }
    const opts = { serverTimestamps: 'none' } as const
    const unsubs = [
      onSnapshot(
        collection(db, 'players'),
        (s) => {
          const p: Record<string, PlayerPrefs> = {}
          s.forEach((d) => {
            const x = d.data()
            p[d.id] = { optedIn: x.optedIn !== false, ...(typeof x.photoURL === 'string' ? { photoURL: x.photoURL } : {}) }
          })
          setPlayers(p)
          done('players')
        },
        fail,
      ),
      onSnapshot(
        query(collection(db, 'rounds'), orderBy('createdAt', 'desc'), limit(100)),
        (s) => {
          const t = serverNow()
          setRoundDocs(s.docs.map((d) => toRound(d.id, d.data(opts), t)))
          done('rounds')
        },
        fail,
      ),
      // One collection-group listener covers the live round and history: trips are tiny (a handful per round),
      // and rounds stay immutable after creation, so no summary needs writing back when a round ends.
      onSnapshot(
        query(collectionGroup(db, 'trips'), orderBy('inAt', 'desc'), limit(2000)),
        (s) => {
          const t = serverNow()
          const by: Record<string, Trip[]> = {}
          s.forEach((d) => {
            const roundId = d.ref.parent.parent?.id
            if (roundId) (by[roundId] ??= []).push(toTrip(d.id, d.data(opts), t))
          })
          setTrips(by)
          done('trips')
        },
        fail,
      ),
      onSnapshot(
        query(collection(db, 'bets'), orderBy('at', 'desc'), limit(1000)),
        (s) => {
          const t = serverNow()
          setBets(s.docs.map((d) => toBet(d.id, d.data(opts), t)))
          done('bets')
        },
        fail,
      ),
    ]
    const timer = setTimeout(() => setSlow(true), LOAD_TIMEOUT)
    return () => {
      clearTimeout(timer)
      unsubs.forEach((u) => u())
    }
  }, [me, serverNow])

  const rounds = useMemo(() => roundDocs.map((r) => ({ ...r, trips: trips[r.id] ?? [] })), [roundDocs, trips])
  const activeRound = useMemo(() => rounds.find((r) => ['lobby', 'live'].includes(phase(r, now))), [rounds, now])

  const ready = ['players', 'rounds', 'trips', 'bets'].every((k) => loaded[k])
  const dataStatus: DataStatus = dataError ? 'error' : ready ? 'ready' : slow ? 'slow' : 'loading'

  /* ---------- writes ---------- */
  const write = async (fn: () => Promise<unknown>, denied: string): Result => {
    if (!me) return 'Not signed in.'
    if (!navigator.onLine) return 'You’re offline. Try again when you’re back online.'
    try {
      await withTimeout(fn(), WRITE_TIMEOUT, 'timeout')
      return null
    } catch (e) {
      return errorText(e, denied)
    }
  }

  const store: Store = {
    me,
    now,
    players,
    rounds,
    bets,
    activeRound,
    authStatus,
    authError,
    deniedEmail,
    googleName,
    claimed,
    claim: async (employeeId) => {
      const user = auth.currentUser
      if (!user || authStatus !== 'claiming') return 'Not signed in.'
      try {
        await withTimeout(claimWrite(user.email!.toLowerCase(), employeeId), WRITE_TIMEOUT, 'timeout')
        enter(employeeId, user.photoURL)
        return null
      } catch (e) {
        return errorText(e, 'Someone has already claimed that name. If it’s really you, ask the game admin to fix it.')
      }
    },
    dataStatus,
    dataError,
    online,
    signIn: async () => {
      setAuthError(null)
      setDeniedEmail(null)
      try {
        await signInWithPopup(auth, googleProvider)
        return null
      } catch (e) {
        const code = e instanceof FirebaseError ? e.code : ''
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return null
        if (code === 'auth/popup-blocked') return 'Your browser blocked the sign-in popup. Allow popups for this site and try again.'
        if (code === 'auth/unauthorized-domain') return 'This web address isn’t authorised for sign-in yet (add it in Firebase Auth settings).'
        if (code === 'auth/configuration-not-found' || code === 'auth/operation-not-allowed')
          return 'Google sign-in isn’t enabled for this Firebase project yet (Authentication → Sign-in method → Google).'
        console.error('Sign-in failed', e)
        return `Sign-in failed (${code || 'unknown error'}). Please try again.`
      }
    },
    signOut: async () => {
      await fbSignOut(auth)
    },
    setOptIn: (on) =>
      write(() => setDoc(doc(db, 'players', me!), { optedIn: on, updatedAt: serverTimestamp() }, { merge: true }), 'Couldn’t save your setting.'),
    openRound: ({ joinMin, playMin, refereeId }) => {
      if (activeRound) return Promise.resolve('A round is already running.')
      const t = serverNow()
      return write(
        () =>
          addDoc(collection(db, 'rounds'), {
            hostId: me,
            refereeId,
            createdAt: serverTimestamp(),
            joinEndsAt: Timestamp.fromMillis(t + joinMin * MIN),
            playEndsAt: Timestamp.fromMillis(t + (joinMin + playMin) * MIN),
          }),
        'The server refused this round. Check your connection and try again.',
      )
    },
    cancelRound: (id) => write(() => updateDoc(doc(db, 'rounds', id), { cancelled: true }), 'Only the host can cancel this round.'),
    closeBetting: (id) =>
      write(() => updateDoc(doc(db, 'rounds', id), { joinEndsAt: serverTimestamp() }), 'Betting has already closed.'),
    placeBet: (b) => {
      const r = rounds.find((x) => x.id === b.roundId)
      if (!me || !r) return Promise.resolve('Not signed in.')
      if (phase(r, serverNow()) !== 'lobby') return Promise.resolve('Betting is closed for this round.')
      if (r.refereeId === me) return Promise.resolve('The watcher can’t bet this round.')
      if (b.pick === me) return Promise.resolve('No betting on yourself.')
      return write(
        () => setDoc(doc(db, 'bets', `${r.id}_${me}`), { ...b, userId: me, at: serverTimestamp() }),
        'Betting is closed for this round.',
      )
    },
    tripIn: (roundId, personId, washroom) =>
      write(
        () => addDoc(collection(db, 'rounds', roundId, 'trips'), { personId, washroom, inAt: serverTimestamp() }),
        'Only the watcher can record trips, and only during playing time.',
      ),
    tripOut: (roundId, tripId) =>
      write(() => updateDoc(doc(db, 'rounds', roundId, 'trips', tripId), { outAt: serverTimestamp() }), 'Only the watcher can record trips.'),
  }

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>
}

function toRound(id: string, x: DocumentData, now: number): Omit<Round, 'trips'> {
  return {
    id,
    hostId: x.hostId,
    refereeId: x.refereeId,
    createdAt: ms(x.createdAt, now),
    joinEndsAt: ms(x.joinEndsAt, now),
    playEndsAt: ms(x.playEndsAt, now),
    ...(x.cancelled ? { cancelled: true } : {}),
  }
}

function toTrip(id: string, x: DocumentData, now: number): Trip {
  return {
    id,
    personId: x.personId,
    washroom: x.washroom,
    inAt: ms(x.inAt, now),
    ...(x.outAt !== undefined ? { outAt: ms(x.outAt, now) } : {}),
  }
}

function toBet(id: string, x: DocumentData, now: number): Bet {
  return {
    id,
    roundId: x.roundId,
    userId: x.userId,
    pick: x.pick,
    minutes: x.minutes,
    washroom: x.washroom ?? null,
    stake: x.stake,
    at: ms(x.at, now),
  }
}

export function useGame() {
  const s = useContext(Ctx)
  if (!s) throw new Error('useGame outside GameProvider')
  return s
}

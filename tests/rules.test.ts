// Firestore security rules tests. Run with: npm run test:rules (starts the Firestore emulator).
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  addDoc,
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  setLogLevel,
  Timestamp,
  updateDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore'
import { readFileSync } from 'node:fs'
import { after, before, beforeEach, describe, test } from 'node:test'

const MIN = 60000
const ROUND = 'round1' // open for betting
const CLOSED = 'round2' // betting closed, playing time running
const OVER = 'round3' // playing time over
const CANCELLED = 'round4'

let env: RulesTestEnvironment

// alice, bob, carol: players. dave: watcher of every seeded round. eve: member with an old optedIn false flag, which no longer stops bets.
const PEOPLE = ['alice', 'bob', 'carol', 'dave', 'eve']
const email = (id: string) => `${id}@co.design`

function as(id: string, opts: { verified?: boolean; email?: string } = {}): Firestore {
  return env
    .authenticatedContext('uid-' + id, { email: opts.email ?? email(id), email_verified: opts.verified ?? true })
    .firestore() as unknown as Firestore
}
const outsider = () => as('mallory', { email: 'mallory@gmail.com' }) // Google account outside the office domain
const newcomer = () => as('frank') // office account that hasn't picked its name yet

const ts = (offsetMs: number) => Timestamp.fromMillis(Date.now() + offsetMs)
const bet = (userId: string, over: Record<string, unknown> = {}, roundId = ROUND) => ({
  roundId,
  userId,
  pick: 'bob',
  minutes: 4,
  washroom: 1,
  stake: 50,
  at: serverTimestamp(),
  ...over,
})
const newRound = (hostId: string, over: Record<string, unknown> = {}) => ({
  hostId,
  refereeId: 'dave',
  createdAt: serverTimestamp(),
  joinEndsAt: ts(10 * MIN),
  playEndsAt: ts(40 * MIN),
  ...over,
})

before(async () => {
  setLogLevel('error')
  env = await initializeTestEnvironment({
    projectId: 'demo-loo-bets-rules',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8080 },
  })
})

after(async () => {
  await env?.cleanup()
})

beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore() as unknown as Firestore
    for (const id of PEOPLE) {
      await setDoc(doc(db, 'members', email(id)), { employeeId: id, name: id, role: 'Tester' })
      await setDoc(doc(db, 'claims', id), { email: email(id) })
      await setDoc(doc(db, 'players', id), { optedIn: id !== 'eve', updatedAt: Timestamp.now() })
    }
    const round = (joinEndsAt: Timestamp, playEndsAt: Timestamp, extra = {}) => ({
      hostId: 'alice',
      refereeId: 'dave',
      createdAt: ts(-20 * MIN),
      joinEndsAt,
      playEndsAt,
      ...extra,
    })
    await setDoc(doc(db, 'rounds', ROUND), round(ts(10 * MIN), ts(40 * MIN)))
    await setDoc(doc(db, 'rounds', CLOSED), round(ts(-1 * MIN), ts(30 * MIN)))
    await setDoc(doc(db, 'rounds', OVER), round(ts(-30 * MIN), ts(-1 * MIN)))
    await setDoc(doc(db, 'rounds', CANCELLED), round(ts(10 * MIN), ts(40 * MIN), { cancelled: true }))
    await setDoc(doc(db, 'rounds', CLOSED, 'trips', 't1'), { personId: 'bob', washroom: 1, inAt: ts(-30000) })
  })
})

describe('office accounts', () => {
  test('a Google account outside @co.design cannot read or write anything', async () => {
    const db = outsider()
    await assertFails(getDoc(doc(db, 'rounds', ROUND)))
    await assertFails(getDocs(collection(db, 'players')))
    await assertFails(getDocs(collection(db, 'bets')))
    await assertFails(getDocs(collectionGroup(db, 'trips')))
    await assertFails(setDoc(doc(db, 'players', 'mallory'), { optedIn: true, updatedAt: serverTimestamp() }))
    await assertFails(addDoc(collection(db, 'rounds'), newRound('mallory')))
    await assertFails(setDoc(doc(db, 'bets', `${ROUND}_mallory`), bet('mallory')))
  })

  test('signed-out users get nothing', async () => {
    const db = env.unauthenticatedContext().firestore() as unknown as Firestore
    await assertFails(getDoc(doc(db, 'rounds', ROUND)))
    await assertFails(getDoc(doc(db, 'members', email('alice'))))
  })

  test('an unverified email does not count, even if it is on the list', async () => {
    await assertFails(getDoc(doc(as('alice', { verified: false }), 'rounds', ROUND)))
  })

  test('email matching ignores case', async () => {
    await assertSucceeds(getDoc(doc(as('alice', { email: 'Alice@CO.Design' }), 'rounds', ROUND)))
  })

  test('lookalike domains are not the office', async () => {
    await assertFails(getDoc(doc(as('alice', { email: 'alice@co.design.evil.com' }), 'rounds', ROUND)))
    await assertFails(getDoc(doc(as('alice', { email: 'alice@notco.design' }), 'rounds', ROUND)))
  })

  test('you can look up only your own member entry', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'members', email('alice'))))
    await assertSucceeds(getDoc(doc(newcomer(), 'members', email('frank')))) // missing → app asks "which one is you?"
    await assertFails(getDoc(doc(as('alice'), 'members', email('bob'))))
    await assertFails(getDocs(collection(as('alice'), 'members')))
  })
})

describe('claiming your name (first sign-in)', () => {
  const claim = (db: Firestore, who: string, employeeId: string) => {
    const b = writeBatch(db)
    b.set(doc(db, 'members', who), { employeeId, claimedAt: serverTimestamp() })
    b.set(doc(db, 'claims', employeeId), { email: who })
    return b.commit()
  }

  test('an office account without a name can see claims but not play yet', async () => {
    await assertSucceeds(getDocs(collection(newcomer(), 'claims')))
    await assertFails(getDoc(doc(newcomer(), 'rounds', ROUND)))
  })

  test('an office account claims a free name, then plays as it', async () => {
    const db = newcomer()
    await assertSucceeds(claim(db, email('frank'), 'frank-new'))
    await assertSucceeds(getDoc(doc(db, 'rounds', ROUND)))
    await assertSucceeds(setDoc(doc(db, 'players', 'frank-new'), { optedIn: true, updatedAt: serverTimestamp() }))
  })

  test('a name already taken cannot be claimed', async () => {
    await assertFails(claim(newcomer(), email('frank'), 'alice'))
  })

  test('you cannot pick a second name or change yours', async () => {
    const db = newcomer()
    await assertSucceeds(claim(db, email('frank'), 'frank-new'))
    await assertFails(claim(db, email('frank'), 'other-name'))
    await assertFails(setDoc(doc(db, 'members', email('frank')), { employeeId: 'other-name', claimedAt: serverTimestamp() }))
    await assertFails(updateDoc(doc(as('alice'), 'members', email('alice')), { employeeId: 'bob' }))
    await assertFails(deleteDoc(doc(as('alice'), 'claims', 'alice')))
  })

  test('both halves are required, for your own email only', async () => {
    const db = newcomer()
    await assertFails(setDoc(doc(db, 'members', email('frank')), { employeeId: 'frank-new', claimedAt: serverTimestamp() }))
    await assertFails(setDoc(doc(db, 'claims', 'frank-new'), { email: email('frank') }))
    await assertFails(claim(db, email('someone'), 'frank-new'))
  })

  test('outsiders and bad ids cannot claim', async () => {
    await assertFails(claim(outsider(), 'mallory@gmail.com', 'mallory'))
    await assertFails(claim(newcomer(), email('frank'), 'nobody'))
    await assertFails(claim(newcomer(), email('frank'), 'Bad Id'))
  })
})

describe('players', () => {
  test('you can switch your own opt-in, with server time', async () => {
    const db = as('alice')
    await assertSucceeds(setDoc(doc(db, 'players', 'alice'), { optedIn: false, updatedAt: serverTimestamp() }, { merge: true }))
    await assertSucceeds(
      setDoc(doc(db, 'players', 'alice'), { updatedAt: serverTimestamp(), photoURL: 'https://lh3.googleusercontent.com/a/x' }, { merge: true }),
    )
  })

  test('you cannot write someone else, extra fields, or a client clock', async () => {
    const db = as('alice')
    await assertFails(setDoc(doc(db, 'players', 'bob'), { optedIn: false, updatedAt: serverTimestamp() }))
    await assertFails(setDoc(doc(db, 'players', 'alice'), { optedIn: true, updatedAt: serverTimestamp(), admin: true }))
    await assertFails(setDoc(doc(db, 'players', 'alice'), { optedIn: true, updatedAt: Timestamp.now() }))
    await assertFails(setDoc(doc(db, 'players', 'alice'), { optedIn: 'yes', updatedAt: serverTimestamp() }))
    await assertFails(setDoc(doc(db, 'players', 'alice'), { updatedAt: serverTimestamp(), photoURL: 'javascript:alert(1)' }, { merge: true }))
  })
})

describe('rounds', () => {
  test('a member opens a round as host', async () => {
    await assertSucceeds(addDoc(collection(as('bob'), 'rounds'), newRound('bob')))
  })

  test('you cannot open a round as someone else, or with bad times', async () => {
    const db = as('bob')
    await assertFails(addDoc(collection(db, 'rounds'), newRound('alice')))
    await assertFails(addDoc(collection(db, 'rounds'), newRound('bob', { createdAt: Timestamp.now() })))
    await assertFails(addDoc(collection(db, 'rounds'), newRound('bob', { joinEndsAt: ts(-MIN) })))
    await assertFails(addDoc(collection(db, 'rounds'), newRound('bob', { joinEndsAt: ts(60 * MIN), playEndsAt: ts(90 * MIN) })))
    await assertFails(addDoc(collection(db, 'rounds'), newRound('bob', { playEndsAt: ts(5 * MIN) })))
    await assertFails(addDoc(collection(db, 'rounds'), newRound('bob', { playEndsAt: ts(10 * 60 * MIN) })))
    await assertFails(addDoc(collection(db, 'rounds'), newRound('bob', { cancelled: false })))
  })

  test('the host can close betting early (to server time) and cancel', async () => {
    const db = as('alice')
    await assertSucceeds(updateDoc(doc(db, 'rounds', ROUND), { joinEndsAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(doc(db, 'rounds', ROUND), { cancelled: true }))
  })

  test('nobody else can close or cancel, and nothing else is editable', async () => {
    await assertFails(updateDoc(doc(as('bob'), 'rounds', ROUND), { cancelled: true }))
    await assertFails(updateDoc(doc(as('bob'), 'rounds', ROUND), { joinEndsAt: serverTimestamp() }))
    const host = as('alice')
    await assertFails(updateDoc(doc(host, 'rounds', ROUND), { joinEndsAt: ts(14 * MIN) })) // later
    await assertFails(updateDoc(doc(host, 'rounds', ROUND), { joinEndsAt: ts(MIN) })) // client clock
    await assertFails(updateDoc(doc(host, 'rounds', CLOSED), { joinEndsAt: serverTimestamp() })) // already closed
    await assertFails(updateDoc(doc(host, 'rounds', ROUND), { refereeId: 'alice' }))
    await assertFails(updateDoc(doc(host, 'rounds', ROUND), { playEndsAt: ts(100 * MIN) }))
    await assertFails(updateDoc(doc(host, 'rounds', CANCELLED), { cancelled: false }))
  })
})

describe('trips', () => {
  const tripIn = (db: Firestore, roundId = CLOSED, over: Record<string, unknown> = {}) =>
    addDoc(collection(db, 'rounds', roundId, 'trips'), { personId: 'carol', washroom: 2, inAt: serverTimestamp(), ...over })

  test('the watcher clocks someone in after betting closes, and out once', async () => {
    const db = as('dave')
    const ref = await assertSucceeds(tripIn(db))
    await assertSucceeds(updateDoc(ref, { outAt: serverTimestamp() }))
    await assertFails(updateDoc(ref, { outAt: serverTimestamp() }))
  })

  test('only the watcher records trips', async () => {
    await assertFails(tripIn(as('alice'))) // even the host
    await assertFails(updateDoc(doc(as('bob'), 'rounds', CLOSED, 'trips', 't1'), { outAt: serverTimestamp() }))
  })

  test('no trips during betting, after playing time, or in a cancelled round', async () => {
    const db = as('dave')
    await assertFails(tripIn(db, ROUND))
    await assertFails(tripIn(db, OVER))
    await assertFails(tripIn(db, CANCELLED))
  })

  test('times must be server time; nothing else can change', async () => {
    const db = as('dave')
    await assertFails(tripIn(db, CLOSED, { inAt: Timestamp.now() }))
    await assertFails(tripIn(db, CLOSED, { washroom: 3 }))
    await assertFails(tripIn(db, CLOSED, { outAt: serverTimestamp() }))
    const t1 = doc(db, 'rounds', CLOSED, 'trips', 't1')
    await assertFails(updateDoc(t1, { outAt: Timestamp.now() }))
    await assertFails(updateDoc(t1, { outAt: serverTimestamp(), personId: 'alice' }))
  })

  test('members read all trips with one collection-group query', async () => {
    await assertSucceeds(getDocs(collectionGroup(as('eve'), 'trips')))
  })
})

describe('bets', () => {
  const place = (db: Firestore, userId: string, over: Record<string, unknown> = {}, roundId = ROUND) =>
    setDoc(doc(db, 'bets', `${roundId}_${userId}`), bet(userId, over, roundId))

  test('a player places and then updates one bet during the join window', async () => {
    const db = as('alice')
    await assertSucceeds(place(db, 'alice'))
    await assertSucceeds(place(db, 'alice', { pick: 'carol', minutes: 2.5, washroom: null, stake: 100 }))
    await assertSucceeds(place(db, 'alice', { pick: 'nobody', minutes: 0, washroom: null }))
  })

  test('the watcher cannot bet', async () => {
    await assertFails(place(as('dave'), 'dave'))
  })

  test('nobody can bet on themselves', async () => {
    await assertFails(place(as('bob'), 'bob', { pick: 'bob' }))
  })

  test('bets are rejected after the join window', async () => {
    await assertFails(place(as('alice'), 'alice', {}, CLOSED))
    await assertFails(place(as('alice'), 'alice', {}, OVER))
  })

  test('bets are rejected in a cancelled round', async () => {
    await assertFails(place(as('alice'), 'alice', {}, CANCELLED))
  })

  test('a bet closed early by the host is rejected', async () => {
    await assertSucceeds(updateDoc(doc(as('alice'), 'rounds', ROUND), { joinEndsAt: serverTimestamp() }))
    await assertFails(place(as('bob'), 'bob', { pick: 'carol' }))
  })

  test('you can only bet as yourself, under your own bet id', async () => {
    const db = as('alice')
    await assertFails(setDoc(doc(db, 'bets', `${ROUND}_bob`), bet('bob', { pick: 'carol' })))
    await assertFails(setDoc(doc(db, 'bets', `${ROUND}_bob`), bet('alice')))
    await assertFails(setDoc(doc(db, 'bets', 'whatever'), bet('alice')))
  })

  test('anyone in the office can be picked', async () => {
    await assertSucceeds(place(as('alice'), 'alice', { pick: 'eve' })) // an old optedIn false flag no longer matters
    await assertSucceeds(place(as('alice'), 'alice', { pick: 'never-signed-in' })) // no players doc yet
    await assertFails(place(as('alice'), 'alice', { pick: 'Not An Id' }))
  })

  test('stake must be ৳5–10,000', async () => {
    const db = as('alice')
    await assertSucceeds(place(db, 'alice', { stake: 5 }))
    await assertSucceeds(place(db, 'alice', { stake: 10000 }))
    await assertFails(place(db, 'alice', { stake: 4 }))
    await assertFails(place(db, 'alice', { stake: 10001 }))
    await assertFails(place(db, 'alice', { stake: '50' }))
  })

  test('the bet time is server time, and the shape is fixed', async () => {
    const db = as('alice')
    await assertFails(place(db, 'alice', { at: Timestamp.now() }))
    await assertFails(place(db, 'alice', { washroom: 3 }))
    await assertFails(place(db, 'alice', { minutes: 0 }))
    await assertFails(place(db, 'alice', { pick: 'nobody', minutes: 5, washroom: null }))
    await assertFails(place(db, 'alice', { payout: 1000 }))
  })

  test('bets cannot be deleted', async () => {
    const db = as('alice')
    await assertSucceeds(place(db, 'alice'))
    await assertFails(deleteDoc(doc(db, 'bets', `${ROUND}_alice`)))
  })
})

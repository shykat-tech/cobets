// OPTIONAL. Any @co.design Google account can sign in and picks its name once in the app.
// This script pre-links the emails listed in src/data/employees.ts (members/{email} + claims/{employeeId}),
// so those people skip the "Which one is you?" step, and it can fix a wrong pick.
//
//   npm run seed                      → real project (needs admin credentials, see README)
//   npm run seed -- --emulator        → local Firestore emulator
//
// Emails are lower-cased. Employees without an email are skipped and listed. Nothing is deleted:
// an existing link for the same employee or email is replaced by the one in employees.ts.
import { applicationDefault, initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { EMPLOYEES } from '../src/data/employees.ts'

// TODO(admins): employee ids that get `admin: true` (not used by the rules yet; reserved for an admin screen).
const ADMIN_IDS = new Set<string>([])

const emulator = process.argv.includes('--emulator')
if (emulator) process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080'

const projectId = emulator
  ? process.env.VITE_FIREBASE_PROJECT_ID || 'demo-loo-bets'
  : process.env.GCLOUD_PROJECT || process.env.VITE_FIREBASE_PROJECT_ID
if (!projectId) {
  console.error('No project id. Set VITE_FIREBASE_PROJECT_ID in .env (or GCLOUD_PROJECT).')
  process.exit(1)
}

initializeApp(emulator ? { projectId } : { projectId, credential: applicationDefault() })
const db = getFirestore()

const withEmail = EMPLOYEES.filter((e) => e.email?.trim())
const missing = EMPLOYEES.filter((e) => !e.email?.trim())

const seen = new Set<string>()
for (const e of withEmail) {
  const email = e.email!.trim().toLowerCase()
  if (seen.has(email)) {
    console.error(`Duplicate email ${email} (${e.name}). Fix employees.ts first.`)
    process.exit(1)
  }
  seen.add(email)
}

const batch = db.batch()
let relinked = 0
for (const e of withEmail) {
  const email = e.email!.trim().toLowerCase()
  // drop any older link of this employee to another email, and of this email to another employee
  const claim = await db.doc(`claims/${e.id}`).get()
  const oldEmail = claim.get('email') as string | undefined
  if (oldEmail && oldEmail !== email) { batch.delete(db.doc(`members/${oldEmail}`)); relinked++ }
  const member = await db.doc(`members/${email}`).get()
  const oldId = member.get('employeeId') as string | undefined
  if (oldId && oldId !== e.id) { batch.delete(db.doc(`claims/${oldId}`)); relinked++ }
  batch.set(db.doc(`members/${email}`), { employeeId: e.id, name: e.name, role: e.role, ...(ADMIN_IDS.has(e.id) ? { admin: true } : {}) })
  batch.set(db.doc(`claims/${e.id}`), { email })
}
await batch.commit()

console.log(`${emulator ? '[emulator] ' : ''}project ${projectId}: linked ${withEmail.length} people, replaced ${relinked} older links.`)
if (missing.length) {
  console.log(`Skipped ${missing.length} employees with no email (add them in src/data/employees.ts):`)
  missing.forEach((e) => console.log(`  - ${e.name} (${e.id})`))
}

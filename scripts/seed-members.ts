// Writes the sign-in allowlist members/{email} from src/data/employees.ts.
//
//   npm run seed                      → real project (needs admin credentials, see README)
//   npm run seed -- --emulator        → local Firestore emulator
//
// Emails are lower-cased. Employees without an email are skipped and listed.
// Member docs whose email is no longer in employees.ts are deleted, so removing someone's email revokes access.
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
for (const e of withEmail) {
  const email = e.email!.trim().toLowerCase()
  batch.set(db.doc(`members/${email}`), { employeeId: e.id, name: e.name, role: e.role, ...(ADMIN_IDS.has(e.id) ? { admin: true } : {}) })
}
const existing = await db.collection('members').listDocuments()
const removed = existing.filter((d) => !seen.has(d.id))
removed.forEach((d) => batch.delete(d))
await batch.commit()

console.log(`${emulator ? '[emulator] ' : ''}project ${projectId}: wrote ${withEmail.length} members, removed ${removed.length}.`)
removed.forEach((d) => console.log(`  removed ${d.id}`))
if (missing.length) {
  console.log(`Skipped ${missing.length} employees with no email (add them in src/data/employees.ts):`)
  missing.forEach((e) => console.log(`  - ${e.name} (${e.id})`))
}

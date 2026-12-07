// Firebase app, Auth and Firestore. Config comes from VITE_FIREBASE_* env vars (see .env.example).
import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, GoogleAuthProvider } from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore'

const env = import.meta.env

/** Set VITE_USE_EMULATORS=true to run against `npm run emulators` instead of the real project. */
export const useEmulators = env.VITE_USE_EMULATORS === 'true'

// TODO(config): paste the Firebase web config into .env
// (Firebase console → Project settings → General → Your apps → Web app → SDK setup and configuration).
const config = {
  apiKey: env.VITE_FIREBASE_API_KEY || (useEmulators ? 'demo-key' : ''),
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID || (useEmulators ? 'demo-loo-bets' : ''),
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
}

/** False until .env is filled in. The app shows a setup message instead of crashing. */
export const firebaseConfigured = !!(config.apiKey && config.projectId)

const app = initializeApp(firebaseConfigured ? config : { apiKey: 'missing', projectId: 'missing' })

export const auth = getAuth(app)
export const db = getFirestore(app)
/** Only Google accounts on this domain can play. Keep in sync with officeAccount() in firestore.rules. */
export const OFFICE_DOMAIN = 'co.design'
export const isOfficeEmail = (email: string) => email.toLowerCase().endsWith('@' + OFFICE_DOMAIN)

export const googleProvider = new GoogleAuthProvider()
// hd = hint Google's account chooser towards office accounts (the real check is in the app and the rules)
googleProvider.setCustomParameters({ prompt: 'select_account', hd: OFFICE_DOMAIN })

if (useEmulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
}

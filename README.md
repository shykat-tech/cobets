# CObets

COdesign's office washroom prediction game. React + Vite + TypeScript, Firebase (Google Auth, Firestore, Hosting).

## How the game works
1. A host opens a round: join window (betting) + playing time, and picks a watcher.
2. During the join window everyone bets: who goes first (or Nobody), how many minutes, which washroom (optional, 1.5x bonus), and a stake in Taka.
3. When betting closes, the watcher taps the two doors: "Someone went in" / "Came out".
4. The first person in decides the round. The pot is split among bets on the right person,
   weighted by stake / (1 + minutes off), x1.5 for the right washroom. Nobody right = refunds.

Rules: the watcher can't bet that round, nobody can bet on themselves, and only teammates who
switch on "Let people bet on me" (Players tab) can be picked. The app only keeps score; settle up in cash or cha.

## Setup (once)

1. **Create the project.** In the [Firebase console](https://console.firebase.google.com), add a project.
   Then put its id in `.firebaserc` (replace `TODO-your-firebase-project-id`).
2. **Enable Google sign-in.** Build → Authentication → Get started → Sign-in method → Google → Enable.
3. **Create Firestore.** Build → Firestore Database → Create database (production mode; pick a region close to Dhaka, e.g. `asia-south1`).
4. **Register a web app and fill `.env`.** Project settings → General → Your apps → Web (`</>`).
   ```bash
   cp .env.example .env   # then paste the config values into it
   ```
5. **Authorised domains.** Authentication → Settings → Authorized domains. `localhost` and
   `<project>.web.app` / `<project>.firebaseapp.com` are there by default; add any custom domain you use.
6. **Who can play.** Any verified Google account on `@co.design` can sign in (checked in the app and in
   `firestore.rules`; change `OFFICE_DOMAIN` in `src/lib/firebase.ts` and `officeAccount()` in the rules together).
   The first time, each person picks their name from the office list ("Which one is you?"). That links their
   account to the name for good, and a name can only be taken once.
   *Optional:* put someone's email as the third item on their row in `src/data/employees.ts` to link them automatically.
   `npm run seed` writes those links ahead of time and also fixes a wrong pick (or delete `members/{email}` and
   `claims/{employeeId}` by hand in the Firestore console). It needs admin credentials:
   `gcloud auth application-default login` or `GOOGLE_APPLICATION_CREDENTIALS=path/to/service-account.json`.
7. **Deploy** rules, indexes and the site:
   ```bash
   npm run deploy
   ```

## Auto-deploy on push to main (GitHub Actions)

`.github/workflows/deploy.yml` builds the app and runs the rules tests on every push and pull request.
On a push to `main` it then deploys hosting, Firestore rules and indexes. If the tests fail, nothing is deployed.

One-time setup:
1. Push this repo to GitHub.
2. Create a deploy key: Google Cloud console → IAM & Admin → Service accounts (project `cobets-71239`) →
   Create service account (e.g. `github-deploy`) with the role **Firebase Admin** → Keys → Add key → JSON.
3. GitHub → repo → Settings → Secrets and variables → Actions:
   - **Secrets** tab: `FIREBASE_SERVICE_ACCOUNT` = the whole JSON file. Then delete the file from your computer.
   - **Variables** tab: the six `VITE_FIREBASE_*` values from your `.env`.
4. Push to `main` and watch the **Actions** tab. The site is at `https://cobets-71239.web.app`.

## Develop

```bash
npm install
npm run dev               # against the real project in .env
```

Or fully local, with no Firebase project (needs Java 11+ for the emulators):

```bash
npm run emulators         # Auth + Firestore + Hosting emulators, UI on http://127.0.0.1:4000
npm run dev:emulators     # app talks to the emulators (.env.emulators)
```
The Auth emulator shows a fake Google popup where you can type any email; use one ending in `@co.design`. Emulator data is saved to `.emulator-data/` on exit.

```bash
npm run test:rules        # Firestore rules tests (starts its own emulator)
npm run build             # type-check + production build
```

## Data model

```
members/{email}               { employeeId, claimedAt | name, role, admin? }   account → employee (first sign-in, or seed)
claims/{employeeId}           { email }                                         makes each name claimable once
players/{employeeId}          { optedIn, updatedAt, photoURL? }
rounds/{roundId}              { hostId, refereeId, createdAt, joinEndsAt, playEndsAt, cancelled? }
rounds/{roundId}/trips/{id}   { personId, washroom: 1|2, inAt, outAt? }
bets/{roundId_employeeId}     { roundId, userId, pick, minutes, washroom, stake, at }
```

All event times are `serverTimestamp()`, and the rules check them against `request.time`. The app works out how far
the device clock is from the server clock when you sign in, so countdowns and results are right even on a phone with the wrong time.
Trips are read with a single collection-group listener (recent trips across all rounds), so rounds never need updating when they end.

## Files
- `src/lib/firebase.ts`: Firebase init from `VITE_FIREBASE_*` env vars
- `src/game/firebaseStore.tsx`: auth, allowlist check, realtime listeners and writes (`useGame()`)
- `src/game/rules.ts`: phases and payout maths (pure)
- `src/data/employees.ts`: office list and emails
- `src/screens/*`: Login, Game (doors, bet slip, results), Leaderboard/Players/History
- `firestore.rules`, `tests/rules.test.ts`: security rules and their tests
- `scripts/seed-members.ts`: optional pre-linking of emails to employees

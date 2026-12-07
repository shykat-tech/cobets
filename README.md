# Loo Bets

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
6. **Add emails and seed the allowlist.** Add each person's Google email in `src/data/employees.ts`
   (third item on each row), then:
   ```bash
   npx firebase login
   gcloud auth application-default login   # or: export GOOGLE_APPLICATION_CREDENTIALS=path/to/service-account.json
   npm run seed
   ```
   The script writes `members/{email}`, lists anyone skipped for having no email, and removes members no longer in the file.
   Re-run it whenever the office list changes.
7. **Deploy** rules, indexes and the site:
   ```bash
   npm run deploy
   ```

## Develop

```bash
npm install
npm run dev               # against the real project in .env
```

Or fully local, with no Firebase project (needs Java 11+ for the emulators):

```bash
npm run emulators         # Auth + Firestore + Hosting emulators, UI on http://127.0.0.1:4000
npm run seed:emulator     # seeds members/ from employees.ts (only rows with emails)
npm run dev:emulators     # app talks to the emulators (.env.emulators)
```
The Auth emulator shows a fake Google popup where you can type any email. Use one that's in `members/`.
You can add members by hand in the emulator UI. Emulator data is saved to `.emulator-data/` on exit.

```bash
npm run test:rules        # Firestore rules tests (starts its own emulator)
npm run build             # type-check + production build
```

## Data model

```
members/{email}               { employeeId, name, role, admin? }      allowlist, written by the seed script only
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
- `scripts/seed-members.ts`: allowlist seed

# Loo Bets

COdesign's office washroom prediction game. React + Vite + TypeScript.

**Status: UI phase.** Sign-in and live sync are simulated by `src/game/store.tsx`
(localStorage, synced across tabs). The next phase swaps that file for Firebase
(Google Auth + Firestore) without touching the screens.

## Run
```bash
npm install
npm run dev
```

## How the game works
1. A host opens a round: join window (betting) + playing time, and picks a watcher.
2. During the join window everyone bets: who goes first (or Nobody), how many minutes, which washroom (optional, 1.5x bonus), and a stake in Taka.
3. When betting closes, the watcher taps the two doors: "Someone went in" / "Came out".
4. The first person in decides the round. The pot is split among bets on the right person,
   weighted by stake / (1 + minutes off), x1.5 for the right washroom. Nobody right = refunds.

Rules: the watcher can't bet that round, nobody can bet on themselves, and only teammates who
switch on "Let people bet on me" (Players tab) can be picked.

## Files
- `src/data/employees.ts`: office list (add Google emails here for the sign-in allowlist)
- `src/game/rules.ts`: phases and payout maths
- `src/game/store.tsx`: mock data layer (to be replaced with Firebase)
- `src/screens/*`: Login, Game (doors, bet slip, results), Leaderboard/Players/History

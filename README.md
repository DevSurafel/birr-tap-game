# BIRR Tap Game

**A tap-to-earn game that runs as a Telegram Mini App.** Tap the coin, refill your energy, buy boosts, climb nine leagues and invite friends for bonus points.

[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)](https://react.dev)
[![Firebase](https://img.shields.io/badge/Firestore-Firebase%2010-FFCA28?logo=firebase&logoColor=black)](https://firebase.google.com)
[![Netlify Functions](https://img.shields.io/badge/Netlify-Functions-00C7B7?logo=netlify&logoColor=white)](https://docs.netlify.com/functions/overview/)
[![Telegram Mini App](https://img.shields.io/badge/Telegram-Mini%20App-26A5E4?logo=telegram&logoColor=white)](https://core.telegram.org/bots/webapps)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-3-38BDF8?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![CI](https://github.com/DevSurafel/birr-tap-game/actions/workflows/ci.yml/badge.svg)](https://github.com/DevSurafel/birr-tap-game/actions/workflows/ci.yml)

> **BIRR points are in-game points only.** They are not a cryptocurrency or token, cannot be bought, sold or withdrawn, and have no monetary value. There is no airdrop and no prize draw.

---

## Overview

Digital BIRR opens inside Telegram from a bot button. The player is identified by their Telegram account, progress is stored in Cloud Firestore, and a few Netlify Functions handle everything that needs a secret: the bot webhook, Telegram membership checks for tasks, and (optionally) server-validated tap syncing and reward claims.

## Features

| Area | What it does |
| --- | --- |
| **Tap to earn** | Tap the coin to earn points. Each tap costs energy; energy refills over time, also while the app is closed. |
| **Boosts** | Multitap (points per tap), Energy limit, Recharge speed, plus two daily boosters: *Tap Guru* (22 s of x5 taps without energy cost) and *Full Tank*. Daily boosters reset at 00:00 UTC with a live countdown. |
| **Leagues** | Nine leagues from Iron to Challenger based on lifetime tap points, with a progress bar to the next league. |
| **Tasks** | Social tasks verified through the Telegram Bot API (join a chat, then *Check*), league milestone rewards and referral rewards. |
| **Referrals** | Personal invite link (`t.me/<bot>?start=r<id>`) with Copy and Share buttons. Inviters get 10% of what their friends earn. Self-referrals are ignored. |
| **Leaderboard** | Top 100 players by balance, your own rank highlighted, and the real total player count. |
| **Stats** | Community totals (players, points mined), your balance, tap points, friends and league progress, and a *like* counter. |
| **Anti-cheat** | Client-side tap rate limit, optional server-side validation of taps and task claims, and Firestore security rules. |
| **Ops** | Maintenance mode and desktop access switched by environment variables, CI that runs the tests and a warnings-as-errors build. |

## How it works

```mermaid
flowchart LR
    U[Telegram user] -->|/start| BOT[telegram-bot function]
    BOT -->|Play now button| APP[React Mini App]
    APP -->|read / write| FS[(Cloud Firestore)]
    APP -->|/api/check-membership| CM[check-membership]
    APP -->|/api/sync-taps| ST[sync-taps]
    APP -->|/api/claim-task| CT[claim-task]
    CM & CT -->|getChatMember| TG[Telegram Bot API]
    ST & CT -->|Admin SDK transaction| FS
```

### Server validation (recommended)

With `REACT_APP_SERVER_VALIDATION=true` the client stops writing balances for taps and social tasks:

1. The app sends `window.Telegram.WebApp.initData` in the `X-Telegram-Init-Data` header.
2. The function verifies Telegram's HMAC signature with the bot token ([Telegram docs](https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app)) and rejects data older than 24 hours, so the user id cannot be forged.
3. **`sync-taps`** receives only a tap *count*. `netlify/functions/lib/rules.js` caps it at 20 taps per second since the last sync (plus a small burst), limits it by the energy the player really has (including refill since the last sync), and only applies the x5 Tap Guru multiplier while the server-side `turboUntil` window is open. The result is written in a Firestore transaction and the client adopts the server's numbers.
4. **`claim-task`** checks chat membership on the server and pays the reward from `src/config/socialTasks.json` exactly once (`userTasks/<userId>_<taskId>` in a transaction).

Without server validation the game still works, and writes progress straight to Firestore using atomic `increment()` / `arrayUnion()` updates.

### Firestore security rules

`firestore.rules` makes game config read-only, forbids deletes, stops users from changing `userId`, `refereeId` or `userNo`, bounds how much a balance can change in one write, prevents un-claiming rewards to claim them again, and keeps lifetime tap points from going down. Because players are identified by Telegram id rather than Firebase Auth, rules alone cannot tell *who* is writing; set `serverValidation()` to `true` in the rules once the functions are deployed so tap progress can only be written by the server.

## Tech stack

- **Frontend:** React 18, React Router 6, Redux Toolkit, Tailwind CSS, styled-components, Framer Motion
- **Data:** Cloud Firestore (Firebase JS SDK 10, aggregation queries for community stats)
- **Server:** Netlify Functions (Node 18+), Telegraf for the bot, Firebase Admin SDK
- **Tests:** Jest via `react-scripts test` (game logic) and the built-in `node:test` runner (functions)

## Setup

Requirements: Node.js 18 or newer, a Firebase project with Firestore, a Telegram bot from [@BotFather](https://t.me/BotFather), and a Netlify site.

```bash
git clone https://github.com/DevSurafel/birr-tap-game.git
cd birr-tap-game
npm install
cp .env.example .env   # then fill in the values
```

### Environment variables

| Variable | Where | Purpose |
| --- | --- | --- |
| `REACT_APP_FIREBASE_*` | client | Firebase web config |
| `REACT_APP_BOT_USERNAME` | client | Bot username used in invite links (default `digital_birr_bot`) |
| `REACT_APP_MAINTENANCE` | client | `true` shows the maintenance screen (default `false`) |
| `REACT_APP_SERVER_VALIDATION` | client | `true` routes taps and task claims through the functions |
| `REACT_APP_ALLOW_DESKTOP` | client | `true` lets you play in a desktop browser while developing |
| `TELEGRAM_BOT_TOKEN` | server | Bot token for the webhook, membership checks and initData verification |
| `TELEGRAM_WEBHOOK_SECRET` | server | Optional `secret_token` checked on webhook calls |
| `TELEGRAM_ALLOWED_CHAT_IDS` | server | Optional override of the chats the membership check may query |
| `FIREBASE_SERVICE_ACCOUNT` | server | Service-account JSON (raw or base64) for `sync-taps` / `claim-task` |
| `WEB_APP_URL`, `COMMUNITY_URL` | server | Links in the bot's welcome message |

Never give a server variable a `REACT_APP_` prefix: Create React App would embed it in the public bundle.

### Run locally

```bash
REACT_APP_ALLOW_DESKTOP=true npm start      # UI at http://localhost:3000
npx netlify dev                             # UI + functions together
```

Outside Telegram there is no signed-in user, so use [Telegram's test environment](https://core.telegram.org/bots/webapps#testing-mini-apps) or a tunnel (for example `ngrok`) pointed at your dev server to play for real.

### Deploy

1. Push to a Netlify site (build command and functions folder are in `netlify.toml`; API routing is in `public/_redirects`).
2. Add the environment variables in the Netlify dashboard.
3. Deploy the Firestore rules: `npx firebase-tools deploy --only firestore:rules`.
4. Register the webhook:
   ```bash
   curl "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/setWebhook" \
     -d url=https://<your-site>.netlify.app/.netlify/functions/telegram-bot \
     -d secret_token=$TELEGRAM_WEBHOOK_SECRET
   ```
5. For membership checks, add the bot to each task's chat (it must be able to see members).

### Adding a social task

Add an entry to `src/config/socialTasks.json` (`id`, `title`, `description`, `actionLabel`, `url`, `chatId`, `reward`, `failMessage`). The Tasks screen, the membership check allow-list and the server-side reward all read this file.

## Project structure

```
.
├── firestore.rules             # Firestore security rules (+ firebase.json)
├── netlify.toml                # build + functions config
├── netlify/functions/
│   ├── telegram-bot.js         # bot webhook (/start, welcome message, Play button)
│   ├── check-membership.js     # GET  /api/check-membership
│   ├── sync-taps.js            # POST /api/sync-taps   (server-validated taps)
│   ├── claim-task.js           # POST /api/claim-task  (server-validated rewards)
│   ├── lib/                    # telegramAuth, rules (anti-cheat), firebaseAdmin, http
│   └── __tests__/              # node:test suites
├── public/                     # static images, index.html, _redirects
└── src/
    ├── App.js                  # shell, maintenance flag, footer
    ├── config/socialTasks.json # single source of truth for social tasks
    ├── context/userContext.js  # player state, Firestore loading, stats, leaderboard
    ├── pages/                  # Plutos (tap), Ref (leaderboard), Tasks, Boost, Cards, Stats
    ├── Components/             # SocialTask, Levels, MilestoneRewards, Rewards, Footer, ...
    └── utils/                  # gameLogic (+ tests), api, checkMembership
```

## Tests

```bash
npm run test:ci          # Jest game-logic tests + Netlify function tests
npm run test:functions   # function tests only
CI=true npm run build    # production build, warnings fail like on Netlify
```

Covered: league thresholds and progress, number formatting, offline energy refill, UTC daily reset and countdown, the tap rate limiter, referral bonus maths, Telegram initData signature checks (valid, wrong token, tampered, expired), the server anti-cheat rules, and the `sync-taps` / `claim-task` handlers end to end against an in-memory Firestore stub.

## Roadmap

- Issue Firebase Auth custom tokens from a verified initData so Firestore rules can tie every document to its owner
- Move boosts and milestone/referral claims to server functions as well
- Mining cards that add points per hour (the Cards screen is a preview today)
- Admin screen for managing social tasks

## Acknowledgements

This project started from the open "TapSwap clone" Telegram Mini App template (React + Firebase), the same code base that appears in public repositories such as [steveyout/TapSwap](https://github.com/steveyout/TapSwap) (`mini-app/`). That template is published without a license file. Page and component names such as `Plutos.js`, `userContext.js`, the Boost screen and the Tap Guru / Full Tank boosters come from it.

### What's new in this version

- Rebranded as **BIRR** with its own bot, Netlify deployment and Telegram community
- Bot token moved out of the client; membership checks go through a Netlify function with a chat allow-list
- Server-validated tap syncing and task claims with Telegram initData verification and anti-cheat rules (`sync-taps`, `claim-task`)
- `firestore.rules` for the game's collections
- One configurable `SocialTask` component and `socialTasks.json` instead of five copy-pasted task screens (this also fixed the WhatsApp task sharing the Telegram task's id)
- Real leaderboard (top 100 by balance, your rank highlighted) and real player counts using Firestore aggregation queries instead of downloading every user three times
- Honest Stats screen in place of the old "airdrop" and lottery screens; misleading token, exchange and prize texts removed
- Fixes: wrong player count (was multiplied by 100), broken Diamond league image, `useNavigation` misuse, crash when `timeSta` was null, string concatenation in `totalBalance`, stuck upgrade buttons, Telegram back button misbehaving on the Tasks screen, API calls swallowed by the SPA redirect, league thresholds that disagreed between screens
- Maintenance mode and desktop access as environment flags, Share button for invites, client tap rate limit, unit tests and CI

## License

No open-source license is granted for this repository. Parts of the code come from the unlicensed template credited above; check with its authors before reusing those parts commercially.

## Author

**Surafel Diriba**
[GitHub @DevSurafel](https://github.com/DevSurafel) · [Portfolio](https://devsurafel.github.io/?utm_source=birr-tap-game)

# WhoChng? 🧧

**A realtime scoreboard for friendly home games.** Everyone joins a room with a code,
the banker taps in each round's results, and at the end of the night WhoChng tells you
exactly who pays whom, with a PayNow QR for each payment.

> 🚧 Work in progress. Aiming to be live before Chinese New Year 2027.
> **Now playable on a single phone** (pass it around the table). Multi-phone rooms are next.

## Why

When friends play cards at home, nobody carries cash. Everyone tracks their own running total
on their phone's calculator, and at the end the numbers never add up. Someone missed a round,
someone subtracted instead of added, someone forgot the 2x for Ban Luck.

The cause is that every person keeps an **independent** number. WhoChng records every result
as a **transfer between two people** (player ↔ banker) in one shared ledger. Every transfer
adds to one balance and subtracts the same amount from another, so the balances **always sum
to zero**. There is nothing left to drift.

## Features (planned for v1)

- 🀄 **Rooms by code.** Join with a 4-letter code, link or QR. No sign-up.
- 🃏 **Singapore-style blackjack** with configurable house rules: Ban Luck, Ban Ban, 777,
  Five Card, running at 15, banker runs, and editable multipliers.
- ⚡ **Live for everyone.** The banker taps hands, and the app works out every payout.
- 🚩 **Disputes and edits.** Anyone can flag a round, and edited rounds stay marked.
- 💸 **Fewest payments.** Settles up with at most *n − 1* payments, each with a PayNow QR.
- 🐱 **Lucky mascots and end-of-night awards**, like *Cai Shen of the Night*, *Bust Lightyear*
  and *Ownself Bank Ownself Lose*.

## How it's built

| Part | Tech |
|---|---|
| `packages/core` | Rules engine, ledger and settlement in pure TypeScript, shared by app and server |
| `apps/web` | React, Vite and Tailwind, mobile-first |
| `apps/server` | Cloudflare Workers + Durable Objects, one per room, over WebSockets *(coming)* |
| Tests | Vitest, plus property-based tests with fast-check that generate thousands of random sessions |
| CI | GitHub Actions: type check and tests on every push |

Money is stored as integer cents throughout, so there are no floating-point rounding errors.

See [docs/DESIGN.md](docs/DESIGN.md) for the full design.

## Running locally

Requires Node 22+ and pnpm.

```bash
pnpm install
pnpm dev        # app at http://localhost:5173
pnpm test       # unit + property tests
pnpm typecheck
pnpm build
```

To try it on your phone, run `pnpm dev --host` and open the network address it prints
(phone and computer on the same Wi-Fi).

## Disclaimer

WhoChng is a scorekeeper for friendly games among friends and family. It does not take,
hold or transfer money.

## License

[MIT](LICENSE)

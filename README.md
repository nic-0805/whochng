# WhoChng?

[![CI](https://github.com/nic-0805/whochng/actions/workflows/ci.yml/badge.svg)](https://github.com/nic-0805/whochng/actions/workflows/ci.yml)

**A realtime scoreboard for friendly home games.** Everyone joins a room with a code,
taps Won or Lost after each hand, and at the end of the night WhoChng tells you exactly who
pays whom, with a PayNow QR for each payment.

**Try it: [whochng.nicholasyap0805.workers.dev](https://whochng.nicholasyap0805.workers.dev/)**, best on a phone.

![Two phones side by side: a player taps Won and their cat jumps, while the banker's uncle goes splat and complains](docs/images/round.gif)

![Four screens: home, a player's table, the banker's table, and who pays whom](docs/images/screens.png)

![The awards: the lights go off, a spotlight finds the winner, and a list to share at the end](docs/images/awards.png)

## Why

When friends play cards at home, nobody carries cash. Everyone tracks their own running total
on their phone's calculator, and at the end the numbers never add up. Someone missed a round,
someone subtracted instead of added, someone forgot the 2x for Ban Luck.

The cause is that every person keeps an **independent** number. WhoChng records every result
as a **transfer between two people** (player ↔ banker) in one shared ledger. Every transfer
adds to one balance and subtracts the same amount from another, so the balances **always sum
to zero**. There is nothing left to drift.

## Features

- **Rooms by code.** Join with a 4-letter code, link or QR. No sign-up.
- **Survives bad signal.** Lock your phone, refresh or lose the Wi-Fi, and you come back to the
  same seat. A result tapped twice by accident still counts once.
- **Leave any time.** Nobody gets stuck waiting for you: you sit out, your total stays, and the bank
  moves on if you had it.
- **One tap per hand.** Each player taps their own Won or Lost. The banker taps nothing: their
  total is everyone else's, the other way round. The round ends by itself when the last person is in.
- **Made for Singapore-style blackjack.** Ban Luck, Ban Ban, 777 and Five Card pay 2x, 3x or 7x,
  and you can change what each one pays. The banker can open players one by one and draw in
  between, because results are per player, not worked out from one final banker hand.
- **Disputes and fixes.** Changing a finished round is announced to the whole room, and anyone can
  flag a round that looks wrong.
- **Fewest payments.** Settles up with at most *n − 1* payments, each with a PayNow QR for the
  exact amount. Phone numbers are only sent to the people who owe you.
- **Results for the group chat.** One image with the totals and who pays whom.
- **Twelve characters who react to every round,** from Long Arm Cat to Uncle One Fingernail, and now and
  then have [something to say](docs/CHARACTERS.md#what-they-say) about it. All of them are
  [drawn and animated in code](docs/CHARACTERS.md), so the game has no image files to load.
- **End-of-night awards,** like *Cai Shen of the Night*, *Bust Lightyear* and *Ownself Bank Ownself Lose*.
  Up to six out of eighteen, given out one at a time, each with [its own trophy](docs/CHARACTERS.md#trophies)
  and a picture for the group chat.
- **One phone is enough.** Without a room, one phone keeps score for the whole table. Put WhoChng on your
  home screen and that works without internet too.

## How it's built

| Part | Tech |
|---|---|
| `packages/core` | Rounds, ledger and settlement in pure TypeScript, shared by app and server |
| `apps/web` | React, Vite and Tailwind, mobile-first |
| `apps/server` | Cloudflare Workers + Durable Objects, one per room, over WebSockets |
| Tests | Vitest, plus property-based tests with fast-check that play random sessions; the server's tests run inside Cloudflare's own runtime. Playwright plays whole games on up to four phones at once, including lost signal and scanning the QR codes |
| CI | GitHub Actions: type check, tests, browser tests and build on every push. What passes moves on to the `live` branch, and Cloudflare publishes that |

```mermaid
flowchart LR
  A["Player's phone"] -- "I won, 2x" --> R
  B["Banker's phone"] -- "everyone else lost" --> R
  R["Room (Durable Object)<br/>checks permission, applies the<br/>rules from packages/core, saves"]
  R -- "whole room, live" --> A
  R -- "whole room, live" --> B
```

Phones only send what someone *wants* to do. The room decides whether they may, works out the
money itself, and sends everyone the same new state. Every tap names the round it belongs to, so one
that arrives late can't land in the next round.

The one exception to "everyone gets the same" is PayNow numbers. They're stored apart from the room, and
the server adds a number only to the updates of its owner and of whoever owes them. The QR codes are made
on the phone itself, following the SGQR format; no payment service is involved.

Money is stored as integer cents throughout, so there are no floating-point rounding errors.

See [docs/DESIGN.md](docs/DESIGN.md) for the full design.

## Running locally

Requires [Node](https://nodejs.org) 22+ and pnpm (`npm install -g pnpm`).

```bash
pnpm install
pnpm dev        # app at http://localhost:5173, with the room server beside it
pnpm test       # unit, property and server tests
pnpm e2e        # plays the built app in a browser, one per phone
pnpm typecheck
pnpm build
```

Before the first `pnpm e2e`, download its browser with
`pnpm --filter @whochng/e2e exec playwright install chromium`. If the room server is already running,
the tests use it with the app as last built, so run `pnpm build` first.

To try it on your phones, open the network address `pnpm dev` prints (phones and computer on the
same Wi-Fi).

`pnpm run deploy` builds everything and publishes it to your own Cloudflare account.

## Disclaimer

WhoChng is a scorekeeper for friendly games among friends and family. It does not take,
hold or transfer money.

## License

[MIT](LICENSE)

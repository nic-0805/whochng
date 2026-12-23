# WhoChng? — Design Doc

> A realtime scoreboard for friendly home games (starting with Singapore-style blackjack).
> Everyone joins a room with a code, the banker taps in each round's hands, and at the end
> WhoChng tells you exactly who pays whom — down to a PayNow QR.

**Status:** rooms and settling up working (M3) · **Target:** live before Chinese New Year 2027 (Sat 6 Feb 2027, Year of the Goat)

---

## 1. The problem

Friends play at someone's home, nobody carries cash, and everyone tracks their own running
total on their phone's calculator. At the end, the numbers never add up: someone missed a
round, someone added instead of subtracted, someone forgot their 2x Ban Luck.

**Why it breaks:** each person keeps an *independent* number. Errors are invisible until the end.

**The fix:** record every result as a **transfer between two people** (player ↔ banker).
One ledger, shared by everyone, live. Every transfer adds to one balance and subtracts from
another, so the sum of all balances is **zero by construction**. It cannot drift.

WhoChng never touches money. It only tells you who owes whom.

---

## 2. Scope

### v1 (CNY 2027)
- Rooms joined by 4-letter code, link or QR. No accounts.
- Singapore blackjack mode with configurable house rules.
- Banker enters results with hand-type buttons; app computes payouts.
- Live balances for everyone; round history with edit + dispute flag.
- Pass-the-bank (manual) + optional auto-rotate every N rounds.
- Settlement with fewest transfers + optional PayNow QR per transfer.
- End-of-night awards + shareable summary image for the WhatsApp group.
- Mascots with win/lose reactions, sounds, "HUAT AH!" moments.
- Single-device mode (pass the phone) as an offline fallback.

### Later
- Hybrid entry: players pre-tap their own hand, banker confirms.
- Bank limit (banker caps total exposure per round).
- More game modes on the same ledger: mahjong tally, niu niu, generic "+/−" mode.
- EN / 中文 toggle.
- Persistent friend groups with all-time stats.

---

## 3. Blackjack rules engine

### 3.1 Hand types (what the banker taps)

| Hand | Meaning | Default multiplier | Toggleable |
|---|---|---|---|
| `16`…`21` | Normal stand total | 1x | Min stand editable; standing under it is an extra rule |
| `Bust` | Over 21 | — | — |
| `Normal` | Player's ordinary hand when the exact total can't matter (banker has a special or busts). Saves tapping every total | 1x | — |
| `Ban Ban` | Two aces (first 2 cards) | 3x | yes, multiplier editable |
| `Ban Luck` | Ace + 10/J/Q/K (first 2 cards) | 2x | yes, multiplier editable |
| `777` | Three 7s | 7x | yes, multiplier editable |
| `Five Card` | 5 cards, total ≤ 21 | 2x | yes, multiplier editable |
| `Five Card 21` | 5 cards, total exactly 21 | 3x | **off by default** (extra rule) |
| `Run` (player) | Player has 15 on first 2 cards and walks away | void | yes |
| `Run` (banker) | Banker has 15 on first 2 cards and walks away → whole round void | void | **off by default** (extra rule) |

All specials apply to the **banker too**: banker Ban Ban means every player pays 3x, and so on.

### 3.2 Resolving one player vs the banker

Hands are ranked:

```
777  >  Ban Ban  >  Ban Luck  >  Five Card 21  >  Five Card  >  totals (21 … 16)  >  Bust
```

For each player with bet `b`:

1. Banker ran (if rule on) → **0** for everyone.
2. Player ran → **0**.
3. Both bust → **0** (draw).
4. Same rank (e.g. both Ban Luck, both 19) → **0** (draw).
5. Otherwise the higher-ranked hand wins, and the payout is `b × winner's multiplier`.
   - Player busts, banker 17 → player −1x.
   - Banker busts, player Five Card → player +2x.
   - Banker Ban Luck, player 20 → player −2x.

The result is one **transfer** of that amount between player and banker.

### 3.3 Money
- All amounts are stored as **integer cents** (no floating-point errors).
- Each round stores a snapshot of the multipliers it used, so changing rules mid-session
  never rewrites past rounds.
- Balances are **always derived** from the round history, never stored on their own.
- Property-based tests assert the invariant: *sum of balances = 0* after any sequence of
  rounds, edits and rule changes.

### 3.4 Decided edge cases
- **Minimum to stand** is 16 by default. Standing below it is an extra rule (off by default);
  when on, low totals are entered and compared like any other total.
- **Five Card vs Five Card** is a draw.
- **Ranking** is as listed in 3.2.

---

## 4. How a round works

1. **Bets:** each player's bet is sticky; they can change it until the banker
   taps **Lock bets and deal** (and the banker can open the bets again).
   Banker sets the room min/max bet.
2. **Play** happens at the table with real cards.
3. **Results (banker's phone):**
   - Banker taps their own hand first.
   - If it's an instant special (Ban Ban / Ban Luck / 777), every player is pre-filled as
     beaten, and the banker only changes the exceptions.
   - Otherwise the banker taps each player's hand from a row of buttons.
   - Live preview of each player's +/− before confirming.
4. **Confirm:** round saved, balances animate, mascots react.
5. **Disputes:** anyone can flag a round. The banker sees the flag and either fixes the
   round or marks it correct. Fixed rounds show an "edited" tag.

```
┌─────────────────────────────┐
│ Round 14 · Banker: Wei 🐱    │
│ Banker hand: [ 18 ]         │
├─────────────────────────────┤
│ Jia Hui  $5                 │
│ 16 17 18 19 20 21 BUST      │
│ BanBan BanLuck 777 5Card RUN│
│                    → +$10   │
├─────────────────────────────┤
│ Marcus  $2   ...            │
└─────────────────────────────┘
        [ Confirm round ]
```

---

## 5. Rooms and people
- **Join:** nickname + pick a mascot. A 4-letter code (no confusing characters like O/0, I/1),
  plus a join link and QR on the host's screen.
- **Rejoin:** player id + secret token kept on the phone, so refreshing or a dead
  battery doesn't lose your seat.
- **Lifetime:** rooms expire 24h after last activity. Export the summary before then.
- **Sitting out:** skip rounds without leaving. Someone who has played can't be removed, because
  that would leave a hole in the ledger.

| Can… | Player | Banker | Host |
|---|:-:|:-:|:-:|
| Change own bet, name, mascot; sit out; flag a round | ✓ | ✓ | ✓ |
| Lock bets, enter results, pass the bank, set min/max bet | | ✓ | ✓ |
| Fix or delete a past round | only rounds they banked | ✓ | ✓ |
| Change house rules, start the game, remove people, hand over host | | | ✓ |

The host can stand in for a banker whose phone died. If the host's own phone dies, anyone can
take over as host, but only while the host is disconnected.

---

## 6. Settlement
- Net balances → **fewest-transfers** list using greedy matching (largest debtor pays
  largest creditor, repeat). At most *n − 1* transfers for *n* people.
  *(The true minimum is NP-hard in general; greedy is simple, deterministic and never needs more than n − 1. Good README talking point.)*
- **PayNow QR:** players can optionally add their mobile number. For each transfer, the QR is
  generated **in the browser** using the SGQR / EMVCo PayNow format, with the exact amount fixed.
  The receiver can hold up the QR for the payer to scan, or the payer can save it as an image and
  open it from their own bank app. Must be tested against real bank apps before launch.
- **Who sees a phone number:** anyone with the code can enter a room, so numbers are never part of
  the shared room state. The server keeps them separately and sends each one only to its owner and
  to people who owe that person right now. They're deleted with the room, or when their owner leaves.
  In one-phone mode they stay on that phone until the game ends.
- **Summary image:** balances and transfers, drawn to a PNG on the phone for the group chat, never
  with phone numbers. Awards and mascot art join it in M4.

---

## 7. End-of-night awards

| Award | Who gets it |
|---|---|
| 🧧 **Cai Shen of the Night** | Biggest winner |
| 🏧 **Walking ATM** | Biggest loser |
| 🎢 **Huat Then Kena** | Was the top earner at some point, ended negative |
| 🔥 **From Longkang to Lambo** | Was lowest at some point, ended positive |
| 🏃 **Kiasu Runner** | Ran at 15 the most times |
| 🚀 **Bust Lightyear** | Most busts |
| ✋ **High Five** | Most Five Card hands |
| 🍀 **Ban Luck Magnet** | Most Ban Lucks / Ban Bans |
| 🎰 **Jackpot Ah Pek** | Hit 777 (instant legend) |
| 🏦 **Ownself Bank Ownself Lose** | Lost the most while being banker |
| 🪑 **Banker Hot Seat** | Most rounds as banker |
| 😩 **Sian Streak** | Longest losing streak |
| 🥵 **Steamboat** | Longest winning streak |
| 🐟 **Ikan Bilis** | Smallest average bet |
| 🐋 **Ah Huat Whale** | Biggest average bet |
| 💰 **Biggest Single Huat** | Largest single-round win |
| 🇨🇭 **Switzerland** | Ended closest to $0 (came for the snacks) |
| ☕ **Kopi Money Only** | Won less than $2 after all that |
| 😅 **Paiseh Award** | Most rounds flagged or edited |
| 🤝 **Bo Jio** | Joined the latest |

Show 5–6 per night, with the funniest ones picked first.

---

## 8. Look and feel
- Red, gold, cream. Chinese characters as decoration (發, 福, 旺, 財), English text with a light Singlish touch.
- Mobile-first, one-hand use, big tap targets. Works on desktop as a centred column.
- Mascot reactions on every round: happy on win, sad on loss, special animation on specials.
- Firecracker sound + gold burst on Ban Luck / 777. Haptics where the phone supports it.
- Installable phone web app (PWA).
- Footer note: *"WhoChng is a scorekeeper for friendly games. It does not handle money."*

See [MASCOTS.md](./MASCOTS.md) for the mascot list and image-generation guide.

---

## 9. Tech

**Decided**
- TypeScript everywhere, pnpm monorepo.
- `packages/core` — rules engine, ledger, settlement. Pure functions, no I/O. Shared by client and server.
- `apps/web` — React + Vite + Tailwind, PWA.
- Unit and property tests on `core`, Playwright tests for the full join → play → settle flow,
  GitHub Actions CI on every push.

- `apps/server` — Cloudflare Workers + **Durable Objects**. Each room is one Durable Object:
  a single, authoritative copy of the room that runs the same `core` rules code as the app,
  holds the WebSocket connections and saves the room to its built-in storage.

**Why Durable Objects over Supabase**
- A room with a code is exactly one Durable Object, so there is one source of truth per table.
- Game rules run on the server, so a phone can't send made-up results.
- Supabase free projects pause after a week without use, which is bad for an app used mostly at CNY.
- Runs close to Singapore, and the free tier is enough for friend groups.
- Trade-off: we build reconnects and the message protocol ourselves, and there's no admin
  dashboard. Long-term history (all-time stats) would need Cloudflare D1 later.

**Sync model:** clients send small intent messages (`setBet`, `lockBets`, `recordRound`,
`flagRound`…; see `packages/core/src/protocol.ts`). The server checks them with `core`, updates
the room, and broadcasts the full room state. Room state is tiny, so full snapshots keep the
client simple and make reconnecting trivial.

**When the signal drops:**
- The phone reconnects by itself with growing, slightly random delays, and checks the line as soon
  as the app is back in the foreground.
- Each round gets its id when the entry screen opens, and the server ignores an id it already has.
  So if a save's answer is lost, tapping Save again can't count the round twice.
- Idle rooms hibernate: Cloudflare keeps the sockets open while the room itself uses no compute.

```
whochng/
├── apps/
│   ├── web/        React PWA
│   └── server/     Cloudflare Worker + one Durable Object per room
├── packages/
│   └── core/       rules engine + ledger + settlement (heavily tested)
└── docs/
```

---

## 10. Milestones

| # | Milestone | Done when |
|---|---|---|
| M0 ✅ | Core engine | Rules, payouts, settlement fully unit-tested |
| M1 ✅ | Single-device mode | Whole game playable on one phone, no server |
| M2 ✅ | Realtime rooms | Join by code, live sync, reconnect, deploy |
| M3 ✅ | Settlement | Fewest transfers, PayNow QR, share image |
| M4 | Fun layer | Mascots, reactions, awards, sounds |
| M5 | Ship | PWA, e2e tests, CI, README with GIFs, live URL |

Building M1 before M2 means the UX can be tested with friends early, and it remains the offline fallback.

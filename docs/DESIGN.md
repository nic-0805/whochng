# WhoChng? — Design Doc

> A realtime scoreboard for friendly home games (starting with Singapore-style blackjack).
> Everyone joins a room with a code and taps Won or Lost after each hand, and at the end
> WhoChng tells you exactly who pays whom — down to a PayNow QR.

**Status:** playable from start to finish, in its new look · **Target:** live before Chinese New Year 2027 (Sat 6 Feb 2027, Year of the Goat)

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
- Singapore blackjack payouts, editable to match the house rules.
- Each player taps their own result; the banker's adds up by itself.
- Live balances for everyone; round history with edit + dispute flag.
- Pass the bank between rounds.
- Settlement with fewest transfers + optional PayNow QR per transfer.
- End-of-night awards + shareable summary image for the WhatsApp group.
- Characters with win/lose reactions, something to say, "HUAT AH!" moments.
- Single-device mode (pass the phone) as an offline fallback.
- On the home screen like an app.

### Later
- Sounds, and haptics where the phone supports it.
- Auto-rotate the bank every N rounds.
- Bank limit (banker caps total exposure per round).
- More game modes on the same ledger: mahjong tally, niu niu, generic "+/−" mode.
- EN / 中文 toggle.
- Persistent friend groups with all-time stats.

---

## 3. Results, not hands

The first version asked for everyone's hand (16, 17, Ban Luck, Bust…) and worked out who won.
It was dropped for two reasons:

- **It didn't match the game.** The banker may open players one at a time and draw in between. Say
  the banker opens Charlie at 17 against 16, opens Bob, then draws and busts. Charlie lost, Bob won
  and Alice wins, but no single banker hand gives all three results.
- **It was too much to tap.** People at the table already know who won. The hard part is the adding
  up, so that's the part the app does.

### 3.1 What a result is

| Field | Values |
|---|---|
| Outcome | Won, Lost or Draw, from the player's side |
| Times | 1x, or what the special hand pays |
| Bet | The player's bet at the moment of the tap |

One result is one **transfer** of `bet × times` between player and banker. The banker has no result
of their own: theirs is the sum of everyone else's, the other way round.

### 3.2 House rules

| Special hand | Meaning | Pays |
|---|---|---|
| `Ban Luck` | Ace + 10/J/Q/K (first 2 cards) | 2x |
| `Ban Ban` | Two aces (first 2 cards) | 3x |
| `777` | Three 7s | 7x |
| `Five Card` | 5 cards, total ≤ 21 | 2x |
| `Five Card 21` | 5 cards, total exactly 21 | 3x, **off by default** |

Each can be turned off or paid differently, and the room can set a minimum and maximum bet. The
payouts become buttons on the result pad (2x, 3x, 7x), and they count for the banker's hand too.
Running at 15 and ties are both a Draw. Everything else, like the minimum to stand on, is settled at the table
and doesn't change what gets tapped.

### 3.3 Money
- All amounts are stored as **integer cents** (no floating-point errors).
- Each result keeps its own bet and multiplier, so changing rules or bets later never rewrites
  past rounds.
- Balances are **always derived** from the results, never stored on their own.
- Property-based tests assert the invariant: *sum of balances = 0* after any sequence of
  taps, fixes and rule changes.

---

## 4. How a round works

1. **Bets** are sticky, so most rounds need no tapping here. A changed bet is announced to the room.
   Once the first result of a round is in, bets are fixed until yours is in too; after that you're
   setting the next one.
2. **Play** happens at the table with real cards.
3. **Results:** everyone taps **Won** or **Lost** on their own phone as they're opened. For a special
   hand, tap `2x` first. Totals move straight away.
   - The banker (or host) can tap a name to enter it for someone who forgot.
   - If the banker busts or gets a special, **Same result for everyone** fills in whoever is left
     without touching results already in.
4. **The round ends by itself** when the last person is in, and the next one opens. There is no save
   button. Buttons rest for a second so a double tap can't land in the new round.
5. **Mistakes:** you can change your own result in the current and the last round; the banker and host
   can fix any round. Changes to a finished round are announced and leave an "edited" tag. Anyone can
   flag a round that looks wrong.

People who join or come back halfway through a round aren't waited for; they're in from the next one.

```
┌─────────────────────────────┐
│            Alice            │
│            +$12             │
│ ┌───────────┐ ┌───────────┐ │
│ │   Lost    │ │    Won    │ │
│ │    -$5    │ │    +$5    │ │
│ └───────────┘ └───────────┘ │
│  Draw    2x     3x     7x   │
│  Bet $5                     │
└─────────────────────────────┘
```

---

## 5. Rooms and people
- **Join:** nickname + pick a character. A 4-letter code (no confusing characters like O/0, I/1),
  plus a join link and QR on the host's screen.
- **Rejoin:** player id + secret token kept on the phone, so refreshing or a dead
  battery doesn't lose your seat.
- **Lifetime:** rooms expire 24h after last activity. Export the summary before then.
- **Sitting out:** skip rounds without leaving. Someone who has played can't be removed, because
  that would leave a hole in the ledger.
- **Leaving:** a small door in the corner of every page but the awards, and one question to confirm. It's never
  refused, and nobody gets stuck. If you never played, your seat is gone. If you did, you sit out, your
  total stays, and you can come back. A banker's bank goes to the next player, after the round if one is
  being played. Without a connection you still get out, and you're told the table may not know.

| Can… | Player | Banker | Host |
|---|:-:|:-:|:-:|
| Tap own result; change own bet, name, character; sit out; flag a round; leave | ✓ | ✓ | ✓ |
| Change own result in the last round | ✓ | ✓ | ✓ |
| Enter anyone's result, pass the bank, set min/max bet | | ✓ | ✓ |
| Fix or delete any past round | only rounds they banked | ✓ | ✓ |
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
  open it from their own bank app. Scanned successfully with one bank app so far.
- **Who sees a phone number:** anyone with the code can enter a room, so numbers are never part of
  the shared room state. The server keeps them separately and sends each one only to its owner and
  to people who owe that person right now. They're deleted with the room, or when their owner leaves.
  In one-phone mode they stay on that phone until the game ends.
- **Summary image:** balances and transfers, drawn to a PNG on the phone for the group chat, never
  with phone numbers. Awards join it in M4.

---

## 7. End-of-night awards

Worked out from results alone, in `packages/core/src/awards.ts`. A title can joke about busting, but
the line under it only says what the results show ("Lost 9 of 16 hands"). Listed funniest first.

| Award | Who gets it | Only if |
|---|---|---|
| **Cai Shen of the Night** | Biggest winner | Anyone is up |
| **Walking ATM** | Biggest loser | Anyone is down |
| **Jackpot Ah Pek** | Won at the biggest multiplier (7x is an instant legend) | 3x or more |
| **From Longkang to Lambo** | Was last at some point, ended positive | Last after round 5 or later, and climbed 5 average bets |
| **Huat Then Kena** | Was the top earner at some point, ended negative | Leading after round 5 or later, and dropped 5 average bets |
| **Ownself Bank Ownself Lose** | Lost the most while being banker | 3 rounds as banker, down 3 average bets |
| **Sian Streak** | Longest losing streak | 4 rounds; a draw breaks it |
| **Steamboat** | Longest winning streak | 4 rounds; a draw breaks it |
| **Ban Luck Magnet** | Most wins at 2x or more | 2 wins |
| **Bo Jio** | Joined the latest, going by the first round they played | Missed 3 rounds |
| **Kiasu Runner** | Most draws | 3 draws |
| **Bust Lightyear** | Lost the most hands | 5 hands |
| **Kopi Money Only** | Won less than $2 after all that | 5 rounds played, and not the biggest winner |
| **Switzerland** | Ended closest to $0 (came for the snacks) | 5 rounds played, within 1 average bet of $0 |
| **Biggest Single Huat** | Largest single-round win, as player or banker | 3 average bets |
| **Ikan Bilis** | Smallest average bet | 5 hands, at most ⅔ of the table's average |
| **Ah Huat Whale** | Biggest average bet | 5 hands, at least 1½ times the table's average |
| **Banker Hot Seat** | Most rounds as banker | 5 rounds, 1½ times an even share, and someone else banked too |

"Average bet" is the whole table's, so the same minimums suit a $1 table and a $50 one. Streaks count
rounds as banker too, and rounds someone sat out don't break them. The open round counts as soon as it
has a result, like the totals.

**Which ones show:** six at most.
1. Cai Shen and Walking ATM always come first.
2. Each next award goes to whoever has the fewest so far, funniest first if that's equal. A comeback, a
   collapse or a 7x win counts as one award fewer, so it isn't dropped just because that person is
   already the biggest winner or loser.
3. Nobody gets more than two (or an even share, if only two people played), even if that means showing
   fewer. One more award isn't worth piling on whoever had the worst night.
4. Nobody gets two awards for the same story: Biggest Single Huat on top of Jackpot, or Switzerland on
   top of Kopi Money.

**Ties:** whoever has the fewest awards so far, then whoever has less money, then seating order. The line
says who they tied with. If more than half the table ties, nobody stood out and the award is skipped.

**The show:** a banner on the Settle up page opens it. One award at a time: the lights go off, the title
and trophy appear, then a spotlight finds the winner, who jumps or goes splat. They run in the opposite
order, so the biggest winner comes last. After that comes a list of everything, and a picture to share.
- Everyone watches on their own phone, at their own speed. Nothing is sent to the room for it.
- The show sticks to the results from when it started. The list and the picture follow any later fixes.
- The Next button only appears together with the winner, so a double tap can't skip anybody.

**Left out:** Paiseh Award (most rounds flagged or edited). A round only remembers *that* it was edited,
not whose result was wrong, and a flag names the person who spotted the problem and is wiped once it's
fixed. It would tease the wrong person.

---

## 8. Look and feel
- **Wacky, not lucky.** Twelve odd characters drawn in code, thick outlines, loud flat colours, hard
  shadows, nothing perfectly straight. English text with a light Singlish touch. No emojis.
- **Your total is the biggest thing on your phone,** with your character reacting to it underneath.
- **Your phone is your character's colour,** so it's obvious whose is whose. A shared phone takes the
  banker's colour.
- Mobile-first, one-hand use, big tap targets. A player never has to scroll the table, even on an
  iPhone SE. Works on desktop as a centred column.
- Fonts: Bagel Fat One for names and numbers, Balsamiq Sans for everything else.
- **Everyone moves.** Big characters have habits (waving, dripping, chewing), and everyone jumps for a win
  or goes splat for a loss, once per result. Light enough for an old phone, and off for people who ask
  theirs for less motion. See [CHARACTERS.md](./CHARACTERS.md#how-they-move).
- **They talk, but not much.** Your own character says one short line after about a third of your hands, and
  always for the big moments: a 7x, every fourth loss in a row, getting the bank, or keeping the whole
  table waiting. It's gone after three seconds, needs no tap, and never covers your total or a button.
  Nobody jokes about money on the Settle up page. See [CHARACTERS.md](./CHARACTERS.md#what-they-say).
- Footer note: *"WhoChng is a scorekeeper for friendly games. It does not handle money."*

See [CHARACTERS.md](./CHARACTERS.md) for the characters and how they're drawn.

---

## 9. Tech

**Decided**
- TypeScript everywhere, pnpm monorepo.
- `packages/core` — rounds, ledger, settlement. Pure functions, no I/O. Shared by client and server.
- `apps/web` — React + Vite + Tailwind, PWA.
- Unit and property tests on `core`, Playwright tests for the full join → play → settle flow,
  GitHub Actions CI on every push.

- `apps/server` — Cloudflare Workers + **Durable Objects**. Each room is one Durable Object:
  a single, authoritative copy of the room that runs the same `core` rules code as the app,
  holds the WebSocket connections and saves the room to its built-in storage.

**Why Durable Objects over Supabase**
- A room with a code is exactly one Durable Object, so there is one source of truth per table.
- Permissions and money are worked out on the server, so a phone can't change someone else's result
  or the totals.
- Supabase free projects pause after a week without use, which is bad for an app used mostly at CNY.
- Runs close to Singapore, and the free tier is enough for friend groups.
- Trade-off: we build reconnects and the message protocol ourselves, and there's no admin
  dashboard. Long-term history (all-time stats) would need Cloudflare D1 later.

**Sync model:** clients send small intent messages (`setBet`, `setResults`, `passBank`,
`flagRound`…; see `packages/core/src/protocol.ts`). The server checks them with `core`, updates
the room, and broadcasts the full room state. Room state is tiny, so full snapshots keep the
client simple and make reconnecting trivial.

**When the signal drops:**
- The phone reconnects by itself with growing, slightly random delays, and checks the line as soon
  as the app is back in the foreground.
- Every result names its round and player. Sending the same one again changes nothing, so if the answer
  to a tap is lost, tapping again can't count it twice. A late tap changes the round it was meant for.
- Idle rooms hibernate: Cloudflare keeps the sockets open while the room itself uses no compute.

**Without internet:** a small service worker ([`sw.js`](../apps/web/src/sw.js)) keeps a copy of the app on the
phone, so a one-phone game opens and goes on. The page itself always comes from the network when there is
one, so a new version shows up on the next visit and nobody gets stuck on an old one. If the network
doesn't answer within four seconds, the copy opens.

**Publishing:** a push to `main` runs every test on GitHub. Only if all of them pass does GitHub move the
`live` branch to that commit, and Cloudflare publishes `live`. The site's address is in
[`vite.config.ts`](../apps/web/vite.config.ts), because chat apps want a full address for the preview picture.

```
whochng/
├── apps/
│   ├── web/        React PWA
│   └── server/     Cloudflare Worker + one Durable Object per room
├── packages/
│   └── core/       rounds + ledger + settlement (heavily tested)
└── docs/
```

---

## 10. Milestones

| # | Milestone | Done when |
|---|---|---|
| M0 ✅ | Core engine | Payouts, ledger, settlement fully unit-tested |
| M1 ✅ | Single-device mode | Whole game playable on one phone, no server |
| M2 ✅ | Realtime rooms | Join by code, live sync, reconnect, deploy |
| M3 ✅ | Settlement | Fewest transfers, PayNow QR, share image |
| M3.5 ✅ | One-tap results | Won / Lost per player replaces entering hands |
| M3.8 ✅ | New look | Twelve characters, every screen redrawn |
| M4 ✅ | Fun layer | Movement ✅, awards screen ✅, speech bubbles ✅ |
| M5 ✅ | Ship | Home screen app, link preview, e2e tests, CI, README with GIFs, live URL |

Building M1 before M2 means the UX can be tested with friends early, and it remains the offline fallback.

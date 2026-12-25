# WhoChng? — The characters

Everyone at the table picks one of twelve characters. They're meant to be a bit wrong: funny first, cute
second, and slightly ugly is fine. Your phone turns the colour of your character, and they react to
every round.

![The twelve characters, each winning, waiting and losing](images/characters.png)

| id | Name | In one line | Winning | Losing |
|---|---|---|---|---|
| `cat` | **Long Arm Cat** | Cannot stop waving. Doctor also don't know why. | Flexes | The arm gives up |
| `orange` | **Sweaty Orange** | Came in a pair. The other one never text back. | Arms up, still sweating | Stands in a puddle |
| `back` | **Back Half** | Front half of the lion went home already. | Peace sign for the selfie | Tail down, screen cracked |
| `koi` | **Legs Koi** | Brings fortune. Also brings legs. | In love | Belly up |
| `eight` | **Belly Eight** | Lucky number. Unlucky posture. | The belly turns into a heart | Falls over into ∞ |
| `angbao` | **Empty Ang Bao** | Nothing inside. Not even $2. | Mouth full of cash | Moths |
| `caishen` | **Broke Cai Shen** | God of Fortune. Gave it all away on Friday. | Finds an ingot | Hides in the barrel |
| `goat` | **Money Goat** | Ate the winnings. This is their year. | Eats more | Turns green |
| `auntie` | **Auntie Perm** | Up $20 and still asking when you getting married. | Waves the notes | The perm goes flat |
| `cracker` | **Nervous Firecracker** | About to explode. Very sorry about it. | Bang | Damp and grey |
| `bakkwa` | **Handsome Bak Kwa** | Queue three hours for this face. | Winks, teeth sparkling | Somebody took a bite |
| `uncle` | **Uncle One Fingernail** | Growing it since 1987. Don't ask what for. | The nail sparkles | The nail breaks, and the hair goes too |

## How they're drawn

There are no image files. Each character is a function in
[`art.ts`](../apps/web/src/characters/art.ts) that returns SVG shapes for a pose: `normal`, `win` or
`lose` (and `long`, for one very long arm). That keeps them sharp at any size, from a head in the corner
to the results picture, and means every face is ready the moment the app opens.

- **Canvas:** 300 × 340, feet on the ground at about y = 325. Arms and tails may stick out.
- **Pen:** one thick dark line (`INK`, 6.5 wide) around everything, flat colours inside, no gradients.
- **Brushes:** eyes, limbs, slippers, sweat, moths and money come from
  [`draw.ts`](../apps/web/src/characters/draw.ts), so everyone looks drawn by the same person.
- **Wobble:** the shapes are drawn neatly, then [`wobble.ts`](../apps/web/src/characters/wobble.ts) moves
  the points of every line a little, the same way each time. An SVG filter would do that too, but Safari
  blurs filters, and they're slow to animate.

## How they move

Two kinds of movement, both plain CSS in [`motion.css`](../apps/web/src/characters/motion.css):

- **Habits** belong to a part of the drawing. `move('waving', 206, 178, arm)` makes the cat's arm wave
  around its shoulder. Only the big characters do this, not the small heads around the table.
- **Reactions** belong to the whole character: a jump for a win, a splat for a loss, a shrug for a draw.
  They play once for each new result, on every phone. Opening the table again doesn't repeat them.

Everything only moves, turns, scales or fades, and habits run in a few coarse steps, like a flip book.
Five big characters at once still run at 60 frames a second on a processor slowed down six times. For
people who asked their phone for less motion, nothing moves at all.

## What they say

All the lines are in [`lines.ts`](../apps/web/src/characters/lines.ts): at least four for winning and four
for losing for each character, some for special moments that anyone can say, and one for each award. When
they speak is in [`speech.ts`](../apps/web/src/lib/speech.ts).

- You only hear your own character. On a shared phone, only the banker's.
- A line doesn't come back until the others in its list have had a turn.
- The banker speaks when the round is over, not after every tap. Fixing an old round is never a joke.
- Where there's no room for a bubble, like on the smallest phones, they keep quiet.

To add a line, add it to the list. `pnpm test` checks that it's at most 48 letters (32 for awards), has no
emojis, and isn't already someone else's.

## Trophies

Each of the eighteen end-of-night awards has a trophy, drawn the same way in
[`trophies.tsx`](../apps/web/src/characters/trophies.tsx) on a canvas of 160 × 160. It also says how the
winner takes it: happy, sad, or neither. TypeScript complains if an award doesn't have one. Who gets
which award is in [DESIGN.md](./DESIGN.md#7-end-of-night-awards).

![The eighteen trophies](images/trophies.png)

## Adding a character

1. Add a function to `ART` in `art.ts`, with all three moods and at least one `move(…)` in each.
2. Add its name, line, colour and where its face is to `CHARACTERS` in
   [`index.tsx`](../apps/web/src/characters/index.tsx).
3. Give them something to say in `lines.ts`.
4. Run `pnpm test`: it checks that every character has different drawings for each mood, something that
   moves, and a colour of their own.

Never rename an `id`: rooms and saved games remember people by it. Somebody whose character no longer
exists gets a stand-in, always the same one.

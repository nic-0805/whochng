# WhoChng? — Mascots

Each player picks a lucky mascot when joining a room. Mascots are cosmetic but react to
every round.

## Generation guide

Use the same style prompt for every mascot so the set looks like one family:

> *Cute chibi mascot of **[CHARACTER]**, flat vector illustration, thick dark outline,
> red and gold Chinese New Year palette with cream highlights, big expressive eyes,
> front-facing, centred, full body, simple shapes, no text, plain transparent background,
> sticker style, 1024×1024.*

For each mascot, generate **3 expressions** with the same seed or reference image:

| File | Expression | Used when |
|---|---|---|
| `<id>-idle.png` | Neutral, friendly | Default, lobby |
| `<id>-win.png` | Ecstatic, sparkles/coins | Player won the round |
| `<id>-lose.png` | Crying or shocked, sweat drop | Player lost the round |

Optional 4th: `<id>-huat.png` (over-the-top celebration) for Ban Luck / Ban Ban / 777.

Export as transparent PNG, then convert to WebP (~256×256) for the app.
Keep the originals in `assets/mascots/source/` (not served).

## The roster

| # | id | Name | Character | Personality / win pose | Lose pose |
|---|---|---|---|---|---|
| 1 | `caishen` | **Cai Shen** 财神 | God of Wealth: red robe, gold hat, long beard, holds a gold ingot | Throws gold coins in the air | Hat falls over his eyes |
| 2 | `kitty` | **Ah Miao** 招财猫 | White lucky cat, red collar, gold bell, one paw raised | Paw waving furiously | Paw drops, ears flat |
| 3 | `eight` | **Lucky Ba** 八 | A plump gold number 8 with arms and legs | Double thumbs up, glowing | Wobbles, about to tip over |
| 4 | `ahpek` | **Ah Pek Du Shen** | Original gambling uncle: slicked hair, sunglasses, toothpick, singlet, slippers, fan of cards | Lowers sunglasses, smug grin | Bites the toothpick in half |
| 5 | `pig` | **Kim Ti** 金猪 | Round golden piggy bank with a coin slot | Coins pouring in the slot | Empty, cracked, sad |
| 6 | `orange` | **Kam Kam** 柑 | Mandarin orange with a leaf on its head | Bouncing, leaf spinning | Peeled and shivering |
| 7 | `koi` | **Lei Lei** 锦鲤 | Red-and-gold koi fish | Leaping out of the water | Flopping on dry land |
| 8 | `angbao` | **Ang Bao** 红包 | Red packet with a face, gold 福 on the front | Bursting with notes | Flat, empty, deflated |
| 9 | `lion` | **Xing Shi** 醒狮 | Lion dance head, big eyes, fluffy fringe | Eating a lettuce (cai qing) | Eyelids drooping shut |
| 10 | `dragon` | **Long Long** 龙 | Chubby baby dragon, gold whiskers | Breathing gold fireworks | Sneezes out a puff of smoke |
| 11 | `toad` | **Jin Chan** 金蟾 | Three-legged money toad sitting on coins, coin in mouth | Spitting coins | Coin falls out of mouth |
| 12 | `ingot` | **Yuan Bao** 元宝 | Gold ingot with a happy face | Shining with sparkles | Tarnished grey |
| 13 | `pineapple` | **Ong Lai** 旺梨 | Pineapple (Hokkien pun for "luck is coming") | Crown leaves spiking up | Leaves wilting |
| 14 | `tart` | **Tart Tart** | Pineapple tart, golden crust | Glistening, golden jam | Crumbling to pieces |
| 15 | `bakkwa` | **Bak Kwa** | Slice of barbecued pork jerky | Sizzling, steam rising | Burnt at the edges |
| 16 | `firecracker` | **Pek Pek** 鞭炮 | Red firecracker with a fuse | Exploding into confetti | Fuse fizzles out |
| 17 | `goat` | **Mie Mie** 羊 | Year of the Goat 2027 zodiac, curly horns, red scarf | Jumping on a pile of coins | Chewing its own scarf nervously |
| 18 | `mahjong` | **Ah Zhong** 红中 | Red Dragon mahjong tile with tiny arms | Flips over to show off | Knocked over, face down |
| 19 | `bat` | **Fu Fu** 蝠 | Little red bat (symbol of 福) | Wings spread, holding 福 sign | Hanging upside down, dizzy |
| 20 | `loveletter` | **Love Letter** 蛋卷 | Rolled CNY egg biscuit | Rolling with joy | Snapped in half |

**Tips**
- #4 Ah Pek is meant to be an **original** uncle character. Don't prompt for any real actor or film character.
- Order the picker so the most-wanted (Cai Shen, cat, 8, Ah Pek) show first.
- 12–14 mascots is plenty for v1; save the rest for later updates.

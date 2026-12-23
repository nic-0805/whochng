/**
 * End-of-night awards: who gets teased for what.
 *
 * The app only knows results (who won or lost, how much, at what payout), never the cards.
 * So a title can joke about busting, but the reason under it only says what the results show.
 *
 * The open round counts as soon as it has a result, exactly like the totals on screen.
 */
import type { PlayerId } from './ledger.js';
import { formatCents, type Cents } from './money.js';
import { bankerAmount, entryAmount, type Outcome, type RoundEntry } from './round.js';
import { sessionBalances, type Session } from './session.js';

export type AwardId =
  | 'caiShen'
  | 'walkingAtm'
  | 'jackpotAhPek'
  | 'longkangToLambo'
  | 'huatThenKena'
  | 'ownselfBank'
  | 'sianStreak'
  | 'steamboat'
  | 'banLuckMagnet'
  | 'boJio'
  | 'kiasuRunner'
  | 'bustLightyear'
  | 'kopiMoney'
  | 'switzerland'
  | 'singleHuat'
  | 'ikanBilis'
  | 'ahHuatWhale'
  | 'bankerHotSeat';

export interface Award {
  /** Never changes, so the app can pick artwork by it. */
  id: AwardId;
  title: string;
  playerId: PlayerId;
  /** One line with real figures, e.g. "Lost $42 in 11 rounds as banker". */
  reason: string;
}

/** Rounds before a standing, an average or an even finish means anything. */
const ENOUGH_ROUNDS = 5;
const MIN_STREAK = 4;
const MIN_LOST_HANDS = 5;
const MIN_DRAWS = 3;
const MIN_SPECIAL_WINS = 2;
const MIN_JACKPOT = 3;
/** Three 7s in the usual rules. Too good to leave out. */
const LEGENDARY_JACKPOT = 7;
const MIN_ROUNDS_MISSED = 3;
const MIN_ROUNDS_BANKED = 3;
const KOPI_MONEY: Cents = 200;

// How big an amount must be, counted in the table's average bet so it suits any stakes.
const BIG_SWING = 5;
const BIG_AMOUNT = 3;

/**
 * The awards to show, in order, at most `limit`. Same session in, same awards out.
 *
 * 1. The biggest winner and biggest loser always come first.
 * 2. After that, the next award is the one whose winner has the fewest so far, and the
 *    funnier one (earlier in RULES) if that's equal. A big story counts as one fewer, so a
 *    great comeback isn't dropped just because it also made that person the biggest winner.
 * 3. Nobody gets more than two (or an even share, at a tiny table). One more award isn't
 *    worth piling on whoever had the worst night.
 * 4. A tie goes to whoever has the fewest awards so far, then whoever has less money, then
 *    seating order. The reason names the tie. If more than half the table ties, nobody
 *    stood out and the award is skipped.
 */
export function sessionAwards(session: Session, limit = 6): Award[] {
  const night = readNight(session);
  const contests = RULES.map((rule) => ({ rule, leaders: findLeaders(rule, night) }));
  const mostEach = Math.max(2, Math.ceil(limit / night.players.length));
  const awards: Award[] = [];
  while (awards.length < limit) {
    const next = pickNext(contests, awards, mostEach);
    if (!next) break;
    awards.push(next);
  }
  return awards;
}

// ---------------------------------------------------------------------------
// The awards

interface Rule {
  id: AwardId;
  title: string;
  /** Shown every night there is a winner, before anything else. */
  always?: boolean;
  /** Awards that would tell the same story twice if one person had both. Listed earlier in RULES. */
  notWith?: AwardId[];
  /** This person's claim to the award, or null if they aren't in the running. */
  claim: (player: PlayerNight, night: Night) => Claim | null;
}

interface Claim {
  /** Highest wins. */
  score: number;
  reason: string;
  /** The kind people retell next year. Worth showing even if they have an award already. */
  bigStory?: boolean;
}

/** Funniest and most remarkable first. */
const RULES: Rule[] = [
  {
    id: 'caiShen',
    title: 'Cai Shen of the Night',
    always: true,
    claim: ({ balance, turns }) =>
      balance > 0
        ? { score: balance, reason: `Up ${formatCents(balance)} after ${plural(turns.length, 'round')}` }
        : null,
  },
  {
    id: 'walkingAtm',
    title: 'Walking ATM',
    always: true,
    claim: ({ balance, turns }) =>
      balance < 0
        ? { score: -balance, reason: `Down ${formatCents(-balance)} after ${plural(turns.length, 'round')}` }
        : null,
  },
  {
    id: 'jackpotAhPek',
    title: 'Jackpot Ah Pek',
    claim: ({ hands }) => {
      const wins = hands.filter((h) => h.outcome === 'won');
      const times = Math.max(0, ...wins.map((h) => h.times));
      if (times < MIN_JACKPOT) return null;
      const amount = Math.max(...wins.filter((h) => h.times === times).map(entryAmount));
      return {
        score: times,
        reason: `Won ${formatCents(amount)} on a single ${times}x hand`,
        bigStory: times >= LEGENDARY_JACKPOT,
      };
    },
  },
  {
    id: 'longkangToLambo',
    title: 'From Longkang to Lambo',
    claim: ({ id, balance }, night) => {
      if (balance <= 0) return null;
      const timesLast = night.standings.filter((s) => s.lowest < 0 && s.balances.get(id) === s.lowest);
      const worst = maxBy(timesLast, (s) => -s.lowest);
      if (!worst || !isWorth(night, balance - worst.lowest, BIG_SWING)) return null;
      return {
        score: balance - worst.lowest,
        reason: `Was last on ${signed(worst.lowest)} after round ${worst.round}, then climbed to ${signed(balance)}`,
        bigStory: true,
      };
    },
  },
  {
    id: 'huatThenKena',
    title: 'Huat Then Kena',
    claim: ({ id, balance }, night) => {
      if (balance >= 0) return null;
      const timesFirst = night.standings.filter((s) => s.highest > 0 && s.balances.get(id) === s.highest);
      const best = maxBy(timesFirst, (s) => s.highest);
      if (!best || !isWorth(night, best.highest - balance, BIG_SWING)) return null;
      return {
        score: best.highest - balance,
        reason: `Was leading on ${signed(best.highest)} after round ${best.round}, then dropped to ${signed(balance)}`,
        bigStory: true,
      };
    },
  },
  {
    id: 'ownselfBank',
    title: 'Ownself Bank Ownself Lose',
    claim: ({ banked }, night) => {
      const lost = -sum(banked.map((t) => t.amount));
      if (banked.length < MIN_ROUNDS_BANKED || !isWorth(night, lost, BIG_AMOUNT)) return null;
      return { score: lost, reason: `Lost ${formatCents(lost)} in ${banked.length} rounds as banker` };
    },
  },
  {
    id: 'sianStreak',
    title: 'Sian Streak',
    claim: ({ turns }) => {
      const length = longestRun(turns, (t) => t.amount < 0);
      return length >= MIN_STREAK ? { score: length, reason: `Lost ${length} rounds in a row` } : null;
    },
  },
  {
    id: 'steamboat',
    title: 'Steamboat',
    claim: ({ turns }) => {
      const length = longestRun(turns, (t) => t.amount > 0);
      return length >= MIN_STREAK ? { score: length, reason: `Won ${length} rounds in a row` } : null;
    },
  },
  {
    id: 'banLuckMagnet',
    title: 'Ban Luck Magnet',
    claim: ({ hands }) => {
      const wins = hands.filter((h) => h.outcome === 'won' && h.times > 1).length;
      return wins >= MIN_SPECIAL_WINS ? { score: wins, reason: `Won ${wins} hands at 2x or more` } : null;
    },
  },
  {
    id: 'boJio',
    title: 'Bo Jio',
    // Nobody records when people sat down, but their first round shows how much they missed.
    claim: ({ turns }) => {
      const missed = (turns[0]?.round ?? 1) - 1;
      return missed >= MIN_ROUNDS_MISSED ? { score: missed, reason: `Missed the first ${missed} rounds` } : null;
    },
  },
  {
    id: 'kiasuRunner',
    title: 'Kiasu Runner',
    claim: ({ hands }) => {
      const draws = count(hands, 'draw');
      return draws >= MIN_DRAWS ? { score: draws, reason: `${draws} draws in ${hands.length} hands` } : null;
    },
  },
  {
    id: 'bustLightyear',
    title: 'Bust Lightyear',
    claim: ({ hands }) => {
      const lost = count(hands, 'lost');
      return lost >= MIN_LOST_HANDS ? { score: lost, reason: `Lost ${lost} of ${hands.length} hands` } : null;
    },
  },
  {
    id: 'kopiMoney',
    title: 'Kopi Money Only',
    notWith: ['caiShen'],
    claim: ({ balance, turns }) =>
      balance > 0 && balance < KOPI_MONEY && turns.length >= ENOUGH_ROUNDS
        ? { score: -balance, reason: `Up just ${formatCents(balance)} after ${turns.length} rounds` }
        : null,
  },
  {
    id: 'switzerland',
    title: 'Switzerland',
    notWith: ['kopiMoney'],
    claim: ({ balance, turns }, night) => {
      const distance = Math.abs(balance);
      // Closest to $0 isn't neutral if it's still more than a bet away.
      const neutral = distance * night.handCount <= night.betTotal;
      if (!neutral || turns.length < ENOUGH_ROUNDS) return null;
      return { score: -distance, reason: `Sitting at ${signed(balance)} after ${turns.length} rounds` };
    },
  },
  {
    id: 'singleHuat',
    title: 'Biggest Single Huat',
    notWith: ['jackpotAhPek'],
    claim: ({ turns }, night) => {
      const best = maxBy(turns, (t) => t.amount);
      if (!best || !isWorth(night, best.amount, BIG_AMOUNT)) return null;
      const role = best.hand ? '' : ' as banker';
      return { score: best.amount, reason: `Won ${formatCents(best.amount)} in round ${best.round}${role}` };
    },
  },
  {
    id: 'ikanBilis',
    title: 'Ikan Bilis',
    claim: ({ hands }, night) => {
      const total = sum(hands.map((h) => h.bet));
      // At most two thirds of the table's average.
      const small = total * night.handCount * 3 <= night.betTotal * hands.length * 2;
      if (!small || hands.length < ENOUGH_ROUNDS) return null;
      return { score: -average(total, hands.length), reason: averageBet(total, hands.length) };
    },
  },
  {
    id: 'ahHuatWhale',
    title: 'Ah Huat Whale',
    claim: ({ hands }, night) => {
      const total = sum(hands.map((h) => h.bet));
      // At least one and a half times the table's average.
      const big = total * night.handCount * 2 >= night.betTotal * hands.length * 3;
      if (!big || hands.length < ENOUGH_ROUNDS) return null;
      return { score: average(total, hands.length), reason: averageBet(total, hands.length) };
    },
  },
  {
    id: 'bankerHotSeat',
    title: 'Banker Hot Seat',
    claim: ({ banked }, night) => {
      const bankers = night.players.filter((p) => p.banked.length > 0).length;
      // At least one and a half times an even share, so taking turns doesn't count.
      const often = banked.length * night.players.length * 2 >= night.roundCount * 3;
      if (bankers < 2 || !often || banked.length < ENOUGH_ROUNDS) return null;
      return { score: banked.length, reason: `Banker for ${banked.length} of ${night.roundCount} rounds` };
    },
  },
];

// ---------------------------------------------------------------------------
// Choosing

interface Leader {
  player: PlayerNight;
  claim: Claim;
}

interface Contest {
  rule: Rule;
  /** Everyone sharing the best score, in seating order. */
  leaders: Leader[];
}

function findLeaders(rule: Rule, night: Night): Leader[] {
  const claims = night.players.flatMap((player) => {
    const claim = rule.claim(player, night);
    return claim ? [{ player, claim }] : [];
  });
  const best = Math.max(...claims.map((c) => c.claim.score));
  const leaders = claims.filter((c) => c.claim.score === best);
  const nobodyStoodOut = leaders.length * 2 > night.players.length;
  return nobodyStoodOut && !rule.always ? [] : leaders;
}

function pickNext(contests: Contest[], given: Award[], mostEach: number): Award | undefined {
  const awardsOf = (id: PlayerId) => given.filter((a) => a.playerId === id);
  const options = contests
    .filter(({ rule }) => !given.some((a) => a.id === rule.id))
    .flatMap(({ rule, leaders }) => {
      const allowed = leaders.filter((l) => {
        const has = awardsOf(l.player.id);
        return has.length < mostEach && !has.some((a) => rule.notWith?.includes(a.id));
      });
      // Sorting keeps seating order for anyone still equal.
      const [winner] = allowed.sort(
        (a, b) => awardsOf(a.player.id).length - awardsOf(b.player.id).length || a.player.balance - b.player.balance,
      );
      if (!winner) return [];
      const alreadyHas = awardsOf(winner.player.id).length - (winner.claim.bigStory ? 1 : 0);
      return [{ rule, leaders, winner, priority: rule.always ? Infinity : -alreadyHas }];
    });
  const next = maxBy(options, (o) => o.priority);
  if (!next) return undefined;
  const { rule, leaders, winner } = next;
  const tied = leaders.filter((l) => l !== winner).map((l) => l.player.name);
  return {
    id: rule.id,
    title: rule.title,
    playerId: winner.player.id,
    reason: winner.claim.reason + tiedWith(tied),
  };
}

function tiedWith(names: string[]): string {
  if (names.length === 0) return '';
  return `, tied with ${names.length === 1 ? names[0] : `${names.length} others`}`;
}

// ---------------------------------------------------------------------------
// The night from each person's side

interface Night {
  /** Everyone who played at least one round, in seating order. */
  players: PlayerNight[];
  roundCount: number;
  /** Totals after each round, once enough rounds have been played for a lead to mean anything. */
  standings: Standing[];
  /** Every hand against a banker and what was bet on them: together, the table's average bet. */
  handCount: number;
  betTotal: Cents;
}

interface PlayerNight {
  id: PlayerId;
  name: string;
  balance: Cents;
  /** Every round they played, as player or banker. */
  turns: Turn[];
  /** Only the rounds they played against the banker. */
  hands: RoundEntry[];
  /** Only the rounds they were the banker. */
  banked: Turn[];
}

interface Turn {
  round: number;
  amount: Cents;
  /** null when they were the banker. */
  hand: RoundEntry | null;
}

interface Standing {
  round: number;
  balances: Map<PlayerId, Cents>;
  highest: Cents;
  lowest: Cents;
}

function readNight(session: Session): Night {
  const rounds = session.rounds.map((r) => r.round);
  if (session.bankerId && session.open.entries.length > 0) {
    rounds.push({ bankerId: session.bankerId, entries: session.open.entries });
  }

  const turns = new Map<PlayerId, Turn[]>(session.players.map((p) => [p.id, []]));
  const running = new Map<PlayerId, Cents>(session.players.map((p) => [p.id, 0]));
  const standings: Standing[] = [];
  rounds.forEach((round, index) => {
    const number = index + 1;
    const record = (id: PlayerId, amount: Cents, hand: RoundEntry | null) => {
      turns.get(id)?.push({ round: number, amount, hand });
      running.set(id, (running.get(id) ?? 0) + amount);
    };
    record(round.bankerId, bankerAmount(round), null);
    for (const entry of round.entries) record(entry.playerId, entryAmount(entry), entry);
    if (number >= ENOUGH_ROUNDS) {
      const totals = [...running.values()];
      standings.push({
        round: number,
        balances: new Map(running),
        highest: Math.max(...totals),
        lowest: Math.min(...totals),
      });
    }
  });

  const balances = sessionBalances(session);
  const players = session.players.flatMap((p): PlayerNight[] => {
    const own = turns.get(p.id) ?? [];
    if (own.length === 0) return [];
    return [
      {
        id: p.id,
        name: p.name,
        balance: balances.get(p.id) ?? 0,
        turns: own,
        hands: own.flatMap((t) => t.hand ?? []),
        banked: own.filter((t) => !t.hand),
      },
    ];
  });
  const bets = rounds.flatMap((r) => r.entries.map((e) => e.bet));
  return { players, roundCount: rounds.length, standings, handCount: bets.length, betTotal: sum(bets) };
}

// ---------------------------------------------------------------------------
// Helpers

/** Is this amount at least so many of the table's average bets? Multiplied out to stay in whole cents. */
function isWorth(night: Night, amount: Cents, bets: number): boolean {
  return amount * night.handCount >= bets * night.betTotal;
}

/**
 * Only for comparing one average with another. Equal averages always divide to the same
 * number (12/4 and 15/5 are both exactly 3, 10/3 and 20/6 round the same way), so ties stay ties.
 */
function average(total: Cents, hands: number): number {
  return total / hands;
}

function averageBet(total: Cents, hands: number): string {
  return `Bet ${formatCents(Math.round(total / hands))} a hand on average`;
}

function longestRun(turns: Turn[], matches: (turn: Turn) => boolean): number {
  let longest = 0;
  let current = 0;
  for (const turn of turns) {
    current = matches(turn) ? current + 1 : 0;
    longest = Math.max(longest, current);
  }
  return longest;
}

/** The first item with the highest value. */
function maxBy<T>(items: T[], value: (item: T) => number): T | undefined {
  return items.reduce<T | undefined>(
    (best, item) => (best === undefined || value(item) > value(best) ? item : best),
    undefined,
  );
}

function count(hands: RoundEntry[], outcome: Outcome): number {
  return hands.filter((h) => h.outcome === outcome).length;
}

function sum(amounts: Cents[]): Cents {
  return amounts.reduce((total, amount) => total + amount, 0);
}

function signed(cents: Cents): string {
  return formatCents(cents, { signed: true });
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

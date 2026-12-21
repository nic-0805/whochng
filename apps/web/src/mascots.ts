/**
 * Lucky mascots. Emoji stand in until the AI-generated art is ready
 * (see docs/MASCOTS.md); then `image` points at /mascots/<id>-idle.webp.
 */
export interface Mascot {
  id: string;
  name: string;
  emoji: string;
  /** Background tint behind the mascot. */
  tint: string;
}

export const MASCOTS: readonly Mascot[] = [
  { id: 'caishen', name: 'Cai Shen', emoji: '💰', tint: '#ffe08a' },
  { id: 'kitty', name: 'Ah Miao', emoji: '🐱', tint: '#ffe9e0' },
  { id: 'eight', name: 'Lucky Ba', emoji: '🎱', tint: '#fff1b8' },
  { id: 'ahpek', name: 'Ah Pek Du Shen', emoji: '😎', tint: '#e8eefc' },
  { id: 'pig', name: 'Kim Ti', emoji: '🐷', tint: '#ffe0ea' },
  { id: 'orange', name: 'Kam Kam', emoji: '🍊', tint: '#ffe5c4' },
  { id: 'koi', name: 'Lei Lei', emoji: '🐟', tint: '#ffd9cc' },
  { id: 'angbao', name: 'Ang Bao', emoji: '🧧', tint: '#ffd6d6' },
  { id: 'lion', name: 'Xing Shi', emoji: '🦁', tint: '#ffeab8' },
  { id: 'dragon', name: 'Long Long', emoji: '🐉', tint: '#dff5e3' },
  { id: 'toad', name: 'Jin Chan', emoji: '🐸', tint: '#e6f5d0' },
  { id: 'ingot', name: 'Yuan Bao', emoji: '🪙', tint: '#fff0b3' },
  { id: 'pineapple', name: 'Ong Lai', emoji: '🍍', tint: '#fff4c2' },
  { id: 'tart', name: 'Tart Tart', emoji: '🥧', tint: '#ffe8c7' },
  { id: 'firecracker', name: 'Pek Pek', emoji: '🧨', tint: '#ffd9d9' },
  { id: 'goat', name: 'Mie Mie', emoji: '🐐', tint: '#f2ece2' },
  { id: 'mahjong', name: 'Ah Zhong', emoji: '🀄', tint: '#f3f3ee' },
  { id: 'bat', name: 'Fu Fu', emoji: '🦇', tint: '#ece0f5' },
];

const BY_ID = new Map(MASCOTS.map((m) => [m.id, m]));

export function mascotFor(id: string): Mascot {
  return BY_ID.get(id) ?? MASCOTS[0]!;
}

/** First mascot nobody at the table has picked yet. */
export function firstFreeMascot(taken: Iterable<string>): string {
  const used = new Set(taken);
  return (MASCOTS.find((m) => !used.has(m.id)) ?? MASCOTS[0]!).id;
}

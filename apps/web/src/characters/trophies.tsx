/** One silly trophy for every end-of-night award, drawn like the characters. The canvas is 160 x 160. */
import type { AwardId } from '@whochng/core';
import type { Mood } from '.';
import { at, drop, eye, MOUTH, move, note, p, SKIN, spark, tooth, tube, WHITE } from './draw';
import { inked, toImage } from './render';

const GOLD = '#ffc93c';
const RED = '#e8432e';
const STEEL = '#c9ced6';
const SKY = '#d5f3ff';
const FLAME = '#ff9a3c';

const oval = (x: number, y: number, rx: number, ry: number, fill: string, width?: number) =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"${width === undefined ? '' : ` stroke-width="${width}"`}/>`;
const colored = (color: string) => `stroke="${color}"`;
/** Too small for a shaky hand. */
const dot = (x: number, y: number, r: number, fill: string, width = 4.5) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke-width="${width}"/>`;
const coin = (x: number, y: number, r = 9) => dot(x, y, r, GOLD) + p(`M${x} ${y - r / 3} l0 ${r / 1.5}`, 'none', 3);
/** A small eye, drawn big and then shrunk, so it stays round and its lines stay thin. */
const look = (x: number, y: number, r: number, dx: number, dy: number, lid: number, skin: string) => {
  const scale = 0.55;
  return at(x, y, eye(0, 0, r / scale, dx / scale, dy / scale, lid, skin), { scale });
};

export const TROPHIES: Record<AwardId, { mood: Mood; draw: () => string }> = {
  // A gold ingot who knows it.
  caiShen: {
    mood: 'win',
    draw: () => `${oval(80, 72, 38, 30, '#ffe07a')}
      ${p('M14 92 Q2 56 28 58 Q46 62 54 78 Q80 92 106 78 Q114 62 132 58 Q158 56 146 92 Q140 146 80 146 Q20 146 14 92z', GOLD)}
      ${look(60, 106, 11, 4, -1, 0.1, GOLD)}${look(96, 106, 11, 4, -1, 0.1, GOLD)}${p('M58 126 Q82 140 104 122', 'none', 5)}
      ${spark(22, 30, 0.8)}${spark(136, 32, 1.1)}${spark(84, 18, 0.6)}`,
  },
  // Out of cash, still walking.
  walkingAtm: {
    mood: 'lose',
    draw: () => `${tube('M58 122 q-10 10 -4 22', SKIN, 7)}${tube('M104 122 q10 10 6 22', SKIN, 7)}
      ${p('M38 148 q0 -12 20 -8 l2 10z', RED, 5)}${p('M126 148 q0 -12 -22 -8 l0 10z', RED, 5)}
      ${p('M32 16 L126 12 L130 124 L28 126z', '#6fa0ff')}${p('M46 28 L112 26 L113 70 L46 72z', SKY, 5)}
      ${look(66, 44, 9, 0, 3, 0, SKY)}${look(94, 43, 9, 0, 3, 0, SKY)}${p('M68 64 q12 -10 24 -1', 'none', 4.5)}${drop(108, 46, 0.6)}
      ${move('chew', 80, 86, note(80, 102, 4, 0.8), { by: 5 })}${p('M46 86 L114 84', 'none', 9)}`,
  },
  jackpotAhPek: {
    mood: 'win',
    draw: () => `${move('pump', 126, 100, `${tube('M122 100 q24 -4 22 -46', STEEL, 6)}${dot(144, 46, 11, GOLD, 6)}`)}
      ${p('M18 42 Q20 10 70 10 Q120 10 122 42 L126 146 L14 146z', RED)}${p('M28 48 L112 48 L113 90 L28 90z', WHITE, 5)}
      ${p('M36 58 l15 0 l-9 23 M63 58 l15 0 l-9 23 M89 58 l15 0 l-9 23', 'none', 6, colored(RED))}
      ${p('M56 49 l0 40 M84 49 l0 40', 'none', 3.5)}${p('M34 108 L106 108 L100 132 L40 132z', MOUTH, 5)}
      ${coin(54, 126)}${coin(72, 121)}${coin(88, 127)}${p('M40 28 q30 -10 60 0', 'none', 5, colored(GOLD))}`,
  },
  // Fresh out of the drain.
  longkangToLambo: {
    mood: 'win',
    draw: () => `${p('M6 92 L-2 72 L32 70 L30 94', '#f2a900')}
      ${p('M4 122 L10 94 Q40 90 58 64 Q82 54 110 64 Q128 86 154 94 L158 122z', '#ffd23f')}
      ${p('M52 88 L66 70 Q86 62 102 70 L114 88z', SKY, 5)}${p('M84 66 L86 88', 'none', 4)}
      ${p('M10 98 Q24 84 46 92 Q50 104 44 112 Q38 118 36 106 Q30 102 28 116 Q22 126 19 112 Q8 116 10 98z', '#86b84f', 4.5)}
      ${oval(38, 124, 19, 19, '#4a4350')}${dot(38, 124, 7, WHITE)}${oval(124, 124, 19, 19, '#4a4350')}${dot(124, 124, 7, WHITE)}
      ${move('wag', 82, 60, p('M64 44 L100 36 M74 34 l4 16 M86 32 l4 16', 'none', 4.5) + p('M100 36 l14 -12 l4 20z', WHITE, 4) + p('M64 44 l-14 -6 l-2 14 l12 4z', WHITE, 4), { by: 4 })}
      ${p('M142 100 l10 3', 'none', 5)}`,
  },
  huatThenKena: {
    mood: 'lose',
    draw: () => `${p('M44 110 L30 150 M116 110 L130 150', 'none', 8)}${p('M12 20 L146 14 L150 114 L10 116z', WHITE)}
      ${p('M26 98 L48 72 L64 82 L88 32', 'none', 17)}${p('M26 98 L48 72 L64 82 L88 32', 'none', 8, colored('#59c36a'))}
      ${p('M88 32 L98 66 L108 58 L120 126', 'none', 17)}${p('M88 32 L98 66 L108 58 L120 126', 'none', 8, colored('#ff6b57'))}
      ${p('M102 122 L140 116 L124 152z', '#ff6b57', 5)}${look(34, 42, 10, 5, -1, -1, WHITE)}${look(58, 42, 10, 5, -1, -1, WHITE)}`,
  },
  ownselfBank: {
    mood: 'lose',
    draw: () => `${p('M42 120 l-2 28 l18 0 l2 -20 M102 126 l2 22 l18 0 l0 -30', '#ff8fae')}
      ${move('wag', 136, 86, p('M134 88 q18 -4 12 -16 q-8 -4 -6 8', 'none', 5), { by: 12 })}
      ${oval(84, 92, 56, 42, '#ffa9c1')}${p('M44 62 L36 36 L64 50z', '#ff8fae')}${oval(26, 94, 16, 19, '#ff8fae')}
      ${p('M22 88 l0 9 M31 88 l0 9', 'none', 5)}${look(54, 78, 9, -1, 4, 0, '#ffa9c1')}${p('M44 116 q10 -8 20 0', 'none', 5)}
      ${p('M96 50 l-8 16 l14 8 l-10 16 l12 10', 'none', 5)}${at(118, 92, p('M-19 -7 L19 -7 L19 7 L-19 7z', '#f7e3c0', 4) + p('M-5 -3 l0 6 M5 -3 l0 6', 'none', 3), { turn: 50 })}
      ${move('wag', 142, 10, tube('M96 34 L142 12', '#b98249', 6) + p('M82 20 L98 14 L110 46 L93 52z', STEEL, 5), { by: 9 })}${coin(76, 143, 8)}`,
  },
  // Bored of losing.
  sianStreak: {
    mood: 'lose',
    draw: () => `${[34, 66, 96, 126].map((x, i) => drop(x, i % 2 ? 122 : 108, 1.1)).join('')}
      ${p('M36 96 Q4 96 8 66 Q12 44 36 48 Q44 14 80 16 Q110 18 116 44 Q152 40 153 70 Q152 98 122 96z', '#aab4c4')}
      ${look(58, 58, 13, 2, 6, 0.25, '#aab4c4')}${look(98, 58, 13, 2, 6, 0.25, '#aab4c4')}${p('M62 82 L96 80', 'none', 5.5)}`,
  },
  steamboat: {
    mood: 'win',
    draw: () => `${[52, 82, 110].map((x, i) => move('smoke', x, 50, p(`M${x} 58 q-11 -12 0 -23 q10 -11 0 -23`, 'none', 5.5), { late: i * 0.6 })).join('')}
      ${p('M52 138 q-8 14 8 16 l40 0 q16 -2 8 -16z', FLAME, 5)}${p('M16 88 q-18 2 -12 18 q6 8 16 4 M144 88 q18 2 12 18 q-6 8 -16 4', 'none', 6.5)}
      ${p('M14 82 L146 82 Q142 140 108 142 L52 142 Q18 140 14 82z', STEEL)}${oval(80, 82, 67, 18, '#ef6a35')}
      ${oval(50, 78, 11, 9, WHITE, 4.5)}${move('bob', 82, 80, p('M70 86 Q68 64 88 66 Q100 70 94 82 Q88 74 82 78 Q80 86 70 86z', '#ff9d8a', 4.5) + p('M88 66 l10 -9 M91 68 l14 -4', 'none', 3))}
      ${p('M108 88 q-4 -18 8 -22 q14 2 10 18z', '#59c36a', 4.5)}${look(62, 112, 9, 2, -1, -1, STEEL)}${look(96, 112, 9, 2, -1, -1, STEEL)}${p('M68 128 q12 8 24 0', 'none', 5)}`,
  },
  banLuckMagnet: {
    mood: 'win',
    draw: () => {
      const card = (suit: string) => p('M-18 -22 L18 -22 L18 22 L-18 22z', WHITE, 5) + suit;
      return `${tube('M34 96 L34 62 Q34 24 80 24 Q126 24 126 62 L126 96', RED, 30)}
        ${p('M14 84 L54 84 L54 104 L14 104z', WHITE)}${p('M106 84 L146 84 L146 104 L106 104z', WHITE)}
        ${move('twitch', 34, 104, at(35, 128, card(p('M0 -12 Q14 0 12 6 Q6 12 1 5 L4 13 L-4 13 L-1 5 Q-6 12 -12 6 Q-14 0 0 -12z', '#241611', 2)), { turn: -8 }))}
        ${move('twitch', 126, 104, at(125, 128, card(p('M0 -13 l10 13 l-10 13 l-10 -13z', RED, 3)), { turn: 9 }), { late: 0.4 })}
        ${p('M72 96 l10 10 l-12 4 l11 12 M90 92 l6 12', 'none', 5)}${look(67, 28, 10, 1, 4, -1, RED)}${look(93, 28, 10, 1, 4, -1, RED)}`;
    },
  },
  // Nobody told the clock either.
  boJio: {
    mood: 'normal',
    draw: () => `${p('M52 126 L38 148 M108 126 L122 148', 'none', 9)}${p('M80 28 L80 12 M70 11 L90 11', 'none', 7)}
      ${p('M26 56 Q20 24 56 22z', GOLD)}${p('M134 56 Q140 24 104 22z', GOLD)}${oval(80, 84, 52, 51, '#53b89a')}${oval(80, 84, 38, 38, WHITE, 5)}
      ${look(66, 76, 9, 0, 4, -0.2, WHITE)}${look(94, 76, 9, 0, 4, -0.2, WHITE)}
      ${move('wag', 80, 92, p('M80 92 L62 99', 'none', 6), { by: 5 })}${p('M80 92 L103 97', 'none', 6)}${p('M72 113 q8 -7 17 0', 'none', 4.5)}${drop(103, 84, 0.65)}`,
  },
  kiasuRunner: {
    mood: 'normal',
    draw: () => `${p('M2 84 l22 0 M-4 104 l24 0 M4 124 l12 0', 'none', 6)}
      ${move('flap', 58, 84, p('M58 84 Q34 74 22 44 Q36 50 42 48 Q34 34 38 26 Q48 40 58 42 Q58 32 62 28 Q78 50 78 78z', WHITE, 5))}
      ${p('M30 74 Q46 86 64 66 L82 56 Q96 94 138 100 Q156 104 152 126 L30 128 Q22 98 30 74z', '#ff7f66')}
      ${p('M26 124 L154 122 Q156 144 140 144 L36 144 Q22 144 26 124z', WHITE)}${p('M52 126 Q62 104 58 88 M72 126 Q78 112 72 96', 'none', 7, colored(GOLD))}
      ${p('M84 74 l14 -8 M92 86 l14 -8 M104 95 l12 -8', 'none', 5)}`,
  },
  // To the shop next door, and back.
  bustLightyear: {
    mood: 'lose',
    draw: () => {
      const rocket = `${p('M52 88 L24 124 L54 118z', RED)}${p('M108 88 L136 124 L106 118z', RED)}${p('M80 2 Q118 38 108 118 L52 118 Q42 38 80 2z', WHITE)}
        ${p('M80 2 Q98 18 105 40 L55 40 Q62 18 80 2z', RED)}${oval(80, 66, 20, 19, SKY, 5)}
        ${p('M69 59 l8 9 M77 59 l-8 9 M84 59 l8 9 M92 59 l-8 9', 'none', 4)}${p('M74 78 q6 -5 12 0', 'none', 3.5)}
        ${at(82, 102, p('M-17 -6 L17 -6 L17 6 L-17 6z', '#f7e3c0', 4), { turn: 22 })}${at(82, 102, p('M-17 -6 L17 -6 L17 6 L-17 6z', '#f7e3c0', 4), { turn: -24 })}`;
      return `${move('smoke', 60, 130, oval(58, 138, 15, 11, '#8d8794', 5))}${move('smoke', 100, 130, oval(98, 140, 17, 11, '#aaa4b0', 5), { late: 0.7 })}
        ${move('shake', 80, 80, at(8, 10, rocket, { turn: -4, scale: 0.94 }))}`;
    },
  },
  // Kopi in a bag, as it should be.
  kopiMoney: {
    mood: 'normal',
    draw: () => `${move('wag', 80, 44, p('M56 46 Q60 -6 80 4 Q100 -6 104 46', 'none', 14) + p('M56 46 Q60 -6 80 4 Q100 -6 104 46', 'none', 5, colored(RED)), { by: 3 })}
      ${p('M36 46 Q80 34 124 46 Q136 116 118 142 Q80 154 42 142 Q24 116 36 46z', '#fff6e6')}
      ${tube('M96 104 L114 12', '#59c36a', 7)}${p('M33 74 Q80 86 127 74 Q132 118 118 142 Q80 154 42 142 Q28 118 33 74z', '#8a5230')}
      ${look(62, 98, 9, 2, 3, 0, '#8a5230')}${look(92, 98, 9, 2, 3, 0, '#8a5230')}${p('M66 122 q12 5 24 -2', 'none', 5)}${p('M44 58 l22 3', 'none', 4)}
      ${coin(140, 138, 12)}`,
  },
  switzerland: {
    mood: 'normal',
    draw: () => `${p('M82 74 L82 6', 'none', 6)}${move('wag', 82, 26, p('M82 6 Q106 0 130 8 L128 44 Q104 36 82 44z', RED) + p('M106 13 L105 35 M94 23 L117 25', 'none', 8, colored(WHITE)), { by: 3 })}
      ${p('M8 108 L118 54 Q148 68 152 98 L152 142 L10 144z', GOLD)}${p('M8 108 L118 54 Q148 68 152 98z', '#ffe58a')}
      ${oval(102, 80, 13, 7, '#e0a02c', 4.5)}${oval(126, 122, 12, 12, '#e0a02c', 4.5)}${oval(30, 128, 8, 7, '#e0a02c', 4)}
      ${look(64, 120, 8, 0, 0, 0, GOLD)}${look(88, 120, 8, 0, 0, 0, GOLD)}${p('M68 136 l17 0', 'none', 4.5)}`,
  },
  singleHuat: {
    mood: 'win',
    draw: () => `${p('M80 56 Q50 44 44 16 Q60 20 66 30 Q68 8 82 0 Q94 10 94 30 Q102 18 118 16 Q112 44 80 56z', '#59c36a')}${p('M68 30 q8 10 10 22 M94 30 q-8 10 -10 22', 'none', 4)}
      ${oval(80, 100, 44, 48, GOLD)}${p('M44 122 L98 56 M58 138 L118 72 M82 146 L124 100 M116 122 L62 56 M102 138 L42 74 M78 146 L36 100', 'none', 3.5, colored('#d98f1f'))}
      ${p('M40 82 L120 82 Q120 106 104 106 Q90 106 84 90 L76 90 Q70 106 56 106 Q40 106 40 82z', '#241611')}${p('M52 90 l7 7 M96 90 l7 7', 'none', 4, colored(WHITE))}
      ${p('M58 116 Q80 128 102 114 Q98 136 80 136 Q62 136 58 116z', MOUTH, 5)}${tooth(74, 121, 12, 9)}${spark(134, 40, 0.9)}${spark(24, 62, 0.7)}`,
  },
  // You need the glass.
  ikanBilis: {
    mood: 'normal',
    draw: () => `${tube('M100 100 L138 142', '#b98249', 11)}${oval(68, 68, 58, 58, STEEL)}${oval(68, 68, 47, 47, SKY, 5)}
      ${move('wag', 66, 70, p('M96 70 L112 56 L110 86z', '#a9b6c6', 5) + p('M26 72 Q48 48 98 70 Q50 96 26 72z', '#dfe6ee', 5) + look(46, 69, 7, -2, 1, 0, '#dfe6ee') + p('M34 80 q6 -3 10 1', 'none', 3.5) + p('M66 64 l10 0 M70 74 l10 0', 'none', 3.5), { by: 5 })}
      ${p('M36 40 q8 -12 20 -14', 'none', 6, colored(WHITE))}`,
  },
  ahHuatWhale: {
    mood: 'win',
    draw: () => `${p('M58 54 Q56 32 38 32 M58 54 Q60 32 80 32', 'none', 14)}${p('M58 54 Q56 32 38 32 M58 54 Q60 32 80 32', 'none', 5, colored(SKY))}
      ${move('bob', 58, 26, coin(36, 20) + coin(59, 12, 10) + coin(83, 20))}
      ${p('M8 98 Q8 54 62 54 Q106 56 124 94 Q136 86 132 66 Q112 64 112 46 Q130 40 138 54 Q144 38 160 44 Q164 62 146 68 Q152 122 112 142 L36 142 Q8 132 8 98z', '#6fa0ff')}
      ${p('M10 112 Q50 126 92 110 Q90 138 72 142 L36 142 Q12 134 10 112z', WHITE, 5)}${p('M30 122 l2 18 M50 123 l1 18 M70 120 l0 20', 'none', 3.5)}
      ${look(44, 88, 11, -3, 0, 0, '#6fa0ff')}${p('M104 112 q18 -4 22 12 q-14 8 -24 0z', '#5788e6', 5)}`,
  },
  bankerHotSeat: {
    mood: 'normal',
    draw: () => `${move('flap', 80, 70, p('M36 66 Q20 40 40 14 Q46 28 56 30 Q54 10 76 -4 Q78 16 92 24 Q100 18 98 6 Q134 28 122 66z', FLAME) + p('M56 66 Q48 48 62 38 Q66 46 74 48 Q76 34 86 30 Q104 48 100 66z', '#ffe07a', 5))}
      ${p('M36 78 L22 150 L42 150 L56 78z', RED)}${p('M124 78 L138 150 L118 150 L104 78z', RED)}${p('M42 114 L118 114 L120 126 L40 126z', RED)}
      ${p('M22 62 L138 62 Q142 82 130 82 L30 82 Q18 82 22 62z', '#ff5a45')}${p('M70 72 l20 0', 'none', 5)}`,
  },
};

const BOX = '-6 -10 176 170';

const drawing = (award: AwardId) => inked(`trophy ${award}`, TROPHIES[award].draw);

/** Only decoration: the award's name is always next to it. */
export function Trophy({
  award,
  live = false,
  className = '',
}: {
  award: AwardId;
  live?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox={BOX}
      aria-hidden
      className={`overflow-visible ${live ? 'alive' : ''} ${className}`}
      dangerouslySetInnerHTML={{ __html: drawing(award) }}
    />
  );
}

export function trophyImage(award: AwardId, width: number): Promise<HTMLImageElement> {
  return toImage(drawing(award), BOX, width, (width * 170) / 176);
}

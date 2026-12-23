/** Pictures made on the phone: the results for the group chat, and a PayNow QR to pay from. */
import { formatCents, sessionAwards, sessionBalances, settle, type Cents, type Session } from '@whochng/core';
import { encode } from 'uqr';
import { GROUND, characterFor, characterImage, moodFor } from '../characters';
import { TROPHIES, trophyImage } from '../characters/trophies';

const COLOR = {
  ink: '#241611',
  inkSoft: '#6b5347',
  cream: '#fff6e2',
  line: '#e8d6b5',
  sun: '#ffd23f',
  win: '#1b7333',
  lose: '#b7301d',
  stage: '#3a2154',
};
const DISPLAY = "'Bagel Fat One', system-ui, sans-serif";
const BODY = "'Balsamiq Sans', system-ui, sans-serif";

const WIDTH = 1080;
const MARGIN = 50;
const PAD = 40;

interface TextStyle {
  font: string;
  color: string;
  align?: CanvasTextAlign;
  maxWidth?: number;
}

/** The night's totals and who pays whom. Never includes phone numbers: it gets forwarded. */
export async function resultsImage(session: Session): Promise<Blob> {
  const balances = sessionBalances(session);
  const payments = settle(balances);
  const players = new Map(session.players.map((p) => [p.id, p]));
  const ranked = [...session.players].sort((a, b) => (balances.get(b.id) ?? 0) - (balances.get(a.id) ?? 0));

  const best = ranked[0];
  const worst = ranked.at(-1);

  const ROW = 108;
  const HEADING = 92;
  const cardHeight = (rows: number) => PAD + HEADING + rows * ROW + PAD / 2;
  const totalsTop = 560;
  const payTop = totalsTop + cardHeight(ranked.length) + 44;
  const height = payTop + cardHeight(Math.max(1, payments.length)) + 120;

  const { canvas, ctx } = await newCanvas(WIDTH, height);
  const right = WIDTH - MARGIN - PAD;
  const left = MARGIN + PAD;

  // The night belongs to whoever is up the most.
  ctx.fillStyle = characterFor(best?.mascot ?? '').color;
  ctx.fillRect(0, 0, WIDTH, height);

  ctx.save();
  ctx.translate(MARGIN + 6, 128);
  ctx.rotate(-0.04);
  outlined(ctx, 'WhoChng?', 0, 0, { font: `120px ${DISPLAY}`, color: COLOR.sun });
  ctx.restore();
  text(ctx, whenAndHowLong(session), MARGIN + 14, 232, { font: `700 40px ${BODY}`, color: COLOR.ink });

  // They stand on the first card: the happiest and the saddest.
  if (best && worst && best !== worst) {
    const sad = await characterImage(worst.mascot, { pose: moodFor(balances.get(worst.id)), width: 320 });
    ctx.drawImage(sad, 350, totalsTop - GROUND * sad.height, sad.width, sad.height);
  }
  if (best) {
    const happy = await characterImage(best.mascot, { pose: moodFor(balances.get(best.id)), width: 500 });
    ctx.drawImage(happy, 590, totalsTop - GROUND * happy.height, happy.width, happy.height);
  }

  card(ctx, totalsTop, cardHeight(ranked.length));
  heading(ctx, 'Final totals', left, totalsTop + PAD + 30);
  for (const [i, player] of ranked.entries()) {
    const y = totalsTop + PAD + HEADING + i * ROW + ROW / 2 - 6;
    if (i > 0) rule(ctx, left, right, y - ROW / 2);
    const cents = balances.get(player.id) ?? 0;
    text(ctx, String(i + 1), left + 18, y, { font: `40px ${DISPLAY}`, color: COLOR.ink, align: 'center' });
    await face(ctx, player.mascot, cents, left + 100, y);
    text(ctx, player.name, left + 164, y, { font: `700 46px ${BODY}`, color: COLOR.ink, maxWidth: 440 });
    text(ctx, formatCents(cents, { signed: true }), right, y, {
      font: `58px ${DISPLAY}`,
      color: cents === 0 ? COLOR.ink : cents > 0 ? COLOR.win : COLOR.lose,
      align: 'right',
    });
  }

  card(ctx, payTop, cardHeight(Math.max(1, payments.length)));
  heading(ctx, 'Who pays whom', left, payTop + PAD + 30);
  if (payments.length === 0) {
    const y = payTop + PAD + HEADING + ROW / 2 - 6;
    text(ctx, 'Everyone is even. Huat ah!', left, y, { font: `700 44px ${BODY}`, color: COLOR.ink });
  }
  for (const [i, payment] of payments.entries()) {
    const y = payTop + PAD + HEADING + i * ROW + ROW / 2 - 6;
    if (i > 0) rule(ctx, left, right, y - ROW / 2);
    const from = players.get(payment.from)!;
    const to = players.get(payment.to)!;
    await face(ctx, from.mascot, -1, left + 40, y);
    text(ctx, from.name, left + 100, y, { font: `700 42px ${BODY}`, color: COLOR.ink, maxWidth: 210 });
    arrow(ctx, left + 332, y);
    await face(ctx, to.mascot, 1, left + 440, y);
    const amount = formatCents(payment.amount);
    text(ctx, amount, right, y, { font: `58px ${DISPLAY}`, color: COLOR.ink, align: 'right' });
    const room = right - ctx.measureText(amount).width - 24 - (left + 500);
    text(ctx, to.name, left + 500, y, { font: `700 42px ${BODY}`, color: COLOR.ink, maxWidth: room });
  }

  text(ctx, location.host, WIDTH / 2, height - 58, {
    font: `700 36px ${BODY}`,
    color: COLOR.ink,
    align: 'center',
    maxWidth: WIDTH - 2 * MARGIN,
  });
  return toPng(canvas);
}

/** Everyone who won something, wanted or not. */
export async function awardsImage(session: Session): Promise<Blob> {
  const awards = sessionAwards(session);
  const players = new Map(session.players.map((p) => [p.id, p]));
  const TOP = 290;
  const ROW = 232;
  const GAP = 28;
  const SIDE = 224;
  const height = TOP + awards.length * (ROW + GAP) + 92;
  const { canvas, ctx } = await newCanvas(WIDTH, height);
  ctx.fillStyle = COLOR.stage;
  ctx.fillRect(0, 0, WIDTH, height);

  ctx.save();
  ctx.translate(MARGIN + 6, 122);
  ctx.rotate(-0.03);
  outlined(ctx, "Tonight's awards", 0, 0, { font: `108px ${DISPLAY}`, color: COLOR.sun });
  ctx.restore();
  text(ctx, whenAndHowLong(session), MARGIN + 14, 222, { font: `700 40px ${BODY}`, color: COLOR.cream });

  for (const [i, award] of awards.entries()) {
    const winner = players.get(award.playerId)!;
    const top = TOP + i * (ROW + GAP);
    card(ctx, top, ROW);
    // The winner, looking out of a window in their own colour.
    ctx.save();
    cardShape(ctx, top, ROW);
    ctx.clip();
    ctx.fillStyle = characterFor(winner.mascot).color;
    ctx.fillRect(MARGIN, top, SIDE, ROW);
    const portrait = { pose: TROPHIES[award.id].mood, faceOnly: true, width: SIDE };
    ctx.drawImage(await characterImage(winner.mascot, portrait), MARGIN, top + (ROW - SIDE) / 2, SIDE, SIDE);
    ctx.fillStyle = COLOR.ink;
    ctx.fillRect(MARGIN + SIDE, top, 9, ROW);
    ctx.restore();
    cardShape(ctx, top, ROW);
    ctx.stroke();

    const trophy = await trophyImage(award.id, 168);
    ctx.drawImage(trophy, WIDTH - MARGIN - 190, top + (ROW - trophy.height) / 2, trophy.width, trophy.height);
    const left = MARGIN + SIDE + 36;
    const room = WIDTH - MARGIN - 206 - left;
    const font = fitFont(ctx, award.title, DISPLAY, 54, room);
    text(ctx, award.title, left, top + 52, { font, color: COLOR.ink });
    text(ctx, winner.name, left, top + 107, { font: `700 44px ${BODY}`, color: COLOR.ink, maxWidth: room });
    const small = { font: `34px ${BODY}`, color: COLOR.inkSoft, maxWidth: room };
    lines(ctx, award.reason, small.font, room, 2).forEach((l, n) => text(ctx, l, left, top + 154 + n * 40, small));
  }
  text(ctx, location.host, WIDTH / 2, height - 52, {
    font: `700 36px ${BODY}`,
    color: COLOR.cream,
    align: 'center',
    maxWidth: WIDTH - 2 * MARGIN,
  });
  return toPng(canvas);
}

/** A QR to save and open from a bank app, for when it's on the same phone you pay with. */
export async function payNowImage(payload: string, to: string, amount: Cents): Promise<Blob> {
  const { canvas, ctx } = await newCanvas(900, 1120);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 900, 1120);
  text(ctx, `Pay ${to}`, 450, 80, { font: `700 48px ${BODY}`, color: COLOR.ink, align: 'center', maxWidth: 800 });
  text(ctx, formatCents(amount), 450, 160, { font: `96px ${DISPLAY}`, color: COLOR.ink, align: 'center' });

  const { size, data } = encode(payload, { border: 4 });
  // Whole pixels per square, or scanners see blurry edges.
  const unit = Math.floor(820 / size);
  const start = Math.round((900 - unit * size) / 2);
  ctx.fillStyle = '#000';
  data.forEach((row, y) =>
    row.forEach((dark, x) => dark && ctx.fillRect(start + x * unit, 220 + y * unit, unit, unit)),
  );
  text(ctx, 'PayNow · made by WhoChng?', 450, 1070, {
    font: `32px ${BODY}`,
    color: COLOR.inkSoft,
    align: 'center',
  });
  return toPng(canvas);
}

/** Open the phone's share menu (which includes "Save image"), or download where there isn't one. */
export async function shareImage(image: Blob, filename: string): Promise<'shared' | 'saved' | 'cancelled'> {
  const file = new File([image], filename, { type: image.type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (error) {
      if ((error as Error).name === 'AbortError') return 'cancelled';
      // Anything else: fall through and download it instead.
    }
  }
  const url = URL.createObjectURL(image);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'saved';
}

// ---------------------------------------------------------------------------

/** "6 Feb 2027 · 42 rounds" */
function whenAndHowLong(session: Session): string {
  const date = new Date(session.rounds.at(-1)?.playedAt ?? session.createdAt).toLocaleDateString('en-SG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  return `${date} · ${session.rounds.length} ${session.rounds.length === 1 ? 'round' : 'rounds'}`;
}

async function newCanvas(width: number, height: number) {
  // A canvas doesn't wait for web fonts by itself.
  await Promise.all([`40px ${DISPLAY}`, `40px ${BODY}`, `700 40px ${BODY}`].map((f) => document.fonts.load(f))).catch(
    () => {},
  );
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.textBaseline = 'middle';
  return { canvas, ctx };
}

function toPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not make the image'))), 'image/png'),
  );
}

function text(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, style: TextStyle): void {
  ctx.font = style.font;
  ctx.fillStyle = style.color;
  ctx.textAlign = style.align ?? 'left';
  const { maxWidth } = style;
  let shown = value;
  if (maxWidth !== undefined && ctx.measureText(value).width > maxWidth) {
    const letters = [...value];
    while (letters.length > 1 && ctx.measureText(`${letters.join('')}…`).width > maxWidth) letters.pop();
    shown = `${letters.join('').trimEnd()}…`;
  }
  ctx.fillText(shown, x, y);
}

/** The biggest font, up to `size`, that fits the text on one line. */
function fitFont(ctx: CanvasRenderingContext2D, value: string, family: string, size: number, width: number): string {
  ctx.font = `${size}px ${family}`;
  return `${Math.min(size, Math.floor((size * width) / ctx.measureText(value).width))}px ${family}`;
}

/** Break text between words. Whatever doesn't fit stays on the last line, for text() to cut off. */
function lines(ctx: CanvasRenderingContext2D, value: string, font: string, width: number, most: number): string[] {
  ctx.font = font;
  const out = [''];
  for (const word of value.split(' ')) {
    const longer = `${out.at(-1)} ${word}`.trim();
    if (ctx.measureText(longer).width <= width || out.length === most || out.at(-1) === '')
      out[out.length - 1] = longer;
    else out.push(word);
  }
  return out;
}

function heading(ctx: CanvasRenderingContext2D, value: string, x: number, y: number): void {
  text(ctx, value, x, y, { font: `60px ${DISPLAY}`, color: COLOR.ink });
}

function cardShape(ctx: CanvasRenderingContext2D, top: number, height: number): void {
  ctx.beginPath();
  ctx.roundRect(MARGIN, top, WIDTH - 2 * MARGIN, height, [58, 46, 62, 44]);
}

function card(ctx: CanvasRenderingContext2D, top: number, height: number): void {
  cardShape(ctx, top, height);
  ctx.fillStyle = COLOR.cream;
  ctx.fill();
  ctx.lineWidth = 9;
  ctx.strokeStyle = COLOR.ink;
  ctx.stroke();
}

function rule(ctx: CanvasRenderingContext2D, from: number, to: number, y: number): void {
  ctx.fillStyle = COLOR.line;
  ctx.fillRect(from, y - 2, to - from, 4);
}

/** Fat letters with a thick outline around them. */
function outlined(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, style: TextStyle): void {
  ctx.font = style.font;
  ctx.textAlign = 'left';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 18;
  ctx.strokeStyle = COLOR.ink;
  ctx.strokeText(value, x, y);
  text(ctx, value, x, y, style);
}

function arrow(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y + 2);
  ctx.lineTo(x + 44, y - 2);
  ctx.moveTo(x + 28, y - 16);
  ctx.lineTo(x + 46, y - 2);
  ctx.lineTo(x + 30, y + 16);
  ctx.lineWidth = 8;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.strokeStyle = COLOR.ink;
  ctx.stroke();
}

/** Someone's face in a circle, happy or not depending on the amount. */
async function face(ctx: CanvasRenderingContext2D, mascot: string, amount: Cents, x: number, y: number) {
  const radius = 42;
  const picture = await characterImage(mascot, { pose: moodFor(amount), faceOnly: true, width: 2 * radius });
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 2 * Math.PI);
  ctx.fillStyle = characterFor(mascot).color;
  ctx.fill();
  ctx.clip();
  ctx.drawImage(picture, x - radius, y - radius, 2 * radius, 2 * radius);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 2 * Math.PI);
  ctx.lineWidth = 6;
  ctx.strokeStyle = COLOR.ink;
  ctx.stroke();
}

/** Pictures made on the phone: the results for the group chat, and a PayNow QR to pay from. */
import { formatCents, sessionBalances, settle, type Cents, type Session } from '@whochng/core';
import { encode } from 'uqr';
import { mascotFor } from '../mascots';

const COLOR = {
  red: '#b3141c',
  redDark: '#7d0c12',
  gold: '#f5c542',
  cream: '#fff6e5',
  paper: '#fffbf3',
  ink: '#2b1a14',
  inkSoft: '#6b5048',
  line: '#ecd9bd',
  win: '#137a3a',
  lose: '#c0141d',
};
const DISPLAY = "'Bricolage Grotesque Variable', system-ui, sans-serif";
const BODY = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
const HAN = "'Songti SC', 'Noto Serif SC', 'Noto Serif CJK SC', serif";

const WIDTH = 1080;
const MARGIN = 60;
const PAD = 44;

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

  const ROW = 104;
  const HEADING = 96;
  const cardHeight = (rows: number) => PAD + HEADING + rows * ROW + PAD / 2;
  const totalsTop = 300;
  const payTop = totalsTop + cardHeight(ranked.length) + 40;
  const height = payTop + cardHeight(Math.max(1, payments.length)) + 130;

  const { canvas, ctx } = await newCanvas(WIDTH, height);
  const right = WIDTH - MARGIN - PAD;
  const left = MARGIN + PAD;

  const background = ctx.createLinearGradient(0, 0, 0, height);
  background.addColorStop(0, COLOR.red);
  background.addColorStop(1, COLOR.redDark);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, WIDTH, height);

  drawLogo(ctx, 150, 150);
  text(ctx, 'WhoChng?', 256, 138, { font: `800 84px ${DISPLAY}`, color: COLOR.cream });
  const rounds = `${session.rounds.length} ${session.rounds.length === 1 ? 'round' : 'rounds'}`;
  const date = new Date(session.rounds.at(-1)?.playedAt ?? session.createdAt).toLocaleDateString('en-SG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  text(ctx, `${date} · ${rounds}`, 258, 208, { font: `500 36px ${BODY}`, color: COLOR.gold });

  card(ctx, totalsTop, cardHeight(ranked.length));
  heading(ctx, 'Final totals', left, totalsTop + PAD + 32);
  ranked.forEach((player, i) => {
    const y = totalsTop + PAD + HEADING + i * ROW + ROW / 2 - 8;
    if (i > 0) rule(ctx, left, right, y - ROW / 2);
    const cents = balances.get(player.id) ?? 0;
    text(ctx, String(i + 1), left + 20, y, { font: `700 36px ${DISPLAY}`, color: COLOR.inkSoft, align: 'center' });
    avatar(ctx, player.mascot, left + 100, y, 36);
    text(ctx, player.name, left + 160, y, { font: `600 42px ${BODY}`, color: COLOR.ink, maxWidth: 480 });
    text(ctx, formatCents(cents, { signed: true }), right, y, {
      font: `700 46px ${DISPLAY}`,
      color: cents === 0 ? COLOR.ink : cents > 0 ? COLOR.win : COLOR.lose,
      align: 'right',
    });
  });

  card(ctx, payTop, cardHeight(Math.max(1, payments.length)));
  heading(ctx, 'Who pays whom', left, payTop + PAD + 32);
  if (payments.length === 0) {
    const y = payTop + PAD + HEADING + ROW / 2 - 8;
    text(ctx, 'Everyone is even. Huat ah!', left, y, { font: `500 40px ${BODY}`, color: COLOR.inkSoft });
  }
  payments.forEach((payment, i) => {
    const y = payTop + PAD + HEADING + i * ROW + ROW / 2 - 8;
    if (i > 0) rule(ctx, left, right, y - ROW / 2);
    const from = players.get(payment.from)!;
    const to = players.get(payment.to)!;
    avatar(ctx, from.mascot, left + 36, y, 36);
    text(ctx, from.name, left + 92, y, { font: `600 40px ${BODY}`, color: COLOR.ink, maxWidth: 230 });
    text(ctx, '→', left + 366, y, { font: `600 40px ${BODY}`, color: COLOR.inkSoft, align: 'center' });
    avatar(ctx, to.mascot, left + 438, y, 36);
    text(ctx, to.name, left + 494, y, { font: `600 40px ${BODY}`, color: COLOR.ink, maxWidth: 230 });
    text(ctx, formatCents(payment.amount), right, y, {
      font: `700 46px ${DISPLAY}`,
      color: COLOR.red,
      align: 'right',
    });
  });

  text(ctx, location.host, WIDTH / 2, height - 62, {
    font: `600 34px ${BODY}`,
    color: COLOR.gold,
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
  text(ctx, formatCents(amount), 450, 160, { font: `800 84px ${DISPLAY}`, color: COLOR.red, align: 'center' });

  const { size, data } = encode(payload, { border: 4 });
  // Whole pixels per square, or scanners see blurry edges.
  const unit = Math.floor(820 / size);
  const start = Math.round((900 - unit * size) / 2);
  ctx.fillStyle = '#000';
  data.forEach((row, y) =>
    row.forEach((dark, x) => dark && ctx.fillRect(start + x * unit, 220 + y * unit, unit, unit)),
  );
  text(ctx, 'PayNow · made by WhoChng?', 450, 1070, {
    font: `500 32px ${BODY}`,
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

async function newCanvas(width: number, height: number) {
  // A canvas doesn't wait for web fonts by itself.
  await Promise.all([document.fonts.load(`800 40px ${DISPLAY}`), document.fonts.load(`700 40px ${DISPLAY}`)]).catch(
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

function heading(ctx: CanvasRenderingContext2D, value: string, x: number, y: number): void {
  text(ctx, value, x, y, { font: `800 52px ${DISPLAY}`, color: COLOR.ink });
}

function card(ctx: CanvasRenderingContext2D, top: number, height: number): void {
  ctx.fillStyle = COLOR.cream;
  ctx.beginPath();
  ctx.roundRect(MARGIN, top, WIDTH - 2 * MARGIN, height, 48);
  ctx.fill();
}

function rule(ctx: CanvasRenderingContext2D, from: number, to: number, y: number): void {
  ctx.fillStyle = COLOR.line;
  ctx.fillRect(from, y, to - from, 2);
}

function avatar(ctx: CanvasRenderingContext2D, mascot: string, x: number, y: number, radius: number): void {
  const { emoji, tint } = mascotFor(mascot);
  ctx.fillStyle = tint;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 2 * Math.PI);
  ctx.fill();
  text(ctx, emoji, x, y + radius * 0.08, { font: `${radius * 1.15}px ${BODY}`, color: COLOR.ink, align: 'center' });
}

function drawLogo(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 4);
  ctx.beginPath();
  ctx.roundRect(-54, -54, 108, 108, 20);
  ctx.fillStyle = COLOR.redDark;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = COLOR.gold;
  ctx.stroke();
  ctx.restore();
  text(ctx, '發', x, y + 4, { font: `700 76px ${HAN}`, color: COLOR.gold, align: 'center' });
}

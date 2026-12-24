/** A tall picture of one question for a phone feed: the building, the question, and its answers with their shares. */
import { fitLines } from '../world/signs';

export const CARD = { width: 1080, height: 1350 } as const;
const PAD = 64;
const ROW = 74;
const GAP = 22;
const TITLE = 56;
const FOOT = 84;
/** More answers than this are too small to read on a phone. */
export const MOST = 6;

export interface CardRow {
  id: string;
  label: string;
  count: number;
  share: number;
}
export interface Card {
  title: string;
  rows: (CardRow & { color: string })[];
  /** Under the answers: how many people, and what is not shown. */
  facts: string;
  survey: string;
  night: boolean;
  pct: (share: number) => string;
}

/** The biggest answers, in the order of the question: a rating stays from low to high. */
export function topRows<R extends CardRow>(rows: R[]): R[] {
  const kept = new Set([...rows].sort((a, b) => b.count - a.count).slice(0, MOST));
  return rows.filter((r) => kept.has(r));
}

const RTL = /^[^\p{L}]*[\p{Script=Arabic}\p{Script=Hebrew}]/u;

/** `shoot` gives the city in the size that is left over the text, or null with no 3D. */
export function composeCard(card: Card, shoot: (width: number, height: number) => HTMLCanvasElement | null): HTMLCanvasElement | null {
  const out = document.createElement('canvas');
  Object.assign(out, CARD);
  const c = out.getContext('2d');
  if (!c) return null;
  const { width, height } = CARD;
  const wide = width - 2 * PAD;
  const [paper, ink, soft, track] = card.night ? ['#1c1917', '#faf9f7', '#d5d1ca', '#44403b'] : ['#faf9f7', '#1c1917', '#57534d', '#e7e4df'];
  const font = (weight: number, size: number) => (c.font = `${weight} ${size}px "Inter Variable", system-ui, sans-serif`);
  const measure = (s: string) => c.measureText(s).width;
  /** Each text starts at the side where its language starts. */
  const say = (text: string, y: number, max: number) => {
    const rtl = RTL.test(text);
    c.direction = rtl ? 'rtl' : 'ltr';
    c.textAlign = rtl ? 'right' : 'left';
    c.fillText(text, rtl ? width - PAD : PAD, y, max);
    return rtl;
  };
  font(700, 46);
  const title = fitLines(card.title, wide, 3, measure);
  const text = 44 + title.length * TITLE + GAP + card.rows.length * ROW + FOOT;
  const city = shoot(width, height - text);
  c.fillStyle = paper;
  c.fillRect(0, 0, width, height);
  if (city) c.drawImage(city, 0, 0, width, height - text);
  let y = city ? height - text + 44 : (height - text) / 2 + 44;
  c.textBaseline = 'top';
  c.fillStyle = ink;
  font(700, 46);
  for (const line of title) {
    say(line, y, wide);
    y += TITLE;
  }
  y += GAP;
  for (const r of card.rows) {
    font(500, 30);
    c.fillStyle = ink;
    const number = card.pct(r.share);
    const room = wide - measure(number) - 32;
    const rtl = say(fitLines(r.label, room, 1, measure)[0] ?? '', y, room);
    font(700, 30);
    c.direction = 'ltr';
    c.textAlign = rtl ? 'left' : 'right';
    c.fillText(number, rtl ? PAD : width - PAD, y);
    c.fillStyle = track;
    c.fillRect(PAD, y + 42, wide, 12);
    c.fillStyle = r.color;
    const long = Math.min(1, r.share) * wide;
    c.fillRect(rtl ? width - PAD - long : PAD, y + 42, long, 12);
    y += ROW;
  }
  font(450, 24);
  c.fillStyle = soft;
  const foot = height - FOOT + 14;
  const rtl = say(fitLines(card.facts, wide, 1, measure)[0] ?? '', foot, wide);
  const mark = measure('Form City');
  const survey = fitLines(card.survey, wide - mark - 32, 1, measure)[0] ?? '';
  c.textAlign = rtl ? 'right' : 'left';
  c.fillText(survey, rtl ? width - PAD : PAD, foot + 32);
  c.direction = 'ltr';
  c.textAlign = rtl ? 'left' : 'right';
  c.fillText('Form City', rtl ? PAD : width - PAD, foot + 32);
  return out;
}

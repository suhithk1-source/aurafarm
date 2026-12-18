import { SEASONS, SEASON_LABEL } from '../config';
import type { HarvestEngine } from '../game/engine';
import type { World } from '../scene/World';
import { RANK_QUIPS } from './util';
import { ordinal, type HarvestComparison } from '../stats/compute';
import type { RankView } from './Compare';

const SEASON_EMOJI = ['🍂', '❄️', '🌱', '☀️'];
const SEASON_DOT = ['#c9772f', '#8fb0cc', '#8fbf6a', '#e2b445'];

const viewCmp = (view?: RankView | null): HarvestComparison | null =>
  view && (view.kind === 'ranked' || view.kind === 'pending') ? view.cmp : null;

/** The rank to print: its name, "Rank pending", or null while it isn't known. */
export function shareRank(view?: RankView | null): string | null {
  if (view?.kind === 'ranked') return view.rank.name;
  if (view?.kind === 'pending') return 'Rank pending';
  return null;
}

/** One line placing the player among today's other farmers, or null without statistics. */
export function comparisonLine(view?: RankView | null): string | null {
  const cmp = viewCmp(view);
  if (!cmp) return null;
  if (cmp.others === 0) return cmp.first ? 'First farmer to finish today’s harvest' : null;
  const n = `${cmp.total.toLocaleString()} ${cmp.total === 1 ? 'farmer' : 'farmers'}`;
  return `${ordinal(cmp.percentileLabel ?? 0)} percentile of ${n}${cmp.final ? '' : ' · provisional'}`;
}

export function shareText(engine: HarvestEngine, day: number, view?: RankView | null) {
  const per = engine.rounds.map((r, i) => `${SEASON_EMOJI[i]} ${r.answers.length}`).join('  ');
  const line = comparisonLine(view);
  const rank = shareRank(view);
  const score = `${engine.aura.toLocaleString()} aura (${engine.correct} correct)`;
  return `AuraFarm · Daily Harvest #${day}\n${rank ? `${rank} — ${score}` : score}\n${per}${line ? `\n🌾 ${line}` : ''}`;
}

/** Compose the 1080×1350 share card: the farm is the hero; no categories or answers. */
export async function renderShareImage(world: World, engine: HarvestEngine, day: number, view?: RankView | null): Promise<Blob> {
  const cmp = viewCmp(view);
  await Promise.all([
    document.fonts?.load('800 120px "Fraunces Variable"'),
    document.fonts?.load('600 30px "Manrope Variable"'),
    document.fonts?.load('700 40px "Manrope Variable"'),
  ]).catch(() => undefined);
  const W = 1080;
  const H = 1350;
  const farm = world.snapshot(W, H, { top: 300, bottom: cmp && cmp.others > 0 ? 470 : 400, left: 70, right: 70 });
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d')!;
  c.drawImage(farm, 0, 0);

  // Soft ivory wash behind the title.
  const top = c.createLinearGradient(0, 0, 0, 330);
  top.addColorStop(0, 'rgba(244,240,230,0.92)');
  top.addColorStop(0.55, 'rgba(244,240,230,0.6)');
  top.addColorStop(1, 'rgba(244,240,230,0)');
  c.fillStyle = top;
  c.fillRect(0, 0, W, 330);
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  c.fillStyle = '#304b38';
  c.font = '800 124px "Fraunces Variable", Georgia, serif';
  c.fillText('AuraFarm', W / 2, 165);
  c.font = '600 30px "Manrope Variable", "Manrope", system-ui, sans-serif';
  c.fillStyle = '#7a6a45';
  spaced(c, `DAILY HARVEST  #${day}`, W / 2, 226, 6);

  // Results card.
  const line = comparisonLine(view);
  const withChart = !!cmp && cmp.others > 0;
  const cardH = line ? (withChart ? 420 : 340) : 300;
  const cardY = H - 40 - cardH;
  const cardX = 60;
  const cardW = W - 120;
  c.save();
  c.shadowColor = 'rgba(30,40,30,0.18)';
  c.shadowBlur = 30;
  c.shadowOffsetY = 8;
  c.fillStyle = 'rgba(247,243,234,0.95)';
  roundRect(c, cardX, cardY, cardW, cardH, 34);
  c.fill();
  c.restore();
  c.strokeStyle = 'rgba(212,180,106,0.75)';
  c.lineWidth = 2;
  roundRect(c, cardX + 10, cardY + 10, cardW - 20, cardH - 20, 26);
  c.stroke();

  c.fillStyle = '#304b38';
  c.font = '800 72px "Fraunces Variable", Georgia, serif';
  c.fillText(shareRank(view) ?? 'Harvest complete', W / 2, cardY + 108);
  c.font = '700 40px "Manrope Variable", "Manrope", system-ui, sans-serif';
  c.fillStyle = '#2b2a25';
  c.fillText(`${engine.aura.toLocaleString()} aura  ·  ${engine.correct} correct`, W / 2, cardY + 172);

  // Season performance as four labelled pips, evenly spaced by measured width.
  c.font = '600 26px "Manrope Variable", "Manrope", system-ui, sans-serif';
  const labels = engine.rounds.map((r, i) => `${SEASON_LABEL[SEASONS[i]]} ${r.answers.length}`);
  const widths = labels.map((l) => c.measureText(l).width + 28);
  const gap = 34;
  let x = W / 2 - (widths.reduce((a, b) => a + b, 0) + gap * 3) / 2;
  c.textAlign = 'left';
  labels.forEach((l, i) => {
    c.fillStyle = SEASON_DOT[i];
    c.beginPath();
    c.arc(x + 9, cardY + 222, 9, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#4a4a40';
    c.fillText(l, x + 28, cardY + 231);
    x += widths[i] + gap;
  });
  c.textAlign = 'center';
  if (line && cmp) {
    if (withChart) drawMiniHistogram(c, cmp, W / 2, cardY + 338);
    c.font = '800 34px "Manrope Variable", "Manrope", system-ui, sans-serif';
    c.fillStyle = '#8a6a26';
    c.fillText(line, W / 2, cardY + (withChart ? 388 : 292));
  } else {
    c.font = 'italic 500 26px "Manrope Variable", "Manrope", system-ui, sans-serif';
    c.fillStyle = '#6d6a5c';
    c.fillText(view?.kind === 'ranked' ? RANK_QUIPS[view.rank.level] ?? '' : '', W / 2, cardY + 274);
  }

  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('toBlob failed'))), 'image/png'));
}

export type ShareOutcome =
  | { kind: 'done'; message: string }
  | { kind: 'preview'; url: string; text: string; name: string; copied: 'both' | 'image' | 'none' };

type Nav = Navigator & { canShare?: (d: ShareData) => boolean };

/**
 * Share the harvest card together with the text summary, in one action:
 * 1. the native share sheet with the image file attached (phones, most desktop browsers);
 * 2. otherwise the clipboard gets the image *and* the text, so pasting drops in the picture;
 * 3. a preview is shown either way when the share sheet isn't available.
 * `image` may still be rendering: the clipboard write takes the promise so the click's
 * user-activation is used synchronously (required by Safari).
 */
export async function shareHarvest(image: Promise<Blob>, text: string, day: number): Promise<ShareOutcome> {
  const name = `aurafarm-harvest-${day}.png`;
  const nav = navigator as Nav;
  const probe = new File([new Blob([''], { type: 'image/png' })], name, { type: 'image/png' });
  const canShareFiles = !!nav.share && !!nav.canShare?.({ files: [probe] });

  if (canShareFiles) {
    try {
      const file = new File([await image], name, { type: 'image/png' });
      // No `title`: several targets (macOS Messages, Notes) prepend it to the text, which
      // already starts with the same line, so it would appear twice.
      await nav.share({ files: [file], text });
      return { kind: 'done', message: 'Shared' };
    } catch (e) {
      if ((e as Error).name === 'AbortError') return { kind: 'done', message: 'Share cancelled' };
      // Refused (e.g. inside a sandboxed frame): fall back to the clipboard below.
    }
  }

  let copied: 'both' | 'image' | 'none' = 'none';
  const CI = (window as Window & { ClipboardItem?: typeof ClipboardItem }).ClipboardItem;
  if (CI && navigator.clipboard?.write) {
    try {
      await navigator.clipboard.write([new CI({ 'image/png': image, 'text/plain': new Blob([text], { type: 'text/plain' }) })]);
      copied = 'both';
    } catch {
      try {
        await navigator.clipboard.write([new CI({ 'image/png': image })]);
        copied = 'image';
      } catch {
        copied = 'none';
      }
    }
  }
  return { kind: 'preview', url: URL.createObjectURL(await image), text, name, copied };
}

function spaced(c: CanvasRenderingContext2D, text: string, x: number, y: number, spacing: number) {
  const ls = c as CanvasRenderingContext2D & { letterSpacing?: string };
  if (ls.letterSpacing !== undefined) ls.letterSpacing = `${spacing}px`;
  c.fillText(text, x, y);
  if (ls.letterSpacing !== undefined) ls.letterSpacing = '0px';
}

/** Nine small rank bars (the player's in gold), baseline at y. Shape only: no numbers. */
function drawMiniHistogram(c: CanvasRenderingContext2D, cmp: HarvestComparison, cx: number, y: number) {
  const bw = 30;
  const gap = 9;
  const maxH = 72;
  const n = cmp.bins.length;
  const x0 = cx - (n * bw + (n - 1) * gap) / 2;
  const max = Math.max(...cmp.bins.map((b) => b.share), 0.0001);
  c.fillStyle = 'rgba(48,75,56,0.16)';
  c.fillRect(x0 - 6, y + 1, n * bw + (n - 1) * gap + 12, 2);
  cmp.bins.forEach((b, i) => {
    const h = b.count ? Math.max(6, (b.share / max) * maxH) : 3;
    const mine = i === cmp.level;
    c.fillStyle = mine ? '#d4b46a' : b.count ? '#8fa676' : 'rgba(143,166,118,0.35)';
    roundRect(c, x0 + i * (bw + gap), y - h, bw, h, Math.min(7, h / 2));
    c.fill();
    if (mine) {
      c.strokeStyle = '#b8913f';
      c.lineWidth = 2;
      c.stroke();
    }
  });
}

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

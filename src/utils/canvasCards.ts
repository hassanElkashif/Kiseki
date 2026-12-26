import type { SoulCardData } from './soulCard';
import type { TasteClashResult } from './tasteClash';

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1350;
export const KISEKI_SHARE_HOST = 'kiseki-sandy.vercel.app';

const FONT_SERIF = '"Instrument Serif", Georgia, serif';
const FONT_SANS = '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
const FONT_MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace';

async function waitForFonts(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  try {
    await Promise.race([
      document.fonts.ready,
      new Promise<void>((resolve) => window.setTimeout(resolve, 1200)),
    ]);
  } catch {
    // Proceed with fallback fonts
  }
}

export function appendCorsCacheBuster(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return url;
    }
    if (typeof window !== 'undefined' && parsed.origin === window.location.origin) {
      return url;
    }
    parsed.searchParams.set('kiseki_cors', '1');
    return parsed.toString();
  } catch {
    return url;
  }
}

function resolveCanvasSafeImageUrl(imageUrl?: string, fallbackImageUrl?: string): string | undefined {
  if (imageUrl && imageUrl.trim().length > 0) return imageUrl.trim();
  if (fallbackImageUrl && fallbackImageUrl.trim().length > 0) return fallbackImageUrl.trim();
  return undefined;
}

function loadCorsImage(url?: string, timeoutMs = 4000): Promise<HTMLImageElement | null> {
  if (!url || typeof Image === 'undefined') {
    return Promise.resolve(null);
  }
  const corsUrl = appendCorsCacheBuster(url);
  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;

    const finish = (result: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(result);
    };

    const timer = window.setTimeout(() => finish(null), timeoutMs);
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) finish(img);
      else finish(null);
    };
    img.onerror = () => finish(null);
    img.src = corsUrl;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const next = `${current} ${words[i]}`;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      lines.push(current);
      if (lines.length >= maxLines - 1) {
        let rest = words.slice(i).join(' ');
        while (ctx.measureText(`${rest}…`).width > maxWidth && rest.length > 0) {
          rest = rest.slice(0, -1).trimEnd();
        }
        lines.push(rest.length < words.slice(i).join(' ').length ? `${rest}…` : rest);
        return lines;
      }
      current = words[i];
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let clipped = text;
  while (clipped.length > 1 && ctx.measureText(`${clipped}…`).width > maxWidth) {
    clipped = clipped.slice(0, -1).trimEnd();
  }
  return `${clipped}…`;
}

function drawEditorialBackground(
  ctx: CanvasRenderingContext2D,
  primaryHex: string,
  secondaryHex: string,
  tertiaryHex: string
): void {
  ctx.fillStyle = '#08080A';
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  const g1 = ctx.createRadialGradient(840, 190, 40, 820, 210, 620);
  g1.addColorStop(0, `${primaryHex}66`);
  g1.addColorStop(0.5, `${primaryHex}22`);
  g1.addColorStop(1, 'rgba(8,8,10,0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  const g2 = ctx.createRadialGradient(180, 960, 40, 220, 940, 560);
  g2.addColorStop(0, `${secondaryHex}44`);
  g2.addColorStop(0.55, `${secondaryHex}14`);
  g2.addColorStop(1, 'rgba(8,8,10,0)');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  const g3 = ctx.createRadialGradient(860, 1180, 30, 820, 1160, 460);
  g3.addColorStop(0, `${tertiaryHex}38`);
  g3.addColorStop(1, 'rgba(8,8,10,0)');
  ctx.fillStyle = g3;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // Subtle deterministic editorial grain
  ctx.fillStyle = 'rgba(255,255,255,0.024)';
  for (let i = 0; i < 420; i += 1) {
    const x = (i * 197) % CARD_WIDTH;
    const y = (i * 313) % CARD_HEIGHT;
    ctx.fillRect(x, y, 2, 2);
  }

  // Outer hairline border frame
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, 28, 28, CARD_WIDTH - 56, CARD_HEIGHT - 56, 20);
  ctx.stroke();
}

function drawPosterOrFallback(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  w: number,
  h: number,
  title: string,
  accentHex: string,
  radius = 8
): void {
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.clip();

  let drewImage = false;
  if (img) {
    try {
      const imgRatio = img.naturalWidth / img.naturalHeight;
      const boxRatio = w / h;
      let drawW = w;
      let drawH = h;
      let drawX = x;
      let drawY = y;
      if (imgRatio > boxRatio) {
        drawW = h * imgRatio;
        drawX = x - (drawW - w) / 2;
      } else {
        drawH = w / imgRatio;
        drawY = y - (drawH - h) / 2;
      }
      ctx.drawImage(img, drawX, drawY, drawW, drawH);
      const shade = ctx.createLinearGradient(x, y, x, y + h);
      shade.addColorStop(0, 'rgba(8,8,10,0.04)');
      shade.addColorStop(1, 'rgba(8,8,10,0.34)');
      ctx.fillStyle = shade;
      ctx.fillRect(x, y, w, h);
      drewImage = true;
    } catch {
      drewImage = false;
    }
  }

  if (!drewImage) {
    const grad = ctx.createLinearGradient(x, y, x + w, y + h);
    grad.addColorStop(0, '#181820');
    grad.addColorStop(0.6, `${accentHex}38`);
    grad.addColorStop(1, '#0C0C10');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);

    ctx.fillStyle = 'rgba(244,244,245,0.88)';
    ctx.font = `italic 400 ${Math.round(w * 0.42)}px ${FONT_SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const mono = (title.trim()[0] || 'K').toUpperCase();
    ctx.fillText(mono, x + w / 2, y + h / 2 + 2);
  }

  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.stroke();
}

export async function renderSoulCardCanvas(
  canvas: HTMLCanvasElement,
  card: SoulCardData
): Promise<void> {
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  await waitForFonts();

  const posterImages = await Promise.all(
    card.topTitles
      .slice(0, 5)
      .map((item) =>
        loadCorsImage(resolveCanvasSafeImageUrl(item.imageUrl, item.fallbackImageUrl))
      )
  );

  drawEditorialBackground(ctx, card.primaryHex, card.secondaryHex, card.tertiaryHex);

  const pad = 74;
  const innerW = CARD_WIDTH - pad * 2;

  // Top Header: Kiseki Wordmark + Tag
  ctx.fillStyle = card.primaryHex;
  ctx.beginPath();
  ctx.arc(pad + 6, 94, 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#F4F4F5';
  ctx.font = `600 26px ${FONT_SANS}`;
  ctx.fillText('KISEKI', pad + 26, 95);

  ctx.fillStyle = '#9CA3AF';
  ctx.font = `400 20px ${FONT_MONO}`;
  ctx.fillText('軌跡 · SOUL CARD', pad + 132, 95);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#9CA3AF';
  ctx.font = `400 18px ${FONT_MONO}`;
  ctx.fillText(card.ownerLabel.toUpperCase(), CARD_WIDTH - pad, 95);

  // Subtle horizontal divider
  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(pad, 134);
  ctx.lineTo(CARD_WIDTH - pad, 134);
  ctx.stroke();

  // Dominant Mood Hero Section
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9CA3AF';
  ctx.font = `500 18px ${FONT_MONO}`;
  ctx.fillText(`DOMINANT AURA  ·  ${card.dominantMoodJp}`, pad, 198);

  ctx.fillStyle = '#F4F4F5';
  ctx.font = `italic 400 84px ${FONT_SERIF}`;
  ctx.fillText(truncateText(ctx, card.dominantMoodLabel, innerW), pad, 276);

  if (card.topGenres.length > 0) {
    ctx.fillStyle = card.primaryHex;
    ctx.font = `500 20px ${FONT_MONO}`;
    ctx.fillText(card.topGenres.join('  ·  ').toUpperCase(), pad, 344);
  }

  // Stats Row (Episodes / Hours / Logged)
  const statY = 398;
  const statH = 128;
  ctx.fillStyle = 'rgba(16,16,20,0.82)';
  drawRoundedRect(ctx, pad, statY, innerW, statH, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const stats = [
    { label: 'EPISODES WATCHED', value: card.totalEpisodesWatched.toLocaleString() },
    { label: 'HOURS LOGGED', value: `${card.totalHoursWatched.toLocaleString()}h` },
    { label: 'TITLES ARCHIVED', value: String(card.totalShows) },
  ];
  const colW = innerW / 3;
  stats.forEach((st, idx) => {
    const cx = pad + colW * idx + 30;
    if (idx > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.09)';
      ctx.beginPath();
      ctx.moveTo(pad + colW * idx, statY + 24);
      ctx.lineTo(pad + colW * idx, statY + statH - 24);
      ctx.stroke();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = '#F4F4F5';
    ctx.font = `600 44px ${FONT_SANS}`;
    ctx.fillText(st.value, cx, statY + 54);
    ctx.fillStyle = '#B4B4BE';
    ctx.font = `500 15.5px ${FONT_MONO}`;
    ctx.fillText(st.label, cx, statY + 95);
  });

  // Anime vs Drama Split Bar
  const splitY = 574;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#F4F4F5';
  ctx.font = `500 18px ${FONT_MONO}`;
  ctx.fillText(`ANIME  ${card.split.animePercent}%`, pad, splitY);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#D4D4D8';
  ctx.fillText(`DRAMA  ${card.split.dramaPercent}%`, CARD_WIDTH - pad, splitY);

  const barY = splitY + 24;
  const barH = 14;
  drawRoundedRect(ctx, pad, barY, innerW, barH, 7);
  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  ctx.fill();

  const animeW = Math.max(0, Math.round((innerW * card.split.animePercent) / 100));
  if (animeW > 0) {
    ctx.save();
    drawRoundedRect(ctx, pad, barY, innerW, barH, 7);
    ctx.clip();
    const grad = ctx.createLinearGradient(pad, barY, pad + innerW, barY);
    grad.addColorStop(0, card.primaryHex);
    grad.addColorStop(1, card.secondaryHex);
    ctx.fillStyle = grad;
    ctx.fillRect(pad, barY, animeW, barH);
    ctx.restore();
  }

  // Top Titles Section
  const listHeaderY = 668;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9CA3AF';
  ctx.font = `500 17px ${FONT_MONO}`;
  ctx.fillText(`TOP ${Math.min(5, card.topTitles.length)} TITLES`, pad, listHeaderY);

  const titles = card.topTitles.slice(0, 5);
  const rowStartY = 702;
  const rowH = 82;
  const rowGap = 12;

  titles.forEach((item, idx) => {
    const ry = rowStartY + idx * (rowH + rowGap);
    ctx.fillStyle = 'rgba(16,16,20,0.72)';
    drawRoundedRect(ctx, pad, ry, innerW, rowH, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1.25;
    ctx.stroke();

    drawPosterOrFallback(
      ctx,
      posterImages[idx] || null,
      pad + 12,
      ry + 10,
      44,
      62,
      item.title,
      item.accentHex,
      6
    );

    ctx.textAlign = 'left';
    ctx.fillStyle = '#9CA3AF';
    ctx.font = `400 16px ${FONT_MONO}`;
    ctx.fillText(`0${idx + 1}`, pad + 72, ry + rowH / 2);

    ctx.fillStyle = '#F4F4F5';
    ctx.font = `600 24px ${FONT_SANS}`;
    ctx.fillText(truncateText(ctx, item.title, innerW - 230), pad + 114, ry + 31);

    ctx.fillStyle = '#9CA3AF';
    ctx.font = `400 15px ${FONT_MONO}`;
    ctx.fillText(item.subtitle.toUpperCase(), pad + 114, ry + 57);

    if (item.rating > 0) {
      ctx.textAlign = 'right';
      ctx.fillStyle = card.primaryHex;
      ctx.font = `500 22px ${FONT_MONO}`;
      ctx.fillText(item.rating.toFixed(1), CARD_WIDTH - pad - 24, ry + rowH / 2);
    }
  });

  // Bottom Witty Taste Roast Block
  const roastY = 1178;
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(pad, roastY);
  ctx.lineTo(CARD_WIDTH - pad, roastY);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#F4F4F5';
  ctx.font = `italic 400 32px ${FONT_SERIF}`;
  const roastLines = wrapTextLines(ctx, `“${card.roastLine}”`, innerW, 2);
  roastLines.forEach((line, idx) => {
    ctx.fillText(line, pad, roastY + 42 + idx * 38);
  });

  // Footer
  ctx.fillStyle = '#71717A';
  ctx.font = `400 15px ${FONT_MONO}`;
  ctx.textAlign = 'left';
  ctx.fillText(card.sourceLabel.toUpperCase(), pad, CARD_HEIGHT - 58);

  ctx.textAlign = 'right';
  ctx.fillText(KISEKI_SHARE_HOST, CARD_WIDTH - pad, CARD_HEIGHT - 58);
}

export async function renderTasteClashCanvas(
  canvas: HTMLCanvasElement,
  clash: TasteClashResult
): Promise<void> {
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  await waitForFonts();

  drawEditorialBackground(
    ctx,
    clash.moodA.accentHex,
    clash.moodB.accentHex,
    '#A78BFA'
  );

  const pad = 74;
  const innerW = CARD_WIDTH - pad * 2;

  // Header
  ctx.fillStyle = clash.moodA.accentHex;
  ctx.beginPath();
  ctx.arc(pad + 6, 94, 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#F4F4F5';
  ctx.font = `600 26px ${FONT_SANS}`;
  ctx.fillText('KISEKI', pad + 26, 95);

  ctx.fillStyle = '#9CA3AF';
  ctx.font = `400 20px ${FONT_MONO}`;
  ctx.fillText('軌跡 · TASTE CLASH', pad + 132, 95);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#9CA3AF';
  ctx.font = `400 17px ${FONT_MONO}`;
  ctx.fillText(`${clash.sharedCount} SHARED TITLES`, CARD_WIDTH - pad, 95);

  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(pad, 134);
  ctx.lineTo(CARD_WIDTH - pad, 134);
  ctx.stroke();

  // Matchup Names
  ctx.textAlign = 'left';
  ctx.fillStyle = '#F4F4F5';
  ctx.font = `600 32px ${FONT_SANS}`;
  ctx.fillText(truncateText(ctx, `@${clash.userA}`, 360), pad, 198);
  ctx.fillStyle = clash.moodA.accentHex;
  ctx.font = `400 17px ${FONT_MONO}`;
  ctx.fillText(clash.moodA.label.toUpperCase(), pad, 232);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#71717A';
  ctx.font = `italic 400 34px ${FONT_SERIF}`;
  ctx.fillText('vs', CARD_WIDTH / 2, 206);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#F4F4F5';
  ctx.font = `600 32px ${FONT_SANS}`;
  ctx.fillText(truncateText(ctx, `@${clash.userB}`, 360), CARD_WIDTH - pad, 198);
  ctx.fillStyle = clash.moodB.accentHex;
  ctx.font = `400 17px ${FONT_MONO}`;
  ctx.fillText(clash.moodB.label.toUpperCase(), CARD_WIDTH - pad, 232);

  // Compatibility Hero Number
  const heroBoxY = 278;
  const heroBoxH = 228;
  ctx.fillStyle = 'rgba(16,16,20,0.84)';
  drawRoundedRect(ctx, pad, heroBoxY, innerW, heroBoxH, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#9CA3AF';
  ctx.font = `400 16px ${FONT_MONO}`;
  ctx.fillText('COMPATIBILITY INDEX', CARD_WIDTH / 2, heroBoxY + 42);

  ctx.fillStyle = '#F4F4F5';
  ctx.font = `italic 400 132px ${FONT_SERIF}`;
  ctx.fillText(`${clash.compatibility}%`, CARD_WIDTH / 2, heroBoxY + 126);

  const barW = innerW - 120;
  const barX = pad + 60;
  const barY = heroBoxY + 188;
  drawRoundedRect(ctx, barX, barY, barW, 12, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  ctx.fill();
  const fillW = Math.max(12, Math.round((barW * clash.compatibility) / 100));
  const barGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
  barGrad.addColorStop(0, clash.moodA.accentHex);
  barGrad.addColorStop(1, clash.moodB.accentHex);
  drawRoundedRect(ctx, barX, barY, fillW, 12, 6);
  ctx.fillStyle = barGrad;
  ctx.fill();

  // Shared Favorites
  let cursorY = 556;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9CA3AF';
  ctx.font = `500 17px ${FONT_MONO}`;
  ctx.fillText('SHARED FAVORITES', pad, cursorY);
  cursorY += 30;

  const favs = clash.sharedFavorites.slice(0, 3);
  if (favs.length === 0) {
    ctx.fillStyle = '#71717A';
    ctx.font = `italic 400 26px ${FONT_SERIF}`;
    ctx.fillText('No mutual high-rated favorites yet.', pad, cursorY + 34);
    cursorY += 86;
  } else {
    favs.forEach((fav) => {
      ctx.fillStyle = 'rgba(16,16,20,0.74)';
      drawRoundedRect(ctx, pad, cursorY, innerW, 64, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#F4F4F5';
      ctx.font = `600 22px ${FONT_SANS}`;
      ctx.fillText(truncateText(ctx, fav.title, innerW - 220), pad + 24, cursorY + 32);

      const sA = fav.scoreA > 0 ? fav.scoreA.toFixed(1) : '—';
      const sB = fav.scoreB > 0 ? fav.scoreB.toFixed(1) : '—';
      ctx.textAlign = 'right';
      ctx.fillStyle = clash.moodA.accentHex;
      ctx.font = `500 19px ${FONT_MONO}`;
      ctx.fillText(`${sA}  ·  ${sB}`, CARD_WIDTH - pad - 24, cursorY + 32);
      cursorY += 76;
    });
  }

  // Biggest Disagreements
  cursorY += 24;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9CA3AF';
  ctx.font = `500 17px ${FONT_MONO}`;
  ctx.fillText('BIGGEST RATING DISAGREEMENTS', pad, cursorY);
  cursorY += 30;

  const clashes = clash.biggestDisagreements.slice(0, 3);
  if (clashes.length === 0) {
    ctx.fillStyle = '#71717A';
    ctx.font = `italic 400 26px ${FONT_SERIF}`;
    ctx.fillText('No major score wars detected.', pad, cursorY + 34);
    cursorY += 86;
  } else {
    clashes.forEach((item) => {
      ctx.fillStyle = 'rgba(16,16,20,0.74)';
      drawRoundedRect(ctx, pad, cursorY, innerW, 68, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#F4F4F5';
      ctx.font = `600 22px ${FONT_SANS}`;
      ctx.fillText(truncateText(ctx, item.title, innerW - 260), pad + 24, cursorY + 34);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#E4E4E7';
      ctx.font = `500 19px ${FONT_MONO}`;
      ctx.fillText(
        `${item.scoreA.toFixed(1)} vs ${item.scoreB.toFixed(1)}`,
        CARD_WIDTH - pad - 24,
        cursorY + 34
      );
      cursorY += 80;
    });
  }

  // Verdict
  const verdictY = 1152;
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(pad, verdictY);
  ctx.lineTo(CARD_WIDTH - pad, verdictY);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#9CA3AF';
  ctx.font = `400 15px ${FONT_MONO}`;
  ctx.fillText('VERDICT', pad, verdictY + 30);

  ctx.fillStyle = '#F4F4F5';
  ctx.font = `italic 400 34px ${FONT_SERIF}`;
  const lines = wrapTextLines(ctx, `“${clash.verdict}”`, innerW, 2);
  lines.forEach((line, idx) => {
    ctx.fillText(line, pad, verdictY + 72 + idx * 40);
  });

  // Footer
  ctx.fillStyle = '#71717A';
  ctx.font = `400 15px ${FONT_MONO}`;
  ctx.textAlign = 'left';
  ctx.fillText('ANILIST PUBLIC COMPARISON', pad, CARD_HEIGHT - 56);
  ctx.textAlign = 'right';
  ctx.fillText(KISEKI_SHARE_HOST, CARD_WIDTH - pad, CARD_HEIGHT - 56);
}

export async function downloadCanvasAsPng(
  canvas: HTMLCanvasElement,
  filename: string
): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => {
        if (!blob) {
          resolve(false);
          return;
        }
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        resolve(true);
      }, 'image/png');
    } catch {
      try {
        const dataUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = dataUrl;
        link.download = filename;
        link.click();
        resolve(true);
      } catch {
        resolve(false);
      }
    }
  });
}

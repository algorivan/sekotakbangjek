import type { PodiumArtworkItem } from '@sekotakbangjek/shared';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 2
): number {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  lines.forEach((line, idx) => {
    ctx.fillText(line, x, y + idx * lineHeight);
  });
  return y + lines.length * lineHeight;
}

function triggerPngDownload(canvas: HTMLCanvasElement, filename: string): void {
  const url = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'karya'
  );
}

/**
 * Generates a crisp 720x900 Y2K Warnet Poster PNG for a single CORETAN artwork
 * ready to share to WhatsApp groups or IG Stories.
 */
export async function downloadArtworkCardPng(
  item: PodiumArtworkItem,
  roomCode: string
): Promise<void> {
  const W = 720;
  const H = 900;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Background paper
  ctx.fillStyle = '#f6eedb';
  ctx.fillRect(0, 0, W, H);

  // Outer retro border
  ctx.strokeStyle = '#102026';
  ctx.lineWidth = 10;
  ctx.strokeRect(20, 20, W - 40, H - 40);

  // Header bar
  ctx.fillStyle = '#0d5c9e';
  ctx.fillRect(25, 25, W - 50, 74);
  ctx.fillStyle = '#102026';
  ctx.fillRect(25, 96, W - 50, 5);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 26px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SEKOTAK BANG JEK // CORETAN', 48, 72);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#f2b705';
  ctx.font = '800 22px monospace';
  ctx.fillText(`ROOM ${roomCode}`, W - 48, 71);

  // Category & Round badge
  ctx.textAlign = 'left';
  const badgeLabel = item.isSapuBersih
    ? `RONDE ${item.round} • SAPU BERSIH!`
    : item.isWinner
      ? `RONDE ${item.round} • JUARA DUEL`
      : `RONDE ${item.round} • ${item.category.toUpperCase()}`;

  ctx.fillStyle = item.isSapuBersih ? '#e04826' : item.isWinner ? '#f2b705' : '#102026';
  ctx.fillRect(48, 122, 340, 38);
  ctx.strokeStyle = '#102026';
  ctx.lineWidth = 3;
  ctx.strokeRect(48, 122, 340, 38);

  ctx.fillStyle = item.isWinner && !item.isSapuBersih ? '#102026' : '#ffffff';
  ctx.font = '800 18px monospace';
  ctx.fillText(badgeLabel.slice(0, 28), 62, 147);

  // Prompt text
  ctx.fillStyle = '#102026';
  ctx.font = '800 24px system-ui, -apple-system, sans-serif';
  drawWrappedText(ctx, `Tema: ${item.promptText}`, 48, 196, W - 96, 30, 2);

  // Artwork shadow & frame
  const artX = 48;
  const artY = 250;
  const artW = W - 96;
  const artH = Math.round((artW * 3) / 4); // 624x468

  ctx.fillStyle = '#102026';
  ctx.fillRect(artX + 8, artY + 8, artW, artH);
  ctx.fillStyle = '#fffdf5';
  ctx.fillRect(artX, artY, artW, artH);

  try {
    const img = await loadImage(item.imageDataUrl);
    ctx.drawImage(img, artX, artY, artW, artH);
  } catch {
    // Keep clean paper fallback if image fails to decode
  }

  ctx.strokeStyle = '#102026';
  ctx.lineWidth = 6;
  ctx.strokeRect(artX, artY, artW, artH);

  // Artwork title
  ctx.textAlign = 'center';
  ctx.fillStyle = '#102026';
  ctx.font = '900 32px system-ui, -apple-system, sans-serif';
  drawWrappedText(ctx, `"${item.title}"`, W / 2, artY + artH + 54, W - 96, 38, 2);

  // Author & score footer box
  const footY = H - 102;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(48, footY, W - 96, 58);
  ctx.strokeStyle = '#102026';
  ctx.lineWidth = 4;
  ctx.strokeRect(48, footY, W - 96, 58);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#102026';
  ctx.font = '800 22px system-ui, -apple-system, sans-serif';
  ctx.fillText(`Karya: ${item.authorName}`, 68, footY + 37);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#e04826';
  ctx.font = '900 22px monospace';
  ctx.fillText(`+${item.pointsEarned} PTS • ${item.votes} VOTE`, W - 68, footY + 37);

  triggerPngDownload(canvas, `coretan-${slugify(item.title)}-${roomCode.toLowerCase()}.png`);
}

/**
 * Generates a 1080x1350 portrait collage poster of up to Top 4 CORETAN artworks.
 */
export async function downloadGalleryCollagePng(
  items: PodiumArtworkItem[],
  roomCode: string
): Promise<void> {
  const top = items.slice(0, 4);
  if (top.length === 0) return;

  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#13242b';
  ctx.fillRect(0, 0, W, H);

  // Top retro banner
  ctx.fillStyle = '#f2b705';
  ctx.fillRect(36, 36, W - 72, 118);
  ctx.strokeStyle = '#091114';
  ctx.lineWidth = 8;
  ctx.strokeRect(36, 36, W - 72, 118);

  ctx.fillStyle = '#102026';
  ctx.textAlign = 'center';
  ctx.font = '900 42px system-ui, -apple-system, sans-serif';
  ctx.fillText('GALERI JUARA CORETAN', W / 2, 96);
  ctx.font = '800 22px monospace';
  ctx.fillText(`SEKOTAK BANG JEK • ROOM ${roomCode} • TOP ${top.length} MAHAKARYA`, W / 2, 134);

  const cols = top.length === 1 ? 1 : 2;
  const gap = 28;
  const padX = 42;
  const startY = 186;
  const cardW = cols === 1 ? W - padX * 2 : Math.floor((W - padX * 2 - gap) / 2);
  const cardH = top.length <= 2 ? 980 : 510;

  for (let i = 0; i < top.length; i++) {
    const item = top[i];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = padX + col * (cardW + gap);
    const y = startY + row * (cardH + gap);

    // Card shell
    ctx.fillStyle = '#f6eedb';
    ctx.fillRect(x, y, cardW, cardH);
    ctx.strokeStyle = '#091114';
    ctx.lineWidth = 6;
    ctx.strokeRect(x, y, cardW, cardH);

    // Rank pill
    ctx.fillStyle = i === 0 ? '#e04826' : '#0d5c9e';
    ctx.fillRect(x + 16, y + 16, 150, 34);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.font = '900 18px monospace';
    ctx.fillText(item.isSapuBersih ? `#${i + 1} SAPU BERSIH` : `#${i + 1} FAVORIT`, x + 26, y + 39);

    // Artwork image
    const imgPad = 18;
    const imgW = cardW - imgPad * 2;
    const imgH = Math.min(cardH - 180, Math.round((imgW * 3) / 4));
    const imgX = x + imgPad;
    const imgY = y + 64;

    ctx.fillStyle = '#fffdf5';
    ctx.fillRect(imgX, imgY, imgW, imgH);
    try {
      const img = await loadImage(item.imageDataUrl);
      ctx.drawImage(img, imgX, imgY, imgW, imgH);
    } catch {
      // ignore decode failure
    }
    ctx.strokeStyle = '#102026';
    ctx.lineWidth = 4;
    ctx.strokeRect(imgX, imgY, imgW, imgH);

    // Title & author
    ctx.textAlign = 'left';
    ctx.fillStyle = '#102026';
    ctx.font = '900 22px system-ui, -apple-system, sans-serif';
    drawWrappedText(ctx, `"${item.title}"`, x + 18, imgY + imgH + 34, cardW - 36, 26, 2);

    ctx.fillStyle = '#e04826';
    ctx.font = '800 18px monospace';
    ctx.fillText(
      `oleh ${item.authorName} • +${item.pointsEarned} pts`,
      x + 18,
      y + cardH - 22
    );
  }

  // Footer watermark
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f2b705';
  ctx.font = '800 20px monospace';
  ctx.fillText('MAIN BARENG DI SEKOTAK BANG JEK // PARTY GAME +62', W / 2, H - 34);

  triggerPngDownload(canvas, `galeri-juara-coretan-${roomCode.toLowerCase()}.png`);
}

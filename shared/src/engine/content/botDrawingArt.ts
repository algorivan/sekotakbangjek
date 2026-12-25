/**
 * Isomorphic procedural SVG doodle generator for Smart Bots (and timeout fallbacks).
 * Produces compact (< 2.5 KB) base64 SVG data URLs so bots visually compete in CORETAN
 * on both Node.js servers and Browser P2P hosts without needing headless canvas.
 */

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function toBase64Utf8(str: string): string {
  // Works cleanly in both browser and Node.js
  const g = globalThis as unknown as {
    Buffer?: { from: (s: string, enc: string) => { toString: (enc: string) => string } };
    btoa?: (s: string) => string;
  };
  if (g.Buffer) {
    return g.Buffer.from(str, 'utf-8').toString('base64');
  }
  if (typeof g.btoa === 'function') {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return g.btoa(bin);
  }
  return '';
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const PAPER_BGS = ['#fffdf5', '#fff5cc', '#e8f6ff', '#ffeef2', '#edfbe8'];
const BODY_COLORS = ['#f2b705', '#e04826', '#0d5c9e', '#5a9e1a', '#0f8c7e', '#d6336c', '#f77f00', '#7b2cbf'];
const ACCENT_COLORS = ['#ffbe0b', '#fb5607', '#ff006e', '#3a86ff', '#2ec4b6', '#8ac926'];

function buildAccessory(personaId: string | undefined, accent: string): string {
  switch (personaId) {
    case 'anak-warnet-07':
      // Chunky warnet headset
      return `
        <path d="M118 112 C118 54, 242 54, 242 112" fill="none" stroke="#102026" stroke-width="10" stroke-linecap="round"/>
        <rect x="104" y="102" width="22" height="44" rx="8" fill="${accent}" stroke="#102026" stroke-width="4"/>
        <rect x="234" y="102" width="22" height="44" rx="8" fill="${accent}" stroke="#102026" stroke-width="4"/>
        <path d="M238 142 Q222 174 196 170" fill="none" stroke="#102026" stroke-width="4" stroke-linecap="round"/>
      `;
    case 'siska-jaksel':
      // Iced coffee cup + sunglasses
      return `
        <rect x="134" y="108" width="38" height="22" rx="6" fill="#102026"/>
        <rect x="188" y="108" width="38" height="22" rx="6" fill="#102026"/>
        <line x1="172" y1="118" x2="188" y2="118" stroke="#102026" stroke-width="5"/>
        <g transform="translate(262,135)">
          <polygon points="8,14 48,14 42,74 14,74" fill="#d4a373" stroke="#102026" stroke-width="4"/>
          <rect x="4" y="8" width="48" height="10" rx="4" fill="#fffdf5" stroke="#102026" stroke-width="3"/>
          <line x1="34" y1="-12" x2="28" y2="12" stroke="#5a9e1a" stroke-width="5" stroke-linecap="round"/>
        </g>
      `;
    case 'om-kaskus':
      // Retro cap + big thumbs up / cendol badge
      return `
        <path d="M126 88 Q180 42 234 88 Z" fill="${accent}" stroke="#102026" stroke-width="4"/>
        <path d="M214 86 L272 94 L224 100 Z" fill="#102026"/>
        <circle cx="76" cy="186" r="24" fill="#8ac926" stroke="#102026" stroke-width="4"/>
        <text x="76" y="192" text-anchor="middle" font-size="14" font-weight="900" fill="#102026" font-family="sans-serif">GAN</text>
      `;
    case 'admin-lambe':
      // Crown + megaphone
      return `
        <polygon points="142,78 156,42 180,66 204,42 218,78" fill="#f2b705" stroke="#102026" stroke-width="4" stroke-linejoin="round"/>
        <g transform="translate(250,145) rotate(-14)">
          <polygon points="0,18 46,0 46,44 0,26" fill="#e04826" stroke="#102026" stroke-width="4"/>
          <rect x="6" y="26" width="10" height="22" fill="#102026"/>
        </g>
      `;
    case 'genz-ngab':
      // Beanie + lightning bolts
      return `
        <path d="M128 90 C130 44, 230 44, 232 90 Z" fill="#2b2d42" stroke="#102026" stroke-width="4"/>
        <rect x="122" y="84" width="116" height="16" rx="7" fill="${accent}" stroke="#102026" stroke-width="4"/>
        <polygon points="58,72 78,72 66,98 84,98 52,136 62,106 46,106" fill="#f2b705" stroke="#102026" stroke-width="3"/>
        <polygon points="296,68 316,68 304,94 322,94 290,132 300,102 284,102" fill="#f2b705" stroke="#102026" stroke-width="3"/>
      `;
    default:
      // Buzzer / helmet + sparkle
      return `
        <path d="M120 96 C122 44, 238 44, 240 96 Z" fill="#e04826" stroke="#102026" stroke-width="4"/>
        <rect x="132" y="86" width="96" height="14" rx="4" fill="#fffdf5" stroke="#102026" stroke-width="3"/>
        <circle cx="72" cy="84" r="14" fill="${accent}" stroke="#102026" stroke-width="3"/>
        <circle cx="292" cy="88" r="10" fill="${accent}" stroke="#102026" stroke-width="3"/>
      `;
  }
}

export function generateBotDrawingDataUrl(
  personaId: string | undefined,
  seedKey: string,
  captionHint?: string
): string {
  const h = hashString(`${personaId ?? 'bot'}:${seedKey}`);
  const bg = PAPER_BGS[h % PAPER_BGS.length];
  const bodyColor = BODY_COLORS[(h >> 3) % BODY_COLORS.length];
  const accent = ACCENT_COLORS[(h >> 6) % ACCENT_COLORS.length];
  const bodyKind = (h >> 9) % 4;
  const mouthKind = (h >> 11) % 4;
  const eyeOffset = ((h >> 13) % 5) - 2;

  let bodySvg = '';
  if (bodyKind === 0) {
    // Round comic blob character
    bodySvg = `
      <ellipse cx="180" cy="158" rx="64" ry="72" fill="${bodyColor}" stroke="#102026" stroke-width="5"/>
      <path d="M122 178 Q92 162 84 134" fill="none" stroke="#102026" stroke-width="6" stroke-linecap="round"/>
      <path d="M238 178 Q268 158 274 128" fill="none" stroke="#102026" stroke-width="6" stroke-linecap="round"/>
      <line x1="154" y1="226" x2="146" y2="254" stroke="#102026" stroke-width="6" stroke-linecap="round"/>
      <line x1="206" y1="226" x2="214" y2="254" stroke="#102026" stroke-width="6" stroke-linecap="round"/>
    `;
  } else if (bodyKind === 1) {
    // Boxy retro robot / TV character
    bodySvg = `
      <rect x="118" y="88" width="124" height="134" rx="20" fill="${bodyColor}" stroke="#102026" stroke-width="5"/>
      <rect x="134" y="102" width="92" height="72" rx="10" fill="#fffdf5" stroke="#102026" stroke-width="4"/>
      <path d="M118 164 L82 146" stroke="#102026" stroke-width="6" stroke-linecap="round"/>
      <path d="M242 164 L278 144" stroke="#102026" stroke-width="6" stroke-linecap="round"/>
      <rect x="144" y="222" width="22" height="28" rx="6" fill="#102026"/>
      <rect x="194" y="222" width="22" height="28" rx="6" fill="#102026"/>
    `;
  } else if (bodyKind === 2) {
    // Spooky cute ghost / khodam silhouette
    bodySvg = `
      <path d="M118 228 L118 134 C118 76, 242 76, 242 134 L242 228 Q224 210 208 228 Q192 210 180 228 Q168 210 152 228 Q136 210 118 228 Z"
        fill="${bodyColor}" stroke="#102026" stroke-width="5" stroke-linejoin="round"/>
      <path d="M118 164 Q82 150 78 124" fill="none" stroke="#102026" stroke-width="6" stroke-linecap="round"/>
      <path d="M242 164 Q278 150 282 124" fill="none" stroke="#102026" stroke-width="6" stroke-linecap="round"/>
    `;
  } else {
    // Tall stick-hero with cape
    bodySvg = `
      <polygon points="150,152 100,242 260,242 210,152" fill="${accent}" stroke="#102026" stroke-width="4"/>
      <circle cx="180" cy="122" r="46" fill="${bodyColor}" stroke="#102026" stroke-width="5"/>
      <rect x="150" y="166" width="60" height="62" rx="14" fill="#fffdf5" stroke="#102026" stroke-width="5"/>
      <line x1="150" y1="184" x2="104" y2="152" stroke="#102026" stroke-width="6" stroke-linecap="round"/>
      <line x1="210" y1="184" x2="256" y2="152" stroke="#102026" stroke-width="6" stroke-linecap="round"/>
      <line x1="166" y1="228" x2="160" y2="256" stroke="#102026" stroke-width="6" stroke-linecap="round"/>
      <line x1="194" y1="228" x2="200" y2="256" stroke="#102026" stroke-width="6" stroke-linecap="round"/>
    `;
  }

  let mouthSvg = '';
  if (mouthKind === 0) {
    mouthSvg = `<path d="M156 154 Q180 176 204 154" fill="none" stroke="#102026" stroke-width="5" stroke-linecap="round"/>`;
  } else if (mouthKind === 1) {
    mouthSvg = `<ellipse cx="180" cy="160" rx="16" ry="12" fill="#102026"/><ellipse cx="180" cy="165" rx="9" ry="5" fill="#e04826"/>`;
  } else if (mouthKind === 2) {
    mouthSvg = `<path d="M156 160 L168 152 L180 160 L192 152 L204 160" fill="none" stroke="#102026" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
  } else {
    mouthSvg = `<rect x="156" y="150" width="48" height="18" rx="6" fill="#fffdf5" stroke="#102026" stroke-width="4"/><line x1="158" y1="159" x2="202" y2="159" stroke="#102026" stroke-width="3"/>`;
  }

  const badgeText = captionHint ? escapeXml(captionHint.slice(0, 14).toUpperCase()) : 'KARYA BOT';
  const accessorySvg = buildAccessory(personaId, accent);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 270" width="360" height="270">
    <rect width="360" height="270" fill="${bg}"/>
    <g opacity="0.22" stroke="${accent}" stroke-width="4" stroke-linecap="round">
      <line x1="24" y1="30" x2="64" y2="54"/>
      <line x1="336" y1="28" x2="296" y2="54"/>
      <line x1="20" y1="226" x2="60" y2="204"/>
      <line x1="340" y1="226" x2="300" y2="204"/>
    </g>
    <ellipse cx="180" cy="252" rx="76" ry="10" fill="#102026" opacity="0.14"/>
    ${bodySvg}
    <circle cx="158" cy="126" r="13" fill="#fffdf5" stroke="#102026" stroke-width="4"/>
    <circle cx="202" cy="126" r="13" fill="#fffdf5" stroke="#102026" stroke-width="4"/>
    <circle cx="${158 + eyeOffset}" cy="126" r="6" fill="#102026"/>
    <circle cx="${202 + eyeOffset}" cy="126" r="6" fill="#102026"/>
    ${mouthSvg}
    ${accessorySvg}
    <g transform="translate(14,14)">
      <rect width="128" height="24" rx="5" fill="#fffdf5" stroke="#102026" stroke-width="2.5"/>
      <text x="64" y="16" text-anchor="middle" font-size="10" font-weight="800" fill="#102026" font-family="monospace">${badgeText}</text>
    </g>
  </svg>`;

  return `data:image/svg+xml;base64,${toBase64Utf8(svg)}`;
}

export function generateTimeoutFallbackDrawingDataUrl(playerName: string): string {
  const safeName = escapeXml(playerName.slice(0, 16));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 270" width="360" height="270">
    <rect width="360" height="270" fill="#fffdf5"/>
    <rect x="16" y="16" width="328" height="238" rx="12" fill="#f7f1dd" stroke="#102026" stroke-width="4" stroke-dasharray="10 6"/>
    <circle cx="180" cy="116" r="44" fill="#f2b705" stroke="#102026" stroke-width="5"/>
    <line x1="160" y1="108" x2="174" y2="108" stroke="#102026" stroke-width="5" stroke-linecap="round"/>
    <line x1="186" y1="108" x2="200" y2="108" stroke="#102026" stroke-width="5" stroke-linecap="round"/>
    <circle cx="180" cy="134" r="9" fill="#102026"/>
    <text x="234" y="84" font-size="22" font-weight="900" fill="#0d5c9e" font-family="sans-serif">Zzz...</text>
    <text x="180" y="196" text-anchor="middle" font-size="16" font-weight="900" fill="#102026" font-family="sans-serif">${safeName}</text>
    <text x="180" y="220" text-anchor="middle" font-size="13" font-weight="700" fill="#e04826" font-family="monospace">KEHABISAN BILLING SEBELUM GAMBAR!</text>
  </svg>`;
  return `data:image/svg+xml;base64,${toBase64Utf8(svg)}`;
}

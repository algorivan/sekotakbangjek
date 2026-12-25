import { createChecker } from 'indonesian-badwords/presets';
import { grawlix } from 'indonesian-badwords/censor';
import type { ContentRating } from '@sekotakbangjek/shared';

// Mode Aman: strict chat moderation catching exact, normalized, leetspeak (g0bl0k), and spaced evasion
// while preserving common harmless Indonesian phrases like "Pantai", "Baju Bodo", "tai chi".
const safeModeChecker = createChecker('chat');
const retroGrawlix = grawlix({ symbols: '#@%!', keepFirst: 1 });

export function containsProfanity(text: string, rating: ContentRating = 'aman'): boolean {
  if (!text.trim()) return false;
  // Mode Pedas (default dewasa): bebaskan bahasa tongkrongan apa adanya
  if (rating === 'pedas') return false;
  return safeModeChecker.flag(text);
}

export function sanitizePlayerText(text: string, rating: ContentRating): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';

  // Mode Pedas (tongkrongan dewasa): tidak menyensor badwords bahasa Indonesia
  if (rating === 'pedas') {
    return cleaned;
  }

  // Mode Aman / Sensor: aktifkan filter indonesian-badwords
  return safeModeChecker.censor(cleaned, retroGrawlix);
}

export function sanitizeDisplayName(name: string, rating: ContentRating = 'pedas'): string {
  const cleaned = name.replace(/\s+/g, ' ').trim().slice(0, 18);
  if (!cleaned) return 'Warga +62';
  if (rating === 'pedas') return cleaned;
  return safeModeChecker.censor(cleaned, retroGrawlix);
}

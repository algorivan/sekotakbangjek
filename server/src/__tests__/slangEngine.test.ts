import { describe, expect, it } from 'vitest';
import {
  getLexiconStats,
  isEquivalentIndonesianAnswer,
  normalizeIndonesianText,
} from '../content/slangEngine.js';
import { containsProfanity, sanitizePlayerText } from '../content/profanityFilter.js';

describe('Indonesian Slang Engine & Profanity Policy', () => {
  it('loads compiled MIT slang lexicon with > 2,000 mappings', () => {
    const stats = getLexiconStats();
    expect(stats.totalMappings).toBeGreaterThan(2000);
    expect(stats.sources.some((s) => s.name.includes('combined_slang_words.txt'))).toBe(true);
  });

  it('normalizes classic & modern Indonesian slang into canonical equivalents', () => {
    expect(normalizeIndonesianText('gk tau bokap gw')).toContain('tidak');
    expect(normalizeIndonesianText('bokap')).toBe('bapak');
    expect(normalizeIndonesianText('ngab')).toBe('bang');
    expect(normalizeIndonesianText('bucin bgt')).toContain('budak cinta');
  });

  it('matches slang variants and minor typos for NGIBUL truth detection', () => {
    expect(isEquivalentIndonesianAnswer('gk tau', 'tidak tahu')).toBe(true);
    expect(isEquivalentIndonesianAnswer('bokap gw', 'bapak saya')).toBe(true);
    expect(isEquivalentIndonesianAnswer('dalgona cofee', 'Dalgona Coffee')).toBe(true);
    expect(isEquivalentIndonesianAnswer('kucing garong', 'Dalgona Coffee')).toBe(false);
  });

  it('allows Indonesian badwords uncensored in Mode Pedas (dewasa)', () => {
    const spicy = 'Dasar goblok, billing habis malah nyalahin operator!';
    expect(containsProfanity(spicy, 'pedas')).toBe(false);
    expect(sanitizePlayerText(spicy, 'pedas')).toBe(spicy);
  });

  it('censors badwords and leetspeak in Mode Aman while preserving harmless phrases', () => {
    const leet = 'Dasar g0bl0k banget!';
    expect(containsProfanity(leet, 'aman')).toBe(true);
    const censored = sanitizePlayerText(leet, 'aman');
    expect(censored).not.toContain('g0bl0k');
    expect(censored).toMatch(/[#@%!]/);

    // Common false-positive guards from drizki/indonesian-badwords
    expect(containsProfanity('Kita liburan ke Pantai pakai Baju Bodo', 'aman')).toBe(false);
    expect(sanitizePlayerText('Liburan ke Pantai', 'aman')).toBe('Liburan ke Pantai');
  });
});

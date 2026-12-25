import { SLANG_INDEX_DATA } from './lexicon/slangIndex.js';

export interface CompiledSlangLexicon {
  meta: {
    generatedAt: string;
    totalMappings: number;
    sources: Array<{ name: string; url: string; license: string; entriesLoaded: number }>;
  };
  slangToFormal: Record<string, string>;
  eraVocab: {
    '2000s': string[];
    '2010s': string[];
    '2020s': string[];
    jaksel: string[];
  };
  modernGlossary: Array<{ slang: string; meaning: string }>;
}

const LEXICON: CompiledSlangLexicon = SLANG_INDEX_DATA as unknown as CompiledSlangLexicon;

export function loadSlangLexicon(): CompiledSlangLexicon {
  return LEXICON;
}

/**
 * Collapse stretched letters common in Indonesian chat ("bangeeet" -> "banget", "gilaak" -> "gilak")
 */
function collapseRepeatedChars(word: string): string {
  return word.replace(/(.)\1{2,}/g, '$1');
}

/**
 * Normalize Indonesian colloquial/slang phrases into canonical comparable form
 * using combined_slang_words.txt + indo-collex + 2020-2026 supplement.
 */
export function normalizeIndonesianText(input: string): string {
  const { slangToFormal } = LEXICON;

  const cleaned = input
    .toLowerCase()
    .normalize('NFKC')
    .replace(/['"`.,!?;:()[\]{}<>/\\|@#$%^&*+=~_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';

  const rawTokens = cleaned.split(' ');
  const resolved: string[] = [];

  let i = 0;
  while (i < rawTokens.length) {
    const tri =
      i + 2 < rawTokens.length ? `${rawTokens[i]} ${rawTokens[i + 1]} ${rawTokens[i + 2]}` : '';
    const bi = i + 1 < rawTokens.length ? `${rawTokens[i]} ${rawTokens[i + 1]}` : '';

    if (tri && slangToFormal[tri]) {
      resolved.push(slangToFormal[tri]);
      i += 3;
      continue;
    }
    if (bi && slangToFormal[bi]) {
      resolved.push(slangToFormal[bi]);
      i += 2;
      continue;
    }

    const token = rawTokens[i];
    const collapsed = collapseRepeatedChars(token);
    const mapped =
      slangToFormal[token] ??
      slangToFormal[collapsed] ??
      slangToFormal[token.replace(/(.)\1+$/g, '$1')] ??
      collapsed;

    resolved.push(mapped);
    i += 1;
  }

  return resolved
    .join(' ')
    .split(' ')
    .map((t) => slangToFormal[t] ?? t)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);

  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }

  return prev[b.length];
}

/**
 * Checks if two Indonesian answers are effectively identical after slang normalization
 * and minor typo tolerance (used in NGIBUL truth rejection and duplicate-lie detection).
 */
export function isEquivalentIndonesianAnswer(a: string, b: string): boolean {
  const normA = normalizeIndonesianText(a);
  const normB = normalizeIndonesianText(b);
  if (!normA || !normB) return false;
  if (normA === normB) return true;

  const compactA = normA.replace(/\s+/g, '');
  const compactB = normB.replace(/\s+/g, '');
  if (compactA === compactB) return true;

  const digitsA = compactA.replace(/\D+/g, '');
  const digitsB = compactB.replace(/\D+/g, '');
  if ((digitsA || digitsB) && digitsA !== digitsB) {
    return false;
  }

  const maxLen = Math.max(compactA.length, compactB.length);
  if (maxLen >= 5) {
    const dist = levenshteinDistance(compactA, compactB);
    const threshold = maxLen >= 12 ? 2 : 1;
    if (dist <= threshold) return true;
  }

  return false;
}

export function getLexiconStats() {
  return LEXICON.meta;
}

export function getEraVocabulary(era: '2000s' | '2010s' | '2020s' | 'jaksel'): string[] {
  return LEXICON.eraVocab[era];
}

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const LEXICON_DIR = path.join(ROOT, 'shared', 'src', 'engine', 'content', 'lexicon');
const SUPPLEMENT_PATH = path.join(LEXICON_DIR, 'slang2020s.json');
const OUTPUT_JSON_PATH = path.join(LEXICON_DIR, 'slang-index.json');
const OUTPUT_TS_PATH = path.join(LEXICON_DIR, 'slangIndex.ts');

const SOURCES = {
  nlpBahasaResources:
    'https://raw.githubusercontent.com/louisowen6/NLP_bahasa_resources/master/combined_slang_words.txt',
  indoCollex:
    'https://raw.githubusercontent.com/haryoa/indo-collex/main/data/full.csv',
  humanizerId:
    'https://raw.githubusercontent.com/ardha27/humanizer-id/main/references/slang_lexicon.jsonl',
} as const;

interface SupplementData {
  slangToFormal: Record<string, string>;
  eraVocab: {
    '2000s': string[];
    '2010s': string[];
    '2020s': string[];
    jaksel: string[];
  };
}

interface HumanizerEntry {
  slang: string;
  meaning: string;
  formality_level?: string;
}

interface CompiledLexicon {
  meta: {
    generatedAt: string;
    totalMappings: number;
    sources: Array<{ name: string; url: string; license: string; entriesLoaded: number }>;
  };
  slangToFormal: Record<string, string>;
  eraVocab: SupplementData['eraVocab'];
  modernGlossary: Array<{ slang: string; meaning: string }>;
}

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'sekotakbangjek-lexicon-sync/1.0' },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  return res.text();
}

function cleanToken(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^["'`]+|["'`]+$/g, '')
    .replace(/\s+/g, ' ');
}

function parseCsvLine(line: string): string[] {
  const cols: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      cols.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur);
  return cols;
}

async function main() {
  const supplement = JSON.parse(fs.readFileSync(SUPPLEMENT_PATH, 'utf-8')) as SupplementData;
  const slangToFormal: Record<string, string> = {};
  const modernGlossary: Array<{ slang: string; meaning: string }> = [];
  const sourceStats: CompiledLexicon['meta']['sources'] = [];

  // 1. louisowen6/NLP_bahasa_resources combined_slang_words.txt (MIT)
  try {
    const raw = await fetchText(SOURCES.nlpBahasaResources);
    const parsed = JSON.parse(raw) as Record<string, string>;
    let count = 0;
    for (const [k, v] of Object.entries(parsed)) {
      const key = cleanToken(k);
      const val = cleanToken(v);
      if (key && val && key.length <= 32 && val.length <= 48 && /^[a-z0-9@._ -]+$/.test(key)) {
        slangToFormal[key] = val;
        count++;
      }
    }
    sourceStats.push({
      name: 'louisowen6/NLP_bahasa_resources (combined_slang_words.txt)',
      url: SOURCES.nlpBahasaResources,
      license: 'MIT',
      entriesLoaded: count,
    });
    console.log(`[sync-slang] Loaded ${count} entries from combined_slang_words.txt`);
  } catch (err) {
    console.warn('[sync-slang] Warning: failed to fetch combined_slang_words.txt:', err);
  }

  // 2. haryoa/indo-collex data/full.csv (MIT)
  try {
    const raw = await fetchText(SOURCES.indoCollex);
    const lines = raw.split(/\r?\n/).slice(1);
    let count = 0;
    for (const line of lines) {
      if (!line.trim()) continue;
      const cols = parseCsvLine(line);
      // columns: no,transformed,original-for,transformation
      if (cols.length >= 3) {
        const slang = cleanToken(cols[1]);
        const formal = cleanToken(cols[2]);
        if (slang && formal && slang !== formal && /^[a-z0-9 -]+$/.test(slang)) {
          if (!slangToFormal[slang]) {
            slangToFormal[slang] = formal;
          }
          count++;
        }
      }
    }
    sourceStats.push({
      name: 'haryoa/indo-collex (ACL-IJCNLP 2021)',
      url: SOURCES.indoCollex,
      license: 'MIT',
      entriesLoaded: count,
    });
    console.log(`[sync-slang] Loaded ${count} entries from indo-collex`);
  } catch (err) {
    console.warn('[sync-slang] Warning: failed to fetch indo-collex:', err);
  }

  // 3. ardha27/humanizer-id references/slang_lexicon.jsonl (MIT)
  try {
    const raw = await fetchText(SOURCES.humanizerId);
    const lines = raw.split(/\r?\n/);
    let count = 0;
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const entry = JSON.parse(line) as HumanizerEntry;
        const slang = cleanToken(entry.slang ?? '');
        const meaning = (entry.meaning ?? '').trim();
        if (slang && meaning) {
          modernGlossary.push({ slang, meaning: meaning.slice(0, 120) });
          count++;
        }
      } catch {
        // skip malformed line
      }
    }
    sourceStats.push({
      name: 'ardha27/humanizer-id (slang_lexicon.jsonl)',
      url: SOURCES.humanizerId,
      license: 'MIT',
      entriesLoaded: count,
    });
    console.log(`[sync-slang] Loaded ${count} glossary entries from humanizer-id`);
  } catch (err) {
    console.warn('[sync-slang] Warning: failed to fetch humanizer-id:', err);
  }

  // 4. Overlay curated 2020-2026 Indonesian slang & Jaksel supplement (highest precedence)
  let supplementCount = 0;
  for (const [k, v] of Object.entries(supplement.slangToFormal)) {
    slangToFormal[cleanToken(k)] = cleanToken(v);
    supplementCount++;
  }
  sourceStats.push({
    name: 'sekotakbangjek curated 2000-2026 slang supplement',
    url: 'local://server/src/content/lexicon/slang2020s.json',
    license: 'MIT',
    entriesLoaded: supplementCount,
  });

  const compiled: CompiledLexicon = {
    meta: {
      generatedAt: new Date().toISOString(),
      totalMappings: Object.keys(slangToFormal).length,
      sources: sourceStats,
    },
    slangToFormal,
    eraVocab: supplement.eraVocab,
    modernGlossary: modernGlossary.slice(0, 600),
  };

  fs.mkdirSync(LEXICON_DIR, { recursive: true });
  fs.writeFileSync(OUTPUT_JSON_PATH, JSON.stringify(compiled), 'utf-8');
  fs.writeFileSync(
    OUTPUT_TS_PATH,
    `// Auto-generated by scripts/sync-slang-lexicon.ts — do not edit manually\nexport const SLANG_INDEX_DATA = ${JSON.stringify(
      compiled
    )};\n`,
    'utf-8'
  );
  console.log(
    `[sync-slang] Wrote ${OUTPUT_TS_PATH} (${compiled.meta.totalMappings} slang mappings, ${compiled.modernGlossary.length} glossary entries)`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

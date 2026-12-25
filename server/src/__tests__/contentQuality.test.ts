import { describe, expect, it } from 'vitest';
import {
  BACOTAN_FINAL_PROMPTS,
  BACOTAN_PROMPTS,
  CORETAN_FINAL_PROMPTS,
  CORETAN_PROMPTS,
  LINIMASA_FINAL_QUESTIONS,
  LINIMASA_ITEMS,
  NGIBUL_FACTS,
  BOT_PERSONAS,
  generateBotBacotanAnswer,
  generateBotDrawingDataUrl,
  isEquivalentIndonesianAnswer,
  validateDrawingDataUrl,
} from '@sekotakbangjek/shared';

describe('Content Quality & Integrity', () => {
  it('ensures BACOTAN prompts have unique IDs, clear text, and on-topic botReplies', () => {
    const ids = new Set<string>();
    for (const p of BACOTAN_PROMPTS) {
      expect(ids.has(p.id)).toBe(false);
      ids.add(p.id);
      expect(p.text.trim().length).toBeGreaterThan(15);
      expect(p.text.trim().length).toBeLessThanOrEqual(130);
      expect(p.botReplies?.length ?? 0).toBeGreaterThanOrEqual(3);
    }

    const finalIds = new Set<string>();
    for (const fp of BACOTAN_FINAL_PROMPTS) {
      expect(finalIds.has(fp.id)).toBe(false);
      finalIds.add(fp.id);
      expect(fp.text.trim().length).toBeGreaterThan(15);
      expect(fp.hint.trim().length).toBeGreaterThan(5);
      expect(fp.botReplies?.length ?? 0).toBeGreaterThanOrEqual(3);
    }

    // Verify prompt-specific botReplies are preferred over generic replies
    const sample = BACOTAN_PROMPTS[0];
    const reply = generateBotBacotanAnswer(
      BOT_PERSONAS[0],
      'pedas',
      false,
      new Set<string>(),
      sample.botReplies
    );
    expect(sample.botReplies).toContain(reply);
  });

  it('ensures NGIBUL facts have blanks, unique IDs, and non-colliding decoys', () => {
    const ids = new Set<string>();
    for (const f of NGIBUL_FACTS) {
      expect(ids.has(f.id)).toBe(false);
      ids.add(f.id);
      expect(f.blankedPrompt).toContain('_______');
      expect(f.truth.trim().length).toBeGreaterThan(0);
      expect(f.systemDecoys.length).toBeGreaterThanOrEqual(3);
      for (const decoy of f.systemDecoys) {
        expect(
          isEquivalentIndonesianAnswer(decoy, f.truth),
          `Decoy "${decoy}" collided with truth "${f.truth}" in ${f.id}`
        ).toBe(false);
      }
      expect(f.contextNote.trim().length).toBeGreaterThan(10);
    }
  });

  it('ensures LINIMASA items and final quizzes are valid and well-covered across 2000-2026', () => {
    const ids = new Set<string>();
    const years = new Set<number>();
    for (const item of LINIMASA_ITEMS) {
      expect(ids.has(item.id)).toBe(false);
      ids.add(item.id);
      expect(item.year).toBeGreaterThanOrEqual(2000);
      expect(item.year).toBeLessThanOrEqual(2026);
      years.add(item.year);
      expect(item.title.trim().length).toBeGreaterThan(5);
      expect(item.clue.trim().length).toBeGreaterThan(10);
    }
    // Every single year 2000..2026 should have at least one item
    expect(years.size).toBe(27);

    const finalIds = new Set<string>();
    for (const q of LINIMASA_FINAL_QUESTIONS) {
      expect(finalIds.has(q.id)).toBe(false);
      finalIds.add(q.id);
      expect(q.choices).toHaveLength(4);
      expect(q.choices.some((c) => c.choiceId === q.correctChoiceId)).toBe(true);
      expect(q.contextNote.trim().length).toBeGreaterThan(10);
    }
    expect(LINIMASA_FINAL_QUESTIONS.length).toBeGreaterThanOrEqual(10);
  });

  it('ensures CORETAN prompts and procedural Smart Bot SVG drawings are valid', () => {
    const ids = new Set<string>();
    for (const p of CORETAN_PROMPTS) {
      expect(ids.has(p.id)).toBe(false);
      ids.add(p.id);
      expect(p.text.trim().length).toBeGreaterThan(10);
      expect(p.titlePlaceholder.trim().length).toBeGreaterThan(5);
      expect(p.botTitles.length).toBeGreaterThanOrEqual(3);
    }
    expect(CORETAN_PROMPTS.length).toBeGreaterThanOrEqual(40);

    const finalIds = new Set<string>();
    for (const fp of CORETAN_FINAL_PROMPTS) {
      expect(finalIds.has(fp.id)).toBe(false);
      finalIds.add(fp.id);
      expect(fp.text.trim().length).toBeGreaterThan(10);
      expect(fp.botTitles.length).toBeGreaterThanOrEqual(3);
    }

    for (const persona of BOT_PERSONAS) {
      const dataUrl = generateBotDrawingDataUrl(persona.id, 'sample-seed', 'Judul Tes');
      expect(validateDrawingDataUrl(dataUrl)).toBe(true);
    }
  });
});

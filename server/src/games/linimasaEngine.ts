import type {
  ContentRating,
  EraFilter,
  LinimasaFinalResult,
  LinimasaOrderResult,
  LinimasaView,
  LinimasaYearResult,
  ScoreboardEntry,
} from '@sekotakbangjek/shared';
import {
  LINIMASA_FINAL_QUESTIONS,
  LINIMASA_ITEMS,
  type LinimasaFinalItem,
  type LinimasaYearItem,
} from '../content/linimasaItems.js';
import { MC_COMMENTS } from '../content/bacotanPrompts.js';
import type { InternalParticipant, InternalRoom } from '../room/types.js';
import {
  generateBotOrderGuess,
  generateBotWager,
  generateBotYearGuess,
  getBotPersona,
  pickRandom,
} from '../room/botEngine.js';

export interface LinimasaYearQuestionState {
  item: LinimasaYearItem;
  startedAt: number;
  guesses: Map<string, { year: number; submittedAt: number }>;
  results: LinimasaYearResult[];
  scored: boolean;
}

export interface LinimasaOrderQuestionState {
  id: string;
  prompt: string;
  items: Array<{ itemId: string; title: string; clue: string; year: number }>;
  correctOrder: string[];
  submissions: Map<string, string[]>; // playerId -> itemId[]
  results: LinimasaOrderResult[];
  scored: boolean;
}

export interface LinimasaFinalState {
  question: LinimasaFinalItem;
  wagers: Map<string, number>;
  answers: Map<string, string>;
  results: LinimasaFinalResult[];
  scored: boolean;
}

export interface LinimasaState {
  subPhase: LinimasaView['subPhase'];
  round: 1 | 2 | 3;
  yearQuestions: LinimasaYearQuestionState[];
  orderQuestions: LinimasaOrderQuestionState[];
  finalState: LinimasaFinalState | null;
  currentQuestionIndex: number;
  mcComment: string;
  roundStartScores: Map<string, number>;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getActivePlayers(room: InternalRoom): InternalParticipant[] {
  return Array.from(room.participants.values()).filter((p) => p.role === 'player');
}

function getEligibleTimelineItems(
  eraFilter: EraFilter,
  rating: ContentRating,
  usedIds: Set<string>
): LinimasaYearItem[] {
  const filtered = LINIMASA_ITEMS.filter((item) => {
    if (rating === 'aman' && item.rating === 'pedas') return false;
    if (eraFilter !== 'all' && item.era !== eraFilter) return false;
    return true;
  });
  const unused = shuffle(filtered.filter((i) => !usedIds.has(i.id)));
  if (unused.length >= 6) return unused;

  const fallback = shuffle(
    LINIMASA_ITEMS.filter((i) => (rating === 'aman' ? i.rating === 'aman' : true))
  );
  return [...unused, ...fallback];
}

export function createLinimasaState(room: InternalRoom): LinimasaState {
  const players = getActivePlayers(room);
  const rating = room.settings.contentRating;
  return {
    subPhase: 'intro',
    round: 1,
    yearQuestions: [],
    orderQuestions: [],
    finalState: null,
    currentQuestionIndex: 0,
    mcComment: MC_COMMENTS.linimasa[rating].intro,
    roundStartScores: new Map(players.map((p) => [p.id, p.score])),
  };
}

export function prepareLinimasaRound(
  room: InternalRoom,
  state: LinimasaState,
  round: 1 | 2 | 3
): void {
  const players = getActivePlayers(room);
  const rating = room.settings.contentRating;
  state.round = round;
  state.roundStartScores = new Map(players.map((p) => [p.id, p.score]));
  state.currentQuestionIndex = 0;

  if (round === 1) {
    // 3 rapid Year Slider questions (2000-2026)
    const pool = getEligibleTimelineItems(room.settings.eraFilter, rating, room.usedPromptIds);
    const chosen: LinimasaYearItem[] = [];
    const usedYears = new Set<number>();
    for (const item of pool) {
      if (chosen.length >= 3) break;
      if (!usedYears.has(item.year)) {
        chosen.push(item);
        usedYears.add(item.year);
        room.usedPromptIds.add(item.id);
      }
    }

    state.yearQuestions = chosen.map((item) => ({
      item,
      startedAt: Date.now(),
      guesses: new Map(),
      results: [],
      scored: false,
    }));
    state.subPhase = 'year_guess';
    state.mcComment = MC_COMMENTS.linimasa[rating].yearGuess;
    return;
  }

  if (round === 2) {
    // 2 "Mana Duluan?" chronological ordering puzzles (4 distinct years each)
    const pool = getEligibleTimelineItems(room.settings.eraFilter, rating, new Set());
    state.orderQuestions = [];

    for (let qIdx = 0; qIdx < 2; qIdx++) {
      const picked: LinimasaYearItem[] = [];
      const pickedYears = new Set<number>();
      for (const item of shuffle(pool)) {
        if (picked.length >= 4) break;
        if (!pickedYears.has(item.year)) {
          picked.push(item);
          pickedYears.add(item.year);
        }
      }

      const sortedByYear = [...picked].sort((a, b) => a.year - b.year);
      const shuffledDisplay = shuffle(picked);

      state.orderQuestions.push({
        id: `ord-r2-${qIdx}`,
        prompt: 'Urutkan 4 tren Indonesia ini dari PALING LAWAS (atas) ke PALING BARU (bawah)!',
        items: shuffledDisplay.map((i) => ({
          itemId: i.id,
          title: i.title,
          clue: i.clue,
          year: i.year,
        })),
        correctOrder: sortedByYear.map((i) => i.id),
        submissions: new Map(),
        results: [],
        scored: false,
      });
    }

    state.subPhase = 'order_guess';
    state.mcComment = MC_COMMENTS.linimasa[rating].orderGuess;
    return;
  }

  // Round 3: ALL-IN Wager + Final Showdown
  const eligibleFinals = LINIMASA_FINAL_QUESTIONS.filter((q) => {
    if (rating === 'aman' && q.rating === 'pedas') return false;
    return true;
  });
  const unused = eligibleFinals.filter((q) => !room.usedPromptIds.has(q.id));
  const chosen = pickRandom(unused.length > 0 ? unused : eligibleFinals);
  room.usedPromptIds.add(chosen.id);

  state.finalState = {
    question: chosen,
    wagers: new Map(),
    answers: new Map(),
    results: [],
    scored: false,
  };
  state.subPhase = 'wager';
  state.mcComment = MC_COMMENTS.linimasa[rating].wager;
}

export function getPlayerWagerBounds(player: InternalParticipant): {
  minWager: number;
  maxWager: number;
} {
  // Even if a player has 0 points, grant a 500-point comeback stake!
  const maxWager = Math.max(500, player.score);
  return { minWager: 0, maxWager };
}

export function submitLinimasaYear(
  room: InternalRoom,
  state: LinimasaState,
  playerId: string,
  year: number
): { ok: boolean; error?: string; allDone?: boolean } {
  if (state.subPhase !== 'year_guess') {
    return { ok: false, error: 'Fase tebak tahun sudah ditutup.' };
  }
  const q = state.yearQuestions[state.currentQuestionIndex];
  if (!q) return { ok: false, error: 'Soal tidak ditemukan.' };
  if (q.guesses.has(playerId)) {
    return { ok: false, error: 'Tebakan tahun lo sudah terkunci!' };
  }
  const clamped = Math.max(2000, Math.min(2026, Math.round(year)));
  q.guesses.set(playerId, { year: clamped, submittedAt: Date.now() });
  if (q.guesses.size === 1) {
    const p = room.participants.get(playerId);
    if (p) p.stats.fastestSubmitCount += 1;
  }

  const players = getActivePlayers(room);
  return { ok: true, allDone: players.every((p) => q.guesses.has(p.id)) };
}

export function scoreCurrentLinimasaYear(
  room: InternalRoom,
  state: LinimasaState,
  phaseDurationMs: number
): void {
  const q = state.yearQuestions[state.currentQuestionIndex];
  if (!q || q.scored) return;

  const players = getActivePlayers(room);
  // Fill bots if any hadn't submitted
  for (const p of players) {
    if (!q.guesses.has(p.id) && p.isBot) {
      q.guesses.set(p.id, {
        year: generateBotYearGuess(getBotPersona(p.botPersonaId), q.item.year, q.item.era),
        submittedAt: Date.now(),
      });
    }
  }

  const results: LinimasaYearResult[] = [];
  for (const p of players) {
    const entry = q.guesses.get(p.id);
    if (!entry) {
      results.push({
        playerId: p.id,
        playerName: p.name,
        avatar: p.avatar,
        guess: 0,
        diff: 99,
        pointsEarned: 0,
        speedBonus: 0,
        isExact: false,
      });
      continue;
    }

    const diff = Math.abs(entry.year - q.item.year);
    let basePoints = 0;
    if (diff === 0) basePoints = 1000;
    else if (diff === 1) basePoints = 750;
    else if (diff === 2) basePoints = 500;
    else if (diff === 3) basePoints = 250;

    const elapsed = Math.max(0, entry.submittedAt - q.startedAt);
    const ratio = Math.max(0, 1 - elapsed / Math.max(1000, phaseDurationMs));
    const speedBonus = basePoints > 0 ? Math.round((ratio * 200) / 10) * 10 : 0;
    const total = basePoints + speedBonus;

    p.score += total;
    p.stats.linimasaTotalYearDiff += diff;
    p.stats.linimasaYearGuesses += 1;
    if (diff === 0) p.stats.linimasaExactYears += 1;

    results.push({
      playerId: p.id,
      playerName: p.name,
      avatar: p.avatar,
      guess: entry.year,
      diff,
      pointsEarned: total,
      speedBonus,
      isExact: diff === 0,
    });
  }

  results.sort((a, b) => b.pointsEarned - a.pointsEarned);
  q.results = results;
  q.scored = true;
  state.mcComment = `Tahun aslinya ${q.item.year}! ${q.item.contextNote}`;
}

export function submitLinimasaOrder(
  room: InternalRoom,
  state: LinimasaState,
  playerId: string,
  order: string[]
): { ok: boolean; error?: string; allDone?: boolean } {
  if (state.subPhase !== 'order_guess') {
    return { ok: false, error: 'Fase urutkan kronologi sudah ditutup.' };
  }
  const q = state.orderQuestions[state.currentQuestionIndex];
  if (!q) return { ok: false, error: 'Soal tidak ditemukan.' };
  if (q.submissions.has(playerId)) {
    return { ok: false, error: 'Urutan lo sudah dikunci!' };
  }

  const validIds = new Set(q.items.map((i) => i.itemId));
  if (order.length !== q.items.length || new Set(order).size !== q.items.length) {
    return { ok: false, error: 'Pastikan semua 4 tren masuk dalam urutan.' };
  }
  for (const id of order) {
    if (!validIds.has(id)) return { ok: false, error: 'Item urutan tidak valid.' };
  }

  q.submissions.set(playerId, order);
  const players = getActivePlayers(room);
  return { ok: true, allDone: players.every((p) => q.submissions.has(p.id)) };
}

export function scoreCurrentLinimasaOrder(room: InternalRoom, state: LinimasaState): void {
  const q = state.orderQuestions[state.currentQuestionIndex];
  if (!q || q.scored) return;

  const players = getActivePlayers(room);
  for (const p of players) {
    if (!q.submissions.has(p.id) && p.isBot) {
      q.submissions.set(p.id, generateBotOrderGuess(getBotPersona(p.botPersonaId), q.items));
    }
  }

  const results: LinimasaOrderResult[] = [];
  for (const p of players) {
    const sub = q.submissions.get(p.id);
    if (!sub) {
      results.push({
        playerId: p.id,
        playerName: p.name,
        avatar: p.avatar,
        exactCount: 0,
        isPerfect: false,
        pointsEarned: 0,
      });
      continue;
    }

    let exactCount = 0;
    for (let i = 0; i < q.correctOrder.length; i++) {
      if (sub[i] === q.correctOrder[i]) exactCount += 1;
    }

    const isPerfect = exactCount === q.correctOrder.length;
    const pts = isPerfect ? 1200 : exactCount * 250;
    p.score += pts;

    results.push({
      playerId: p.id,
      playerName: p.name,
      avatar: p.avatar,
      exactCount,
      isPerfect,
      pointsEarned: pts,
    });
  }

  results.sort((a, b) => b.pointsEarned - a.pointsEarned);
  q.results = results;
  q.scored = true;
  state.mcComment =
    room.settings.contentRating === 'pedas'
      ? 'Ini urutan sejarah yang benar! Yang ketuker berarti cuma ikut-ikutan FOMO!'
      : 'Ini kronologi sebenarnya dari paling lawas ke paling baru!';
}

export function submitLinimasaWager(
  room: InternalRoom,
  state: LinimasaState,
  player: InternalParticipant,
  rawWager: number
): { ok: boolean; error?: string; allDone?: boolean } {
  if (state.subPhase !== 'wager' || !state.finalState) {
    return { ok: false, error: 'Fase taruhan sudah ditutup.' };
  }
  const { minWager, maxWager } = getPlayerWagerBounds(player);
  const clamped = Math.max(minWager, Math.min(maxWager, Math.round(rawWager)));
  state.finalState.wagers.set(player.id, clamped);

  const players = getActivePlayers(room);
  return { ok: true, allDone: players.every((p) => state.finalState!.wagers.has(p.id)) };
}

export function finalizeMissingWagers(room: InternalRoom, state: LinimasaState): void {
  if (!state.finalState) return;
  const players = getActivePlayers(room);
  for (const p of players) {
    if (!state.finalState.wagers.has(p.id)) {
      const { minWager, maxWager } = getPlayerWagerBounds(p);
      if (p.isBot) {
        state.finalState.wagers.set(
          p.id,
          generateBotWager(getBotPersona(p.botPersonaId), maxWager, minWager)
        );
      } else {
        state.finalState.wagers.set(p.id, Math.round(maxWager * 0.5));
      }
    }
  }
}

export function submitLinimasaFinalAnswer(
  room: InternalRoom,
  state: LinimasaState,
  playerId: string,
  choiceId: string
): { ok: boolean; error?: string; allDone?: boolean } {
  if (state.subPhase !== 'final_question' || !state.finalState) {
    return { ok: false, error: 'Soal final sudah ditutup.' };
  }
  const valid = state.finalState.question.choices.some((c) => c.choiceId === choiceId);
  if (!valid) return { ok: false, error: 'Pilihan tidak valid.' };
  if (state.finalState.answers.has(playerId)) {
    return { ok: false, error: 'Jawaban final lo sudah dikunci!' };
  }
  state.finalState.answers.set(playerId, choiceId);

  const players = getActivePlayers(room);
  return { ok: true, allDone: players.every((p) => state.finalState!.answers.has(p.id)) };
}

export function scoreLinimasaFinal(room: InternalRoom, state: LinimasaState): void {
  if (!state.finalState || state.finalState.scored) return;
  const fs = state.finalState;
  const players = getActivePlayers(room);

  for (const p of players) {
    if (!fs.answers.has(p.id) && p.isBot) {
      // Bots pick correctly 55% of the time in the final
      const correct = Math.random() < 0.55;
      const choice = correct
        ? fs.question.correctChoiceId
        : pickRandom(fs.question.choices.filter((c) => c.choiceId !== fs.question.correctChoiceId))
            .choiceId;
      fs.answers.set(p.id, choice);
    }
  }

  const results: LinimasaFinalResult[] = [];
  for (const p of players) {
    const wager = fs.wagers.get(p.id) ?? 0;
    const choiceId = fs.answers.get(p.id);
    const isCorrect = choiceId === fs.question.correctChoiceId;
    const delta = isCorrect ? wager : -wager;
    p.score = Math.max(0, p.score + delta);

    results.push({
      playerId: p.id,
      playerName: p.name,
      avatar: p.avatar,
      wager,
      choiceId,
      isCorrect,
      delta,
    });
  }

  results.sort((a, b) => b.delta - a.delta);
  fs.results = results;
  fs.scored = true;
  state.mcComment = `Hasil ALL-IN keluar! ${fs.question.contextNote}`;
}

export function buildLinimasaView(
  room: InternalRoom,
  state: LinimasaState,
  viewer: InternalParticipant
): LinimasaView {
  const players = getActivePlayers(room);
  let submittedPlayerIds: string[] = [];
  let yearQuestion: LinimasaView['yearQuestion'];
  let orderQuestion: LinimasaView['orderQuestion'];
  let finalWager: LinimasaView['finalWager'];
  let finalQuestion: LinimasaView['finalQuestion'];
  let totalQuestions = 1;

  if (state.subPhase === 'year_guess' || state.subPhase === 'year_reveal') {
    const q = state.yearQuestions[state.currentQuestionIndex];
    totalQuestions = state.yearQuestions.length;
    if (q) {
      submittedPlayerIds = Array.from(q.guesses.keys());
      const isReveal = state.subPhase === 'year_reveal';
      yearQuestion = {
        id: q.item.id,
        title: q.item.title,
        clue: q.item.clue,
        category: q.item.category,
        era: q.item.era,
        myGuess: q.guesses.get(viewer.id)?.year,
        actualYear: isReveal ? q.item.year : undefined,
        contextNote: isReveal ? q.item.contextNote : undefined,
        results: isReveal ? q.results : undefined,
      };
    }
  } else if (state.subPhase === 'order_guess' || state.subPhase === 'order_reveal') {
    const q = state.orderQuestions[state.currentQuestionIndex];
    totalQuestions = state.orderQuestions.length;
    if (q) {
      submittedPlayerIds = Array.from(q.submissions.keys());
      const isReveal = state.subPhase === 'order_reveal';
      orderQuestion = {
        id: q.id,
        prompt: q.prompt,
        items: q.items.map((item) => ({
          itemId: item.itemId,
          title: item.title,
          clue: item.clue,
          year: isReveal ? item.year : undefined,
        })),
        myOrder: q.submissions.get(viewer.id),
        correctOrder: isReveal ? q.correctOrder : undefined,
        results: isReveal ? q.results : undefined,
      };
    }
  } else if (state.subPhase === 'wager' && state.finalState) {
    submittedPlayerIds = Array.from(state.finalState.wagers.keys());
    const bounds = getPlayerWagerBounds(viewer);
    finalWager = {
      category: state.finalState.question.category,
      hint: state.finalState.question.hint,
      myWager: state.finalState.wagers.get(viewer.id),
      minWager: bounds.minWager,
      maxWager: bounds.maxWager,
    };
  } else if (
    (state.subPhase === 'final_question' || state.subPhase === 'final_reveal') &&
    state.finalState
  ) {
    const fs = state.finalState;
    submittedPlayerIds = Array.from(fs.answers.keys());
    const isReveal = state.subPhase === 'final_reveal';
    finalQuestion = {
      id: fs.question.id,
      prompt: fs.question.prompt,
      category: fs.question.category,
      choices: fs.question.choices,
      myChoiceId: fs.answers.get(viewer.id),
      myWager: fs.wagers.get(viewer.id),
      correctChoiceId: isReveal ? fs.question.correctChoiceId : undefined,
      contextNote: isReveal ? fs.question.contextNote : undefined,
      results: isReveal ? fs.results : undefined,
    };
  }

  let scoreboard: ScoreboardEntry[] | undefined;
  if (state.subPhase === 'scoreboard') {
    scoreboard = players
      .map((p) => ({
        playerId: p.id,
        name: p.name,
        avatar: p.avatar,
        score: p.score,
        delta: p.score - (state.roundStartScores.get(p.id) ?? 0),
        marathonScore: p.marathonScore + p.score,
        isBot: p.isBot,
      }))
      .sort((a, b) => b.score - a.score);
  }

  return {
    gameId: 'linimasa',
    subPhase: state.subPhase,
    round: state.round,
    questionIndex: state.currentQuestionIndex,
    totalQuestions,
    mcComment: state.mcComment,
    submittedPlayerIds,
    yearQuestion,
    orderQuestion,
    finalWager,
    finalQuestion,
    scoreboard,
  };
}

import crypto from 'node:crypto';
import type {
  ContentRating,
  CustomPrompt,
  EraFilter,
  NgibulView,
  ScoreboardEntry,
} from '@sekotakbangjek/shared';
import { NGIBUL_FACTS, type NgibulFactItem } from '../content/ngibulFacts.js';
import { MC_COMMENTS } from '../content/bacotanPrompts.js';
import { sanitizePlayerText } from '../content/profanityFilter.js';
import { isEquivalentIndonesianAnswer, normalizeIndonesianText } from '../content/slangEngine.js';
import type { InternalParticipant, InternalRoom } from '../room/types.js';
import { generateBotNgibulLie, getBotPersona, pickRandom } from '../room/botEngine.js';

export interface NgibulOption {
  optionId: string;
  text: string;
  isTruth: boolean;
  authorIds: string[]; // empty for truth or system decoy; multiple if two players submitted identical lies
  fooledPlayerIds: string[];
  ngakakVoterIds: string[];
  pointsForAuthor: number;
}

export interface NgibulQuestionState {
  fact: NgibulFactItem;
  liesByPlayer: Map<string, string>; // playerId -> lie
  options: NgibulOption[];
  playerVotes: Map<string, string>; // voterPlayerId -> optionId
  audienceVotes: Map<string, string>; // audienceId -> optionId
  ngakakLikes: Map<string, string>; // voterId -> optionId
  scored: boolean;
}

export interface NgibulState {
  subPhase: NgibulView['subPhase'];
  round: 1 | 2 | 3;
  questions: NgibulQuestionState[];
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

function getEligibleFacts(
  eraFilter: EraFilter,
  rating: ContentRating,
  customPrompts: CustomPrompt[],
  usedIds: Set<string>
): NgibulFactItem[] {
  const customItems: NgibulFactItem[] = customPrompts
    .filter((c) => c.gameId === 'ngibul' && c.truth && c.truth.trim().length > 0)
    .filter((c) => (rating === 'aman' ? c.rating === 'aman' : true))
    .map((c) => ({
      id: c.id,
      era: c.era,
      rating: c.rating,
      category: 'Custom Lobby',
      year: c.era === '2000s' ? 2005 : c.era === '2010s' ? 2015 : 2024,
      blankedPrompt: c.prompt.includes('___') ? c.prompt : `${c.prompt} _______`,
      truth: c.truth!.trim(),
      alternateTruths: [],
      systemDecoys: ['rahasia negara', 'kabar burung', 'kata tetangga'],
      contextNote: c.contextNote?.trim() || 'Soal buatan pemain di lobby ini!',
    }));

  const bank = NGIBUL_FACTS.filter((f) => {
    if (rating === 'aman' && f.rating === 'pedas') return false;
    if (eraFilter !== 'all' && f.era !== eraFilter) return false;
    return true;
  });

  const combined = [...customItems, ...shuffle(bank)];
  const unused = combined.filter((f) => !usedIds.has(f.id));
  if (unused.length >= 4) return unused;

  const fallback = NGIBUL_FACTS.filter((f) => (rating === 'aman' ? f.rating === 'aman' : true));
  return [...unused, ...shuffle(fallback)];
}

export function createNgibulState(room: InternalRoom): NgibulState {
  const players = getActivePlayers(room);
  const rating = room.settings.contentRating;
  return {
    subPhase: 'intro',
    round: 1,
    questions: [],
    currentQuestionIndex: 0,
    mcComment: MC_COMMENTS.ngibul[rating].intro,
    roundStartScores: new Map(players.map((p) => [p.id, p.score])),
  };
}

export function prepareNgibulRound(room: InternalRoom, state: NgibulState, round: 1 | 2 | 3): void {
  const players = getActivePlayers(room);
  const rating = room.settings.contentRating;
  state.round = round;
  state.roundStartScores = new Map(players.map((p) => [p.id, p.score]));

  // Round 1: 2 facts, Round 2: 2 facts, Round 3 (Final 2x): 1 mega fact
  const count = round === 3 ? 1 : 2;
  const facts = getEligibleFacts(
    room.settings.eraFilter,
    rating,
    room.customPrompts,
    room.usedPromptIds
  );

  state.questions = [];
  for (let i = 0; i < count; i++) {
    const fact = facts[i % facts.length];
    room.usedPromptIds.add(fact.id);
    state.questions.push({
      fact,
      liesByPlayer: new Map(),
      options: [],
      playerVotes: new Map(),
      audienceVotes: new Map(),
      ngakakLikes: new Map(),
      scored: false,
    });
  }

  state.currentQuestionIndex = 0;
  state.subPhase = 'lie';
  state.mcComment =
    round === 3 ? MC_COMMENTS.ngibul[rating].finalIntro : MC_COMMENTS.ngibul[rating].lie;
}

export function isMatchingNgibulTruth(lieText: string, fact: NgibulFactItem): boolean {
  const truths = [fact.truth, ...fact.alternateTruths];
  return truths.some((t) => isEquivalentIndonesianAnswer(lieText, t));
}

export function submitNgibulLie(
  room: InternalRoom,
  state: NgibulState,
  playerId: string,
  rawLie: string
): { ok: boolean; error?: string; allDone?: boolean } {
  if (state.subPhase !== 'lie') {
    return { ok: false, error: 'Fase bikin hoaks sudah selesai.' };
  }

  const q = state.questions[state.currentQuestionIndex];
  if (!q) return { ok: false, error: 'Soal tidak ditemukan.' };
  if (q.liesByPlayer.has(playerId)) {
    return { ok: false, error: 'Kebohongan lo sudah terkunci!' };
  }

  const cleaned = sanitizePlayerText(rawLie, room.settings.contentRating).slice(0, 80);
  if (!cleaned) {
    return { ok: false, error: 'Tulis kebohongan dulu, jangan kosong!' };
  }

  // Reject if equivalent (via slang normalization & typo tolerance) to the real truth!
  if (isMatchingNgibulTruth(cleaned, q.fact)) {
    return {
      ok: false,
      error: 'WADUH! Itu beneran fakta aslinya—coba bikin kebohongan lain buat nipu lawan!',
    };
  }

  q.liesByPlayer.set(playerId, cleaned);
  if (q.liesByPlayer.size === 1) {
    const p = room.participants.get(playerId);
    if (p) p.stats.fastestSubmitCount += 1;
  }

  const players = getActivePlayers(room);
  return { ok: true, allDone: players.every((p) => q.liesByPlayer.has(p.id)) };
}

export function finalizeNgibulOptions(room: InternalRoom, state: NgibulState): void {
  const q = state.questions[state.currentQuestionIndex];
  if (!q) return;

  const players = getActivePlayers(room);
  const usedNorm = new Set<string>([
    normalizeIndonesianText(q.fact.truth),
    ...q.fact.alternateTruths.map((t) => normalizeIndonesianText(t)),
  ]);

  for (const lie of q.liesByPlayer.values()) {
    usedNorm.add(normalizeIndonesianText(lie));
  }

  // Fill any missing lies (bots or timed-out humans)
  for (const p of players) {
    if (!q.liesByPlayer.has(p.id)) {
      if (p.isBot) {
        const botLie = generateBotNgibulLie(
          getBotPersona(p.botPersonaId),
          q.fact.systemDecoys,
          usedNorm
        );
        usedNorm.add(normalizeIndonesianText(botLie));
        q.liesByPlayer.set(p.id, botLie);
      } else {
        const availableDecoy =
          q.fact.systemDecoys.find((d) => !usedNorm.has(normalizeIndonesianText(d))) ??
          pickRandom(q.fact.systemDecoys);
        usedNorm.add(normalizeIndonesianText(availableDecoy));
        q.liesByPlayer.set(p.id, availableDecoy);
      }
    }
  }

  // Deduplicate equivalent player lies by merging authors (classic Fibbage rule!)
  const groupedLies: Array<{ text: string; norm: string; authorIds: string[] }> = [];
  for (const [playerId, lieText] of q.liesByPlayer.entries()) {
    const existing = groupedLies.find((g) => isEquivalentIndonesianAnswer(g.text, lieText));
    if (existing) {
      existing.authorIds.push(playerId);
    } else {
      groupedLies.push({
        text: lieText,
        norm: normalizeIndonesianText(lieText),
        authorIds: [playerId],
      });
    }
  }

  const options: NgibulOption[] = [
    {
      optionId: `truth-${crypto.randomUUID().slice(0, 6)}`,
      text: q.fact.truth,
      isTruth: true,
      authorIds: [],
      fooledPlayerIds: [],
      ngakakVoterIds: [],
      pointsForAuthor: 0,
    },
    ...groupedLies.map((g) => ({
      optionId: `lie-${crypto.randomUUID().slice(0, 6)}`,
      text: g.text,
      isTruth: false,
      authorIds: g.authorIds,
      fooledPlayerIds: [],
      ngakakVoterIds: [],
      pointsForAuthor: 0,
    })),
  ];

  // Ensure at least 4 options total using system decoys (crucial for 2-3 player rooms!)
  for (const decoy of q.fact.systemDecoys) {
    if (options.length >= Math.max(4, players.length + 1)) break;
    const dup = options.some((o) => isEquivalentIndonesianAnswer(o.text, decoy));
    if (!dup) {
      options.push({
        optionId: `decoy-${crypto.randomUUID().slice(0, 6)}`,
        text: decoy,
        isTruth: false,
        authorIds: [],
        fooledPlayerIds: [],
        ngakakVoterIds: [],
        pointsForAuthor: 0,
      });
    }
  }

  q.options = shuffle(options);
}

export function submitNgibulVote(
  room: InternalRoom,
  state: NgibulState,
  participant: InternalParticipant,
  optionId: string
): { ok: boolean; error?: string; allDone?: boolean } {
  if (state.subPhase !== 'vote') {
    return { ok: false, error: 'Fase tebak fakta sudah selesai.' };
  }
  const q = state.questions[state.currentQuestionIndex];
  if (!q) return { ok: false, error: 'Soal tidak ditemukan.' };

  const opt = q.options.find((o) => o.optionId === optionId);
  if (!opt) return { ok: false, error: 'Pilihan tidak valid.' };

  if (participant.role === 'audience') {
    q.audienceVotes.set(participant.id, optionId);
    return { ok: true, allDone: false };
  }

  if (participant.role !== 'player') {
    return { ok: false, error: 'Layar Host TV tidak ikut menebak.' };
  }

  if (opt.authorIds.includes(participant.id)) {
    return { ok: false, error: 'Itu kan kebohongan lo sendiri! Pilih jawaban lain.' };
  }

  q.playerVotes.set(participant.id, optionId);
  const players = getActivePlayers(room);
  return { ok: true, allDone: players.every((p) => q.playerVotes.has(p.id)) };
}

export function submitNgibulNgakak(
  state: NgibulState,
  participant: InternalParticipant,
  optionId: string
): { ok: boolean; error?: string } {
  if (state.subPhase !== 'vote') {
    return { ok: false, error: 'Tombol NGAKAK hanya aktif saat voting.' };
  }
  const q = state.questions[state.currentQuestionIndex];
  if (!q) return { ok: false, error: 'Soal tidak ditemukan.' };
  const opt = q.options.find((o) => o.optionId === optionId);
  if (!opt) return { ok: false, error: 'Pilihan tidak ditemukan.' };
  if (opt.authorIds.includes(participant.id)) {
    return { ok: false, error: 'Jangan kasih NGAKAK ke karangan sendiri dong!' };
  }
  q.ngakakLikes.set(participant.id, optionId);
  return { ok: true };
}

export function scoreCurrentNgibulQuestion(room: InternalRoom, state: NgibulState): void {
  const q = state.questions[state.currentQuestionIndex];
  if (!q || q.scored) return;

  const mult = state.round === 3 ? 2 : 1;
  const truthPoints = 1000 * mult;
  const foolPoints = 500 * mult;
  const ngakakPoints = 250 * mult;

  const optById = new Map(q.options.map((o) => [o.optionId, o]));

  // Award truth finders and tricksters
  for (const [voterId, optionId] of q.playerVotes.entries()) {
    const opt = optById.get(optionId);
    if (!opt) continue;

    if (opt.isTruth) {
      const voter = room.participants.get(voterId);
      if (voter) {
        voter.score += truthPoints;
        voter.stats.ngibulTruthFoundCount += 1;
      }
    } else {
      opt.fooledPlayerIds.push(voterId);
      if (opt.authorIds.length > 0) {
        opt.pointsForAuthor += foolPoints;
        for (const aid of opt.authorIds) {
          const author = room.participants.get(aid);
          if (author) {
            author.score += foolPoints;
            author.stats.ngibulFooldCount += 1;
          }
        }
      }
    }
  }

  // Award NGAKAK bonus for funniest lies
  for (const [likerId, optionId] of q.ngakakLikes.entries()) {
    const opt = optById.get(optionId);
    if (!opt) continue;
    opt.ngakakVoterIds.push(likerId);
    if (!opt.isTruth && opt.authorIds.length > 0) {
      for (const aid of opt.authorIds) {
        const author = room.participants.get(aid);
        if (author) {
          author.score += ngakakPoints;
          author.stats.ngakakReceived += 1;
        }
      }
    }
  }

  q.scored = true;
  state.mcComment = MC_COMMENTS.ngibul[room.settings.contentRating].reveal;
}

export function buildNgibulView(
  room: InternalRoom,
  state: NgibulState,
  viewer: InternalParticipant
): NgibulView {
  const players = getActivePlayers(room);
  const q = state.questions[state.currentQuestionIndex];
  const isReveal = state.subPhase === 'reveal';

  const truthOpt = q?.options.find((o) => o.isTruth);
  const audienceTruthVotes =
    isReveal && q && truthOpt
      ? Array.from(q.audienceVotes.values()).filter((v) => v === truthOpt.optionId).length
      : undefined;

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
    gameId: 'ngibul',
    subPhase: state.subPhase,
    round: state.round,
    questionIndex: state.currentQuestionIndex,
    totalQuestions: state.questions.length,
    isDoublePoints: state.round === 3,
    category: q?.fact.category ?? 'Tren Indonesia',
    era: q?.fact.era ?? '2020s',
    blankedPrompt: q?.fact.blankedPrompt ?? '',
    mcComment: state.mcComment,
    submittedPlayerIds: q ? Array.from(q.liesByPlayer.keys()) : [],
    myLieSubmitted: q ? q.liesByPlayer.has(viewer.id) : false,
    myLieText: q?.liesByPlayer.get(viewer.id),
    myVoteOptionId:
      viewer.role === 'audience'
        ? q?.audienceVotes.get(viewer.id)
        : q?.playerVotes.get(viewer.id),
    myNgakakOptionId: q?.ngakakLikes.get(viewer.id),
    votedPlayerIds: q ? Array.from(q.playerVotes.keys()) : [],
    audienceTruthVotes,
    truthText: isReveal ? q?.fact.truth : undefined,
    year: isReveal ? q?.fact.year : undefined,
    contextNote: isReveal ? q?.fact.contextNote : undefined,
    options: (q?.options ?? []).map((opt) => {
      const isMine = opt.authorIds.includes(viewer.id);
      if (!isReveal) {
        return {
          optionId: opt.optionId,
          text: opt.text,
          isMine,
        };
      }
      return {
        optionId: opt.optionId,
        text: opt.text,
        isMine,
        isTruth: opt.isTruth,
        authorIds: opt.authorIds,
        authorNames: opt.authorIds.map((id) => room.participants.get(id)?.name ?? 'Pemain'),
        fooledPlayerIds: opt.fooledPlayerIds,
        fooledNames: opt.fooledPlayerIds.map((id) => room.participants.get(id)?.name ?? 'Pemain'),
        ngakakCount: opt.ngakakVoterIds.length,
        pointsForAuthor: opt.pointsForAuthor,
      };
    }),
    scoreboard,
  };
}

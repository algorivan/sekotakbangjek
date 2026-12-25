import type {
  BacotanView,
  ContentRating,
  CustomPrompt,
  EraFilter,
  EraTag,
  ScoreboardEntry,
} from '../../types.js';
import {
  BACOTAN_FINAL_PROMPTS,
  BACOTAN_PROMPTS,
  MC_COMMENTS,
  type BacotanFinalPromptItem,
  type BacotanPromptItem,
} from '../content/bacotanPrompts.js';
import { sanitizePlayerText } from '../content/profanityFilter.js';
import { shortId } from '../uuid.js';
import type { InternalParticipant, InternalRoom } from '../room/types.js';
import { generateBotBacotanAnswer, getBotPersona, pickRandom } from '../room/botEngine.js';

export interface BacotanMatchup {
  promptId: string;
  promptText: string;
  era: EraTag;
  category: string;
  botReplies?: string[];
  authorIds: [string, string];
  answers: Map<string, string>; // playerId -> text
  optionOrder: Array<{ optionId: string; authorId: string }>;
  playerVotes: Map<string, string>; // voterPlayerId -> optionId
  audienceVotes: Map<string, string>; // audienceParticipantId -> optionId
  scored: boolean;
  pointsByAuthor: Map<string, number>;
  sapuBersihAuthorId?: string;
}

export interface BacotanFinalEntry {
  entryId: string;
  authorId: string;
  text: string;
  goldCount: number;
  silverCount: number;
  bronzeCount: number;
  pointsEarned: number;
}

export interface BacotanState {
  subPhase: BacotanView['subPhase'];
  round: 1 | 2 | 3;
  matchups: BacotanMatchup[];
  currentMatchupIndex: number;
  finalPrompt: BacotanFinalPromptItem | null;
  finalAnswers: Map<string, string>; // playerId -> answer
  finalEntries: BacotanFinalEntry[];
  finalVotes: Map<string, { gold?: string; silver?: string; bronze?: string }>;
  finalScored: boolean;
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

function getEligiblePrompts(
  eraFilter: EraFilter,
  rating: ContentRating,
  customPrompts: CustomPrompt[],
  usedIds: Set<string>
): BacotanPromptItem[] {
  const customItems: BacotanPromptItem[] = customPrompts
    .filter((c) => c.gameId === 'bacotan')
    .filter((c) => (rating === 'aman' ? c.rating === 'aman' : true))
    .map((c) => ({
      id: c.id,
      era: c.era,
      rating: c.rating,
      category: 'Custom Lobby',
      text: c.prompt,
    }));

  const bank = BACOTAN_PROMPTS.filter((p) => {
    if (rating === 'aman' && p.rating === 'pedas') return false;
    if (eraFilter !== 'all' && p.era !== eraFilter) return false;
    return true;
  });

  const combined = [...customItems, ...shuffle(bank)];
  const unused = combined.filter((p) => !usedIds.has(p.id));
  if (unused.length >= 8) return unused;

  // Fallback: relax era filter if player played many rounds
  const relaxed = BACOTAN_PROMPTS.filter((p) => (rating === 'aman' ? p.rating === 'aman' : true));
  return [...unused, ...shuffle(relaxed)];
}

function getActivePlayers(room: InternalRoom): InternalParticipant[] {
  return Array.from(room.participants.values()).filter((p) => p.role === 'player');
}

export function createBacotanState(room: InternalRoom): BacotanState {
  const rating = room.settings.contentRating;
  const players = getActivePlayers(room);
  const startScores = new Map<string, number>();
  for (const p of players) {
    startScores.set(p.id, p.score);
  }

  return {
    subPhase: 'intro',
    round: 1,
    matchups: [],
    currentMatchupIndex: 0,
    finalPrompt: null,
    finalAnswers: new Map(),
    finalEntries: [],
    finalVotes: new Map(),
    finalScored: false,
    mcComment: MC_COMMENTS.bacotan[rating].intro,
    roundStartScores: startScores,
  };
}

/**
 * Pair players fairly so each player gets 2 prompts (or 2 prompts for 2-player rooms).
 */
export function prepareBacotanRound(room: InternalRoom, state: BacotanState, round: 1 | 2 | 3): void {
  const players = getActivePlayers(room);
  const rating = room.settings.contentRating;
  state.round = round;
  state.roundStartScores = new Map(players.map((p) => [p.id, p.score]));

  if (round === 3) {
    // Final Last Lash round: all players answer the same prompt
    const eligibleFinals = BACOTAN_FINAL_PROMPTS.filter((p) => {
      if (rating === 'aman' && p.rating === 'pedas') return false;
      if (room.settings.eraFilter !== 'all' && p.era !== room.settings.eraFilter) return false;
      return true;
    });
    const pool =
      eligibleFinals.length > 0
        ? eligibleFinals
        : BACOTAN_FINAL_PROMPTS.filter((p) => (rating === 'aman' ? p.rating === 'aman' : true));
    const unused = pool.filter((p) => !room.usedPromptIds.has(p.id));
    const chosen = pickRandom(unused.length > 0 ? unused : pool);
    room.usedPromptIds.add(chosen.id);

    state.finalPrompt = chosen;
    state.finalAnswers = new Map();
    state.finalEntries = [];
    state.finalVotes = new Map();
    state.finalScored = false;
    state.subPhase = 'final_write';
    state.mcComment = MC_COMMENTS.bacotan[rating].finalIntro;
    return;
  }

  // Round 1 & Round 2: Head-to-Head pairings
  const shuffledPlayers = shuffle(players);
  const pairs: Array<[string, string]> = [];

  if (shuffledPlayers.length === 2) {
    // 2 players: create 2 head-to-head prompts so both battle twice per round
    pairs.push([shuffledPlayers[0].id, shuffledPlayers[1].id]);
    pairs.push([shuffledPlayers[1].id, shuffledPlayers[0].id]);
  } else {
    // N >= 3 players: circular pairing ensures every player gets exactly 2 distinct prompts
    // and never faces the exact same opponent twice (for N >= 4, shift by 1 and shift by 2 if even)
    const n = shuffledPlayers.length;
    for (let i = 0; i < n; i++) {
      const a = shuffledPlayers[i].id;
      const b = shuffledPlayers[(i + 1) % n].id;
      pairs.push([a, b]);
    }
  }

  const prompts = getEligiblePrompts(
    room.settings.eraFilter,
    rating,
    room.customPrompts,
    room.usedPromptIds
  );

  state.matchups = pairs.map((authorIds, idx) => {
    const prompt = prompts[idx % prompts.length];
    room.usedPromptIds.add(prompt.id);
    const promptId = `${prompt.id}-r${round}-${idx}`;
    const order = shuffle([
      { optionId: shortId('opt'), authorId: authorIds[0] },
      { optionId: shortId('opt'), authorId: authorIds[1] },
    ]);

    return {
      promptId,
      promptText: prompt.text,
      era: prompt.era,
      category: prompt.category,
      botReplies: prompt.botReplies,
      authorIds,
      answers: new Map(),
      optionOrder: order,
      playerVotes: new Map(),
      audienceVotes: new Map(),
      scored: false,
      pointsByAuthor: new Map(),
    };
  });

  state.currentMatchupIndex = 0;
  state.subPhase = 'write';
  state.mcComment = MC_COMMENTS.bacotan[rating].write;
}

export function submitBacotanAnswer(
  room: InternalRoom,
  state: BacotanState,
  playerId: string,
  promptId: string,
  rawAnswer: string
): { ok: boolean; error?: string; allDone?: boolean } {
  const cleaned = sanitizePlayerText(rawAnswer, room.settings.contentRating).slice(0, 120);
  if (!cleaned) {
    return { ok: false, error: 'Jawaban tidak boleh kosong!' };
  }

  if (state.subPhase === 'final_write') {
    if (!state.finalPrompt || (promptId && promptId !== state.finalPrompt.id)) {
      // Allow submitting final even if promptId omitted
    }
    if (state.finalAnswers.has(playerId)) {
      return { ok: false, error: 'Jawaban final lo udah kekunci!' };
    }
    state.finalAnswers.set(playerId, cleaned);
    const players = getActivePlayers(room);
    if (state.finalAnswers.size === 1) {
      const p = room.participants.get(playerId);
      if (p) p.stats.fastestSubmitCount += 1;
    }
    return { ok: true, allDone: players.every((p) => state.finalAnswers.has(p.id)) };
  }

  if (state.subPhase !== 'write') {
    return { ok: false, error: 'Fase tulis jawaban sudah ditutup.' };
  }

  const matchup = state.matchups.find((m) => m.promptId === promptId);
  if (!matchup) {
    return { ok: false, error: 'Soal tidak ditemukan.' };
  }
  if (!matchup.authorIds.includes(playerId)) {
    return { ok: false, error: 'Soal ini bukan jatah lo.' };
  }
  if (matchup.answers.has(playerId)) {
    return { ok: false, error: 'Jawaban untuk soal ini sudah terkirim.' };
  }

  matchup.answers.set(playerId, cleaned);

  // Check if all assigned answers across all matchups are submitted
  const allDone = state.matchups.every((m) => m.authorIds.every((aid) => m.answers.has(aid)));
  return { ok: true, allDone };
}

export function fillMissingBacotanAnswers(room: InternalRoom, state: BacotanState): void {
  const fallbacks = [
    '(Ketiduran di depan monitor warnet)',
    '(Billing habis duluan sebelum ngetik)',
    '(Lagi loading mikir jawaban)',
    '(No comment, lagi sariawan)',
  ];

  if (state.subPhase === 'final_write') {
    const players = getActivePlayers(room);
    const used = new Set(Array.from(state.finalAnswers.values()).map((v) => v.toLowerCase()));
    for (const p of players) {
      if (!state.finalAnswers.has(p.id)) {
        if (p.isBot) {
          const ans = generateBotBacotanAnswer(
            getBotPersona(p.botPersonaId),
            room.settings.contentRating,
            true,
            used,
            state.finalPrompt?.botReplies
          );
          used.add(ans.toLowerCase());
          state.finalAnswers.set(p.id, ans);
        } else {
          state.finalAnswers.set(p.id, pickRandom(fallbacks));
        }
      }
    }

    state.finalEntries = shuffle(
      players.map((p) => ({
        entryId: shortId('fe'),
        authorId: p.id,
        text: state.finalAnswers.get(p.id) ?? pickRandom(fallbacks),
        goldCount: 0,
        silverCount: 0,
        bronzeCount: 0,
        pointsEarned: 0,
      }))
    );
    return;
  }

  const used = new Set<string>();
  for (const m of state.matchups) {
    for (const v of m.answers.values()) used.add(v.toLowerCase());
  }

  for (const m of state.matchups) {
    for (const aid of m.authorIds) {
      if (!m.answers.has(aid)) {
        const participant = room.participants.get(aid);
        if (participant?.isBot) {
          const ans = generateBotBacotanAnswer(
            getBotPersona(participant.botPersonaId),
            room.settings.contentRating,
            false,
            used,
            m.botReplies
          );
          used.add(ans.toLowerCase());
          m.answers.set(aid, ans);
        } else {
          m.answers.set(aid, pickRandom(fallbacks));
        }
      }
    }
  }
}

export function getEligibleVotersForCurrentMatchup(
  room: InternalRoom,
  state: BacotanState
): InternalParticipant[] {
  const matchup = state.matchups[state.currentMatchupIndex];
  if (!matchup) return [];
  const players = getActivePlayers(room);
  const nonAuthors = players.filter((p) => !matchup.authorIds.includes(p.id));
  // In a 2-player room with no non-author players, allow players to still vote or let audience vote
  if (nonAuthors.length > 0) return nonAuthors;
  return players;
}

export function submitBacotanVote(
  room: InternalRoom,
  state: BacotanState,
  participant: InternalParticipant,
  optionId: string
): { ok: boolean; error?: string; allDone?: boolean } {
  if (state.subPhase !== 'vote') {
    return { ok: false, error: 'Fase voting sudah selesai.' };
  }
  const matchup = state.matchups[state.currentMatchupIndex];
  if (!matchup) return { ok: false, error: 'Duel tidak ditemukan.' };

  const validOption = matchup.optionOrder.find((o) => o.optionId === optionId);
  if (!validOption) return { ok: false, error: 'Pilihan vote tidak valid.' };

  if (participant.role === 'audience') {
    matchup.audienceVotes.set(participant.id, optionId);
    return { ok: true, allDone: false };
  }

  if (participant.role !== 'player') {
    return { ok: false, error: 'Layar Host TV tidak ikut vote.' };
  }

  const players = getActivePlayers(room);
  const isAuthor = matchup.authorIds.includes(participant.id);
  if (isAuthor && players.length > 2) {
    return { ok: false, error: 'Lagi tanding, duduk manis aja jangan vote sendiri!' };
  }
  if (players.length === 2 && validOption.authorId === participant.id) {
    return { ok: false, error: 'Tidak boleh vote jawaban sendiri!' };
  }

  matchup.playerVotes.set(participant.id, optionId);
  const eligible = getEligibleVotersForCurrentMatchup(room, state);
  const allDone = eligible.every((p) => matchup.playerVotes.has(p.id));
  return { ok: true, allDone };
}

export function scoreCurrentBacotanMatchup(room: InternalRoom, state: BacotanState): void {
  const matchup = state.matchups[state.currentMatchupIndex];
  if (!matchup || matchup.scored) return;

  const basePot = state.round === 2 ? 1500 : 1000;
  const counts = new Map<string, number>();
  const audienceCounts = new Map<string, number>();

  for (const opt of matchup.optionOrder) {
    counts.set(opt.optionId, 0);
    audienceCounts.set(opt.optionId, 0);
  }
  for (const optId of matchup.playerVotes.values()) {
    counts.set(optId, (counts.get(optId) ?? 0) + 1);
  }
  for (const optId of matchup.audienceVotes.values()) {
    audienceCounts.set(optId, (audienceCounts.get(optId) ?? 0) + 1);
  }

  const totalPlayerVotes = matchup.playerVotes.size;
  const totalAudienceVotes = matchup.audienceVotes.size;

  // Audience counts as 1 extra collective "Suara Netizen" vote if present
  const weightedTotals = new Map<string, number>();
  let totalWeight = totalPlayerVotes;

  for (const opt of matchup.optionOrder) {
    weightedTotals.set(opt.optionId, counts.get(opt.optionId) ?? 0);
  }

  if (totalAudienceVotes > 0) {
    const [o1, o2] = matchup.optionOrder;
    const a1 = audienceCounts.get(o1.optionId) ?? 0;
    const a2 = audienceCounts.get(o2.optionId) ?? 0;
    if (a1 !== a2) {
      const winnerOpt = a1 > a2 ? o1.optionId : o2.optionId;
      weightedTotals.set(winnerOpt, (weightedTotals.get(winnerOpt) ?? 0) + 1);
      totalWeight += 1;
    }
  }

  const rating = room.settings.contentRating;

  for (const opt of matchup.optionOrder) {
    const votes = weightedTotals.get(opt.optionId) ?? 0;
    const share = totalWeight > 0 ? votes / totalWeight : 0.5;
    let pts = Math.round((share * basePot) / 10) * 10;

    // SAPU BERSIH bonus: 100% of votes when at least 2 votes were cast
    const isSapuBersih = totalWeight >= 2 && votes === totalWeight;
    if (isSapuBersih) {
      pts += 500;
      matchup.sapuBersihAuthorId = opt.authorId;
      state.mcComment = MC_COMMENTS.bacotan[rating].sapuBersih;
    }

    matchup.pointsByAuthor.set(opt.authorId, pts);
    const author = room.participants.get(opt.authorId);
    if (author) {
      author.score += pts;
      author.stats.bacotanVotesReceived += (counts.get(opt.optionId) ?? 0) + (audienceCounts.get(opt.optionId) ?? 0);
      if (isSapuBersih) {
        author.stats.sapuBersihCount += 1;
      }
    }
  }

  if (!matchup.sapuBersihAuthorId) {
    state.mcComment =
      rating === 'pedas'
        ? 'Hasil sidang keluar! Ada yang menang tipis, ada yang langsung diem.'
        : 'Hasil voting sudah keluar! Jawaban yang kreatif memang susah dikalahkan.';
  }

  matchup.scored = true;
}

export function submitBacotanFinalVote(
  room: InternalRoom,
  state: BacotanState,
  participant: InternalParticipant,
  medals: { gold?: string; silver?: string; bronze?: string }
): { ok: boolean; error?: string; allDone?: boolean } {
  if (state.subPhase !== 'final_vote') {
    return { ok: false, error: 'Voting babak final sudah selesai.' };
  }
  if (participant.role === 'host_tv') {
    return { ok: false, error: 'Host TV tidak ikut vote.' };
  }

  const validEntryIds = new Set(state.finalEntries.map((e) => e.entryId));
  const mine = state.finalEntries.find((e) => e.authorId === participant.id)?.entryId;

  const picked = [medals.gold, medals.silver, medals.bronze].filter(Boolean) as string[];
  if (picked.length === 0) {
    return { ok: false, error: 'Pilih minimal 1 jawaban favorit buat dikasih medali!' };
  }

  for (const id of picked) {
    if (!validEntryIds.has(id)) return { ok: false, error: 'Pilihan medali tidak valid.' };
    if (participant.role === 'player' && id === mine) {
      return { ok: false, error: 'Gak boleh kasih medali ke jawaban sendiri ya!' };
    }
  }

  state.finalVotes.set(participant.id, {
    gold: medals.gold,
    silver: medals.silver,
    bronze: medals.bronze,
  });

  const players = getActivePlayers(room);
  const allDone = players.every((p) => state.finalVotes.has(p.id));
  return { ok: true, allDone };
}

export function scoreBacotanFinal(room: InternalRoom, state: BacotanState): void {
  if (state.finalScored) return;

  const byId = new Map(state.finalEntries.map((e) => [e.entryId, e]));

  for (const [voterId, medals] of state.finalVotes.entries()) {
    const voter = room.participants.get(voterId);
    const isAud = voter?.role === 'audience';
    const mult = isAud ? 0.5 : 1;

    if (medals.gold && byId.has(medals.gold)) {
      const entry = byId.get(medals.gold)!;
      entry.goldCount += 1;
      entry.pointsEarned += Math.round(600 * mult); // 2x final points (3 medal pts * 200)
    }
    if (medals.silver && byId.has(medals.silver)) {
      const entry = byId.get(medals.silver)!;
      entry.silverCount += 1;
      entry.pointsEarned += Math.round(400 * mult);
    }
    if (medals.bronze && byId.has(medals.bronze)) {
      const entry = byId.get(medals.bronze)!;
      entry.bronzeCount += 1;
      entry.pointsEarned += Math.round(200 * mult);
    }
  }

  for (const entry of state.finalEntries) {
    const author = room.participants.get(entry.authorId);
    if (author) {
      author.score += entry.pointsEarned;
      author.stats.bacotanVotesReceived += entry.goldCount + entry.silverCount + entry.bronzeCount;
    }
  }

  state.finalEntries.sort((a, b) => b.pointsEarned - a.pointsEarned);
  state.finalScored = true;
  state.mcComment =
    room.settings.contentRating === 'pedas'
      ? 'Poin 2X udah dibagi! Lihat siapa yang comeback di tikungan terakhir!'
      : 'Babak Bacotan Pamungkas selesai! Ini perolehan medali dari semua pemain.';
}

export function buildBacotanView(
  room: InternalRoom,
  state: BacotanState,
  viewer: InternalParticipant
): BacotanView {
  const players = getActivePlayers(room);
  const myPrompts =
    state.subPhase === 'final_write' && state.finalPrompt
      ? [
          {
            promptId: state.finalPrompt.id,
            text: state.finalPrompt.text,
            era: state.finalPrompt.era,
            category: 'BACOTAN PAMUNGKAS (2X)',
            submitted: state.finalAnswers.has(viewer.id),
            myAnswer: state.finalAnswers.get(viewer.id),
          },
        ]
      : state.matchups
          .filter((m) => m.authorIds.includes(viewer.id))
          .map((m) => ({
            promptId: m.promptId,
            text: m.promptText,
            era: m.era,
            category: m.category,
            submitted: m.answers.has(viewer.id),
            myAnswer: m.answers.get(viewer.id),
          }));

  const submittedPlayerIds =
    state.subPhase === 'final_write'
      ? Array.from(state.finalAnswers.keys())
      : players
          .filter((p) => {
            const assigned = state.matchups.filter((m) => m.authorIds.includes(p.id));
            return assigned.length > 0 && assigned.every((m) => m.answers.has(p.id));
          })
          .map((p) => p.id);

  let currentMatchup: BacotanView['currentMatchup'];
  const activeMatchup = state.matchups[state.currentMatchupIndex];
  if (activeMatchup && (state.subPhase === 'vote' || state.subPhase === 'reveal')) {
    const isReveal = state.subPhase === 'reveal';
    const isAuthor = activeMatchup.authorIds.includes(viewer.id);
    const canVote =
      viewer.role === 'audience' ||
      (viewer.role === 'player' && (!isAuthor || players.length === 2));

    currentMatchup = {
      promptId: activeMatchup.promptId,
      promptText: activeMatchup.promptText,
      era: activeMatchup.era,
      category: activeMatchup.category,
      canVote,
      myVoteOptionId:
        viewer.role === 'audience'
          ? activeMatchup.audienceVotes.get(viewer.id)
          : activeMatchup.playerVotes.get(viewer.id),
      votedPlayerIds: Array.from(activeMatchup.playerVotes.keys()),
      audienceVoteCount: activeMatchup.audienceVotes.size,
      options: activeMatchup.optionOrder.map((opt) => {
        const author = room.participants.get(opt.authorId);
        const text = activeMatchup.answers.get(opt.authorId) ?? '...';
        if (!isReveal) {
          return { optionId: opt.optionId, text };
        }
        const voterNames = Array.from(activeMatchup.playerVotes.entries())
          .filter(([, votedOpt]) => votedOpt === opt.optionId)
          .map(([vid]) => room.participants.get(vid)?.name ?? 'Pemain');
        const audCount = Array.from(activeMatchup.audienceVotes.values()).filter(
          (v) => v === opt.optionId
        ).length;

        return {
          optionId: opt.optionId,
          text,
          authorId: opt.authorId,
          authorName: author?.name ?? 'Pemain',
          authorAvatar: author?.avatar,
          votes: voterNames.length,
          audienceVotes: audCount,
          voterNames,
          pointsEarned: activeMatchup.pointsByAuthor.get(opt.authorId) ?? 0,
          isSapuBersih: activeMatchup.sapuBersihAuthorId === opt.authorId,
        };
      }),
    };
  }

  let finalStage: BacotanView['finalStage'];
  if (
    state.finalPrompt &&
    (state.subPhase === 'final_write' ||
      state.subPhase === 'final_vote' ||
      state.subPhase === 'final_reveal')
  ) {
    const isReveal = state.subPhase === 'final_reveal';
    finalStage = {
      promptId: state.finalPrompt.id,
      promptText: state.finalPrompt.text,
      era: state.finalPrompt.era,
      hint: state.finalPrompt.hint,
      myMedals: state.finalVotes.get(viewer.id),
      votedPlayerIds: Array.from(state.finalVotes.keys()),
      entries: state.finalEntries.map((entry) => {
        const author = room.participants.get(entry.authorId);
        if (!isReveal) {
          return {
            entryId: entry.entryId,
            text: entry.text,
            isMine: entry.authorId === viewer.id,
          };
        }
        return {
          entryId: entry.entryId,
          text: entry.text,
          authorId: entry.authorId,
          authorName: author?.name ?? 'Pemain',
          authorAvatar: author?.avatar,
          isMine: entry.authorId === viewer.id,
          goldCount: entry.goldCount,
          silverCount: entry.silverCount,
          bronzeCount: entry.bronzeCount,
          totalPoints: entry.pointsEarned,
        };
      }),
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
    gameId: 'bacotan',
    subPhase: state.subPhase,
    round: state.round,
    mcComment: state.mcComment,
    submittedPlayerIds,
    myPrompts,
    matchupIndex: state.currentMatchupIndex,
    totalMatchups: state.matchups.length,
    currentMatchup,
    finalStage,
    scoreboard,
  };
}

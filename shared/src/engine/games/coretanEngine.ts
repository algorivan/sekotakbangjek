import type {
  ContentRating,
  CoretanView,
  CustomPrompt,
  EraFilter,
  EraTag,
  PodiumArtworkItem,
  ScoreboardEntry,
} from '../../types.js';
import {
  CORETAN_FINAL_PROMPTS,
  CORETAN_PROMPTS,
  MC_COMMENTS_CORETAN,
  type CoretanFinalPromptItem,
  type CoretanPromptItem,
} from '../content/coretanPrompts.js';
import {
  generateBotDrawingDataUrl,
  generateTimeoutFallbackDrawingDataUrl,
} from '../content/botDrawingArt.js';
import { sanitizePlayerText } from '../content/profanityFilter.js';
import { shortId } from '../uuid.js';
import type { InternalParticipant, InternalRoom } from '../room/types.js';
import { pickRandom } from '../room/botEngine.js';

export interface CoretanSubmission {
  title: string;
  imageDataUrl: string;
}

export interface CoretanMatchup {
  promptId: string;
  promptText: string;
  era: EraTag;
  category: string;
  titlePlaceholder: string;
  botTitles: string[];
  authorIds: string[]; // 2 players (1v1) or 3 players (Trio Duel when odd player count)
  submissions: Map<string, CoretanSubmission>; // playerId -> submission
  optionOrder: Array<{ optionId: string; authorId: string }>;
  playerVotes: Map<string, string>; // voterPlayerId -> optionId
  audienceVotes: Map<string, string>; // audienceParticipantId -> optionId
  scored: boolean;
  pointsByAuthor: Map<string, number>;
  sapuBersihAuthorId?: string;
}

export interface CoretanFinalEntry {
  entryId: string;
  authorId: string;
  title: string;
  imageDataUrl: string;
  goldCount: number;
  silverCount: number;
  bronzeCount: number;
  pointsEarned: number;
}

export interface CoretanState {
  subPhase: CoretanView['subPhase'];
  round: 1 | 2 | 3;
  matchups: CoretanMatchup[];
  currentMatchupIndex: number;
  finalPrompt: CoretanFinalPromptItem | null;
  finalSubmissions: Map<string, CoretanSubmission>; // playerId -> submission
  finalEntries: CoretanFinalEntry[];
  finalVotes: Map<string, { gold?: string; silver?: string; bronze?: string }>;
  finalScored: boolean;
  archivedGallery: PodiumArtworkItem[];
  mcComment: string;
  roundStartScores: Map<string, number>;
}

const DATA_URL_RE = /^data:image\/(webp|png|jpeg|svg\+xml);base64,[A-Za-z0-9+/=]+$/;
const MAX_DRAWING_DATA_URL_LENGTH = 120_000;

export function validateDrawingDataUrl(dataUrl: string): boolean {
  if (typeof dataUrl !== 'string') return false;
  if (dataUrl.length < 32 || dataUrl.length > MAX_DRAWING_DATA_URL_LENGTH) return false;
  return DATA_URL_RE.test(dataUrl);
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

function getEligiblePrompts(
  eraFilter: EraFilter,
  rating: ContentRating,
  customPrompts: CustomPrompt[],
  usedIds: Set<string>
): CoretanPromptItem[] {
  const customItems: CoretanPromptItem[] = customPrompts
    .filter((c) => c.gameId === 'coretan')
    .filter((c) => (rating === 'aman' ? c.rating === 'aman' : true))
    .map((c) => ({
      id: c.id,
      era: c.era,
      rating: c.rating,
      category: 'Custom Lobby',
      text: c.prompt,
      titlePlaceholder: 'Tulis judul karya paling kocak...',
      botTitles: ['Karya Custom Legendaris', 'Masterpiece Dadakan', 'Sketsa Billing Warnet'],
    }));

  const bank = CORETAN_PROMPTS.filter((p) => {
    if (rating === 'aman' && p.rating === 'pedas') return false;
    if (eraFilter !== 'all' && p.era !== eraFilter) return false;
    return true;
  });

  const combined = [...customItems, ...shuffle(bank)];
  const unused = combined.filter((p) => !usedIds.has(p.id));
  if (unused.length >= 4) return unused;

  const relaxed = CORETAN_PROMPTS.filter((p) => (rating === 'aman' ? p.rating === 'aman' : true));
  return [...unused, ...shuffle(relaxed)];
}

export function createCoretanState(room: InternalRoom): CoretanState {
  const rating = room.settings.contentRating;
  const players = getActivePlayers(room);
  return {
    subPhase: 'intro',
    round: 1,
    matchups: [],
    currentMatchupIndex: 0,
    finalPrompt: null,
    finalSubmissions: new Map(),
    finalEntries: [],
    finalVotes: new Map(),
    finalScored: false,
    archivedGallery: [],
    mcComment: MC_COMMENTS_CORETAN[rating].intro,
    roundStartScores: new Map(players.map((p) => [p.id, p.score])),
  };
}

/**
 * Pairs players so each player draws exactly 1 artwork per round.
 * Even player counts -> 1v1 duels. Odd counts (>=3) -> 1v1 duels + one 3-way Trio Duel.
 */
export function prepareCoretanRound(
  room: InternalRoom,
  state: CoretanState,
  round: 1 | 2 | 3
): void {
  const players = getActivePlayers(room);
  const rating = room.settings.contentRating;
  state.round = round;
  state.roundStartScores = new Map(players.map((p) => [p.id, p.score]));

  if (round === 3) {
    const eligibleFinals = CORETAN_FINAL_PROMPTS.filter((p) => {
      if (rating === 'aman' && p.rating === 'pedas') return false;
      if (room.settings.eraFilter !== 'all' && p.era !== room.settings.eraFilter) return false;
      return true;
    });
    const pool =
      eligibleFinals.length > 0
        ? eligibleFinals
        : CORETAN_FINAL_PROMPTS.filter((p) => (rating === 'aman' ? p.rating === 'aman' : true));
    const unused = pool.filter((p) => !room.usedPromptIds.has(p.id));
    const chosen = pickRandom(unused.length > 0 ? unused : pool);
    room.usedPromptIds.add(chosen.id);

    state.finalPrompt = chosen;
    state.finalSubmissions = new Map();
    state.finalEntries = [];
    state.finalVotes = new Map();
    state.finalScored = false;
    state.subPhase = 'final_draw';
    state.mcComment = MC_COMMENTS_CORETAN[rating].finalIntro;
    return;
  }

  const shuffledPlayers = shuffle(players);
  const groups: string[][] = [];

  if (shuffledPlayers.length === 2) {
    groups.push([shuffledPlayers[0].id, shuffledPlayers[1].id]);
  } else if (shuffledPlayers.length % 2 === 1) {
    // Pair first n-3 players into 1v1 duels, last 3 into a Trio Duel
    for (let i = 0; i < shuffledPlayers.length - 3; i += 2) {
      groups.push([shuffledPlayers[i].id, shuffledPlayers[i + 1].id]);
    }
    const n = shuffledPlayers.length;
    groups.push([shuffledPlayers[n - 3].id, shuffledPlayers[n - 2].id, shuffledPlayers[n - 1].id]);
  } else {
    for (let i = 0; i < shuffledPlayers.length; i += 2) {
      groups.push([shuffledPlayers[i].id, shuffledPlayers[i + 1].id]);
    }
  }

  const prompts = getEligiblePrompts(
    room.settings.eraFilter,
    rating,
    room.customPrompts,
    room.usedPromptIds
  );

  state.matchups = groups.map((authorIds, idx) => {
    const prompt = prompts[idx % prompts.length];
    room.usedPromptIds.add(prompt.id);
    const promptId = `${prompt.id}-r${round}-${idx}`;
    const order = shuffle(
      authorIds.map((authorId) => ({
        optionId: shortId('copt'),
        authorId,
      }))
    );

    return {
      promptId,
      promptText: prompt.text,
      era: prompt.era,
      category: prompt.category,
      titlePlaceholder: prompt.titlePlaceholder,
      botTitles: prompt.botTitles,
      authorIds,
      submissions: new Map(),
      optionOrder: order,
      playerVotes: new Map(),
      audienceVotes: new Map(),
      scored: false,
      pointsByAuthor: new Map(),
    };
  });

  state.currentMatchupIndex = 0;
  state.subPhase = 'draw';
  state.mcComment = MC_COMMENTS_CORETAN[rating].draw;
}

export function generateBotCoretanSubmission(
  participant: InternalParticipant,
  promptId: string,
  botTitles: string[],
  usedTitles: Set<string>
): CoretanSubmission {
  const freshTitles = botTitles.filter((t) => !usedTitles.has(t.trim().toLowerCase()));
  const title =
    freshTitles.length > 0
      ? pickRandom(freshTitles)
      : botTitles.length > 0
        ? pickRandom(botTitles)
        : `Karya ${participant.name}`;

  const imageDataUrl = generateBotDrawingDataUrl(
    participant.botPersonaId,
    `${promptId}:${participant.id}`,
    title
  );
  return { title, imageDataUrl };
}

export function submitCoretanDrawing(
  room: InternalRoom,
  state: CoretanState,
  playerId: string,
  promptId: string,
  rawTitle: string,
  imageDataUrl: string
): { ok: boolean; error?: string; allDone?: boolean } {
  const cleanTitle = sanitizePlayerText(rawTitle, room.settings.contentRating).slice(0, 48);
  if (!cleanTitle) {
    return { ok: false, error: 'Kasih judul dulu buat karya gambarnya!' };
  }
  if (!validateDrawingDataUrl(imageDataUrl)) {
    return { ok: false, error: 'Format gambar tidak valid atau ukuran file terlalu besar.' };
  }

  if (state.subPhase === 'final_draw') {
    if (!state.finalPrompt) {
      return { ok: false, error: 'Soal final belum siap.' };
    }
    if (state.finalSubmissions.has(playerId)) {
      return { ok: false, error: 'Karya final lo sudah dikunci!' };
    }
    state.finalSubmissions.set(playerId, { title: cleanTitle, imageDataUrl });
    const p = room.participants.get(playerId);
    if (p) {
      p.stats.coretanWorksCreated += 1;
      if (state.finalSubmissions.size === 1) p.stats.fastestSubmitCount += 1;
    }
    const players = getActivePlayers(room);
    return { ok: true, allDone: players.every((pl) => state.finalSubmissions.has(pl.id)) };
  }

  if (state.subPhase !== 'draw') {
    return { ok: false, error: 'Fase menggambar sudah ditutup.' };
  }

  const matchup = state.matchups.find((m) => m.promptId === promptId);
  if (!matchup) {
    return { ok: false, error: 'Soal gambar tidak ditemukan.' };
  }
  if (!matchup.authorIds.includes(playerId)) {
    return { ok: false, error: 'Soal ini bukan jatah kanvas lo.' };
  }
  if (matchup.submissions.has(playerId)) {
    return { ok: false, error: 'Karya untuk soal ini sudah terkirim.' };
  }

  matchup.submissions.set(playerId, { title: cleanTitle, imageDataUrl });
  const totalSubmitted = state.matchups.reduce((acc, m) => acc + m.submissions.size, 0);
  const p = room.participants.get(playerId);
  if (p) {
    p.stats.coretanWorksCreated += 1;
    if (totalSubmitted === 1) p.stats.fastestSubmitCount += 1;
  }

  const allDone = state.matchups.every((m) => m.authorIds.every((aid) => m.submissions.has(aid)));
  return { ok: true, allDone };
}

export function fillMissingCoretanDrawings(room: InternalRoom, state: CoretanState): void {
  if (state.subPhase === 'final_draw' && state.finalPrompt) {
    const players = getActivePlayers(room);
    const usedTitles = new Set(
      Array.from(state.finalSubmissions.values()).map((s) => s.title.toLowerCase())
    );
    for (const p of players) {
      if (!state.finalSubmissions.has(p.id)) {
        if (p.isBot) {
          const sub = generateBotCoretanSubmission(
            p,
            state.finalPrompt.id,
            state.finalPrompt.botTitles,
            usedTitles
          );
          usedTitles.add(sub.title.toLowerCase());
          state.finalSubmissions.set(p.id, sub);
        } else {
          state.finalSubmissions.set(p.id, {
            title: 'Ketiduran di Depan Kanvas',
            imageDataUrl: generateTimeoutFallbackDrawingDataUrl(p.name),
          });
        }
      }
    }

    state.finalEntries = shuffle(
      players.map((p) => {
        const sub = state.finalSubmissions.get(p.id)!;
        return {
          entryId: shortId('cfe'),
          authorId: p.id,
          title: sub.title,
          imageDataUrl: sub.imageDataUrl,
          goldCount: 0,
          silverCount: 0,
          bronzeCount: 0,
          pointsEarned: 0,
        };
      })
    );
    return;
  }

  const usedTitles = new Set<string>();
  for (const m of state.matchups) {
    for (const sub of m.submissions.values()) usedTitles.add(sub.title.toLowerCase());
  }

  for (const m of state.matchups) {
    for (const aid of m.authorIds) {
      if (!m.submissions.has(aid)) {
        const participant = room.participants.get(aid);
        if (participant?.isBot) {
          const sub = generateBotCoretanSubmission(participant, m.promptId, m.botTitles, usedTitles);
          usedTitles.add(sub.title.toLowerCase());
          m.submissions.set(aid, sub);
        } else {
          m.submissions.set(aid, {
            title: 'Kehabisan Billing Gambar',
            imageDataUrl: generateTimeoutFallbackDrawingDataUrl(participant?.name ?? 'Pemain'),
          });
        }
      }
    }
  }
}

export function getEligibleCoretanVoters(
  room: InternalRoom,
  state: CoretanState
): InternalParticipant[] {
  const matchup = state.matchups[state.currentMatchupIndex];
  if (!matchup) return [];
  const players = getActivePlayers(room);
  const nonAuthors = players.filter((p) => !matchup.authorIds.includes(p.id));
  if (nonAuthors.length > 0) return nonAuthors;
  // In 2-player (1v1) or 3-player (Trio) rooms, authors vote for opponents only
  return players;
}

export function submitCoretanVote(
  room: InternalRoom,
  state: CoretanState,
  participant: InternalParticipant,
  optionId: string
): { ok: boolean; error?: string; allDone?: boolean } {
  if (state.subPhase !== 'vote') {
    return { ok: false, error: 'Fase voting pameran sudah selesai.' };
  }
  const matchup = state.matchups[state.currentMatchupIndex];
  if (!matchup) return { ok: false, error: 'Duel gambar tidak ditemukan.' };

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
  const nonAuthorsExist = players.some((p) => !matchup.authorIds.includes(p.id));
  const isAuthor = matchup.authorIds.includes(participant.id);

  if (isAuthor && nonAuthorsExist) {
    return { ok: false, error: 'Karya lo lagi diadu — duduk manis aja jangan vote!' };
  }
  if (validOption.authorId === participant.id) {
    return { ok: false, error: 'Gak boleh vote karya gambar sendiri dong!' };
  }

  matchup.playerVotes.set(participant.id, optionId);
  const eligible = getEligibleCoretanVoters(room, state);
  const allDone = eligible.every((p) => matchup.playerVotes.has(p.id));
  return { ok: true, allDone };
}

export function scoreCurrentCoretanMatchup(room: InternalRoom, state: CoretanState): void {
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

  const weightedTotals = new Map<string, number>();
  let totalWeight = matchup.playerVotes.size;
  for (const opt of matchup.optionOrder) {
    weightedTotals.set(opt.optionId, counts.get(opt.optionId) ?? 0);
  }

  // Audience collective vote adds +1 weight to the sole audience favorite
  if (matchup.audienceVotes.size > 0) {
    let topOptId: string | null = null;
    let topAud = -1;
    let tied = false;
    for (const opt of matchup.optionOrder) {
      const a = audienceCounts.get(opt.optionId) ?? 0;
      if (a > topAud) {
        topAud = a;
        topOptId = opt.optionId;
        tied = false;
      } else if (a === topAud) {
        tied = true;
      }
    }
    if (topOptId && !tied && topAud > 0) {
      weightedTotals.set(topOptId, (weightedTotals.get(topOptId) ?? 0) + 1);
      totalWeight += 1;
    }
  }

  const rating = room.settings.contentRating;
  let maxPts = -1;

  for (const opt of matchup.optionOrder) {
    const votes = weightedTotals.get(opt.optionId) ?? 0;
    const share = totalWeight > 0 ? votes / totalWeight : 1 / matchup.optionOrder.length;
    let pts = Math.round((share * basePot) / 10) * 10;

    const isSapuBersih = totalWeight >= 2 && votes === totalWeight;
    if (isSapuBersih) {
      pts += 500;
      matchup.sapuBersihAuthorId = opt.authorId;
      state.mcComment = MC_COMMENTS_CORETAN[rating].sapuBersih;
    }

    if (pts > maxPts) maxPts = pts;
    matchup.pointsByAuthor.set(opt.authorId, pts);

    const author = room.participants.get(opt.authorId);
    if (author) {
      author.score += pts;
      author.stats.coretanVotesReceived +=
        (counts.get(opt.optionId) ?? 0) + (audienceCounts.get(opt.optionId) ?? 0);
      if (isSapuBersih) {
        author.stats.coretanSapuBersihCount += 1;
        author.stats.sapuBersihCount += 1;
      }
    }
  }

  if (!matchup.sapuBersihAuthorId) {
    state.mcComment =
      rating === 'pedas'
        ? 'Hasil pameran keluar! Ada mahakarya, ada yang cocok jadi stiker WA!'
        : 'Hasil voting pameran keluar! Semua karyanya kreatif dan bikin senyum!';
  }

  // Archive artworks into gallery for Podium showcase & PNG download
  for (const opt of matchup.optionOrder) {
    const sub = matchup.submissions.get(opt.authorId);
    const author = room.participants.get(opt.authorId);
    const pts = matchup.pointsByAuthor.get(opt.authorId) ?? 0;
    const totalVotes = (counts.get(opt.optionId) ?? 0) + (audienceCounts.get(opt.optionId) ?? 0);
    if (sub && author) {
      state.archivedGallery.push({
        id: `${matchup.promptId}-${opt.authorId}`,
        round: state.round,
        promptText: matchup.promptText,
        category: matchup.category,
        title: sub.title,
        imageDataUrl: sub.imageDataUrl,
        authorId: author.id,
        authorName: author.name,
        authorAvatar: author.avatar,
        votes: totalVotes,
        pointsEarned: pts,
        isWinner: pts > 0 && pts === maxPts,
        isSapuBersih: matchup.sapuBersihAuthorId === opt.authorId,
      });
    }
  }

  matchup.scored = true;
}

export function submitCoretanFinalVote(
  room: InternalRoom,
  state: CoretanState,
  participant: InternalParticipant,
  medals: { gold?: string; silver?: string; bronze?: string }
): { ok: boolean; error?: string; allDone?: boolean } {
  if (state.subPhase !== 'final_vote') {
    return { ok: false, error: 'Voting Pameran Akbar sudah selesai.' };
  }
  if (participant.role === 'host_tv') {
    return { ok: false, error: 'Host TV tidak ikut vote.' };
  }

  const validIds = new Set(state.finalEntries.map((e) => e.entryId));
  const mine = state.finalEntries.find((e) => e.authorId === participant.id)?.entryId;

  const picked = [medals.gold, medals.silver, medals.bronze].filter(Boolean) as string[];
  if (picked.length === 0) {
    return { ok: false, error: 'Pilih minimal 1 karya lawan untuk dikasih medali!' };
  }

  for (const id of picked) {
    if (!validIds.has(id)) return { ok: false, error: 'Pilihan medali tidak valid.' };
    if (participant.role === 'player' && id === mine) {
      return { ok: false, error: 'Gak boleh kasih medali ke karya sendiri ya!' };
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

export function scoreCoretanFinal(room: InternalRoom, state: CoretanState): void {
  if (state.finalScored) return;

  const byId = new Map(state.finalEntries.map((e) => [e.entryId, e]));

  for (const [voterId, medals] of state.finalVotes.entries()) {
    const voter = room.participants.get(voterId);
    const mult = voter?.role === 'audience' ? 0.5 : 1;

    if (medals.gold && byId.has(medals.gold)) {
      const entry = byId.get(medals.gold)!;
      entry.goldCount += 1;
      entry.pointsEarned += Math.round(600 * mult);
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
      author.stats.coretanVotesReceived += entry.goldCount + entry.silverCount + entry.bronzeCount;
    }
  }

  state.finalEntries.sort((a, b) => b.pointsEarned - a.pointsEarned);
  const topFinalPts = state.finalEntries[0]?.pointsEarned ?? 0;

  if (state.finalPrompt) {
    for (const entry of state.finalEntries) {
      const author = room.participants.get(entry.authorId);
      if (author) {
        state.archivedGallery.push({
          id: `${state.finalPrompt.id}-${entry.authorId}`,
          round: 3,
          promptText: state.finalPrompt.text,
          category: 'PAMERAN AKBAR 2X',
          title: entry.title,
          imageDataUrl: entry.imageDataUrl,
          authorId: author.id,
          authorName: author.name,
          authorAvatar: author.avatar,
          votes: entry.goldCount + entry.silverCount + entry.bronzeCount,
          pointsEarned: entry.pointsEarned,
          isWinner: topFinalPts > 0 && entry.pointsEarned === topFinalPts,
          isSapuBersih: false,
        });
      }
    }
  }

  state.finalScored = true;
  state.mcComment =
    room.settings.contentRating === 'pedas'
      ? 'Poin medali 2X sudah dibagi! Semua mahakarya siap masuk Galeri Podium!'
      : 'Pameran Akbar selesai! Semua karya keren siap dilihat dan di-download di Podium.';
}

export function collectCoretanGallery(state: CoretanState): PodiumArtworkItem[] {
  return [...state.archivedGallery].sort((a, b) => {
    if (Number(b.isSapuBersih) !== Number(a.isSapuBersih)) {
      return Number(b.isSapuBersih) - Number(a.isSapuBersih);
    }
    if (b.pointsEarned !== a.pointsEarned) return b.pointsEarned - a.pointsEarned;
    return b.round - a.round;
  });
}

export function buildCoretanView(
  room: InternalRoom,
  state: CoretanState,
  viewer: InternalParticipant
): CoretanView {
  const players = getActivePlayers(room);

  let myPrompt: CoretanView['myPrompt'];
  if (state.subPhase === 'final_draw' && state.finalPrompt) {
    const sub = state.finalSubmissions.get(viewer.id);
    myPrompt = {
      promptId: state.finalPrompt.id,
      text: state.finalPrompt.text,
      era: state.finalPrompt.era,
      category: 'PAMERAN AKBAR (POIN 2X)',
      titlePlaceholder: state.finalPrompt.titlePlaceholder,
      submitted: Boolean(sub),
      myTitle: sub?.title,
      myImageDataUrl: sub?.imageDataUrl,
    };
  } else {
    const assigned = state.matchups.find((m) => m.authorIds.includes(viewer.id));
    if (assigned) {
      const sub = assigned.submissions.get(viewer.id);
      myPrompt = {
        promptId: assigned.promptId,
        text: assigned.promptText,
        era: assigned.era,
        category: assigned.category,
        titlePlaceholder: assigned.titlePlaceholder,
        submitted: Boolean(sub),
        myTitle: sub?.title,
        myImageDataUrl: sub?.imageDataUrl,
      };
    }
  }

  const submittedPlayerIds =
    state.subPhase === 'final_draw'
      ? Array.from(state.finalSubmissions.keys())
      : players
          .filter((p) => {
            const assigned = state.matchups.find((m) => m.authorIds.includes(p.id));
            return assigned ? assigned.submissions.has(p.id) : false;
          })
          .map((p) => p.id);

  let currentMatchup: CoretanView['currentMatchup'];
  const activeMatchup = state.matchups[state.currentMatchupIndex];
  if (activeMatchup && (state.subPhase === 'vote' || state.subPhase === 'reveal')) {
    const isReveal = state.subPhase === 'reveal';
    const isAuthor = activeMatchup.authorIds.includes(viewer.id);
    const nonAuthorsExist = players.some((p) => !activeMatchup.authorIds.includes(p.id));
    const canVote =
      viewer.role === 'audience' ||
      (viewer.role === 'player' && (!isAuthor || !nonAuthorsExist));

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
        const sub = activeMatchup.submissions.get(opt.authorId);
        const title = sub?.title ?? 'Karya Misterius';
        const imageDataUrl = sub?.imageDataUrl ?? '';

        if (!isReveal) {
          return { optionId: opt.optionId, title, imageDataUrl };
        }

        const voterNames = Array.from(activeMatchup.playerVotes.entries())
          .filter(([, votedOpt]) => votedOpt === opt.optionId)
          .map(([vid]) => room.participants.get(vid)?.name ?? 'Pemain');
        const audCount = Array.from(activeMatchup.audienceVotes.values()).filter(
          (v) => v === opt.optionId
        ).length;

        return {
          optionId: opt.optionId,
          title,
          imageDataUrl,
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

  let finalStage: CoretanView['finalStage'];
  if (
    state.finalPrompt &&
    (state.subPhase === 'final_draw' ||
      state.subPhase === 'final_vote' ||
      state.subPhase === 'final_reveal')
  ) {
    const isReveal = state.subPhase === 'final_reveal';
    finalStage = {
      promptId: state.finalPrompt.id,
      promptText: state.finalPrompt.text,
      era: state.finalPrompt.era,
      hint: state.finalPrompt.hint,
      titlePlaceholder: state.finalPrompt.titlePlaceholder,
      myMedals: state.finalVotes.get(viewer.id),
      votedPlayerIds: Array.from(state.finalVotes.keys()),
      entries: state.finalEntries.map((entry) => {
        const author = room.participants.get(entry.authorId);
        if (!isReveal) {
          return {
            entryId: entry.entryId,
            title: entry.title,
            imageDataUrl: entry.imageDataUrl,
            isMine: entry.authorId === viewer.id,
          };
        }
        return {
          entryId: entry.entryId,
          title: entry.title,
          imageDataUrl: entry.imageDataUrl,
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
    gameId: 'coretan',
    subPhase: state.subPhase,
    round: state.round,
    mcComment: state.mcComment,
    submittedPlayerIds,
    myPrompt,
    matchupIndex: state.currentMatchupIndex,
    totalMatchups: state.matchups.length,
    currentMatchup,
    finalStage,
    scoreboard,
  };
}

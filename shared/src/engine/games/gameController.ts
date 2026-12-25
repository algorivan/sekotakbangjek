import type {
  ActiveGameView,
  AwardCard,
  GameId,
  PodiumView,
  RoomStateView,
  TimerSpeed,
} from '../../types.js';
import { MC_COMMENTS } from '../content/bacotanPrompts.js';
import { MC_COMMENTS_CORETAN } from '../content/coretanPrompts.js';
import {
  buildBacotanView,
  createBacotanState,
  fillMissingBacotanAnswers,
  getEligibleVotersForCurrentMatchup,
  prepareBacotanRound,
  scoreBacotanFinal,
  scoreCurrentBacotanMatchup,
  submitBacotanAnswer,
  submitBacotanFinalVote,
  submitBacotanVote,
  type BacotanState,
} from './bacotanEngine.js';
import {
  buildNgibulView,
  createNgibulState,
  finalizeNgibulOptions,
  prepareNgibulRound,
  scoreCurrentNgibulQuestion,
  submitNgibulLie,
  submitNgibulNgakak,
  submitNgibulVote,
  type NgibulState,
} from './ngibulEngine.js';
import {
  buildLinimasaView,
  createLinimasaState,
  finalizeMissingWagers,
  getPlayerWagerBounds,
  prepareLinimasaRound,
  scoreCurrentLinimasaOrder,
  scoreCurrentLinimasaYear,
  scoreLinimasaFinal,
  submitLinimasaFinalAnswer,
  submitLinimasaOrder,
  submitLinimasaWager,
  submitLinimasaYear,
  type LinimasaState,
} from './linimasaEngine.js';
import {
  buildCoretanView,
  collectCoretanGallery,
  createCoretanState,
  fillMissingCoretanDrawings,
  generateBotCoretanSubmission,
  getEligibleCoretanVoters,
  prepareCoretanRound,
  scoreCoretanFinal,
  scoreCurrentCoretanMatchup,
  submitCoretanDrawing,
  submitCoretanFinalVote,
  submitCoretanVote,
  type CoretanState,
} from './coretanEngine.js';
import {
  generateBotBacotanAnswer,
  generateBotNgibulLie,
  generateBotOrderGuess,
  generateBotWager,
  generateBotYearGuess,
  getBotPersona,
  pickRandom,
} from '../room/botEngine.js';
import {
  createEmptyStats,
  toPublicParticipant,
  type InternalParticipant,
  type InternalRoom,
} from '../room/types.js';

export interface GameTimerProfile {
  introMs: number;
  writeMs: number;
  drawMs: number;
  voteMs: number;
  revealMs: number;
  scoreboardMs: number;
  yearMs: number;
  orderMs: number;
  wagerMs: number;
  botDelayRangeMs: [number, number];
}

export function getTimerProfile(speed: TimerSpeed): GameTimerProfile {
  if (speed === 'santai') {
    return {
      introMs: 3800,
      writeMs: 65000,
      drawMs: 95000,
      voteMs: 30000,
      revealMs: 6500,
      scoreboardMs: 5500,
      yearMs: 32000,
      orderMs: 45000,
      wagerMs: 25000,
      botDelayRangeMs: [1800, 5200],
    };
  }
  if (speed === 'ngebut') {
    return {
      introMs: 2500,
      writeMs: 30000,
      drawMs: 45000,
      voteMs: 16000,
      revealMs: 4500,
      scoreboardMs: 4000,
      yearMs: 16000,
      orderMs: 24000,
      wagerMs: 15000,
      botDelayRangeMs: [900, 2600],
    };
  }
  return {
    introMs: 3200,
    writeMs: 48000,
    drawMs: 70000,
    voteMs: 24000,
    revealMs: 5500,
    scoreboardMs: 5000,
    yearMs: 24000,
    orderMs: 35000,
    wagerMs: 20000,
    botDelayRangeMs: [1400, 4200],
  };
}

export class GameController {
  private readonly onRoomChanged: (room: InternalRoom) => void;
  public testFastMode = false;

  constructor(onRoomChanged: (room: InternalRoom) => void) {
    this.onRoomChanged = onRoomChanged;
  }

  public clearRoomTimers(room: InternalRoom): void {
    if (room.activeTimer) {
      clearTimeout(room.activeTimer);
      room.activeTimer = null;
    }
    for (const bt of room.botTimers) {
      clearTimeout(bt);
    }
    room.botTimers = [];
    room.phaseEndsAt = null;
  }

  private getProfile(room: InternalRoom): GameTimerProfile {
    if (this.testFastMode) {
      return {
        introMs: 60,
        writeMs: 3000,
        drawMs: 3000,
        voteMs: 3000,
        revealMs: 80,
        scoreboardMs: 80,
        yearMs: 3000,
        orderMs: 3000,
        wagerMs: 3000,
        botDelayRangeMs: [20, 60],
      };
    }
    return getTimerProfile(room.settings.timerSpeed);
  }

  private schedulePhase(room: InternalRoom, durationMs: number, nextFn: () => void): void {
    this.clearRoomTimers(room);
    room.phaseEndsAt = Date.now() + durationMs;
    room.activeTimer = setTimeout(() => {
      room.activeTimer = null;
      room.phaseEndsAt = null;
      nextFn();
    }, durationMs);
  }

  private scheduleBot(room: InternalRoom, fn: () => void): void {
    const [min, max] = this.getProfile(room).botDelayRangeMs;
    const delay = Math.floor(min + Math.random() * (max - min));
    const t = setTimeout(() => {
      fn();
    }, delay);
    room.botTimers.push(t);
  }

  private getActivePlayers(room: InternalRoom): InternalParticipant[] {
    return Array.from(room.participants.values()).filter((p) => p.role === 'player');
  }

  private getActiveGameId(room: InternalRoom): GameId {
    return room.marathonQueue[room.marathonIndex] ?? room.settings.gameId;
  }

  /* ===================== LIFECYCLE ENTRYPOINTS ===================== */

  public startGame(room: InternalRoom): { ok: boolean; error?: string } {
    const players = this.getActivePlayers(room);
    if (players.length < 2) {
      return { ok: false, error: 'Minimal butuh 2 pemain aktif! Tambah teman atau klik "+ Tambah Bot".' };
    }

    // Reset scores & stats for a fresh session
    for (const p of players) {
      p.score = 0;
      p.roundDelta = 0;
      p.marathonScore = 0;
      p.stats = createEmptyStats();
    }

    room.usedPromptIds.clear();
    room.podium = null;

    if (room.settings.playFormat === 'marathon') {
      room.marathonQueue = ['bacotan', 'ngibul', 'coretan', 'linimasa'];
      room.marathonIndex = 0;
    } else {
      room.marathonQueue = [room.settings.gameId];
      room.marathonIndex = 0;
    }

    this.launchCurrentGameInQueue(room);
    return { ok: true };
  }

  public launchCurrentGameInQueue(room: InternalRoom): void {
    const players = this.getActivePlayers(room);
    for (const p of players) {
      p.score = 0;
      p.roundDelta = 0;
    }

    room.phase = 'playing';
    room.podium = null;
    room.bacotanState = null;
    room.ngibulState = null;
    room.linimasaState = null;
    room.coretanState = null;

    const gameId = this.getActiveGameId(room);
    const profile = this.getProfile(room);

    if (gameId === 'bacotan') {
      const state = createBacotanState(room);
      room.bacotanState = state;
      this.schedulePhase(room, profile.introMs, () => this.startBacotanRound(room, 1));
    } else if (gameId === 'ngibul') {
      const state = createNgibulState(room);
      room.ngibulState = state;
      this.schedulePhase(room, profile.introMs, () => this.startNgibulRound(room, 1));
    } else if (gameId === 'coretan') {
      const state = createCoretanState(room);
      room.coretanState = state;
      this.schedulePhase(room, profile.introMs, () => this.startCoretanRound(room, 1));
    } else {
      const state = createLinimasaState(room);
      room.linimasaState = state;
      this.schedulePhase(room, profile.introMs, () => this.startLinimasaRound(room, 1));
    }

    this.onRoomChanged(room);
  }

  public returnToLobby(room: InternalRoom): void {
    this.clearRoomTimers(room);
    room.phase = 'lobby';
    room.bacotanState = null;
    room.ngibulState = null;
    room.linimasaState = null;
    room.coretanState = null;
    room.podium = null;
    for (const p of room.participants.values()) {
      p.score = 0;
      p.marathonScore = 0;
    }
    this.onRoomChanged(room);
  }

  public hostAdvancePhase(room: InternalRoom): { ok: boolean; error?: string } {
    if (room.phase === 'podium') {
      if (room.podium && !room.podium.isMarathonFinal && room.podium.nextMarathonGame) {
        room.marathonIndex += 1;
        this.launchCurrentGameInQueue(room);
        return { ok: true };
      }
      this.returnToLobby(room);
      return { ok: true };
    }

    if (room.phase !== 'playing') {
      return { ok: false, error: 'Game belum berjalan.' };
    }

    const gameId = this.getActiveGameId(room);
    if (gameId === 'bacotan' && room.bacotanState) {
      this.advanceBacotan(room, room.bacotanState as BacotanState);
      return { ok: true };
    }
    if (gameId === 'ngibul' && room.ngibulState) {
      this.advanceNgibul(room, room.ngibulState as NgibulState);
      return { ok: true };
    }
    if (gameId === 'linimasa' && room.linimasaState) {
      this.advanceLinimasa(room, room.linimasaState as LinimasaState);
      return { ok: true };
    }
    if (gameId === 'coretan' && room.coretanState) {
      this.advanceCoretan(room, room.coretanState as CoretanState);
      return { ok: true };
    }

    return { ok: false, error: 'Tidak ada fase aktif.' };
  }

  /* ===================== BACOTAN FLOW ===================== */

  private startBacotanRound(room: InternalRoom, round: 1 | 2 | 3): void {
    const state = room.bacotanState as BacotanState | null;
    if (!state) return;

    prepareBacotanRound(room, state, round);
    const profile = this.getProfile(room);

    this.schedulePhase(room, profile.writeMs, () => this.finishBacotanWrite(room));
    this.scheduleBacotanBotWrites(room, state);
    this.onRoomChanged(room);
  }

  private scheduleBacotanBotWrites(room: InternalRoom, state: BacotanState): void {
    const bots = this.getActivePlayers(room).filter((p) => p.isBot);
    const used = new Set<string>();

    for (const bot of bots) {
      this.scheduleBot(room, () => {
        if (room.bacotanState !== state) return;
        const persona = getBotPersona(bot.botPersonaId);
        if (state.subPhase === 'final_write' && state.finalPrompt) {
          const ans = generateBotBacotanAnswer(
            persona,
            room.settings.contentRating,
            true,
            used,
            state.finalPrompt.botReplies
          );
          used.add(ans.toLowerCase());
          const res = submitBacotanAnswer(room, state, bot.id, state.finalPrompt.id, ans);
          if (res.ok) {
            this.onRoomChanged(room);
            if (res.allDone) this.finishBacotanWrite(room);
          }
        } else if (state.subPhase === 'write') {
          const assigned = state.matchups.filter((m) => m.authorIds.includes(bot.id));
          let allDone = false;
          for (const m of assigned) {
            if (!m.answers.has(bot.id)) {
              const ans = generateBotBacotanAnswer(
                persona,
                room.settings.contentRating,
                false,
                used,
                m.botReplies
              );
              used.add(ans.toLowerCase());
              const res = submitBacotanAnswer(room, state, bot.id, m.promptId, ans);
              if (res.allDone) allDone = true;
            }
          }
          this.onRoomChanged(room);
          if (allDone) this.finishBacotanWrite(room);
        }
      });
    }
  }

  private finishBacotanWrite(room: InternalRoom): void {
    const state = room.bacotanState as BacotanState | null;
    if (!state || (state.subPhase !== 'write' && state.subPhase !== 'final_write')) return;

    fillMissingBacotanAnswers(room, state);

    if (state.subPhase === 'final_write') {
      state.subPhase = 'final_vote';
      state.mcComment =
        room.settings.contentRating === 'pedas'
          ? 'Bagi medali Emas, Perak, dan Perunggu buat bacotan paling gokil!'
          : 'Berikan medali Emas, Perak, dan Perunggu untuk jawaban favoritmu!';
      this.schedulePhase(room, this.getProfile(room).voteMs + 8000, () =>
        this.finishBacotanFinalVote(room)
      );
      this.scheduleBacotanBotFinalVotes(room, state);
      this.onRoomChanged(room);
      return;
    }

    state.currentMatchupIndex = 0;
    this.startBacotanMatchupVote(room, state);
  }

  private startBacotanMatchupVote(room: InternalRoom, state: BacotanState): void {
    state.subPhase = 'vote';
    state.mcComment = MC_COMMENTS.bacotan[room.settings.contentRating].vote;
    this.schedulePhase(room, this.getProfile(room).voteMs, () => this.finishBacotanMatchupVote(room));

    // Schedule bot votes
    const eligible = getEligibleVotersForCurrentMatchup(room, state).filter((p) => p.isBot);
    const matchup = state.matchups[state.currentMatchupIndex];
    if (matchup) {
      for (const bot of eligible) {
        this.scheduleBot(room, () => {
          if (room.bacotanState !== state || state.subPhase !== 'vote') return;
          const choices = matchup.optionOrder.filter((o) => o.authorId !== bot.id);
          const pick = pickRandom(choices.length > 0 ? choices : matchup.optionOrder);
          const res = submitBacotanVote(room, state, bot, pick.optionId);
          if (res.ok) {
            this.onRoomChanged(room);
            if (res.allDone) this.finishBacotanMatchupVote(room);
          }
        });
      }
    }

    this.onRoomChanged(room);
  }

  private finishBacotanMatchupVote(room: InternalRoom): void {
    const state = room.bacotanState as BacotanState | null;
    if (!state || state.subPhase !== 'vote') return;

    scoreCurrentBacotanMatchup(room, state);
    state.subPhase = 'reveal';
    this.schedulePhase(room, this.getProfile(room).revealMs, () => this.nextBacotanAfterReveal(room));
    this.onRoomChanged(room);
  }

  private nextBacotanAfterReveal(room: InternalRoom): void {
    const state = room.bacotanState as BacotanState | null;
    if (!state) return;

    if (state.currentMatchupIndex + 1 < state.matchups.length) {
      state.currentMatchupIndex += 1;
      this.startBacotanMatchupVote(room, state);
      return;
    }

    state.subPhase = 'scoreboard';
    state.mcComment = MC_COMMENTS.bacotan[room.settings.contentRating].scoreboard;
    this.schedulePhase(room, this.getProfile(room).scoreboardMs, () =>
      this.nextBacotanAfterScoreboard(room)
    );
    this.onRoomChanged(room);
  }

  private scheduleBacotanBotFinalVotes(room: InternalRoom, state: BacotanState): void {
    const bots = this.getActivePlayers(room).filter((p) => p.isBot);
    for (const bot of bots) {
      this.scheduleBot(room, () => {
        if (room.bacotanState !== state || state.subPhase !== 'final_vote') return;
        const others = state.finalEntries.filter((e) => e.authorId !== bot.id);
        const shuffled = [...others].sort(() => Math.random() - 0.5);
        const res = submitBacotanFinalVote(room, state, bot, {
          gold: shuffled[0]?.entryId,
          silver: shuffled[1]?.entryId,
          bronze: shuffled[2]?.entryId,
        });
        if (res.ok) {
          this.onRoomChanged(room);
          if (res.allDone) this.finishBacotanFinalVote(room);
        }
      });
    }
  }

  private finishBacotanFinalVote(room: InternalRoom): void {
    const state = room.bacotanState as BacotanState | null;
    if (!state || state.subPhase !== 'final_vote') return;

    scoreBacotanFinal(room, state);
    state.subPhase = 'final_reveal';
    this.schedulePhase(room, this.getProfile(room).revealMs + 2500, () =>
      this.completeCurrentMiniGame(room, 'bacotan')
    );
    this.onRoomChanged(room);
  }

  private nextBacotanAfterScoreboard(room: InternalRoom): void {
    const state = room.bacotanState as BacotanState | null;
    if (!state) return;
    if (state.round === 1) {
      this.startBacotanRound(room, 2);
    } else if (state.round === 2) {
      this.startBacotanRound(room, 3);
    } else {
      this.completeCurrentMiniGame(room, 'bacotan');
    }
  }

  private advanceBacotan(room: InternalRoom, state: BacotanState): void {
    switch (state.subPhase) {
      case 'intro':
        this.startBacotanRound(room, 1);
        break;
      case 'write':
      case 'final_write':
        this.finishBacotanWrite(room);
        break;
      case 'vote':
        this.finishBacotanMatchupVote(room);
        break;
      case 'reveal':
        this.nextBacotanAfterReveal(room);
        break;
      case 'final_vote':
        this.finishBacotanFinalVote(room);
        break;
      case 'final_reveal':
        this.completeCurrentMiniGame(room, 'bacotan');
        break;
      case 'scoreboard':
        this.nextBacotanAfterScoreboard(room);
        break;
    }
  }

  /* ===================== NGIBUL FLOW ===================== */

  private startNgibulRound(room: InternalRoom, round: 1 | 2 | 3): void {
    const state = room.ngibulState as NgibulState | null;
    if (!state) return;
    prepareNgibulRound(room, state, round);
    this.startNgibulLiePhase(room, state);
  }

  private startNgibulLiePhase(room: InternalRoom, state: NgibulState): void {
    state.subPhase = 'lie';
    const rating = room.settings.contentRating;
    state.mcComment =
      state.round === 3 ? MC_COMMENTS.ngibul[rating].finalIntro : MC_COMMENTS.ngibul[rating].lie;

    this.schedulePhase(room, this.getProfile(room).writeMs, () => this.finishNgibulLie(room));

    const q = state.questions[state.currentQuestionIndex];
    const bots = this.getActivePlayers(room).filter((p) => p.isBot);
    const used = new Set<string>();
    if (q) {
      used.add(q.fact.truth.toLowerCase());
      for (const bot of bots) {
        this.scheduleBot(room, () => {
          if (room.ngibulState !== state || state.subPhase !== 'lie') return;
          const lie = generateBotNgibulLie(
            getBotPersona(bot.botPersonaId),
            q.fact.systemDecoys,
            used
          );
          used.add(lie.toLowerCase());
          const res = submitNgibulLie(room, state, bot.id, lie);
          if (res.ok) {
            this.onRoomChanged(room);
            if (res.allDone) this.finishNgibulLie(room);
          }
        });
      }
    }

    this.onRoomChanged(room);
  }

  private finishNgibulLie(room: InternalRoom): void {
    const state = room.ngibulState as NgibulState | null;
    if (!state || state.subPhase !== 'lie') return;

    finalizeNgibulOptions(room, state);
    state.subPhase = 'vote';
    state.mcComment = MC_COMMENTS.ngibul[room.settings.contentRating].vote;
    this.schedulePhase(room, this.getProfile(room).voteMs, () => this.finishNgibulVote(room));

    const q = state.questions[state.currentQuestionIndex];
    const bots = this.getActivePlayers(room).filter((p) => p.isBot);
    if (q) {
      for (const bot of bots) {
        this.scheduleBot(room, () => {
          if (room.ngibulState !== state || state.subPhase !== 'vote') return;
          const candidates = q.options.filter((o) => !o.authorIds.includes(bot.id));
          // Bots pick truth 35% of the time, else a random plausible lie
          const truthOpt = candidates.find((o) => o.isTruth);
          const pick =
            truthOpt && Math.random() < 0.35 ? truthOpt : pickRandom(candidates);
          if (pick) {
            const res = submitNgibulVote(room, state, bot, pick.optionId);
            // Also give a NGAKAK reaction to a funny non-truth lie
            const lies = candidates.filter((o) => !o.isTruth);
            if (lies.length > 0 && Math.random() < 0.65) {
              submitNgibulNgakak(state, bot, pickRandom(lies).optionId);
            }
            if (res.ok) {
              this.onRoomChanged(room);
              if (res.allDone) this.finishNgibulVote(room);
            }
          }
        });
      }
    }

    this.onRoomChanged(room);
  }

  private finishNgibulVote(room: InternalRoom): void {
    const state = room.ngibulState as NgibulState | null;
    if (!state || state.subPhase !== 'vote') return;

    scoreCurrentNgibulQuestion(room, state);
    state.subPhase = 'reveal';
    this.schedulePhase(room, this.getProfile(room).revealMs + 1500, () =>
      this.nextNgibulAfterReveal(room)
    );
    this.onRoomChanged(room);
  }

  private nextNgibulAfterReveal(room: InternalRoom): void {
    const state = room.ngibulState as NgibulState | null;
    if (!state) return;

    if (state.currentQuestionIndex + 1 < state.questions.length) {
      state.currentQuestionIndex += 1;
      this.startNgibulLiePhase(room, state);
      return;
    }

    if (state.round === 3) {
      this.completeCurrentMiniGame(room, 'ngibul');
      return;
    }

    state.subPhase = 'scoreboard';
    state.mcComment = MC_COMMENTS.ngibul[room.settings.contentRating].scoreboard;
    this.schedulePhase(room, this.getProfile(room).scoreboardMs, () =>
      this.nextNgibulAfterScoreboard(room)
    );
    this.onRoomChanged(room);
  }

  private nextNgibulAfterScoreboard(room: InternalRoom): void {
    const state = room.ngibulState as NgibulState | null;
    if (!state) return;
    if (state.round === 1) {
      this.startNgibulRound(room, 2);
    } else if (state.round === 2) {
      this.startNgibulRound(room, 3);
    } else {
      this.completeCurrentMiniGame(room, 'ngibul');
    }
  }

  private advanceNgibul(room: InternalRoom, state: NgibulState): void {
    switch (state.subPhase) {
      case 'intro':
        this.startNgibulRound(room, 1);
        break;
      case 'lie':
        this.finishNgibulLie(room);
        break;
      case 'vote':
        this.finishNgibulVote(room);
        break;
      case 'reveal':
        this.nextNgibulAfterReveal(room);
        break;
      case 'scoreboard':
        this.nextNgibulAfterScoreboard(room);
        break;
    }
  }

  /* ===================== LINIMASA FLOW ===================== */

  private startLinimasaRound(room: InternalRoom, round: 1 | 2 | 3): void {
    const state = room.linimasaState as LinimasaState | null;
    if (!state) return;
    prepareLinimasaRound(room, state, round);

    if (round === 1) {
      this.startLinimasaYearPhase(room, state);
    } else if (round === 2) {
      this.startLinimasaOrderPhase(room, state);
    } else {
      this.startLinimasaWagerPhase(room, state);
    }
  }

  private startLinimasaYearPhase(room: InternalRoom, state: LinimasaState): void {
    state.subPhase = 'year_guess';
    const q = state.yearQuestions[state.currentQuestionIndex];
    if (q) q.startedAt = Date.now();
    state.mcComment = MC_COMMENTS.linimasa[room.settings.contentRating].yearGuess;

    const duration = this.getProfile(room).yearMs;
    this.schedulePhase(room, duration, () => this.finishLinimasaYear(room));

    const bots = this.getActivePlayers(room).filter((p) => p.isBot);
    if (q) {
      for (const bot of bots) {
        this.scheduleBot(room, () => {
          if (room.linimasaState !== state || state.subPhase !== 'year_guess') return;
          const guess = generateBotYearGuess(
            getBotPersona(bot.botPersonaId),
            q.item.year,
            q.item.era
          );
          const res = submitLinimasaYear(room, state, bot.id, guess);
          if (res.ok) {
            this.onRoomChanged(room);
            if (res.allDone) this.finishLinimasaYear(room);
          }
        });
      }
    }
    this.onRoomChanged(room);
  }

  private finishLinimasaYear(room: InternalRoom): void {
    const state = room.linimasaState as LinimasaState | null;
    if (!state || state.subPhase !== 'year_guess') return;

    scoreCurrentLinimasaYear(room, state, this.getProfile(room).yearMs);
    state.subPhase = 'year_reveal';
    this.schedulePhase(room, this.getProfile(room).revealMs, () =>
      this.nextLinimasaAfterYearReveal(room)
    );
    this.onRoomChanged(room);
  }

  private nextLinimasaAfterYearReveal(room: InternalRoom): void {
    const state = room.linimasaState as LinimasaState | null;
    if (!state) return;

    if (state.currentQuestionIndex + 1 < state.yearQuestions.length) {
      state.currentQuestionIndex += 1;
      this.startLinimasaYearPhase(room, state);
      return;
    }

    state.subPhase = 'scoreboard';
    state.mcComment = MC_COMMENTS.linimasa[room.settings.contentRating].scoreboard;
    this.schedulePhase(room, this.getProfile(room).scoreboardMs, () =>
      this.startLinimasaRound(room, 2)
    );
    this.onRoomChanged(room);
  }

  private startLinimasaOrderPhase(room: InternalRoom, state: LinimasaState): void {
    state.subPhase = 'order_guess';
    state.mcComment = MC_COMMENTS.linimasa[room.settings.contentRating].orderGuess;
    this.schedulePhase(room, this.getProfile(room).orderMs, () => this.finishLinimasaOrder(room));

    const q = state.orderQuestions[state.currentQuestionIndex];
    const bots = this.getActivePlayers(room).filter((p) => p.isBot);
    if (q) {
      for (const bot of bots) {
        this.scheduleBot(room, () => {
          if (room.linimasaState !== state || state.subPhase !== 'order_guess') return;
          const guess = generateBotOrderGuess(getBotPersona(bot.botPersonaId), q.items);
          const res = submitLinimasaOrder(room, state, bot.id, guess);
          if (res.ok) {
            this.onRoomChanged(room);
            if (res.allDone) this.finishLinimasaOrder(room);
          }
        });
      }
    }
    this.onRoomChanged(room);
  }

  private finishLinimasaOrder(room: InternalRoom): void {
    const state = room.linimasaState as LinimasaState | null;
    if (!state || state.subPhase !== 'order_guess') return;

    scoreCurrentLinimasaOrder(room, state);
    state.subPhase = 'order_reveal';
    this.schedulePhase(room, this.getProfile(room).revealMs + 1000, () =>
      this.nextLinimasaAfterOrderReveal(room)
    );
    this.onRoomChanged(room);
  }

  private nextLinimasaAfterOrderReveal(room: InternalRoom): void {
    const state = room.linimasaState as LinimasaState | null;
    if (!state) return;

    if (state.currentQuestionIndex + 1 < state.orderQuestions.length) {
      state.currentQuestionIndex += 1;
      this.startLinimasaOrderPhase(room, state);
      return;
    }

    state.subPhase = 'scoreboard';
    state.mcComment = MC_COMMENTS.linimasa[room.settings.contentRating].scoreboard;
    this.schedulePhase(room, this.getProfile(room).scoreboardMs, () =>
      this.startLinimasaRound(room, 3)
    );
    this.onRoomChanged(room);
  }

  private startLinimasaWagerPhase(room: InternalRoom, state: LinimasaState): void {
    state.subPhase = 'wager';
    state.mcComment = MC_COMMENTS.linimasa[room.settings.contentRating].wager;
    this.schedulePhase(room, this.getProfile(room).wagerMs, () => this.finishLinimasaWager(room));

    const bots = this.getActivePlayers(room).filter((p) => p.isBot);
    for (const bot of bots) {
      this.scheduleBot(room, () => {
        if (room.linimasaState !== state || state.subPhase !== 'wager') return;
        const { minWager, maxWager } = getPlayerWagerBounds(bot);
        const wager = generateBotWager(getBotPersona(bot.botPersonaId), maxWager, minWager);
        const res = submitLinimasaWager(room, state, bot, wager);
        if (res.ok) {
          this.onRoomChanged(room);
          if (res.allDone) this.finishLinimasaWager(room);
        }
      });
    }
    this.onRoomChanged(room);
  }

  private finishLinimasaWager(room: InternalRoom): void {
    const state = room.linimasaState as LinimasaState | null;
    if (!state || state.subPhase !== 'wager' || !state.finalState) return;

    finalizeMissingWagers(room, state);
    state.subPhase = 'final_question';
    state.mcComment = MC_COMMENTS.linimasa[room.settings.contentRating].finalQuestion;
    this.schedulePhase(room, this.getProfile(room).voteMs, () =>
      this.finishLinimasaFinalQuestion(room)
    );

    const fs = state.finalState;
    const bots = this.getActivePlayers(room).filter((p) => p.isBot);
    for (const bot of bots) {
      this.scheduleBot(room, () => {
        if (room.linimasaState !== state || state.subPhase !== 'final_question') return;
        const pick =
          Math.random() < 0.55
            ? fs.question.correctChoiceId
            : pickRandom(
                fs.question.choices.filter((c) => c.choiceId !== fs.question.correctChoiceId)
              ).choiceId;
        const res = submitLinimasaFinalAnswer(room, state, bot.id, pick);
        if (res.ok) {
          this.onRoomChanged(room);
          if (res.allDone) this.finishLinimasaFinalQuestion(room);
        }
      });
    }

    this.onRoomChanged(room);
  }

  private finishLinimasaFinalQuestion(room: InternalRoom): void {
    const state = room.linimasaState as LinimasaState | null;
    if (!state || state.subPhase !== 'final_question') return;

    scoreLinimasaFinal(room, state);
    state.subPhase = 'final_reveal';
    this.schedulePhase(room, this.getProfile(room).revealMs + 2000, () =>
      this.completeCurrentMiniGame(room, 'linimasa')
    );
    this.onRoomChanged(room);
  }

  private advanceLinimasa(room: InternalRoom, state: LinimasaState): void {
    switch (state.subPhase) {
      case 'intro':
        this.startLinimasaRound(room, 1);
        break;
      case 'year_guess':
        this.finishLinimasaYear(room);
        break;
      case 'year_reveal':
        this.nextLinimasaAfterYearReveal(room);
        break;
      case 'order_guess':
        this.finishLinimasaOrder(room);
        break;
      case 'order_reveal':
        this.nextLinimasaAfterOrderReveal(room);
        break;
      case 'wager':
        this.finishLinimasaWager(room);
        break;
      case 'final_question':
        this.finishLinimasaFinalQuestion(room);
        break;
      case 'final_reveal':
        this.completeCurrentMiniGame(room, 'linimasa');
        break;
      case 'scoreboard':
        if (state.round === 1) this.startLinimasaRound(room, 2);
        else if (state.round === 2) this.startLinimasaRound(room, 3);
        else this.completeCurrentMiniGame(room, 'linimasa');
        break;
    }
  }

  /* ===================== CORETAN FLOW ===================== */

  private startCoretanRound(room: InternalRoom, round: 1 | 2 | 3): void {
    const state = room.coretanState as CoretanState | null;
    if (!state) return;

    prepareCoretanRound(room, state, round);
    const profile = this.getProfile(room);

    this.schedulePhase(room, profile.drawMs, () => this.finishCoretanDraw(room));
    this.scheduleCoretanBotDraws(room, state);
    this.onRoomChanged(room);
  }

  private scheduleCoretanBotDraws(room: InternalRoom, state: CoretanState): void {
    const bots = this.getActivePlayers(room).filter((p) => p.isBot);
    const usedTitles = new Set<string>();

    for (const bot of bots) {
      this.scheduleBot(room, () => {
        if (room.coretanState !== state) return;
        if (state.subPhase === 'final_draw' && state.finalPrompt) {
          if (state.finalSubmissions.has(bot.id)) return;
          const sub = generateBotCoretanSubmission(
            bot,
            state.finalPrompt.id,
            state.finalPrompt.botTitles,
            usedTitles
          );
          usedTitles.add(sub.title.toLowerCase());
          const res = submitCoretanDrawing(
            room,
            state,
            bot.id,
            state.finalPrompt.id,
            sub.title,
            sub.imageDataUrl
          );
          if (res.ok) {
            this.onRoomChanged(room);
            if (res.allDone) this.finishCoretanDraw(room);
          }
        } else if (state.subPhase === 'draw') {
          const assigned = state.matchups.find((m) => m.authorIds.includes(bot.id));
          if (!assigned || assigned.submissions.has(bot.id)) return;
          const sub = generateBotCoretanSubmission(
            bot,
            assigned.promptId,
            assigned.botTitles,
            usedTitles
          );
          usedTitles.add(sub.title.toLowerCase());
          const res = submitCoretanDrawing(
            room,
            state,
            bot.id,
            assigned.promptId,
            sub.title,
            sub.imageDataUrl
          );
          if (res.ok) {
            this.onRoomChanged(room);
            if (res.allDone) this.finishCoretanDraw(room);
          }
        }
      });
    }
  }

  private finishCoretanDraw(room: InternalRoom): void {
    const state = room.coretanState as CoretanState | null;
    if (!state || (state.subPhase !== 'draw' && state.subPhase !== 'final_draw')) return;

    fillMissingCoretanDrawings(room, state);

    if (state.subPhase === 'final_draw') {
      state.subPhase = 'final_vote';
      state.mcComment =
        room.settings.contentRating === 'pedas'
          ? 'Pameran Akbar dibuka! Kasih medali EMAS, PERAK, dan PERUNGGU ke karya lawan paling pecah!'
          : 'Saatnya memilih karya favorit! Berikan medali Emas, Perak, dan Perunggu.';
      const profile = this.getProfile(room);
      this.schedulePhase(room, profile.voteMs + 8000, () => this.finishCoretanFinalVote(room));
      this.scheduleCoretanBotFinalVotes(room, state);
      this.onRoomChanged(room);
      return;
    }

    state.currentMatchupIndex = 0;
    this.showCoretanMatchupVote(room);
  }

  private showCoretanMatchupVote(room: InternalRoom): void {
    const state = room.coretanState as CoretanState | null;
    if (!state) return;

    const matchup = state.matchups[state.currentMatchupIndex];
    if (!matchup) {
      this.showCoretanScoreboard(room);
      return;
    }

    state.subPhase = 'vote';
    state.mcComment = MC_COMMENTS_CORETAN[room.settings.contentRating].vote;
    const profile = this.getProfile(room);
    this.schedulePhase(room, profile.voteMs, () => this.finishCoretanMatchupVote(room));

    const eligibleBots = getEligibleCoretanVoters(room, state).filter((p) => p.isBot);
    for (const bot of eligibleBots) {
      this.scheduleBot(room, () => {
        if (room.coretanState !== state || state.subPhase !== 'vote') return;
        const validOpts = matchup.optionOrder.filter((o) => o.authorId !== bot.id);
        if (validOpts.length === 0) return;
        const chosen = pickRandom(validOpts);
        const res = submitCoretanVote(room, state, bot, chosen.optionId);
        if (res.ok) {
          this.onRoomChanged(room);
          if (res.allDone) this.finishCoretanMatchupVote(room);
        }
      });
    }

    this.onRoomChanged(room);
  }

  private finishCoretanMatchupVote(room: InternalRoom): void {
    const state = room.coretanState as CoretanState | null;
    if (!state || state.subPhase !== 'vote') return;

    scoreCurrentCoretanMatchup(room, state);
    state.subPhase = 'reveal';
    const profile = this.getProfile(room);
    this.schedulePhase(room, profile.revealMs, () => this.nextCoretanAfterReveal(room));
    this.onRoomChanged(room);
  }

  private nextCoretanAfterReveal(room: InternalRoom): void {
    const state = room.coretanState as CoretanState | null;
    if (!state) return;

    if (state.currentMatchupIndex + 1 < state.matchups.length) {
      state.currentMatchupIndex += 1;
      this.showCoretanMatchupVote(room);
    } else {
      this.showCoretanScoreboard(room);
    }
  }

  private showCoretanScoreboard(room: InternalRoom): void {
    const state = room.coretanState as CoretanState | null;
    if (!state) return;

    state.subPhase = 'scoreboard';
    state.mcComment = MC_COMMENTS_CORETAN[room.settings.contentRating].scoreboard;
    const profile = this.getProfile(room);
    const nextRound = state.round === 1 ? 2 : 3;
    this.schedulePhase(room, profile.scoreboardMs, () => this.startCoretanRound(room, nextRound));
    this.onRoomChanged(room);
  }

  private scheduleCoretanBotFinalVotes(room: InternalRoom, state: CoretanState): void {
    const bots = this.getActivePlayers(room).filter((p) => p.isBot);
    for (const bot of bots) {
      this.scheduleBot(room, () => {
        if (room.coretanState !== state || state.subPhase !== 'final_vote') return;
        const others = state.finalEntries.filter((e) => e.authorId !== bot.id);
        if (others.length === 0) return;
        const shuffled = [...others].sort(() => Math.random() - 0.5);
        const res = submitCoretanFinalVote(room, state, bot, {
          gold: shuffled[0]?.entryId,
          silver: shuffled[1]?.entryId,
          bronze: shuffled[2]?.entryId,
        });
        if (res.ok) {
          this.onRoomChanged(room);
          if (res.allDone) this.finishCoretanFinalVote(room);
        }
      });
    }
  }

  private finishCoretanFinalVote(room: InternalRoom): void {
    const state = room.coretanState as CoretanState | null;
    if (!state || state.subPhase !== 'final_vote') return;

    scoreCoretanFinal(room, state);
    state.subPhase = 'final_reveal';
    const profile = this.getProfile(room);
    this.schedulePhase(room, profile.revealMs + 2500, () =>
      this.completeCurrentMiniGame(room, 'coretan')
    );
    this.onRoomChanged(room);
  }

  private advanceCoretan(room: InternalRoom, state: CoretanState): void {
    switch (state.subPhase) {
      case 'intro':
        this.startCoretanRound(room, 1);
        break;
      case 'draw':
      case 'final_draw':
        this.finishCoretanDraw(room);
        break;
      case 'vote':
        this.finishCoretanMatchupVote(room);
        break;
      case 'reveal':
        this.nextCoretanAfterReveal(room);
        break;
      case 'scoreboard':
        if (state.round === 1) this.startCoretanRound(room, 2);
        else if (state.round === 2) this.startCoretanRound(room, 3);
        else this.completeCurrentMiniGame(room, 'coretan');
        break;
      case 'final_vote':
        this.finishCoretanFinalVote(room);
        break;
      case 'final_reveal':
        this.completeCurrentMiniGame(room, 'coretan');
        break;
    }
  }

  /* ===================== PLAYER ACTION HANDLERS ===================== */

  public handleBacotanSubmitAnswer(
    room: InternalRoom,
    player: InternalParticipant,
    promptId: string,
    answer: string
  ) {
    const state = room.bacotanState as BacotanState | null;
    if (!state) return { ok: false, error: 'BACOTAN tidak sedang aktif.' };
    const res = submitBacotanAnswer(room, state, player.id, promptId, answer);
    if (res.ok) {
      this.onRoomChanged(room);
      if (res.allDone) this.finishBacotanWrite(room);
    }
    return res;
  }

  public handleBacotanVote(room: InternalRoom, participant: InternalParticipant, optionId: string) {
    const state = room.bacotanState as BacotanState | null;
    if (!state) return { ok: false, error: 'BACOTAN tidak sedang aktif.' };
    const res = submitBacotanVote(room, state, participant, optionId);
    if (res.ok) {
      this.onRoomChanged(room);
      if (res.allDone) this.finishBacotanMatchupVote(room);
    }
    return res;
  }

  public handleBacotanFinalVote(
    room: InternalRoom,
    participant: InternalParticipant,
    medals: { gold?: string; silver?: string; bronze?: string }
  ) {
    const state = room.bacotanState as BacotanState | null;
    if (!state) return { ok: false, error: 'BACOTAN tidak sedang aktif.' };
    const res = submitBacotanFinalVote(room, state, participant, medals);
    if (res.ok) {
      this.onRoomChanged(room);
      if (res.allDone) this.finishBacotanFinalVote(room);
    }
    return res;
  }

  public handleNgibulSubmitLie(room: InternalRoom, player: InternalParticipant, lie: string) {
    const state = room.ngibulState as NgibulState | null;
    if (!state) return { ok: false, error: 'NGIBUL tidak sedang aktif.' };
    const res = submitNgibulLie(room, state, player.id, lie);
    if (res.ok) {
      this.onRoomChanged(room);
      if (res.allDone) this.finishNgibulLie(room);
    }
    return res;
  }

  public handleNgibulVote(room: InternalRoom, participant: InternalParticipant, optionId: string) {
    const state = room.ngibulState as NgibulState | null;
    if (!state) return { ok: false, error: 'NGIBUL tidak sedang aktif.' };
    const res = submitNgibulVote(room, state, participant, optionId);
    if (res.ok) {
      this.onRoomChanged(room);
      if (res.allDone) this.finishNgibulVote(room);
    }
    return res;
  }

  public handleNgibulNgakak(room: InternalRoom, participant: InternalParticipant, optionId: string) {
    const state = room.ngibulState as NgibulState | null;
    if (!state) return { ok: false, error: 'NGIBUL tidak sedang aktif.' };
    const res = submitNgibulNgakak(state, participant, optionId);
    if (res.ok) this.onRoomChanged(room);
    return res;
  }

  public handleLinimasaYear(room: InternalRoom, player: InternalParticipant, year: number) {
    const state = room.linimasaState as LinimasaState | null;
    if (!state) return { ok: false, error: 'LINIMASA tidak sedang aktif.' };
    const res = submitLinimasaYear(room, state, player.id, year);
    if (res.ok) {
      this.onRoomChanged(room);
      if (res.allDone) this.finishLinimasaYear(room);
    }
    return res;
  }

  public handleLinimasaOrder(room: InternalRoom, player: InternalParticipant, order: string[]) {
    const state = room.linimasaState as LinimasaState | null;
    if (!state) return { ok: false, error: 'LINIMASA tidak sedang aktif.' };
    const res = submitLinimasaOrder(room, state, player.id, order);
    if (res.ok) {
      this.onRoomChanged(room);
      if (res.allDone) this.finishLinimasaOrder(room);
    }
    return res;
  }

  public handleLinimasaWager(room: InternalRoom, player: InternalParticipant, wager: number) {
    const state = room.linimasaState as LinimasaState | null;
    if (!state) return { ok: false, error: 'LINIMASA tidak sedang aktif.' };
    const res = submitLinimasaWager(room, state, player, wager);
    if (res.ok) {
      this.onRoomChanged(room);
      if (res.allDone) this.finishLinimasaWager(room);
    }
    return res;
  }

  public handleLinimasaFinalAnswer(
    room: InternalRoom,
    player: InternalParticipant,
    choiceId: string
  ) {
    const state = room.linimasaState as LinimasaState | null;
    if (!state) return { ok: false, error: 'LINIMASA tidak sedang aktif.' };
    const res = submitLinimasaFinalAnswer(room, state, player.id, choiceId);
    if (res.ok) {
      this.onRoomChanged(room);
      if (res.allDone) this.finishLinimasaFinalQuestion(room);
    }
    return res;
  }

  public handleCoretanSubmitDrawing(
    room: InternalRoom,
    player: InternalParticipant,
    promptId: string,
    title: string,
    imageDataUrl: string
  ) {
    const state = room.coretanState as CoretanState | null;
    if (!state) return { ok: false, error: 'CORETAN tidak sedang aktif.' };
    const res = submitCoretanDrawing(room, state, player.id, promptId, title, imageDataUrl);
    if (res.ok) {
      this.onRoomChanged(room);
      if (res.allDone) this.finishCoretanDraw(room);
    }
    return res;
  }

  public handleCoretanVote(room: InternalRoom, participant: InternalParticipant, optionId: string) {
    const state = room.coretanState as CoretanState | null;
    if (!state) return { ok: false, error: 'CORETAN tidak sedang aktif.' };
    const res = submitCoretanVote(room, state, participant, optionId);
    if (res.ok) {
      this.onRoomChanged(room);
      if (res.allDone) this.finishCoretanMatchupVote(room);
    }
    return res;
  }

  public handleCoretanFinalVote(
    room: InternalRoom,
    participant: InternalParticipant,
    medals: { gold?: string; silver?: string; bronze?: string }
  ) {
    const state = room.coretanState as CoretanState | null;
    if (!state) return { ok: false, error: 'CORETAN tidak sedang aktif.' };
    const res = submitCoretanFinalVote(room, state, participant, medals);
    if (res.ok) {
      this.onRoomChanged(room);
      if (res.allDone) this.finishCoretanFinalVote(room);
    }
    return res;
  }

  /* ===================== PODIUM & GELAR TONGKRONGAN ===================== */

  private completeCurrentMiniGame(room: InternalRoom, completedGameId: GameId): void {
    this.clearRoomTimers(room);
    const players = this.getActivePlayers(room);

    // Accumulate marathon total
    for (const p of players) {
      p.marathonScore += p.score;
    }

    const isMarathon = room.settings.playFormat === 'marathon';
    const nextMarathonGame =
      isMarathon && room.marathonIndex + 1 < room.marathonQueue.length
        ? room.marathonQueue[room.marathonIndex + 1]
        : undefined;
    const isMarathonFinal = isMarathon && !nextMarathonGame;

    const sorted = [...players].sort((a, b) =>
      isMarathonFinal ? b.marathonScore - a.marathonScore : b.score - a.score
    );

    const awards = this.computeGelarTongkrongan(players, completedGameId);
    const champion = sorted[0];

    const mcClosing = isMarathonFinal
      ? `JUARA UMUM SEKOTAK BANG JEK: ${champion?.name ?? 'Warga +62'}! Traktir es teh satu tongkrongan!`
      : nextMarathonGame
        ? `Ronde ${completedGameId.toUpperCase()} kelar! Siap-siap lanjut ke ${nextMarathonGame.toUpperCase()}!`
        : room.settings.contentRating === 'pedas'
          ? `RESMI! ${champion?.name ?? 'Warga +62'} jadi penguasa billing malam ini! Yang kalah cuci piring.`
          : `Selamat untuk ${champion?.name ?? 'Warga +62'} yang memuncaki podium malam ini!`;

    const gallery =
      completedGameId === 'coretan' && room.coretanState
        ? collectCoretanGallery(room.coretanState as CoretanState)
        : undefined;

    room.phase = 'podium';
    room.podium = {
      completedGameId,
      isMarathon,
      isMarathonFinal,
      marathonStep: room.marathonIndex + 1,
      marathonTotal: room.marathonQueue.length,
      nextMarathonGame,
      rankings: sorted.map((p, idx) => ({
        playerId: p.id,
        name: p.name,
        avatar: p.avatar,
        score: p.score,
        marathonScore: p.marathonScore,
        rank: idx + 1,
        isBot: p.isBot,
      })),
      awards,
      mcClosing,
      gallery,
    };

    this.onRoomChanged(room);
  }

  private computeGelarTongkrongan(
    players: InternalParticipant[],
    completedGameId: GameId
  ): AwardCard[] {
    if (players.length === 0) return [];
    const awards: AwardCard[] = [];

    const byTop = (selector: (p: InternalParticipant) => number) =>
      [...players].sort((a, b) => selector(b) - selector(a))[0];

    // 0. Picasso Billing Warnet (CORETAN)
    const topArtist = byTop(
      (p) => p.stats.coretanVotesReceived + p.stats.coretanSapuBersihCount * 3
    );
    if (topArtist && (topArtist.stats.coretanVotesReceived > 0 || completedGameId === 'coretan')) {
      awards.push({
        id: 'picasso-warnet',
        title: 'PICASSO BILLING WARNET',
        subtitle: 'Karya gambar paling banyak disorak warga',
        winnerId: topArtist.id,
        winnerName: topArtist.name,
        winnerAvatar: topArtist.avatar,
        statText: `${topArtist.stats.coretanVotesReceived} vote • ${topArtist.stats.coretanSapuBersihCount} Sapu Bersih`,
      });
    }

    // 1. Mulut Terpedas / Raja Bacot
    const topBacot = byTop((p) => p.stats.bacotanVotesReceived + p.stats.sapuBersihCount * 3);
    if (topBacot && (topBacot.stats.bacotanVotesReceived > 0 || completedGameId === 'bacotan')) {
      awards.push({
        id: 'mulut-terpedas',
        title: 'MULUT TERPEDAS',
        subtitle: 'Paling banyak disorak warga tongkrongan',
        winnerId: topBacot.id,
        winnerName: topBacot.name,
        winnerAvatar: topBacot.avatar,
        statText: `${topBacot.stats.bacotanVotesReceived} vote • ${topBacot.stats.sapuBersihCount} Sapu Bersih`,
      });
    }

    // 2. Raja Hoaks
    const topHoax = byTop((p) => p.stats.ngibulFooldCount * 2 + p.stats.ngakakReceived);
    if (topHoax && (topHoax.stats.ngibulFooldCount > 0 || topHoax.stats.ngakakReceived > 0)) {
      awards.push({
        id: 'raja-hoaks',
        title: 'ADMIN GRUP HOAKS',
        subtitle: 'Jago banget ngarang sampai lawan percaya',
        winnerId: topHoax.id,
        winnerName: topHoax.name,
        winnerAvatar: topHoax.avatar,
        statText: `Nipu ${topHoax.stats.ngibulFooldCount} lawan • ${topHoax.stats.ngakakReceived} NGAKAK`,
      });
    }

    // 3. Saksi Sejarah Warnet
    const timelinePlayers = players.filter((p) => p.stats.linimasaYearGuesses > 0);
    if (timelinePlayers.length > 0) {
      const topHist = [...timelinePlayers].sort((a, b) => {
        const avgA = a.stats.linimasaTotalYearDiff / a.stats.linimasaYearGuesses;
        const avgB = b.stats.linimasaTotalYearDiff / b.stats.linimasaYearGuesses;
        return avgA - avgB;
      })[0];
      const avgDiff = (
        topHist.stats.linimasaTotalYearDiff / topHist.stats.linimasaYearGuesses
      ).toFixed(1);
      awards.push({
        id: 'saksi-sejarah',
        title: 'SAKSI SEJARAH WARNET',
        subtitle: 'Ingatan tren 2000–2026 paling tajam',
        winnerId: topHist.id,
        winnerName: topHist.name,
        winnerAvatar: topHist.avatar,
        statText: `Rata-rata selisih ${avgDiff} thn • ${topHist.stats.linimasaExactYears} tepat`,
      });
    }

    // 4. Sat-Set Gercep (always fills nicely if fewer than 3 awards)
    const fastest = byTop((p) => p.stats.fastestSubmitCount);
    if (fastest && fastest.stats.fastestSubmitCount > 0 && awards.length < 3) {
      awards.push({
        id: 'satset',
        title: 'PAWANG KEYBOARD SAT-SET',
        subtitle: 'Jempol paling ngebut kirim jawaban duluan',
        winnerId: fastest.id,
        winnerName: fastest.name,
        winnerAvatar: fastest.avatar,
        statText: `${fastest.stats.fastestSubmitCount}x tercepat`,
      });
    }

    // 5. Fallback Korban FOMO (lowest scorer gets a loving roast!)
    if (players.length >= 2 && awards.length < 3) {
      const lowest = [...players].sort((a, b) => a.score - b.score)[0];
      awards.push({
        id: 'korban-billing',
        title: 'NUMPANG WI-FI DOANG',
        subtitle: 'Poin tipis tapi tetap meramaikan tongkrongan',
        winnerId: lowest.id,
        winnerName: lowest.name,
        winnerAvatar: lowest.avatar,
        statText: `${lowest.score} poin — semangat balas dendam!`,
      });
    }

    return awards.slice(0, 3);
  }

  /* ===================== SANITIZED STATE BUILDER ===================== */

  public buildRoomStateView(room: InternalRoom, viewer: InternalParticipant): RoomStateView {
    const participants = Array.from(room.participants.values()).map(toPublicParticipant);
    const activePlayerCount = participants.filter((p) => p.role === 'player').length;
    const audienceCount = participants.filter((p) => p.role === 'audience').length;

    let game: ActiveGameView | null = null;
    if (room.phase === 'playing') {
      const gameId = this.getActiveGameId(room);
      if (gameId === 'bacotan' && room.bacotanState) {
        game = buildBacotanView(room, room.bacotanState as BacotanState, viewer);
      } else if (gameId === 'ngibul' && room.ngibulState) {
        game = buildNgibulView(room, room.ngibulState as NgibulState, viewer);
      } else if (gameId === 'linimasa' && room.linimasaState) {
        game = buildLinimasaView(room, room.linimasaState as LinimasaState, viewer);
      } else if (gameId === 'coretan' && room.coretanState) {
        game = buildCoretanView(room, room.coretanState as CoretanState, viewer);
      }
    }

    const canControlRoom = viewer.isHost || viewer.isVip;

    return {
      roomCode: room.roomCode,
      phase: room.phase,
      settings: room.settings,
      me: {
        id: viewer.id,
        name: viewer.name,
        role: viewer.role,
        isHost: viewer.isHost,
        isVip: viewer.isVip,
        canControlRoom,
        avatar: viewer.avatar,
      },
      participants,
      activePlayerCount,
      audienceCount,
      customPrompts: room.customPrompts,
      phaseEndsAt: room.phaseEndsAt,
      serverNow: Date.now(),
      marathonQueue: room.marathonQueue,
      marathonIndex: room.marathonIndex,
      game,
      podium: room.podium,
    };
  }
}

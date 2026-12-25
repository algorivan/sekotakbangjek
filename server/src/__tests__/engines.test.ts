import { describe, expect, it } from 'vitest';
import {
  RoomManager,
  createBacotanState,
  fillMissingBacotanAnswers,
  prepareBacotanRound,
  scoreBacotanFinal,
  scoreCurrentBacotanMatchup,
  submitBacotanAnswer,
  submitBacotanFinalVote,
  submitBacotanVote,
  createNgibulState,
  finalizeNgibulOptions,
  prepareNgibulRound,
  scoreCurrentNgibulQuestion,
  submitNgibulLie,
  submitNgibulNgakak,
  submitNgibulVote,
  createLinimasaState,
  prepareLinimasaRound,
  scoreCurrentLinimasaOrder,
  scoreCurrentLinimasaYear,
  scoreLinimasaFinal,
  submitLinimasaFinalAnswer,
  submitLinimasaOrder,
  submitLinimasaWager,
  submitLinimasaYear,
  createCoretanState,
  prepareCoretanRound,
  submitCoretanDrawing,
  fillMissingCoretanDrawings,
  submitCoretanVote,
  scoreCurrentCoretanMatchup,
  submitCoretanFinalVote,
  scoreCoretanFinal,
  collectCoretanGallery,
  generateBotDrawingDataUrl,
} from '@sekotakbangjek/shared';

function createRoomWith4Players() {
  const rm = new RoomManager();
  const { room, participant: p1 } = rm.createRoom('s1', 'all_in_one', 'Andi');
  const p2 = rm.joinRoom('s2', room.roomCode, 'Budi', { type: 'preset', presetId: 'anak-warnet' });
  const p3 = rm.joinRoom('s3', room.roomCode, 'Citra', { type: 'preset', presetId: 'anak-jaksel' });
  const p4 = rm.joinRoom('s4', room.roomCode, 'Dedi', { type: 'preset', presetId: 'mimin-kaskus' });
  if (!p2.ok || !p3.ok || !p4.ok) throw new Error('Failed to join players');
  return { room, players: [p1, p2.participant, p3.participant, p4.participant] };
}

describe('BACOTAN Engine', () => {
  it('pairs 4 players fairly, awards Sapu Bersih +500 bonus, and scores Last Lash 2x medals', () => {
    const { room, players } = createRoomWith4Players();
    const state = createBacotanState(room);
    prepareBacotanRound(room, state, 1);

    expect(state.matchups).toHaveLength(4);
    for (const p of players) {
      const assigned = state.matchups.filter((m) => m.authorIds.includes(p.id));
      expect(assigned).toHaveLength(2);
    }

    // Submit answers for matchup 0
    const m0 = state.matchups[0];
    submitBacotanAnswer(room, state, m0.authorIds[0], m0.promptId, 'Jawaban kocak satu');
    submitBacotanAnswer(room, state, m0.authorIds[1], m0.promptId, 'Jawaban garing dua');
    fillMissingBacotanAnswers(room, state);

    state.subPhase = 'vote';
    state.currentMatchupIndex = 0;

    // Both non-author voters vote for author 0 -> Sapu Bersih!
    const targetOption = m0.optionOrder.find((o) => o.authorId === m0.authorIds[0])!;
    const voters = players.filter((p) => !m0.authorIds.includes(p.id));
    for (const v of voters) {
      const voteRes = submitBacotanVote(room, state, v, targetOption.optionId);
      expect(voteRes.ok).toBe(true);
    }

    scoreCurrentBacotanMatchup(room, state);
    expect(m0.sapuBersihAuthorId).toBe(m0.authorIds[0]);
    expect(m0.pointsByAuthor.get(m0.authorIds[0])).toBe(1500); // 1000 pot + 500 Sapu Bersih

    // Round 3: Last Lash 2x medals
    prepareBacotanRound(room, state, 3);
    expect(state.subPhase).toBe('final_write');
    for (const p of players) {
      submitBacotanAnswer(room, state, p.id, state.finalPrompt!.id, `Singkatan ${p.name}`);
    }
    fillMissingBacotanAnswers(room, state);
    state.subPhase = 'final_vote';

    const entryOfP0 = state.finalEntries.find((e) => e.authorId === players[0].id)!;
    const voteFinal = submitBacotanFinalVote(room, state, players[1], { gold: entryOfP0.entryId });
    expect(voteFinal.ok).toBe(true);
    scoreBacotanFinal(room, state);
    expect(entryOfP0.pointsEarned).toBe(600);
  });
});

describe('NGIBUL Engine', () => {
  it('rejects real truth (even in slang form), awards truth +1000, fool +500, and NGAKAK +250', () => {
    const { room, players } = createRoomWith4Players();
    const state = createNgibulState(room);
    prepareNgibulRound(room, state, 1);

    const q = state.questions[0];
    // Reject exact truth submission
    const truthAttempt = submitNgibulLie(room, state, players[0].id, q.fact.truth);
    expect(truthAttempt.ok).toBe(false);
    expect(truthAttempt.error).toContain('fakta aslinya');

    // Submit distinct player lies
    expect(submitNgibulLie(room, state, players[0].id, 'kucing oren viral').ok).toBe(true);
    expect(submitNgibulLie(room, state, players[1].id, 'bakso beranak jumbo').ok).toBe(true);
    expect(submitNgibulLie(room, state, players[2].id, 'sepeda ontel lipat').ok).toBe(true);
    expect(submitNgibulLie(room, state, players[3].id, 'kopi sachet anget').ok).toBe(true);

    finalizeNgibulOptions(room, state);
    state.subPhase = 'vote';

    const truthOpt = q.options.find((o) => o.isTruth)!;
    const p0LieOpt = q.options.find((o) => o.authorIds.includes(players[0].id))!;

    // p0 finds truth (+1000), p1 falls for p0's lie (p0 gets +500) and gives p0 NGAKAK (+250)
    expect(submitNgibulVote(room, state, players[0], truthOpt.optionId).ok).toBe(true);
    expect(submitNgibulVote(room, state, players[1], p0LieOpt.optionId).ok).toBe(true);
    expect(submitNgibulNgakak(state, players[1], p0LieOpt.optionId).ok).toBe(true);

    // Self-voting own lie must be rejected
    expect(submitNgibulVote(room, state, players[0], p0LieOpt.optionId).ok).toBe(false);

    scoreCurrentNgibulQuestion(room, state);
    expect(players[0].score).toBe(1750); // 1000 truth + 500 fooled + 250 ngakak
  });
});

describe('LINIMASA Engine', () => {
  it('scores year slider accuracy, chronological order, and ALL-IN wager win/loss', () => {
    const { room, players } = createRoomWith4Players();
    const state = createLinimasaState(room);

    // Round 1: Year Slider
    prepareLinimasaRound(room, state, 1);
    const yq = state.yearQuestions[0];
    submitLinimasaYear(room, state, players[0].id, yq.item.year); // exact
    submitLinimasaYear(room, state, players[1].id, yq.item.year + 2); // off by 2
    scoreCurrentLinimasaYear(room, state, 24000);

    expect(players[0].score).toBeGreaterThanOrEqual(1000);
    expect(players[1].score).toBeGreaterThanOrEqual(500);

    // Round 2: Chronological Order
    prepareLinimasaRound(room, state, 2);
    const oq = state.orderQuestions[0];
    const p0BeforeOrder = players[0].score;
    submitLinimasaOrder(room, state, players[0].id, oq.correctOrder);
    scoreCurrentLinimasaOrder(room, state);
    expect(players[0].score - p0BeforeOrder).toBe(1200);

    // Round 3: ALL-IN Wager
    prepareLinimasaRound(room, state, 3);
    const p0ScoreBeforeFinal = players[0].score;
    const p1ScoreBeforeFinal = players[1].score;
    submitLinimasaWager(room, state, players[0], p0ScoreBeforeFinal); // 100% ALL-IN
    submitLinimasaWager(room, state, players[1], p1ScoreBeforeFinal); // 100% ALL-IN

    state.subPhase = 'final_question';
    const correctId = state.finalState!.question.correctChoiceId;
    const wrongId = state.finalState!.question.choices.find((c) => c.choiceId !== correctId)!.choiceId;

    submitLinimasaFinalAnswer(room, state, players[0].id, correctId);
    submitLinimasaFinalAnswer(room, state, players[1].id, wrongId);
    scoreLinimasaFinal(room, state);

    expect(players[0].score).toBe(p0ScoreBeforeFinal * 2);
    expect(players[1].score).toBe(0);
  });
});

describe('CORETAN Engine', () => {
  it('pairs 4 players into two 1v1 duels, validates drawing payloads, awards Sapu Bersih +500, scores final medals, and archives gallery', () => {
    const { room, players } = createRoomWith4Players();
    const state = createCoretanState(room);
    prepareCoretanRound(room, state, 1);

    expect(state.matchups).toHaveLength(2);
    for (const p of players) {
      const assigned = state.matchups.filter((m) => m.authorIds.includes(p.id));
      expect(assigned).toHaveLength(1);
    }

    const m0 = state.matchups[0];
    const validArt = generateBotDrawingDataUrl('anak-warnet-07', 'test-art-1', 'Karya 1');
    const validArt2 = generateBotDrawingDataUrl('siska-jaksel', 'test-art-2', 'Karya 2');

    // Reject invalid dataUrl
    const badRes = submitCoretanDrawing(room, state, m0.authorIds[0], m0.promptId, 'Judul', 'not-a-data-url');
    expect(badRes.ok).toBe(false);

    // Accept valid drawings
    expect(submitCoretanDrawing(room, state, m0.authorIds[0], m0.promptId, 'Khodam Warnet', validArt).ok).toBe(true);
    expect(submitCoretanDrawing(room, state, m0.authorIds[1], m0.promptId, 'Monster Billing', validArt2).ok).toBe(true);
    fillMissingCoretanDrawings(room, state);

    state.subPhase = 'vote';
    state.currentMatchupIndex = 0;

    // Both non-authors vote for author 0 -> Sapu Bersih!
    const targetOpt = m0.optionOrder.find((o) => o.authorId === m0.authorIds[0])!;
    const voters = players.filter((p) => !m0.authorIds.includes(p.id));
    for (const v of voters) {
      expect(submitCoretanVote(room, state, v, targetOpt.optionId).ok).toBe(true);
    }
    scoreCurrentCoretanMatchup(room, state);
    expect(m0.sapuBersihAuthorId).toBe(m0.authorIds[0]);
    expect(m0.pointsByAuthor.get(m0.authorIds[0])).toBe(1500);

    // Round 3 Final Pameran Akbar
    prepareCoretanRound(room, state, 3);
    expect(state.subPhase).toBe('final_draw');
    for (const p of players) {
      expect(
        submitCoretanDrawing(
          room,
          state,
          p.id,
          state.finalPrompt!.id,
          `Final ${p.name}`,
          generateBotDrawingDataUrl('genz-ngab', p.id, p.name)
        ).ok
      ).toBe(true);
    }
    fillMissingCoretanDrawings(room, state);
    state.subPhase = 'final_vote';

    const p0Entry = state.finalEntries.find((e) => e.authorId === players[0].id)!;
    expect(submitCoretanFinalVote(room, state, players[1], { gold: p0Entry.entryId }).ok).toBe(true);
    scoreCoretanFinal(room, state);
    expect(p0Entry.pointsEarned).toBe(600);

    const gallery = collectCoretanGallery(state);
    expect(gallery.length).toBe(6); // 2 from scored matchup 0 + 4 from final
    expect(gallery[0].isSapuBersih).toBe(true);
  });

  it('pairs 3 players into a single Trio Duel so every player draws 1 artwork per round', () => {
    const rm = new RoomManager();
    const { room, participant: p1 } = rm.createRoom('s1', 'all_in_one', 'Andi');
    const p2 = rm.joinRoom('s2', room.roomCode, 'Budi', { type: 'preset', presetId: 'anak-warnet' });
    const p3 = rm.joinRoom('s3', room.roomCode, 'Citra', { type: 'preset', presetId: 'anak-jaksel' });
    if (!p2.ok || !p3.ok) throw new Error('Join failed');

    const state = createCoretanState(room);
    prepareCoretanRound(room, state, 1);
    expect(state.matchups).toHaveLength(1);
    expect(state.matchups[0].authorIds).toHaveLength(3);

    fillMissingCoretanDrawings(room, state);
    state.subPhase = 'vote';

    // Self-vote must be rejected, opponent vote accepted
    const ownOpt = state.matchups[0].optionOrder.find((o) => o.authorId === p1.id)!;
    const oppOpt = state.matchups[0].optionOrder.find((o) => o.authorId !== p1.id)!;
    expect(submitCoretanVote(room, state, p1, ownOpt.optionId).ok).toBe(false);
    expect(submitCoretanVote(room, state, p1, oppOpt.optionId).ok).toBe(true);
  });
});

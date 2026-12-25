import { useEffect, useState } from 'react';
import type { LinimasaView, RoomStateView } from '@sekotakbangjek/shared';
import { AvatarDisplay } from '../AvatarDisplay';
import { ScoreboardPanel } from '../ScoreboardPanel';

interface LinimasaStageProps {
  room: RoomStateView;
  game: LinimasaView;
  onSubmitYear: (year: number, cb: (err?: string) => void) => void;
  onSubmitOrder: (order: string[], cb: (err?: string) => void) => void;
  onSubmitWager: (wager: number, cb: (err?: string) => void) => void;
  onSubmitFinalAnswer: (choiceId: string, cb: (err?: string) => void) => void;
}

export function LinimasaStage({
  room,
  game,
  onSubmitYear,
  onSubmitOrder,
  onSubmitWager,
  onSubmitFinalAnswer,
}: LinimasaStageProps) {
  const [sliderYear, setSliderYear] = useState(2015);
  const [orderIds, setOrderIds] = useState<string[]>([]);
  const [wagerVal, setWagerVal] = useState(500);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  useEffect(() => {
    setErrMsg(null);
    setSliderYear(2015);
  }, [game.subPhase, game.round, game.questionIndex]);

  useEffect(() => {
    if (game.subPhase === 'order_guess' && game.orderQuestion) {
      setOrderIds(game.orderQuestion.myOrder ?? game.orderQuestion.items.map((i) => i.itemId));
    }
  }, [game.subPhase, game.orderQuestion?.id]);

  useEffect(() => {
    if (game.subPhase === 'wager' && game.finalWager) {
      setWagerVal(
        game.finalWager.myWager ??
          Math.max(game.finalWager.minWager, Math.round((game.finalWager.maxWager * 0.5) / 50) * 50)
      );
    }
  }, [game.subPhase, game.finalWager?.maxWager]);

  const players = room.participants.filter((p) => p.role === 'player');
  const isPlayer = room.me.role === 'player';

  const moveItem = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= orderIds.length) return;
    setOrderIds((prev) => {
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  if (game.subPhase === 'intro') {
    return (
      <div className="prompt-billboard">
        <span className="tag-chip vip" style={{ fontSize: '0.88rem' }}>
          MINI-GAME #3 // KRONOLOGI TREN 2000–2026
        </span>
        <h1 style={{ fontSize: 'clamp(2.2rem, 5vw, 3.6rem)', marginTop: 10 }}>LINIMASA</h1>
        <p style={{ fontSize: '1.08rem', fontWeight: 700, color: 'var(--ink-muted)', maxWidth: 640, margin: '12px auto 0' }}>
          Ronde 1: Geser slider tebak tahun (2000–2026) + bonus kecepatan! Ronde 2: Urutkan 4 tren
          dari paling lawas ke paling baru! Ronde 3: Taruhan ALL-IN!
        </p>
      </div>
    );
  }

  /* ===================== ROUND 1: YEAR SLIDER ===================== */
  if ((game.subPhase === 'year_guess' || game.subPhase === 'year_reveal') && game.yearQuestion) {
    const yq = game.yearQuestion;
    const isReveal = game.subPhase === 'year_reveal';
    const hasSubmitted = yq.myGuess !== undefined;

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="prompt-billboard">
          <span className="tag-chip">
            RONDE 1 • TEBAK TAHUN {game.questionIndex + 1}/{game.totalQuestions} • {yq.category}
          </span>
          <h2>{yq.title}</h2>
          <p style={{ margin: '10px 0 0', fontWeight: 600, color: 'var(--ink-muted)' }}>{yq.clue}</p>
        </div>

        {!isReveal && isPlayer && (
          <div className="year-slider-wrap">
            <div className="field-label">Geser ke tahun kejadiannya (2000–2026)</div>
            <div className="year-big-readout">{hasSubmitted ? yq.myGuess : sliderYear}</div>
            <input
              id="linimasa-year-slider"
              type="range"
              min={2000}
              max={2026}
              value={hasSubmitted ? yq.myGuess : sliderYear}
              disabled={hasSubmitted}
              onChange={(e) => setSliderYear(Number(e.target.value))}
              className="range-y2k"
            />
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontFamily: 'var(--font-mono)',
                fontSize: '0.82rem',
                fontWeight: 700,
                color: 'var(--ink-muted)',
                margin: '4px 0 14px',
              }}
            >
              <span>2000</span>
              <span>2010</span>
              <span>2020</span>
              <span>2026</span>
            </div>
            <button
              id="btn-linimasa-year"
              type="button"
              className="btn btn-primary btn-lg"
              disabled={hasSubmitted}
              onClick={() =>
                onSubmitYear(sliderYear, (err) => {
                  if (err) setErrMsg(err);
                })
              }
            >
              {hasSubmitted ? `TERKUNCI DI TAHUN ${yq.myGuess} ✓` : `KUNCI TAHUN ${sliderYear}!`}
            </button>
          </div>
        )}

        {isReveal && (
          <div className="win-window">
            <div className="win-titlebar lime">
              <span>TAHUN ASLI: {yq.actualYear}</span>
              <span>HASIL AKURASI</span>
            </div>
            <div className="win-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="paper-note" style={{ fontWeight: 700 }}>
                <strong style={{ fontSize: '1.2rem', color: 'var(--accent-vermilion)' }}>
                  {yq.actualYear}
                </strong>{' '}
                — {yq.contextNote}
              </div>
              <div className="scoreboard-list">
                {(yq.results ?? []).map((res) => (
                  <div key={res.playerId} className={`score-row ${res.isExact ? 'rank-1' : ''}`}>
                    <AvatarDisplay avatar={res.avatar} size={40} />
                    <div>
                      <strong>{res.playerName}</strong>{' '}
                      {res.isExact && <span className="tag-chip vip">SAKSI SEJARAH!</span>}
                      <div style={{ fontSize: '0.82rem', color: 'var(--ink-muted)', fontWeight: 600 }}>
                        {res.guess > 0
                          ? `Tebak ${res.guess} (selisih ${res.diff} thn)`
                          : 'Tidak menjawab'}
                      </div>
                    </div>
                    <div className="score-pts">
                      +{res.pointsEarned} pts
                      {res.speedBonus > 0 && (
                        <div style={{ fontSize: '0.72rem', color: 'var(--accent-billing)' }}>
                          (+{res.speedBonus} cepat)
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {!isReveal && (
          <div className="crt-panel">
            <div className="status-lamps">
              {players.map((p) => {
                const ready = game.submittedPlayerIds.includes(p.id);
                return (
                  <span key={p.id} className={`status-lamp ${ready ? 'ready' : ''}`}>
                    {p.name} {ready ? '✓' : '...'}
                  </span>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  /* ===================== ROUND 2: CHRONOLOGICAL ORDER ===================== */
  if ((game.subPhase === 'order_guess' || game.subPhase === 'order_reveal') && game.orderQuestion) {
    const oq = game.orderQuestion;
    const isReveal = game.subPhase === 'order_reveal';
    const hasSubmitted = Boolean(oq.myOrder);
    const itemById = new Map(oq.items.map((i) => [i.itemId, i]));
    const displayIds = isReveal && oq.correctOrder ? oq.correctOrder : orderIds;

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="prompt-billboard">
          <span className="tag-chip vip">
            RONDE 2 • MANA DULUAN? ({game.questionIndex + 1}/{game.totalQuestions})
          </span>
          <h2>{oq.prompt}</h2>
        </div>

        <div className="order-list">
          {displayIds.map((id, idx) => {
            const item = itemById.get(id);
            if (!item) return null;
            return (
              <div key={id} className="order-row">
                <div className="order-num">{idx + 1}</div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 800, fontSize: '1rem' }}>
                    {item.title}{' '}
                    {isReveal && item.year && <span className="tag-chip vip">{item.year}</span>}
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--ink-muted)', fontWeight: 600 }}>
                    {item.clue}
                  </div>
                </div>
                {!isReveal && isPlayer && !hasSubmitted && (
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      type="button"
                      className="btn btn-chrome btn-sm"
                      disabled={idx === 0}
                      onClick={() => moveItem(idx, -1)}
                      aria-label="Geser ke atas"
                    >
                      ▲
                    </button>
                    <button
                      type="button"
                      className="btn btn-chrome btn-sm"
                      disabled={idx === displayIds.length - 1}
                      onClick={() => moveItem(idx, 1)}
                      aria-label="Geser ke bawah"
                    >
                      ▼
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {!isReveal && isPlayer && (
          <button
            id="btn-linimasa-order"
            type="button"
            className="btn btn-primary btn-lg"
            disabled={hasSubmitted}
            onClick={() =>
              onSubmitOrder(orderIds, (err) => {
                if (err) setErrMsg(err);
              })
            }
          >
            {hasSubmitted ? 'URUTAN TERKUNCI ✓ — NUNGGU YANG LAIN' : 'KUNCI URUTAN KRONOLOGI!'}
          </button>
        )}

        {isReveal && oq.results && (
          <div className="win-window">
            <div className="win-titlebar lime">
              <span>HASIL URUTAN KRONOLOGI</span>
            </div>
            <div className="win-body scoreboard-list">
              {oq.results.map((r) => (
                <div key={r.playerId} className={`score-row ${r.isPerfect ? 'rank-1' : ''}`}>
                  <AvatarDisplay avatar={r.avatar} size={40} />
                  <div>
                    <strong>{r.playerName}</strong>{' '}
                    {r.isPerfect && <span className="tag-chip vip">SEMPURNA 4/4!</span>}
                    <div style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                      Posisi tepat: {r.exactCount}/4
                    </div>
                  </div>
                  <div className="score-pts">+{r.pointsEarned} pts</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  /* ===================== ROUND 3: ALL-IN WAGER ===================== */
  if (game.subPhase === 'wager' && game.finalWager) {
    const fw = game.finalWager;
    const hasSubmitted = fw.myWager !== undefined;

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="prompt-billboard">
          <span className="tag-chip pedas">RONDE 3 // TARUHAN ALL-IN!</span>
          <h2>Tema Final: {fw.category}</h2>
          <p style={{ margin: '8px 0 0', fontWeight: 700, color: 'var(--ink-muted)' }}>{fw.hint}</p>
        </div>

        {isPlayer && (
          <div className="year-slider-wrap">
            <div className="field-label">
              Pasang taruhan poin lo (Benar = Dobel, Salah = Hangus!)
            </div>
            <div className="year-big-readout">
              {(hasSubmitted ? fw.myWager! : wagerVal).toLocaleString('id-ID')} pts
            </div>
            <input
              type="range"
              min={fw.minWager}
              max={fw.maxWager}
              step={50}
              disabled={hasSubmitted}
              value={hasSubmitted ? fw.myWager! : wagerVal}
              onChange={(e) => setWagerVal(Number(e.target.value))}
              className="range-y2k"
            />
            {!hasSubmitted && (
              <div style={{ display: 'flex', gap: 8, justifyContent: 'center', margin: '12px 0' }}>
                <button
                  type="button"
                  className="btn btn-chrome btn-sm"
                  onClick={() => setWagerVal(0)}
                >
                  MAIN AMAN (0)
                </button>
                <button
                  type="button"
                  className="btn btn-amber btn-sm"
                  onClick={() => setWagerVal(Math.round((fw.maxWager * 0.5) / 50) * 50)}
                >
                  SETENGAH (50%)
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setWagerVal(fw.maxWager)}
                >
                  GAS ALL-IN 100%!
                </button>
              </div>
            )}
            <button
              id="btn-linimasa-wager"
              type="button"
              className="btn btn-lime btn-lg"
              disabled={hasSubmitted}
              onClick={() =>
                onSubmitWager(wagerVal, (err) => {
                  if (err) setErrMsg(err);
                })
              }
            >
              {hasSubmitted ? `TARUHAN ${fw.myWager} PTS TERKUNCI ✓` : 'PASANG TARUHAN!'}
            </button>
          </div>
        )}

        <div className="crt-panel">
          <div className="status-lamps">
            {players.map((p) => {
              const ready = game.submittedPlayerIds.includes(p.id);
              return (
                <span key={p.id} className={`status-lamp ${ready ? 'ready' : ''}`}>
                  {p.name} {ready ? 'SUDAH PASANG ✓' : '...'}
                </span>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  /* ===================== ROUND 3: FINAL QUESTION & REVEAL ===================== */
  if (
    (game.subPhase === 'final_question' || game.subPhase === 'final_reveal') &&
    game.finalQuestion
  ) {
    const fq = game.finalQuestion;
    const isReveal = game.subPhase === 'final_reveal';

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="prompt-billboard">
          <span className="tag-chip pedas">
            SOAL FINAL ALL-IN • {fq.category}
            {fq.myWager !== undefined ? ` • TARUHAN LO: ${fq.myWager} PTS` : ''}
          </span>
          <h2>{fq.prompt}</h2>
          {isReveal && fq.contextNote && (
            <div className="paper-note" style={{ marginTop: 12, background: 'hsl(92, 66%, 84%)', fontWeight: 700 }}>
              {fq.contextNote}
            </div>
          )}
        </div>

        <div className="ngibul-grid">
          {fq.choices.map((ch) => {
            const isCorrect = isReveal && ch.choiceId === fq.correctChoiceId;
            const isMine = fq.myChoiceId === ch.choiceId;
            return (
              <button
                key={ch.choiceId}
                type="button"
                className={`answer-card ${isMine ? 'selected' : ''} ${isCorrect ? 'truth' : ''}`}
                disabled={isReveal || !isPlayer || Boolean(fq.myChoiceId)}
                onClick={() =>
                  onSubmitFinalAnswer(ch.choiceId, (err) => {
                    if (err) setErrMsg(err);
                  })
                }
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="order-num">{ch.choiceId.toUpperCase()}</span>
                  <span className="answer-text" style={{ fontSize: '1.08rem' }}>
                    {ch.label}
                  </span>
                </div>
                {isCorrect && <span className="tag-chip aman">JAWABAN BENAR!</span>}
              </button>
            );
          })}
        </div>

        {isReveal && fq.results && (
          <div className="win-window">
            <div className="win-titlebar vermilion">
              <span>HASIL TARUHAN ALL-IN</span>
            </div>
            <div className="win-body scoreboard-list">
              {fq.results.map((r) => (
                <div key={r.playerId} className={`score-row ${r.isCorrect ? 'rank-1' : ''}`}>
                  <AvatarDisplay avatar={r.avatar} size={40} />
                  <div>
                    <strong>{r.playerName}</strong>{' '}
                    <span className={`tag-chip ${r.isCorrect ? 'aman' : 'pedas'}`}>
                      {r.isCorrect ? 'CUAN!' : 'RUNGKAD!'}
                    </span>
                    <div style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                      Taruhan: {r.wager.toLocaleString('id-ID')} pts
                    </div>
                  </div>
                  <div
                    className="score-pts"
                    style={{
                      color: r.delta >= 0 ? 'var(--accent-lime-dark)' : 'var(--accent-vermilion)',
                    }}
                  >
                    {r.delta >= 0 ? `+${r.delta}` : r.delta} pts
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {errMsg && (
          <div className="paper-note" style={{ color: 'var(--accent-vermilion)', fontWeight: 700 }}>
            {errMsg}
          </div>
        )}
      </div>
    );
  }

  if (game.subPhase === 'scoreboard' && game.scoreboard) {
    return (
      <ScoreboardPanel
        title={`HASIL RONDE ${game.round} — LINIMASA`}
        entries={game.scoreboard}
        isMarathon={room.settings.playFormat === 'marathon'}
      />
    );
  }

  return null;
}

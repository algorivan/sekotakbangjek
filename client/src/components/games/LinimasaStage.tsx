import { useEffect, useState } from 'react';
import type { LinimasaView, RoomStateView } from '@sekotakbangjek/shared';
import { soundEngine } from '../../audio/soundEngine';
import { AvatarDisplay } from '../AvatarDisplay';
import { ScoreboardPanel } from '../ScoreboardPanel';
import { AnimatedNumber, ConfettiBurst, LoadingPulse } from '../VisualEffects';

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
    soundEngine.playSwap();
    setOrderIds((prev) => {
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  if (game.subPhase === 'intro') {
    return (
      <div className="prompt-billboard intro-splash">
        <span className="tag-chip vip slam-badge" style={{ fontSize: '0.88rem' }}>
          MINI-GAME #3
        </span>
        <h1 style={{ fontSize: 'clamp(2.4rem, 5.5vw, 3.9rem)', marginTop: 10 }}>LINIMASA</h1>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 12, flexWrap: 'wrap' }}>
          <span className="tag-chip">SLIDER 2000–2026</span>
          <span className="tag-chip vip">MANA DULUAN?</span>
          <span className="tag-chip pedas">ALL-IN</span>
        </div>
      </div>
    );
  }

  /* ===================== ROUND 1: YEAR SLIDER + VISUAL TIMELINE ===================== */
  if ((game.subPhase === 'year_guess' || game.subPhase === 'year_reveal') && game.yearQuestion) {
    const yq = game.yearQuestion;
    const isReveal = game.subPhase === 'year_reveal';
    const hasSubmitted = yq.myGuess !== undefined;
    const actualPct = yq.actualYear ? ((yq.actualYear - 2000) / 26) * 100 : 50;

    return (
      <div className="stage-transition" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="prompt-billboard">
          <span className="tag-chip">
            R1 • {game.questionIndex + 1}/{game.totalQuestions} • {yq.category}
          </span>
          <h2>{yq.title}</h2>
          <p style={{ margin: '8px 0 0', fontWeight: 600, color: 'var(--ink-muted)' }}>{yq.clue}</p>
        </div>

        {!isReveal && isPlayer && (
          <div className="year-slider-wrap stagger-card">
            <div className="year-big-readout">{hasSubmitted ? yq.myGuess : sliderYear}</div>
            <input
              id="linimasa-year-slider"
              type="range"
              min={2000}
              max={2026}
              value={hasSubmitted ? yq.myGuess : sliderYear}
              disabled={hasSubmitted}
              onChange={(e) => {
                const yr = Number(e.target.value);
                setSliderYear(yr);
                soundEngine.playSliderTick((yr - 2000) / 26);
              }}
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
              onClick={() => {
                soundEngine.playLockIn();
                onSubmitYear(sliderYear, (err) => {
                  if (err) setErrMsg(err);
                });
              }}
            >
              {hasSubmitted ? `${yq.myGuess} ✓` : `KUNCI ${sliderYear}!`}
            </button>
          </div>
        )}

        {isReveal && (
          <div className="win-window stagger-card">
            <div className="win-titlebar lime">
              <span>TAHUN ASLI: {yq.actualYear}</span>
              <span>LINIMASA</span>
            </div>
            <div className="win-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Visual 2000–2026 Timeline Track with dropping pins */}
              <div className="timeline-track-box">
                <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-mono)', fontSize: '0.78rem' }}>
                  <span>2000</span>
                  <span style={{ color: 'var(--accent-lime)', fontWeight: 700 }}>
                    ● ASLI: {yq.actualYear}
                  </span>
                  <span>2026</span>
                </div>
                <div className="timeline-rail">
                  {(yq.results ?? [])
                    .filter((r) => r.guess >= 2000)
                    .map((r) => (
                      <div
                        key={r.playerId}
                        className="timeline-pin"
                        style={{ left: `${((r.guess - 2000) / 26) * 100}%` }}
                        title={`${r.playerName}: ${r.guess}`}
                      />
                    ))}
                  <div
                    className="timeline-pin actual"
                    style={{ left: `${actualPct}%` }}
                    title={`Tahun Asli: ${yq.actualYear}`}
                  />
                </div>
              </div>

              <div className="scoreboard-list">
                {(yq.results ?? []).map((res) => (
                  <div key={res.playerId} className={`score-row stagger-card ${res.isExact ? 'rank-1' : ''}`}>
                    <AvatarDisplay avatar={res.avatar} size={40} />
                    <div>
                      <strong>{res.playerName}</strong>{' '}
                      {res.isExact && <span className="tag-chip vip slam-badge">TEPAT!</span>}
                      <div style={{ fontSize: '0.82rem', color: 'var(--ink-muted)', fontWeight: 600 }}>
                        {res.guess > 0 ? `${res.guess} (±${res.diff} thn)` : '-'}
                      </div>
                    </div>
                    <div className="score-pts">
                      +<AnimatedNumber value={res.pointsEarned} suffix=" pts" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {!isReveal && (
          <div className="crt-panel">
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10 }}>
              <LoadingPulse label={`${game.submittedPlayerIds.length}/${players.length} TERKUNCI`} />
            </div>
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
      <div className="stage-transition" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="prompt-billboard">
          <span className="tag-chip vip">
            R2 • MANA DULUAN? ({game.questionIndex + 1}/{game.totalQuestions})
          </span>
          <h2>{oq.prompt}</h2>
        </div>

        <div className="order-list">
          {displayIds.map((id, idx) => {
            const item = itemById.get(id);
            if (!item) return null;
            return (
              <div key={id} className="order-row stagger-card">
                <div className="order-num">{idx + 1}</div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 800, fontSize: '1rem' }}>
                    {item.title}{' '}
                    {isReveal && item.year && (
                      <span className="tag-chip vip slam-badge">{item.year}</span>
                    )}
                  </div>
                </div>
                {!isReveal && isPlayer && !hasSubmitted && (
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      type="button"
                      className="btn btn-chrome btn-sm"
                      disabled={idx === 0}
                      onClick={() => moveItem(idx, -1)}
                      aria-label="Naik"
                    >
                      ▲
                    </button>
                    <button
                      type="button"
                      className="btn btn-chrome btn-sm"
                      disabled={idx === displayIds.length - 1}
                      onClick={() => moveItem(idx, 1)}
                      aria-label="Turun"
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
            onClick={() => {
              soundEngine.playLockIn();
              onSubmitOrder(orderIds, (err) => {
                if (err) setErrMsg(err);
              });
            }}
          >
            {hasSubmitted ? 'TERKUNCI ✓' : 'KUNCI URUTAN!'}
          </button>
        )}

        {isReveal && oq.results && (
          <div className="win-window stagger-card">
            <div className="win-titlebar lime">
              <span>HASIL URUTAN</span>
            </div>
            <div className="win-body scoreboard-list">
              {oq.results.map((r) => (
                <div key={r.playerId} className={`score-row stagger-card ${r.isPerfect ? 'rank-1' : ''}`}>
                  <AvatarDisplay avatar={r.avatar} size={40} />
                  <div>
                    <strong>{r.playerName}</strong>{' '}
                    {r.isPerfect && <span className="tag-chip vip slam-badge">4/4!</span>}
                    <div style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                      {r.exactCount}/4
                    </div>
                  </div>
                  <div className="score-pts">
                    +<AnimatedNumber value={r.pointsEarned} suffix=" pts" />
                  </div>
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
      <div className="stage-transition" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="prompt-billboard">
          <span className="tag-chip pedas slam-badge">R3 // TARUHAN ALL-IN!</span>
          <h2>{fw.category}</h2>
        </div>

        {isPlayer && (
          <div className="year-slider-wrap stagger-card">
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
              onChange={(e) => {
                const v = Number(e.target.value);
                setWagerVal(v);
                soundEngine.playSliderTick(fw.maxWager > 0 ? v / fw.maxWager : 0);
              }}
              className="range-y2k"
            />
            {!hasSubmitted && (
              <div style={{ display: 'flex', gap: 8, justifyContent: 'center', margin: '12px 0' }}>
                <button
                  type="button"
                  className="btn btn-chrome btn-sm"
                  onClick={() => {
                    soundEngine.playClick();
                    setWagerVal(0);
                  }}
                >
                  0
                </button>
                <button
                  type="button"
                  className="btn btn-amber btn-sm"
                  onClick={() => {
                    soundEngine.playClick();
                    setWagerVal(Math.round((fw.maxWager * 0.5) / 50) * 50);
                  }}
                >
                  50%
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    soundEngine.playClick();
                    setWagerVal(fw.maxWager);
                  }}
                >
                  ALL-IN 100%!
                </button>
              </div>
            )}
            <button
              id="btn-linimasa-wager"
              type="button"
              className="btn btn-lime btn-lg"
              disabled={hasSubmitted}
              onClick={() => {
                soundEngine.playLockIn();
                onSubmitWager(wagerVal, (err) => {
                  if (err) setErrMsg(err);
                });
              }}
            >
              {hasSubmitted ? `${fw.myWager} PTS ✓` : 'PASANG TARUHAN!'}
            </button>
          </div>
        )}

        <div className="crt-panel">
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10 }}>
            <LoadingPulse label={`${game.submittedPlayerIds.length}/${players.length} PASANG TARUHAN`} />
          </div>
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
      <div className="stage-transition" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {isReveal && <ConfettiBurst count={24} />}
        <div className="prompt-billboard">
          <span className="tag-chip pedas">
            FINAL ALL-IN {fq.myWager !== undefined ? `• ${fq.myWager} PTS` : ''}
          </span>
          <h2>{fq.prompt}</h2>
          {isReveal && fq.contextNote && (
            <div className="paper-note slam-badge" style={{ marginTop: 12, background: 'hsl(92, 66%, 84%)', fontWeight: 700 }}>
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
                className={`answer-card stagger-card ${isMine ? 'selected' : ''} ${isCorrect ? 'truth' : ''}`}
                disabled={isReveal || !isPlayer || Boolean(fq.myChoiceId)}
                onClick={() => {
                  soundEngine.playVoteCast();
                  onSubmitFinalAnswer(ch.choiceId, (err) => {
                    if (err) setErrMsg(err);
                  });
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="order-num">{ch.choiceId.toUpperCase()}</span>
                  <span className="answer-text" style={{ fontSize: '1.08rem' }}>
                    {ch.label}
                  </span>
                </div>
                {isCorrect && <span className="tag-chip aman slam-badge">BENAR!</span>}
              </button>
            );
          })}
        </div>

        {isReveal && fq.results && (
          <div className="win-window stagger-card">
            <div className="win-titlebar vermilion">
              <span>HASIL ALL-IN</span>
            </div>
            <div className="win-body scoreboard-list">
              {fq.results.map((r) => (
                <div key={r.playerId} className={`score-row stagger-card ${r.isCorrect ? 'rank-1' : ''}`}>
                  <AvatarDisplay avatar={r.avatar} size={40} />
                  <div>
                    <strong>{r.playerName}</strong>{' '}
                    <span className={`tag-chip slam-badge ${r.isCorrect ? 'aman' : 'pedas'}`}>
                      {r.isCorrect ? 'CUAN!' : 'RUNGKAD!'}
                    </span>
                  </div>
                  <div
                    className="score-pts"
                    style={{
                      color: r.delta >= 0 ? 'var(--accent-lime-dark)' : 'var(--accent-vermilion)',
                    }}
                  >
                    {r.delta >= 0 ? '+' : ''}
                    <AnimatedNumber value={r.delta} suffix=" pts" />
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
        title={`RONDE ${game.round} — LINIMASA`}
        entries={game.scoreboard}
        isMarathon={room.settings.playFormat === 'marathon'}
      />
    );
  }

  return null;
}

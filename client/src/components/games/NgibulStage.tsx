import { useEffect, useState } from 'react';
import type { NgibulView, RoomStateView } from '@sekotakbangjek/shared';
import { soundEngine } from '../../audio/soundEngine';
import { ScoreboardPanel } from '../ScoreboardPanel';
import { AnimatedNumber, ConfettiBurst, LoadingPulse } from '../VisualEffects';

interface NgibulStageProps {
  room: RoomStateView;
  game: NgibulView;
  onSubmitLie: (lie: string, cb: (err?: string) => void) => void;
  onVoteOption: (optionId: string, cb: (err?: string) => void) => void;
  onLikeLie: (optionId: string, cb: (err?: string) => void) => void;
}

export function NgibulStage({
  room,
  game,
  onSubmitLie,
  onVoteOption,
  onLikeLie,
}: NgibulStageProps) {
  const [lieDraft, setLieDraft] = useState('');
  const [errMsg, setErrMsg] = useState<string | null>(null);

  useEffect(() => {
    setLieDraft('');
    setErrMsg(null);
  }, [game.subPhase, game.round, game.questionIndex]);

  const players = room.participants.filter((p) => p.role === 'player');
  const isPlayer = room.me.role === 'player';

  if (game.subPhase === 'intro') {
    return (
      <div className="prompt-billboard intro-splash">
        <span className="tag-chip pedas slam-badge" style={{ fontSize: '0.88rem' }}>
          MINI-GAME #2
        </span>
        <h1 style={{ fontSize: 'clamp(2.4rem, 5.5vw, 3.9rem)', marginTop: 10 }}>NGIBUL</h1>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 12, flexWrap: 'wrap' }}>
          <span className="tag-chip">TIPU +500</span>
          <span className="tag-chip aman">FAKTA +1000</span>
          <span className="tag-chip vip">NGAKAK +250</span>
        </div>
      </div>
    );
  }

  if (game.subPhase === 'lie') {
    return (
      <div className="stage-transition" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="prompt-billboard">
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
            <span className="tag-chip">
              R{game.round} • {game.questionIndex + 1}/{game.totalQuestions}
            </span>
            <span className="tag-chip">{game.category}</span>
            <span className="tag-chip">{game.era.toUpperCase()}</span>
            {game.isDoublePoints && <span className="tag-chip pedas slam-badge">2X!</span>}
          </div>
          <h2>{game.blankedPrompt}</h2>
        </div>

        {isPlayer && !game.myLieSubmitted && (
          <div className="win-window stagger-card">
            <div className="win-titlebar vermilion">
              <span>TULIS HOAKS</span>
              <span>ANTI FAKTA ASLI</span>
            </div>
            <form
              className="win-body"
              style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
              onSubmit={(e) => {
                e.preventDefault();
                if (!lieDraft.trim()) return;
                setErrMsg(null);
                soundEngine.playLockIn();
                onSubmitLie(lieDraft.trim(), (err) => {
                  if (err) {
                    soundEngine.playCue('fail');
                    setErrMsg(err);
                  }
                });
              }}
            >
              <input
                id="ngibul-lie-input"
                className="input-y2k"
                maxLength={80}
                placeholder="Isi hoaks..."
                value={lieDraft}
                onChange={(e) => setLieDraft(e.target.value)}
                autoFocus
              />
              {errMsg && (
                <div
                  className="paper-note slam-badge"
                  style={{
                    background: 'hsl(11, 88%, 92%)',
                    color: 'var(--accent-vermilion-dark)',
                    fontWeight: 800,
                  }}
                >
                  {errMsg}
                </div>
              )}
              <button
                id="btn-ngibul-submit"
                type="submit"
                className="btn btn-primary btn-lg"
                disabled={!lieDraft.trim()}
              >
                SEBARKAN HOAKS!
              </button>
            </form>
          </div>
        )}

        {isPlayer && game.myLieSubmitted && (
          <div className="paper-note slam-badge" style={{ textAlign: 'center', fontWeight: 800 }}>
            &ldquo;{game.myLieText}&rdquo; ✓
          </div>
        )}

        <div className="crt-panel">
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10 }}>
            <LoadingPulse label={`${game.submittedPlayerIds.length}/${players.length} HOAKS MASUK`} />
          </div>
          <div className="status-lamps">
            {players.map((p) => {
              const ready = game.submittedPlayerIds.includes(p.id);
              return (
                <span key={p.id} className={`status-lamp ${ready ? 'ready' : ''}`}>
                  PC-0{p.seatNumber ?? '?'} {p.name} {ready ? '✓' : '...'}
                </span>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  if (game.subPhase === 'vote' || game.subPhase === 'reveal') {
    const isReveal = game.subPhase === 'reveal';
    const canVote = room.me.role !== 'host_tv' && !isReveal;

    return (
      <div className="stage-transition" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {isReveal && <ConfettiBurst count={20} />}

        <div className="prompt-billboard">
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
            <span className="tag-chip">{game.category}</span>
            {game.isDoublePoints && <span className="tag-chip pedas">2X!</span>}
            {isReveal && game.year && <span className="tag-chip vip slam-badge">{game.year}</span>}
          </div>
          <h2>{game.blankedPrompt}</h2>
          {isReveal && game.truthText && (
            <div
              className="paper-note slam-badge"
              style={{
                marginTop: 14,
                background: 'hsl(92, 66%, 84%)',
                borderWidth: 3,
                textAlign: 'left',
              }}
            >
              <div style={{ fontWeight: 800, fontSize: '1.08rem' }}>
                FAKTA ASLI: <span style={{ textTransform: 'uppercase' }}>{game.truthText}</span>
              </div>
              {game.contextNote && (
                <div style={{ marginTop: 4, fontSize: '0.88rem', fontWeight: 600 }}>
                  {game.contextNote}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="ngibul-grid">
          {game.options.map((opt) => {
            const isPicked = game.myVoteOptionId === opt.optionId;
            const isNgakak = game.myNgakakOptionId === opt.optionId;
            const fooledCount = opt.fooledNames?.length ?? 0;

            return (
              <div
                key={opt.optionId}
                className={`answer-card stagger-card ${isPicked ? 'selected' : ''} ${
                  isReveal && opt.isTruth ? 'truth' : ''
                }`}
                style={{ cursor: 'default' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
                  <div className="answer-text">{opt.text}</div>
                  {isReveal && opt.isTruth && (
                    <span className="tag-chip aman slam-badge">FAKTA ASLI!</span>
                  )}
                  {isReveal && !opt.isTruth && opt.authorNames && opt.authorNames.length > 0 && (
                    <span className="tag-chip pedas slam-badge">HOAKS: {opt.authorNames.join(' & ')}</span>
                  )}
                  {isReveal && !opt.isTruth && (!opt.authorNames || opt.authorNames.length === 0) && (
                    <span className="tag-chip">JEBAKAN</span>
                  )}
                </div>

                {!isReveal && canVote && (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                    <button
                      type="button"
                      className={`btn btn-sm ${isPicked ? 'btn-lime' : 'btn-blue'}`}
                      disabled={Boolean(opt.isMine)}
                      onClick={() => {
                        setErrMsg(null);
                        soundEngine.playVoteCast();
                        onVoteOption(opt.optionId, (err) => {
                          if (err) setErrMsg(err);
                        });
                      }}
                    >
                      {opt.isMine ? 'MILIK LO' : isPicked ? 'TERPILIH ✓' : 'FAKTA ASLI!'}
                    </button>
                    {!opt.isMine && (
                      <button
                        type="button"
                        className={`btn btn-sm ${isNgakak ? 'btn-amber' : 'btn-paper'}`}
                        onClick={() => {
                          setErrMsg(null);
                          soundEngine.playCue('sticker_wkwk');
                          onLikeLie(opt.optionId, (err) => {
                            if (err) setErrMsg(err);
                          });
                        }}
                      >
                        {isNgakak ? 'NGAKAK ✓' : 'NGAKAK'}
                      </button>
                    )}
                  </div>
                )}

                {isReveal && (
                  <div
                    style={{
                      borderTop: '2px dashed var(--ink-dark)',
                      paddingTop: 8,
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      display: 'flex',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 6,
                    }}
                  >
                    <span>
                      {fooledCount > 0
                        ? `TERTIPU: ${opt.fooledNames!.join(', ')}`
                        : opt.isTruth
                          ? 'BENAR!'
                          : 'AMAN'}
                    </span>
                    <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-vermilion)' }}>
                      {(opt.pointsForAuthor ?? 0) > 0 && (
                        <>
                          +<AnimatedNumber value={opt.pointsForAuthor ?? 0} /> tipu
                        </>
                      )}
                      {(opt.ngakakCount ?? 0) > 0 && ` • ${opt.ngakakCount} NGAKAK`}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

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
        title={`RONDE ${game.round} — NGIBUL`}
        entries={game.scoreboard}
        isMarathon={room.settings.playFormat === 'marathon'}
      />
    );
  }

  return null;
}

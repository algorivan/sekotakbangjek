import { useEffect, useState } from 'react';
import type { NgibulView, RoomStateView } from '@sekotakbangjek/shared';
import { ScoreboardPanel } from '../ScoreboardPanel';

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
      <div className="prompt-billboard">
        <span className="tag-chip pedas" style={{ fontSize: '0.88rem' }}>
          MINI-GAME #2 // FAKTA NYATA VS HOAKS
        </span>
        <h1 style={{ fontSize: 'clamp(2.2rem, 5vw, 3.6rem)', marginTop: 10 }}>NGIBUL</h1>
        <p style={{ fontSize: '1.08rem', fontWeight: 700, color: 'var(--ink-muted)', maxWidth: 640, margin: '12px auto 0' }}>
          Berita &amp; fakta viral Indonesia 2000–2026 disensor! Tulis kebohongan paling meyakinkan
          buat nipu teman lo (+500 per korban), tebak fakta aslinya (+1000), dan klik tombol NGAKAK
          buat hoaks terkocak!
        </p>
      </div>
    );
  }

  if (game.subPhase === 'lie') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="prompt-billboard">
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
            <span className="tag-chip">
              RONDE {game.round} • SOAL {game.questionIndex + 1}/{game.totalQuestions}
            </span>
            <span className="tag-chip">{game.category}</span>
            <span className="tag-chip">ERA {game.era.toUpperCase()}</span>
            {game.isDoublePoints && <span className="tag-chip pedas">FINAL POIN 2X!</span>}
          </div>
          <h2>{game.blankedPrompt}</h2>
        </div>

        {isPlayer && !game.myLieSubmitted && (
          <div className="win-window">
            <div className="win-titlebar vermilion">
              <span>KARANG KEBOHONGAN PALING MEYAKINKAN</span>
              <span>JANGAN TULIS FAKTA ASLI!</span>
            </div>
            <form
              className="win-body"
              style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
              onSubmit={(e) => {
                e.preventDefault();
                if (!lieDraft.trim()) return;
                setErrMsg(null);
                onSubmitLie(lieDraft.trim(), (err) => {
                  if (err) setErrMsg(err);
                });
              }}
            >
              <input
                id="ngibul-lie-input"
                className="input-y2k"
                maxLength={80}
                placeholder="Ketik kata/frasa palsu untuk mengisi _______ ..."
                value={lieDraft}
                onChange={(e) => setLieDraft(e.target.value)}
                autoFocus
              />
              {errMsg && (
                <div
                  className="paper-note"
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
                SEBARKAN HOAKS INI!
              </button>
            </form>
          </div>
        )}

        {isPlayer && game.myLieSubmitted && (
          <div className="paper-note" style={{ textAlign: 'center', fontWeight: 800 }}>
            Hoaks lo terkunci: &ldquo;{game.myLieText}&rdquo; — nunggu warga lain selesai ngarang...
          </div>
        )}

        <div className="crt-panel">
          <div
            style={{
              textAlign: 'center',
              fontFamily: 'var(--font-mono)',
              fontSize: '0.82rem',
              marginBottom: 10,
              color: 'var(--accent-amber)',
            }}
          >
            STATUS BIKIN HOAKS ({game.submittedPlayerIds.length}/{players.length})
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
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="prompt-billboard">
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
            <span className="tag-chip">{game.category}</span>
            {game.isDoublePoints && <span className="tag-chip pedas">POIN 2X!</span>}
            {isReveal && game.year && <span className="tag-chip vip">TAHUN {game.year}</span>}
          </div>
          <h2>{game.blankedPrompt}</h2>
          {isReveal && game.truthText && (
            <div
              className="paper-note"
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
                <div style={{ marginTop: 4, fontSize: '0.9rem', fontWeight: 600 }}>
                  {game.contextNote}
                </div>
              )}
              {(game.audienceTruthVotes ?? 0) > 0 && (
                <div style={{ marginTop: 4, fontSize: '0.8rem', fontWeight: 700 }}>
                  Penonton (Audience) yang berhasil tebak benar: {game.audienceTruthVotes}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="ngibul-grid">
          {game.options.map((opt) => {
            const isPicked = game.myVoteOptionId === opt.optionId;
            const isNgakak = game.myNgakakOptionId === opt.optionId;
            return (
              <div
                key={opt.optionId}
                className={`answer-card ${isPicked ? 'selected' : ''} ${
                  isReveal && opt.isTruth ? 'truth' : ''
                }`}
                style={{ cursor: 'default' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <div className="answer-text">{opt.text}</div>
                  {isReveal && opt.isTruth && <span className="tag-chip aman">FAKTA ASLI!</span>}
                  {isReveal && !opt.isTruth && opt.authorNames && opt.authorNames.length > 0 && (
                    <span className="tag-chip pedas">HOAKS: {opt.authorNames.join(' & ')}</span>
                  )}
                  {isReveal && !opt.isTruth && (!opt.authorNames || opt.authorNames.length === 0) && (
                    <span className="tag-chip">JEBAKAN BANG JEK</span>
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
                        onVoteOption(opt.optionId, (err) => {
                          if (err) setErrMsg(err);
                        });
                      }}
                    >
                      {opt.isMine
                        ? 'KARANGAN LO SENDIRI'
                        : isPicked
                          ? 'TEBAKAN LO ✓'
                          : 'INI FAKTA ASLI!'}
                    </button>
                    {!opt.isMine && (
                      <button
                        type="button"
                        className={`btn btn-sm ${isNgakak ? 'btn-amber' : 'btn-paper'}`}
                        onClick={() => {
                          setErrMsg(null);
                          onLikeLie(opt.optionId, (err) => {
                            if (err) setErrMsg(err);
                          });
                        }}
                      >
                        {isNgakak ? 'NGAKAK! ✓' : 'KASIH NGAKAK'}
                      </button>
                    )}
                  </div>
                )}

                {isReveal && (
                  <div
                    style={{
                      borderTop: '2px dashed var(--ink-dark)',
                      paddingTop: 8,
                      fontSize: '0.84rem',
                      fontWeight: 700,
                      display: 'flex',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 6,
                    }}
                  >
                    <span>
                      {opt.fooledNames && opt.fooledNames.length > 0
                        ? `Korban ketipu: ${opt.fooledNames.join(', ')}`
                        : opt.isTruth
                          ? 'Yang pilih ini panen poin!'
                          : 'Gak ada yang ketipu'}
                    </span>
                    <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-vermilion)' }}>
                      {(opt.pointsForAuthor ?? 0) > 0 && `+${opt.pointsForAuthor} tipu`}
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
        title={`HASIL RONDE ${game.round} — NGIBUL`}
        entries={game.scoreboard}
        isMarathon={room.settings.playFormat === 'marathon'}
      />
    );
  }

  return null;
}

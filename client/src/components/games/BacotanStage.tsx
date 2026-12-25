import { useEffect, useState } from 'react';
import type { BacotanView, RoomStateView } from '@sekotakbangjek/shared';
import { AvatarDisplay } from '../AvatarDisplay';
import { ScoreboardPanel } from '../ScoreboardPanel';

interface BacotanStageProps {
  room: RoomStateView;
  game: BacotanView;
  onSubmitAnswer: (promptId: string, answer: string, cb: (err?: string) => void) => void;
  onVote: (optionId: string, cb: (err?: string) => void) => void;
  onVoteFinal: (
    medals: { gold?: string; silver?: string; bronze?: string },
    cb: (err?: string) => void
  ) => void;
}

export function BacotanStage({
  room,
  game,
  onSubmitAnswer,
  onVote,
  onVoteFinal,
}: BacotanStageProps) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [formErr, setFormErr] = useState<string | null>(null);
  const [medals, setMedals] = useState<{ gold?: string; silver?: string; bronze?: string }>({});

  useEffect(() => {
    setFormErr(null);
    setMedals({});
  }, [game.subPhase, game.round, game.matchupIndex]);

  const players = room.participants.filter((p) => p.role === 'player');
  const isPlayer = room.me.role === 'player';

  if (game.subPhase === 'intro') {
    return (
      <div className="prompt-billboard">
        <span className="tag-chip pedas" style={{ fontSize: '0.88rem' }}>
          MINI-GAME #1 // ADU ROASTING
        </span>
        <h1 style={{ fontSize: 'clamp(2.2rem, 5vw, 3.6rem)', marginTop: 10 }}>BACOTAN</h1>
        <p style={{ fontSize: '1.08rem', fontWeight: 700, color: 'var(--ink-muted)', maxWidth: 620, margin: '12px auto 0' }}>
          Jawab prompt tren Indonesia se-kocak atau se-pedas mungkin! Ronde 1 &amp; 2 duel 1v1,
          Ronde 3 BACOTAN PAMUNGKAS skor 2X lipat!
        </p>
      </div>
    );
  }

  if (game.subPhase === 'write' || game.subPhase === 'final_write') {
    const pendingPrompts = game.myPrompts.filter((p) => !p.submitted);
    const activePrompt = pendingPrompts[0];

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="prompt-billboard">
          <span className="tag-chip vip">
            {game.subPhase === 'final_write'
              ? 'RONDE 3 // BACOTAN PAMUNGKAS (POIN 2X!)'
              : `RONDE ${game.round} // TULIS JAWABAN DI HP`}
          </span>
          {game.subPhase === 'final_write' && game.finalStage ? (
            <>
              <h2>{game.finalStage.promptText}</h2>
              <p style={{ margin: '8px 0 0', fontWeight: 600, color: 'var(--ink-muted)' }}>
                {game.finalStage.hint}
              </p>
            </>
          ) : (
            <h2>
              {isPlayer
                ? pendingPrompts.length > 0
                  ? `Sisa ${pendingPrompts.length} soal lagi untuk dijawab!`
                  : 'Semua jawaban lo sudah masuk! Nunggu warga lain selesai ngetik...'
                : 'Semua pemain sedang meracik bacotan terbaik mereka...'}
            </h2>
          )}
        </div>

        {/* Player input card */}
        {isPlayer && activePrompt && (
          <div className="win-window">
            <div className="win-titlebar vermilion">
              <span>{activePrompt.category}</span>
              <span>ERA {activePrompt.era.toUpperCase()}</span>
            </div>
            <form
              className="win-body"
              style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
              onSubmit={(e) => {
                e.preventDefault();
                const val = (drafts[activePrompt.promptId] ?? '').trim();
                if (!val) return;
                setFormErr(null);
                onSubmitAnswer(activePrompt.promptId, val, (err) => {
                  if (err) setFormErr(err);
                });
              }}
            >
              <div style={{ fontSize: '1.15rem', fontWeight: 800 }}>{activePrompt.text}</div>
              <textarea
                id="bacotan-answer-input"
                className="textarea-y2k"
                rows={3}
                maxLength={120}
                placeholder="Ketik jawaban paling kocak/pedas di sini (maks 120 huruf)..."
                value={drafts[activePrompt.promptId] ?? ''}
                onChange={(e) =>
                  setDrafts((prev) => ({ ...prev, [activePrompt.promptId]: e.target.value }))
                }
                autoFocus
              />
              {formErr && (
                <div style={{ color: 'var(--accent-vermilion)', fontWeight: 700 }}>{formErr}</div>
              )}
              <button
                id="btn-bacotan-submit"
                type="submit"
                className="btn btn-primary btn-lg"
                disabled={!(drafts[activePrompt.promptId] ?? '').trim()}
              >
                KIRIM BACOTAN!
              </button>
            </form>
          </div>
        )}

        {/* PC Status Lamps */}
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
            STATUS BILLING PEMAIN ({game.submittedPlayerIds.length}/{players.length} SELESAI)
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

  if ((game.subPhase === 'vote' || game.subPhase === 'reveal') && game.currentMatchup) {
    const m = game.currentMatchup;
    const isReveal = game.subPhase === 'reveal';

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="prompt-billboard">
          <span className="tag-chip">
            DUEL {game.matchupIndex + 1}/{game.totalMatchups} • {m.category} • ERA{' '}
            {m.era.toUpperCase()}
          </span>
          <h2>{m.promptText}</h2>
        </div>

        <div className="duel-grid">
          {m.options.map((opt, idx) => {
            const isSelected = m.myVoteOptionId === opt.optionId;
            return (
              <button
                key={opt.optionId}
                type="button"
                className={`answer-card ${isSelected ? 'selected' : ''} ${
                  opt.isSapuBersih ? 'sapu-bersih' : ''
                }`}
                disabled={isReveal || !m.canVote}
                onClick={() => {
                  setFormErr(null);
                  onVote(opt.optionId, (err) => {
                    if (err) setFormErr(err);
                  });
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                    <span className="tag-chip">{idx === 0 ? 'KUBU A' : 'KUBU B'}</span>
                    {opt.isSapuBersih && <span className="tag-chip pedas">SAPU BERSIH +500!</span>}
                  </div>
                  <div className="answer-text">&ldquo;{opt.text}&rdquo;</div>
                </div>

                {isReveal ? (
                  <div
                    style={{
                      borderTop: '2px dashed var(--ink-dark)',
                      paddingTop: 10,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {opt.authorAvatar && <AvatarDisplay avatar={opt.authorAvatar} size={36} />}
                      <strong>{opt.authorName}</strong>
                      <span
                        style={{
                          marginLeft: 'auto',
                          fontFamily: 'var(--font-mono)',
                          fontWeight: 700,
                          color: 'var(--accent-vermilion)',
                        }}
                      >
                        +{opt.pointsEarned ?? 0} pts
                      </span>
                    </div>
                    <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--ink-muted)' }}>
                      Vote Pemain: {opt.votes ?? 0}
                      {opt.voterNames && opt.voterNames.length > 0
                        ? ` (${opt.voterNames.join(', ')})`
                        : ''}
                      {(opt.audienceVotes ?? 0) > 0 && ` • Netizen: ${opt.audienceVotes}`}
                    </div>
                  </div>
                ) : (
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--ink-muted)' }}>
                    {isSelected
                      ? 'PILIHAN LO TERKUNCI ✓'
                      : m.canVote
                        ? 'KLIK UNTUK VOTE JAWABAN INI'
                        : room.me.role === 'host_tv'
                          ? 'Menunggu vote dari HP pemain...'
                          : 'Lo lagi tanding di duel ini — duduk manis aja!'}
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {formErr && (
          <div className="paper-note" style={{ color: 'var(--accent-vermilion)', fontWeight: 700 }}>
            {formErr}
          </div>
        )}
      </div>
    );
  }

  if ((game.subPhase === 'final_vote' || game.subPhase === 'final_reveal') && game.finalStage) {
    const fs = game.finalStage;
    const isReveal = game.subPhase === 'final_reveal';
    const alreadyVoted = Boolean(fs.myMedals);
    const canVoteFinal = room.me.role !== 'host_tv' && !isReveal && !alreadyVoted;

    const assignMedal = (tier: 'gold' | 'silver' | 'bronze', entryId: string) => {
      setMedals((prev) => {
        const next = { ...prev };
        // Remove entryId from any other medal tier if already picked
        if (next.gold === entryId) next.gold = undefined;
        if (next.silver === entryId) next.silver = undefined;
        if (next.bronze === entryId) next.bronze = undefined;
        next[tier] = prev[tier] === entryId ? undefined : entryId;
        return next;
      });
    };

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="prompt-billboard">
          <span className="tag-chip pedas">BACOTAN PAMUNGKAS — POIN 2X!</span>
          <h2>{fs.promptText}</h2>
          {canVoteFinal && (
            <p style={{ margin: '8px 0 0', fontWeight: 700, color: 'var(--ink-muted)' }}>
              Kasih medali EMAS (+600), PERAK (+400), &amp; PERUNGGU (+200) ke jawaban lawan paling
              pecah!
            </p>
          )}
        </div>

        <div className="ngibul-grid">
          {fs.entries.map((entry) => (
            <div
              key={entry.entryId}
              className="answer-card"
              style={{
                cursor: 'default',
                background:
                  medals.gold === entry.entryId
                    ? 'hsl(44, 95%, 82%)'
                    : medals.silver === entry.entryId
                      ? 'hsl(200, 22%, 88%)'
                      : medals.bronze === entry.entryId
                        ? 'hsl(24, 70%, 84%)'
                        : 'var(--paper-white)',
              }}
            >
              <div className="answer-text">&ldquo;{entry.text}&rdquo;</div>

              {isReveal ? (
                <div
                  style={{
                    borderTop: '2px dashed var(--ink-dark)',
                    paddingTop: 10,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    flexWrap: 'wrap',
                  }}
                >
                  {entry.authorAvatar && <AvatarDisplay avatar={entry.authorAvatar} size={36} />}
                  <strong>{entry.authorName}</strong>
                  <span className="tag-chip vip">EMAS: {entry.goldCount ?? 0}</span>
                  <span className="tag-chip">PERAK: {entry.silverCount ?? 0}</span>
                  <span className="tag-chip">PERUNGGU: {entry.bronzeCount ?? 0}</span>
                  <span
                    style={{
                      marginLeft: 'auto',
                      fontFamily: 'var(--font-mono)',
                      fontWeight: 700,
                      color: 'var(--accent-vermilion)',
                    }}
                  >
                    +{entry.totalPoints ?? 0} pts
                  </span>
                </div>
              ) : canVoteFinal && !entry.isMine ? (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className={`btn btn-sm ${medals.gold === entry.entryId ? 'btn-amber' : 'btn-paper'}`}
                    onClick={() => assignMedal('gold', entry.entryId)}
                  >
                    EMAS
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${medals.silver === entry.entryId ? 'btn-blue' : 'btn-paper'}`}
                    onClick={() => assignMedal('silver', entry.entryId)}
                  >
                    PERAK
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${medals.bronze === entry.entryId ? 'btn-primary' : 'btn-paper'}`}
                    onClick={() => assignMedal('bronze', entry.entryId)}
                  >
                    PERUNGGU
                  </button>
                </div>
              ) : (
                <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-muted)' }}>
                  {entry.isMine
                    ? 'Jawaban lo sendiri (tidak bisa di-vote)'
                    : alreadyVoted
                      ? 'Medali lo sudah dikirim ✓'
                      : 'Menunggu hasil medali...'}
                </div>
              )}
            </div>
          ))}
        </div>

        {canVoteFinal && (
          <button
            id="btn-bacotan-final-vote"
            type="button"
            className="btn btn-lime btn-lg"
            disabled={!medals.gold && !medals.silver && !medals.bronze}
            onClick={() => {
              setFormErr(null);
              onVoteFinal(medals, (err) => {
                if (err) setFormErr(err);
              });
            }}
          >
            KUNCI MEDALI PILIHAN LO!
          </button>
        )}

        {formErr && (
          <div className="paper-note" style={{ color: 'var(--accent-vermilion)', fontWeight: 700 }}>
            {formErr}
          </div>
        )}
      </div>
    );
  }

  if (game.subPhase === 'scoreboard' && game.scoreboard) {
    return (
      <ScoreboardPanel
        title={`HASIL RONDE ${game.round} — BACOTAN`}
        entries={game.scoreboard}
        isMarathon={room.settings.playFormat === 'marathon'}
      />
    );
  }

  return null;
}

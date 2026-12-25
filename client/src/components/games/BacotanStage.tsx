import { useEffect, useState } from 'react';
import type { BacotanView, RoomStateView } from '@sekotakbangjek/shared';
import { soundEngine } from '../../audio/soundEngine';
import { AvatarDisplay } from '../AvatarDisplay';
import { ScoreboardPanel } from '../ScoreboardPanel';
import { AnimatedNumber, ConfettiBurst, LoadingPulse } from '../VisualEffects';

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
      <div className="prompt-billboard intro-splash">
        <span className="tag-chip pedas slam-badge" style={{ fontSize: '0.88rem' }}>
          MINI-GAME #1
        </span>
        <h1 style={{ fontSize: 'clamp(2.4rem, 5.5vw, 3.9rem)', marginTop: 10 }}>BACOTAN</h1>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 12, flexWrap: 'wrap' }}>
          <span className="tag-chip">DUEL 1v1</span>
          <span className="tag-chip vip">SAPU BERSIH +500</span>
          <span className="tag-chip pedas">FINAL 2X</span>
        </div>
      </div>
    );
  }

  if (game.subPhase === 'write' || game.subPhase === 'final_write') {
    const pendingPrompts = game.myPrompts.filter((p) => !p.submitted);
    const activePrompt = pendingPrompts[0];

    return (
      <div className="stage-transition" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="prompt-billboard">
          <span className="tag-chip vip">
            {game.subPhase === 'final_write'
              ? 'RONDE 3 // BACOTAN PAMUNGKAS (2X)'
              : `RONDE ${game.round}`}
          </span>
          {game.subPhase === 'final_write' && game.finalStage ? (
            <h2>{game.finalStage.promptText}</h2>
          ) : (
            <h2>
              {isPlayer
                ? pendingPrompts.length > 0
                  ? `${pendingPrompts.length} SOAL`
                  : 'TERKIRIM ✓'
                : 'MENUNGGU JAWABAN...'}
            </h2>
          )}
        </div>

        {/* Player input card */}
        {isPlayer && activePrompt && (
          <div className="win-window stagger-card">
            <div className="win-titlebar vermilion">
              <span>{activePrompt.category}</span>
              <span>{activePrompt.era.toUpperCase()}</span>
            </div>
            <form
              className="win-body"
              style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
              onSubmit={(e) => {
                e.preventDefault();
                const val = (drafts[activePrompt.promptId] ?? '').trim();
                if (!val) return;
                setFormErr(null);
                soundEngine.playLockIn();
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
                placeholder="Jawaban..."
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
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10 }}>
            <LoadingPulse label={`${game.submittedPlayerIds.length}/${players.length} SELESAI`} />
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
    const hasSapuBersih = isReveal && m.options.some((o) => o.isSapuBersih);
    const totalVotes = m.options.reduce(
      (acc, o) => acc + (o.votes ?? 0) + (o.audienceVotes ?? 0),
      0
    );
    const maxVotes = Math.max(
      1,
      ...m.options.map((o) => (o.votes ?? 0) + (o.audienceVotes ?? 0))
    );

    return (
      <div
        className={`stage-transition ${hasSapuBersih ? 'sapu-bersih-shake' : ''}`}
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        {hasSapuBersih && <ConfettiBurst count={28} />}

        <div className="prompt-billboard">
          <span className="tag-chip">
            DUEL {game.matchupIndex + 1}/{game.totalMatchups} • {m.category} •{' '}
            {m.era.toUpperCase()}
          </span>
          <h2>{m.promptText}</h2>
        </div>

        <div className="duel-grid">
          {m.options.map((opt, idx) => {
            const isSelected = m.myVoteOptionId === opt.optionId;
            const optVotes = (opt.votes ?? 0) + (opt.audienceVotes ?? 0);
            const pct = totalVotes > 0 ? Math.round((optVotes / totalVotes) * 100) : 0;
            const isWinner = isReveal && optVotes === maxVotes && optVotes > 0;

            return (
              <button
                key={opt.optionId}
                type="button"
                className={`answer-card stagger-card ${isSelected ? 'selected' : ''} ${
                  opt.isSapuBersih ? 'sapu-bersih' : ''
                }`}
                disabled={isReveal || !m.canVote}
                onClick={() => {
                  setFormErr(null);
                  soundEngine.playVoteCast();
                  onVote(opt.optionId, (err) => {
                    if (err) setFormErr(err);
                  });
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                    <span className="tag-chip">{idx === 0 ? 'KUBU A' : 'KUBU B'}</span>
                    {opt.isSapuBersih && (
                      <span className="tag-chip pedas slam-badge">SAPU BERSIH +500!</span>
                    )}
                    {isSelected && !isReveal && (
                      <span className="tag-chip aman slam-badge">TERPILIH ✓</span>
                    )}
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
                      gap: 8,
                    }}
                  >
                    {/* Animated Vote Meter Bar */}
                    <div className="vote-meter-track">
                      <div
                        className={`vote-meter-fill ${isWinner ? 'winner' : ''}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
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
                        +<AnimatedNumber value={opt.pointsEarned ?? 0} suffix=" pts" />
                      </span>
                    </div>
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-muted)' }}>
                      {pct}% ({optVotes} vote)
                      {opt.voterNames && opt.voterNames.length > 0
                        ? ` — ${opt.voterNames.join(', ')}`
                        : ''}
                    </div>
                  </div>
                ) : (
                  <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-muted)' }}>
                    {isSelected ? 'TERKUNCI ✓' : m.canVote ? 'VOTE!' : 'DUEL AKTIF'}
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
      soundEngine.playMedal(tier);
      setMedals((prev) => {
        const next = { ...prev };
        if (next.gold === entryId) next.gold = undefined;
        if (next.silver === entryId) next.silver = undefined;
        if (next.bronze === entryId) next.bronze = undefined;
        next[tier] = prev[tier] === entryId ? undefined : entryId;
        return next;
      });
    };

    return (
      <div className="stage-transition" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {isReveal && <ConfettiBurst count={24} />}
        <div className="prompt-billboard">
          <span className="tag-chip pedas slam-badge">BACOTAN PAMUNGKAS — 2X!</span>
          <h2>{fs.promptText}</h2>
        </div>

        <div className="ngibul-grid">
          {fs.entries.map((entry) => (
            <div
              key={entry.entryId}
              className="answer-card stagger-card"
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
                    +<AnimatedNumber value={entry.totalPoints ?? 0} suffix=" pts" />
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
                <span className="tag-chip">
                  {entry.isMine ? 'MILIK LO' : alreadyVoted ? 'MEDALI TERKIRIM ✓' : 'MENUNGGU'}
                </span>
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
              soundEngine.playLockIn();
              onVoteFinal(medals, (err) => {
                if (err) setFormErr(err);
              });
            }}
          >
            KUNCI MEDALI!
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
        title={`RONDE ${game.round} — BACOTAN`}
        entries={game.scoreboard}
        isMarathon={room.settings.playFormat === 'marathon'}
      />
    );
  }

  return null;
}

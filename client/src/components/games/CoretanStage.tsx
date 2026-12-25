import { useEffect, useRef, useState } from 'react';
import type { CoretanView, RoomStateView } from '@sekotakbangjek/shared';
import { AvatarDisplay } from '../AvatarDisplay';
import { ProDrawingCanvas, type ProDrawingCanvasHandle } from '../ProDrawingCanvas';
import { ScoreboardPanel } from '../ScoreboardPanel';

interface CoretanStageProps {
  room: RoomStateView;
  game: CoretanView;
  onSubmitDrawing: (
    promptId: string,
    title: string,
    imageDataUrl: string,
    cb: (err?: string) => void
  ) => void;
  onVote: (optionId: string, cb: (err?: string) => void) => void;
  onVoteFinal: (
    medals: { gold?: string; silver?: string; bronze?: string },
    cb: (err?: string) => void
  ) => void;
}

export function CoretanStage({
  room,
  game,
  onSubmitDrawing,
  onVote,
  onVoteFinal,
}: CoretanStageProps) {
  const canvasRef = useRef<ProDrawingCanvasHandle | null>(null);
  const [title, setTitle] = useState('');
  const [hasDrawn, setHasDrawn] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [medals, setMedals] = useState<{ gold?: string; silver?: string; bronze?: string }>({});

  useEffect(() => {
    setFormErr(null);
    setMedals({});
    setSubmitting(false);
    if (game.subPhase === 'draw' || game.subPhase === 'final_draw') {
      setTitle('');
      setHasDrawn(false);
      canvasRef.current?.resetCanvas();
    }
  }, [game.subPhase, game.round, game.matchupIndex, game.myPrompt?.promptId]);

  const players = room.participants.filter((p) => p.role === 'player');
  const isPlayer = room.me.role === 'player';

  if (game.subPhase === 'intro') {
    return (
      <div className="prompt-billboard">
        <span className="tag-chip pedas" style={{ fontSize: '0.88rem' }}>
          MINI-GAME #4 // ADU GAMBAR &amp; KARAKTER
        </span>
        <h1 style={{ fontSize: 'clamp(2.2rem, 5vw, 3.6rem)', marginTop: 10 }}>CORETAN</h1>
        <p
          style={{
            fontSize: '1.08rem',
            fontWeight: 700,
            color: 'var(--ink-muted)',
            maxWidth: 640,
            margin: '12px auto 0',
          }}
        >
          Gambar karakter atau benda absurd sesuai prompt lalu kasih judul paling kocak! Ronde 1
          &amp; 2 duel pameran, Ronde 3 PAMERAN AKBAR poin 2X — semua karya masuk Galeri PNG di
          Podium!
        </p>
      </div>
    );
  }

  if (game.subPhase === 'draw' || game.subPhase === 'final_draw') {
    const activePrompt = game.myPrompt;
    const isSubmitted = Boolean(activePrompt?.submitted);

    const handleSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      if (!activePrompt || submitting) return;
      const trimmedTitle = title.trim();
      if (!trimmedTitle) {
        setFormErr('Kasih judul karya dulu sebelum dikirim!');
        return;
      }
      const dataUrl = canvasRef.current?.exportDataUrl() ?? '';
      if (!dataUrl) {
        setFormErr('Kanvas belum siap. Coba gores sedikit dulu!');
        return;
      }

      setFormErr(null);
      setSubmitting(true);
      onSubmitDrawing(activePrompt.promptId, trimmedTitle, dataUrl, (err) => {
        setSubmitting(false);
        if (err) setFormErr(err);
      });
    };

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="prompt-billboard">
          <span className="tag-chip vip">
            {game.subPhase === 'final_draw'
              ? 'RONDE 3 // PAMERAN AKBAR (POIN 2X!)'
              : `RONDE ${game.round} // WAKTUNYA CORAT-CORET`}
          </span>

          {game.subPhase === 'final_draw' && game.finalStage ? (
            <>
              <h2>{game.finalStage.promptText}</h2>
              <p style={{ margin: '8px 0 0', fontWeight: 600, color: 'var(--ink-muted)' }}>
                {game.finalStage.hint}
              </p>
            </>
          ) : (
            <h2>
              {isPlayer
                ? isSubmitted
                  ? 'Mahakarya lo sudah masuk pameran! Nunggu seniman lain selesai...'
                  : activePrompt?.text ?? 'Menyiapkan kanvas...'
                : 'Para seniman sedang melukis mahakarya mereka di HP masing-masing...'}
            </h2>
          )}
        </div>

        {/* Player Drawing Studio */}
        {isPlayer && activePrompt && !isSubmitted && (
          <div className="win-window">
            <div className="win-titlebar vermilion">
              <span>KANVAS PRO // {activePrompt.category}</span>
              <span>ERA {activePrompt.era.toUpperCase()}</span>
            </div>
            <form
              className="win-body"
              style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
              onSubmit={handleSubmit}
            >
              <ProDrawingCanvas
                ref={canvasRef}
                disabled={submitting}
                onHasDrawnChange={setHasDrawn}
              />

              <div>
                <label className="field-label" htmlFor="coretan-title-input">
                  Judul / Nama Karya Lo (Wajib)
                </label>
                <input
                  id="coretan-title-input"
                  className="input-y2k"
                  maxLength={48}
                  placeholder={activePrompt.titlePlaceholder}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>

              {formErr && (
                <div style={{ color: 'var(--accent-vermilion)', fontWeight: 700 }}>{formErr}</div>
              )}

              <button
                id="btn-coretan-submit"
                type="submit"
                className="btn btn-lime btn-lg"
                disabled={submitting || !title.trim() || !hasDrawn}
              >
                {submitting
                  ? 'MENGIRIM KARYA...'
                  : !hasDrawn
                    ? 'GAMBAR DULU DI KANVAS!'
                    : 'KIRIM MAHAKARYA!'}
              </button>
            </form>
          </div>
        )}

        {/* Submitted Preview for Player */}
        {isPlayer && activePrompt && isSubmitted && activePrompt.myImageDataUrl && (
          <div className="win-window">
            <div className="win-titlebar lime">
              <span>KARYA LO TERKUNCI ✓</span>
              <span>SIAP DIPAMERKAN</span>
            </div>
            <div className="win-body" style={{ textAlign: 'center' }}>
              <img
                src={activePrompt.myImageDataUrl}
                alt={activePrompt.myTitle ?? 'Karya saya'}
                className="artwork-duel-img"
                style={{ maxWidth: 360, margin: '0 auto' }}
              />
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.2rem', fontWeight: 800, marginTop: 10 }}>
                &ldquo;{activePrompt.myTitle}&rdquo;
              </div>
            </div>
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
            STATUS KANVAS SENIMAN ({game.submittedPlayerIds.length}/{players.length} SELESAI)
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
    const isTrio = m.options.length === 3;
    const labels = ['KARYA A', 'KARYA B', 'KARYA C'];

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="prompt-billboard">
          <span className="tag-chip">
            {isTrio ? 'TRIO DUEL' : 'DUEL'} {game.matchupIndex + 1}/{game.totalMatchups} •{' '}
            {m.category} • ERA {m.era.toUpperCase()}
          </span>
          <h2>{m.promptText}</h2>
        </div>

        <div className={`duel-grid ${isTrio ? 'trio' : ''}`}>
          {m.options.map((opt, idx) => {
            const isSelected = m.myVoteOptionId === opt.optionId;
            return (
              <button
                key={opt.optionId}
                type="button"
                className={`answer-card artwork-card ${isSelected ? 'selected' : ''} ${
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
                <div style={{ width: '100%' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                    <span className="tag-chip">{labels[idx] ?? `KARYA ${idx + 1}`}</span>
                    {opt.isSapuBersih && <span className="tag-chip pedas">SAPU BERSIH +500!</span>}
                  </div>
                  <div className="artwork-frame">
                    <img src={opt.imageDataUrl} alt={opt.title} className="artwork-duel-img" />
                  </div>
                  <div className="artwork-title">&ldquo;{opt.title}&rdquo;</div>
                </div>

                {isReveal ? (
                  <div
                    style={{
                      width: '100%',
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
                      ? 'VOTE LO TERKUNCI ✓'
                      : m.canVote
                        ? 'KLIK UNTUK VOTE KARYA INI'
                        : room.me.role === 'host_tv'
                          ? 'Menunggu vote dari HP pemain...'
                          : 'Karya lo lagi tanding — duduk manis aja!'}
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
          <span className="tag-chip pedas">PAMERAN AKBAR — POIN 2X!</span>
          <h2>{fs.promptText}</h2>
          {canVoteFinal && (
            <p style={{ margin: '8px 0 0', fontWeight: 700, color: 'var(--ink-muted)' }}>
              Kasih medali EMAS (+600), PERAK (+400), &amp; PERUNGGU (+200) ke karya lawan paling
              pecah!
            </p>
          )}
        </div>

        <div className="coretan-final-grid">
          {fs.entries.map((entry) => (
            <div
              key={entry.entryId}
              className="answer-card artwork-card"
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
              <div style={{ width: '100%' }}>
                <div className="artwork-frame">
                  <img src={entry.imageDataUrl} alt={entry.title} className="artwork-duel-img" />
                </div>
                <div className="artwork-title">&ldquo;{entry.title}&rdquo;</div>
              </div>

              {isReveal ? (
                <div
                  style={{
                    width: '100%',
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
                    ? 'Karya lo sendiri (tidak bisa di-vote)'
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
            id="btn-coretan-final-vote"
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
        title={`HASIL RONDE ${game.round} — CORETAN`}
        entries={game.scoreboard}
        isMarathon={room.settings.playFormat === 'marathon'}
      />
    );
  }

  return null;
}

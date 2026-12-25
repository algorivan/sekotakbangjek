import { useEffect } from 'react';
import type { PodiumView as PodiumViewData } from '@sekotakbangjek/shared';
import { soundEngine } from '../audio/soundEngine';
import { AvatarDisplay } from './AvatarDisplay';
import { AnimatedNumber, ConfettiBurst } from './VisualEffects';
import { ArtworkGallery } from './ArtworkGallery';

interface PodiumViewProps {
  podium: PodiumViewData;
  roomCode: string;
  canControl: boolean;
  onNextOrReplay: () => void;
  onReturnToLobby: () => void;
}

export function PodiumView({
  podium,
  roomCode,
  canControl,
  onNextOrReplay,
  onReturnToLobby,
}: PodiumViewProps) {
  useEffect(() => {
    soundEngine.playConfetti();
  }, [podium.completedGameId, podium.marathonStep]);

  const first = podium.rankings[0];
  const second = podium.rankings[1];
  const third = podium.rankings[2];
  const top3Order = [second, first, third]; // Classic 2 - 1 - 3 visual podium layout

  return (
    <div className="stage-transition" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <ConfettiBurst count={36} />

      {/* Visual Rising Podium */}
      <section className="win-window">
        <div className="win-titlebar amber">
          <span>
            {podium.isMarathonFinal
              ? 'JUARA UMUM MARATHON!'
              : podium.isMarathon
                ? `MARATHON ${podium.marathonStep}/${podium.marathonTotal}`
                : `PODIUM — ${podium.completedGameId.toUpperCase()}`}
          </span>
          <span>FINAL</span>
        </div>

        <div className="win-body" style={{ textAlign: 'center' }}>
          <div className="podium-blocks">
            {top3Order.map((entry, idx) => {
              const place = idx === 1 ? 1 : idx === 0 ? 2 : 3;
              if (!entry) return <div key={`empty-${place}`} />;
              const pts = podium.isMarathon ? entry.marathonScore : entry.score;
              return (
                <div key={entry.playerId} className={`podium-col place-${place}`}>
                  {place === 1 && (
                    <span className="tag-chip vip slam-badge">#1 JUARA</span>
                  )}
                  <AvatarDisplay avatar={entry.avatar} size={place === 1 ? 80 : 60} />
                  <strong style={{ fontFamily: 'var(--font-display)', fontSize: place === 1 ? '1.15rem' : '0.96rem' }}>
                    {entry.name}
                  </strong>
                  <div className={`podium-pedestal rank-${place}`}>
                    <div style={{ fontSize: '1.3rem' }}>#{place}</div>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.9rem', marginTop: 4 }}>
                      <AnimatedNumber value={pts} suffix=" pts" />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mc-bubble" style={{ maxWidth: 680, margin: '14px auto 0' }}>
            <span className="mc-tag">BANG JEK</span>
            <span style={{ fontWeight: 700 }}>{podium.mcClosing}</span>
          </div>

          {/* Remaining Rankings (4th+) */}
          {podium.rankings.length > 3 && (
            <div className="scoreboard-list" style={{ marginTop: 16, textAlign: 'left' }}>
              {podium.rankings.slice(3).map((row) => (
                <div key={row.playerId} className="score-row stagger-card">
                  <div className="order-num">#{row.rank}</div>
                  <AvatarDisplay avatar={row.avatar} size={40} />
                  <div style={{ fontWeight: 800 }}>
                    {row.name} {row.isBot && <span className="tag-chip bot">BOT</span>}
                  </div>
                  <div className="score-pts">
                    <AnimatedNumber
                      value={podium.isMarathon ? row.marathonScore : row.score}
                      suffix=" pts"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Gelar Tongkrongan Awards */}
      {podium.awards.length > 0 && (
        <section className="win-window">
          <div className="win-titlebar vermilion">
            <span>GELAR TONGKRONGAN</span>
          </div>
          <div className="win-body">
            <div className="awards-grid">
              {podium.awards.map((aw) => (
                <div key={aw.id} className="award-card stagger-card">
                  <span className="tag-chip pedas slam-badge">{aw.title}</span>
                  <AvatarDisplay avatar={aw.winnerAvatar} size={64} />
                  <strong style={{ fontFamily: 'var(--font-display)', fontSize: '1.1rem' }}>
                    {aw.winnerName}
                  </strong>
                  <div
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      color: 'var(--accent-billing)',
                    }}
                  >
                    {aw.statText}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* CORETAN Artwork Gallery & PNG Export */}
      {podium.gallery && podium.gallery.length > 0 && (
        <ArtworkGallery items={podium.gallery} roomCode={roomCode} />
      )}

      {/* Host Actions */}
      {canControl && (
        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
          {podium.nextMarathonGame ? (
            <button
              id="btn-next-marathon"
              type="button"
              className="btn btn-lime btn-lg"
              onClick={() => {
                soundEngine.playLockIn();
                onNextOrReplay();
              }}
            >
              LANJUT: {podium.nextMarathonGame.toUpperCase()} &gt;&gt;
            </button>
          ) : (
            <button
              id="btn-back-lobby"
              type="button"
              className="btn btn-primary btn-lg"
              onClick={() => {
                soundEngine.playClick();
                onReturnToLobby();
              }}
            >
              MAIN LAGI
            </button>
          )}
          {podium.nextMarathonGame && (
            <button
              type="button"
              className="btn btn-chrome"
              onClick={() => {
                soundEngine.playClick();
                onReturnToLobby();
              }}
            >
              LOBBY
            </button>
          )}
        </div>
      )}
    </div>
  );
}

import type { PodiumView as PodiumViewData } from '@sekotakbangjek/shared';
import { AvatarDisplay } from './AvatarDisplay';

interface PodiumViewProps {
  podium: PodiumViewData;
  canControl: boolean;
  onNextOrReplay: () => void;
  onReturnToLobby: () => void;
}

export function PodiumView({
  podium,
  canControl,
  onNextOrReplay,
  onReturnToLobby,
}: PodiumViewProps) {
  const champion = podium.rankings[0];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Champion Banner */}
      <section className="win-window">
        <div className="win-titlebar amber">
          <span>
            {podium.isMarathonFinal
              ? 'PODIUM JUARA UMUM MARATHON!'
              : podium.isMarathon
                ? `HASIL MARATHON (${podium.marathonStep}/${podium.marathonTotal}): ${podium.completedGameId.toUpperCase()}`
                : `PODIUM AKHIR — ${podium.completedGameId.toUpperCase()}`}
          </span>
          <span>SEKOTAK BANG JEK</span>
        </div>

        <div className="win-body" style={{ textAlign: 'center' }}>
          {champion && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
              <span className="tag-chip vip" style={{ fontSize: '0.88rem', padding: '4px 12px' }}>
                JUARA #1 TONGKRONGAN
              </span>
              <AvatarDisplay avatar={champion.avatar} size={96} />
              <h1 style={{ fontSize: 'clamp(1.8rem, 4vw, 2.7rem)', textTransform: 'uppercase' }}>
                {champion.name}
              </h1>
              <div
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: '1.5rem',
                  fontWeight: 700,
                  color: 'var(--accent-vermilion)',
                }}
              >
                {(podium.isMarathonFinal ? champion.marathonScore : champion.score).toLocaleString(
                  'id-ID'
                )}{' '}
                POIN
              </div>
              <div className="mc-bubble" style={{ maxWidth: 680 }}>
                <span className="mc-tag">BANG JEK</span>
                <span style={{ fontWeight: 700 }}>{podium.mcClosing}</span>
              </div>
            </div>
          )}

          {/* Full Rankings */}
          <div className="scoreboard-list" style={{ marginTop: 18, textAlign: 'left' }}>
            {podium.rankings.map((row) => (
              <div key={row.playerId} className={`score-row ${row.rank === 1 ? 'rank-1' : ''}`}>
                <div className="order-num">#{row.rank}</div>
                <AvatarDisplay avatar={row.avatar} size={44} />
                <div>
                  <div style={{ fontWeight: 800 }}>
                    {row.name} {row.isBot && <span className="tag-chip bot">BOT</span>}
                  </div>
                  {podium.isMarathon && (
                    <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)', fontWeight: 600 }}>
                      Skor game ini: {row.score.toLocaleString('id-ID')} pts
                    </div>
                  )}
                </div>
                <div className="score-pts">
                  {(podium.isMarathon ? row.marathonScore : row.score).toLocaleString('id-ID')} pts
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Gelar Tongkrongan Awards */}
      {podium.awards.length > 0 && (
        <section className="win-window">
          <div className="win-titlebar vermilion">
            <span>GELAR TONGKRONGAN RESMI</span>
            <span>EDISI 2000–2026</span>
          </div>
          <div className="win-body">
            <div className="awards-grid">
              {podium.awards.map((aw) => (
                <div key={aw.id} className="award-card">
                  <span className="tag-chip pedas">{aw.title}</span>
                  <AvatarDisplay avatar={aw.winnerAvatar} size={64} />
                  <strong style={{ fontFamily: 'var(--font-display)', fontSize: '1.1rem' }}>
                    {aw.winnerName}
                  </strong>
                  <div style={{ fontSize: '0.82rem', color: 'var(--ink-muted)', fontWeight: 600 }}>
                    {aw.subtitle}
                  </div>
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

      {/* Host Actions */}
      {canControl && (
        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
          {podium.nextMarathonGame ? (
            <button
              id="btn-next-marathon"
              type="button"
              className="btn btn-lime btn-lg"
              onClick={onNextOrReplay}
            >
              LANJUT MARATHON: {podium.nextMarathonGame.toUpperCase()} &gt;&gt;
            </button>
          ) : (
            <button
              id="btn-back-lobby"
              type="button"
              className="btn btn-primary btn-lg"
              onClick={onReturnToLobby}
            >
              MAIN LAGI / GANTI MINI-GAME DI LOBBY
            </button>
          )}
          {podium.nextMarathonGame && (
            <button type="button" className="btn btn-chrome" onClick={onReturnToLobby}>
              Kembali ke Lobby
            </button>
          )}
        </div>
      )}
    </div>
  );
}

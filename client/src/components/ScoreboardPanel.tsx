import type { ScoreboardEntry } from '@sekotakbangjek/shared';
import { AvatarDisplay } from './AvatarDisplay';

interface ScoreboardPanelProps {
  title: string;
  entries: ScoreboardEntry[];
  isMarathon?: boolean;
}

export function ScoreboardPanel({ title, entries, isMarathon }: ScoreboardPanelProps) {
  return (
    <div className="win-window">
      <div className="win-titlebar amber">
        <span>{title}</span>
        <span>KLASEMEN BILLING</span>
      </div>
      <div className="win-body">
        <div className="scoreboard-list">
          {entries.map((row, idx) => (
            <div key={row.playerId} className={`score-row ${idx === 0 ? 'rank-1' : ''}`}>
              <div className="order-num">#{idx + 1}</div>
              <AvatarDisplay avatar={row.avatar} size={42} />
              <div>
                <div style={{ fontWeight: 800, fontSize: '1.02rem' }}>
                  {row.name}{' '}
                  {row.isBot && <span className="tag-chip bot">BOT</span>}
                </div>
                {isMarathon && (
                  <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', fontWeight: 700 }}>
                    Total Marathon: {row.marathonScore.toLocaleString('id-ID')} pts
                  </div>
                )}
              </div>
              <div className="score-pts">
                <div>{row.score.toLocaleString('id-ID')} pts</div>
                {row.delta !== 0 && (
                  <div
                    style={{
                      fontSize: '0.78rem',
                      color: row.delta > 0 ? 'var(--accent-lime-dark)' : 'var(--accent-vermilion)',
                    }}
                  >
                    {row.delta > 0 ? `+${row.delta}` : row.delta}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

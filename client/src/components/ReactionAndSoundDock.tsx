import { useState } from 'react';
import { MYINSTANTS_SOUNDS, REACTION_STICKERS, type ReactionBurst } from '@sekotakbangjek/shared';

interface ReactionAndSoundDockProps {
  reactions: Array<ReactionBurst & { leftPct: number }>;
  activeSoundBanner: { label: string; senderName: string } | null;
  onSendReaction: (stickerId: string) => void;
  onPlaySound: (soundId: string) => void;
}

export function ReactionAndSoundDock({
  reactions,
  activeSoundBanner,
  onSendReaction,
  onPlaySound,
}: ReactionAndSoundDockProps) {
  const [boardOpen, setBoardOpen] = useState(false);
  const soundboardItems = MYINSTANTS_SOUNDS.filter((s) => s.inSoundboard);

  return (
    <>
      {/* Floating reaction stickers */}
      <div className="reaction-overlay" aria-hidden="true">
        {reactions.map((rx) => {
          const meta = REACTION_STICKERS.find((s) => s.id === rx.stickerId);
          return (
            <div
              key={rx.id}
              className={`reaction-float ${meta?.tone ?? 'funny'}`}
              style={{ left: `${rx.leftPct}%` }}
            >
              {rx.label}{' '}
              <span style={{ fontSize: '0.72rem', opacity: 0.85 }}>— {rx.senderName}</span>
            </div>
          );
        })}
      </div>

      {/* Live MyInstants toast banner */}
      {activeSoundBanner && (
        <div className="sound-toast-banner" role="status">
          SFX: {activeSoundBanner.label} ({activeSoundBanner.senderName})
        </div>
      )}

      {/* MyInstants Indonesia Soundboard Drawer */}
      {boardOpen && (
        <div className="soundboard-drawer" role="dialog" aria-label="Soundboard MyInstants Indonesia">
          <div className="win-titlebar amber">
            <span>SOUNDBOARD MYINSTANTS INDO</span>
            <button
              type="button"
              className="btn btn-paper btn-sm"
              onClick={() => setBoardOpen(false)}
            >
              TUTUP
            </button>
          </div>
          <div className="soundboard-grid">
            {soundboardItems.map((snd) => (
              <button
                key={snd.id}
                type="button"
                className="sound-pad-btn"
                style={{ backgroundColor: snd.color }}
                onClick={() => onPlaySound(snd.id)}
              >
                {snd.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Bottom Dock */}
      <div className="bottom-dock">
        {REACTION_STICKERS.map((sticker) => (
          <button
            key={sticker.id}
            type="button"
            className="btn btn-paper btn-sm"
            onClick={() => onSendReaction(sticker.id)}
          >
            {sticker.label}
          </button>
        ))}
        <button
          type="button"
          className={`btn btn-sm ${boardOpen ? 'btn-primary' : 'btn-amber'}`}
          onClick={() => setBoardOpen((prev) => !prev)}
        >
          {boardOpen ? 'TUTUP SFX' : 'SOUNDBOARD INDO'}
        </button>
      </div>
    </>
  );
}

import { useState } from 'react';
import type { DisplayMode, PlayerAvatar } from '@sekotakbangjek/shared';
import { GAME_METADATA, PRESET_AVATARS } from '@sekotakbangjek/shared';
import { soundEngine } from '../audio/soundEngine';
import { AvatarCreator } from './AvatarCreator';
import { AvatarDisplay } from './AvatarDisplay';
import { LoadingPulse } from './VisualEffects';

interface LandingPageProps {
  initialRoomCode: string;
  busy: boolean;
  error: string | null;
  onCreateRoom: (displayMode: DisplayMode, hostName: string, avatar: PlayerAvatar) => void;
  onJoinRoom: (roomCode: string, name: string, avatar: PlayerAvatar, asAudience: boolean) => void;
}

export function LandingPage({
  initialRoomCode,
  busy,
  error,
  onCreateRoom,
  onJoinRoom,
}: LandingPageProps) {
  const [joinCode, setJoinCode] = useState(initialRoomCode.toUpperCase());
  const [playerName, setPlayerName] = useState('');
  const [asAudience, setAsAudience] = useState(false);
  const [displayMode, setDisplayMode] = useState<DisplayMode>('all_in_one');
  const [avatar, setAvatar] = useState<PlayerAvatar>({
    type: 'preset',
    presetId: PRESET_AVATARS[0].id,
  });

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim() || !playerName.trim()) return;
    soundEngine.playLockIn();
    onJoinRoom(joinCode.trim().toUpperCase(), playerName.trim(), avatar, asAudience);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    soundEngine.playLockIn();
    const resolvedName =
      displayMode === 'tv_host' ? 'Layar Utama TV' : playerName.trim() || 'Bang Jek';
    onCreateRoom(displayMode, resolvedName, avatar);
  };

  return (
    <div className="stage-transition" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Hero Banner */}
      <section className="hero-banner">
        <div className="hero-marquee">
          <span>WARNET BILLING // INDO 2000–2026</span>
          <span>2–8 PEMAIN • AUDIENCE • SMART BOT</span>
        </div>
        <div className="hero-inner">
          <div>
            <h1 className="hero-title">
              SEKOTAK <span>BANG JEK</span>
            </h1>

            <div className="game-pills-grid" style={{ marginTop: 18 }}>
              {Object.values(GAME_METADATA).map((g) => (
                <div key={g.id} className="game-pill-card stagger-card">
                  <strong>{g.name}</strong>
                  <span>{g.badge}</span>
                </div>
              ))}
            </div>

            <div style={{ marginTop: 16, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                type="button"
                className="btn btn-amber btn-sm"
                onClick={() => {
                  soundEngine.startBgm();
                  soundEngine.playMcLine('mc-welcome');
                }}
              >
                PLAY BGM &amp; MC BANG JEK
              </button>
              {busy && <LoadingPulse label="MENGHUBUNGKAN..." />}
            </div>
          </div>

          <div className="win-window" style={{ boxShadow: 'var(--shadow-hard)' }}>
            <div className="win-titlebar amber">
              <span>PROFIL &amp; AVATAR</span>
              <span className="win-dots">
                <span className="win-dot" />
                <span className="win-dot" />
              </span>
            </div>
            <div className="win-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <AvatarDisplay avatar={avatar} size={56} />
                <div style={{ flex: 1 }}>
                  <label className="field-label" htmlFor="landing-name">
                    NAMA
                  </label>
                  <input
                    id="landing-name"
                    className="input-y2k"
                    maxLength={18}
                    placeholder="Nama..."
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                  />
                </div>
              </div>
              <AvatarCreator
                value={avatar}
                onChange={(next) => {
                  soundEngine.playClick();
                  setAvatar(next);
                }}
              />
            </div>
          </div>
        </div>
      </section>

      {error && (
        <div
          className="win-window slam-badge"
          role="alert"
          style={{ borderColor: 'var(--accent-vermilion)' }}
        >
          <div className="win-titlebar vermilion">
            <span>ERROR</span>
          </div>
          <div className="win-body" style={{ fontWeight: 700 }}>
            {error}
          </div>
        </div>
      )}

      {/* Join vs Create Split */}
      <div className="landing-split">
        {/* Gabung Room */}
        <section className="win-window stagger-card">
          <div className="win-titlebar vermilion">
            <span>GABUNG ROOM</span>
            <span className="win-dots">
              <span className="win-dot" />
              <span className="win-dot" />
            </span>
          </div>
          <form
            className="win-body"
            onSubmit={handleJoinSubmit}
            style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
          >
            <div>
              <label className="field-label" htmlFor="join-room-code">
                KODE 4 HURUF
              </label>
              <input
                id="join-room-code"
                className="input-y2k input-code"
                maxLength={4}
                placeholder="ABCD"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
                required
              />
            </div>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontWeight: 700,
                fontSize: '0.88rem',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={asAudience}
                onChange={(e) => {
                  soundEngine.playToggle(e.target.checked);
                  setAsAudience(e.target.checked);
                }}
              />
              PENONTON (AUDIENCE)
            </label>

            <button
              id="btn-join-room"
              type="submit"
              className="btn btn-primary btn-lg btn-block"
              disabled={busy || joinCode.trim().length < 4 || !playerName.trim()}
            >
              {busy ? 'MASUK...' : 'MASUK BILIK ROOM'}
            </button>
          </form>
        </section>

        {/* Buka Room Baru */}
        <section className="win-window stagger-card">
          <div className="win-titlebar">
            <span>BUKA ROOM BARU</span>
            <span className="win-dots">
              <span className="win-dot" />
              <span className="win-dot" />
            </span>
          </div>
          <form
            className="win-body"
            onSubmit={handleCreateSubmit}
            style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
          >
            <div>
              <div className="field-label">MODE LAYAR</div>
              <div className="segmented-row">
                <button
                  id="mode-all-in-one"
                  type="button"
                  className={`seg-btn ${displayMode === 'all_in_one' ? 'active' : ''}`}
                  onClick={() => {
                    soundEngine.playClick();
                    setDisplayMode('all_in_one');
                  }}
                >
                  ALL-IN-ONE
                </button>
                <button
                  id="mode-tv-host"
                  type="button"
                  className={`seg-btn ${displayMode === 'tv_host' ? 'active' : ''}`}
                  onClick={() => {
                    soundEngine.playClick();
                    setDisplayMode('tv_host');
                  }}
                >
                  TV + HP CONTROLLER
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <span className="tag-chip">
                {displayMode === 'all_in_one' ? 'MAIN DI LAYAR MASING-MASING' : 'SHARE SCREEN + QR HP'}
              </span>
              <span className="tag-chip aman">TANPA LOGIN</span>
            </div>

            <button
              id="btn-create-room"
              type="submit"
              className="btn btn-lime btn-lg btn-block"
              disabled={busy}
            >
              {busy ? 'MEMBUKA...' : 'BUKA ROOM SEKARANG'}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}

import { useState } from 'react';
import type { DisplayMode, PlayerAvatar } from '@sekotakbangjek/shared';
import { GAME_METADATA, PRESET_AVATARS } from '@sekotakbangjek/shared';
import { soundEngine } from '../audio/soundEngine';
import { AvatarCreator } from './AvatarCreator';
import { AvatarDisplay } from './AvatarDisplay';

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
    onJoinRoom(joinCode.trim().toUpperCase(), playerName.trim(), avatar, asAudience);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedName =
      displayMode === 'tv_host' ? 'Layar Utama TV' : playerName.trim() || 'Bang Jek';
    onCreateRoom(displayMode, resolvedName, avatar);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Hero Banner */}
      <section className="hero-banner">
        <div className="hero-marquee">
          <span>WARNET BILLING v20.26 // PARTY PACK TONGKRONGAN INDONESIA 2000–2026</span>
          <span>2–8 PEMAIN + PENONTON + SMART BOT + MYINSTANTS INDO</span>
        </div>
        <div className="hero-inner">
          <div>
            <h1 className="hero-title">
              SEKOTAK <span>BANG JEK</span>
            </h1>
            <p className="hero-subtitle">
              Game party multiplayer ala Jackbox penuh roasting, hoaks, dan nostalgia tren Indonesia
              dari zaman billing warnet 2000 sampai era cek khodam, padel &amp; AI slop 2026.
              Cukup pakai 4 huruf Room Code — tanpa login!
            </p>
            <div className="game-pills-grid">
              {Object.values(GAME_METADATA).map((g) => (
                <div key={g.id} className="game-pill-card">
                  <strong>{g.name}</strong>
                  <span>{g.tagline}</span>
                </div>
              ))}
            </div>
            <div style={{ marginTop: 14, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-amber btn-sm"
                onClick={() => {
                  soundEngine.startBgm();
                  soundEngine.playMcLine('mc-welcome');
                }}
              >
                DENGERIN SAMBUTAN MC BANG JEK + BGM INDO
              </button>
            </div>
          </div>

          <div className="win-window" style={{ boxShadow: 'var(--shadow-hard)' }}>
            <div className="win-titlebar amber">
              <span>PROFIL &amp; AVATAR KAMU</span>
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
                    Nama Tongkrongan
                  </label>
                  <input
                    id="landing-name"
                    className="input-y2k"
                    maxLength={18}
                    placeholder="Contoh: BudiWarnet"
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                  />
                </div>
              </div>
              <AvatarCreator value={avatar} onChange={setAvatar} />
            </div>
          </div>
        </div>
      </section>

      {error && (
        <div
          className="win-window"
          role="alert"
          style={{ borderColor: 'var(--accent-vermilion)' }}
        >
          <div className="win-titlebar vermilion">
            <span>PERINGATAN OPERATOR BILLING</span>
          </div>
          <div className="win-body" style={{ fontWeight: 700 }}>
            {error}
          </div>
        </div>
      )}

      {/* Join vs Create Split */}
      <div className="landing-split">
        {/* Gabung Room */}
        <section className="win-window">
          <div className="win-titlebar vermilion">
            <span>GABUNG ROOM (PAKAI KODE 4 HURUF)</span>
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
                Kode Room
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
                onChange={(e) => setAsAudience(e.target.checked)}
              />
              Masuk sebagai Penonton (Audience — ikut vote &amp; lempar stiker/sound!)
            </label>

            <button
              id="btn-join-room"
              type="submit"
              className="btn btn-primary btn-lg btn-block"
              disabled={busy || joinCode.trim().length < 4 || !playerName.trim()}
            >
              {busy ? 'MENGHUBUNGKAN...' : 'MASUK BILIK ROOM'}
            </button>
            {!playerName.trim() && (
              <small style={{ color: 'var(--ink-muted)', fontWeight: 600 }}>
                Isi dulu Nama Tongkrongan di panel atas ya.
              </small>
            )}
          </form>
        </section>

        {/* Buka Room Baru */}
        <section className="win-window">
          <div className="win-titlebar">
            <span>BUKA ROOM BARU (HOST BILLING)</span>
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
              <div className="field-label">Pilih Mode Layar Hybrid</div>
              <div className="segmented-row">
                <button
                  id="mode-all-in-one"
                  type="button"
                  className={`seg-btn ${displayMode === 'all_in_one' ? 'active' : ''}`}
                  onClick={() => setDisplayMode('all_in_one')}
                >
                  MODE ALL-IN-ONE
                </button>
                <button
                  id="mode-tv-host"
                  type="button"
                  className={`seg-btn ${displayMode === 'tv_host' ? 'active' : ''}`}
                  onClick={() => setDisplayMode('tv_host')}
                >
                  LAYAR TV + HP CONTROLLER
                </button>
              </div>
            </div>

            <div className="paper-note" style={{ fontSize: '0.86rem', fontWeight: 600 }}>
              {displayMode === 'all_in_one' ? (
                <>
                  <strong>All-in-One:</strong> Cocok buat main jarak jauh atau langsung di HP/laptop
                  masing-masing. Host langsung ikut main di kursi PC-01, gak perlu share screen!
                </>
              ) : (
                <>
                  <strong>Layar TV / Share Screen + HP Controller:</strong> Layar ini jadi Papan TV
                  Utama (lengkap dengan QR Code &amp; audio MyInstants). Pemain scan QR pakai HP
                  sebagai controller!
                </>
              )}
            </div>

            <button
              id="btn-create-room"
              type="submit"
              className="btn btn-lime btn-lg btn-block"
              disabled={busy}
            >
              {busy ? 'MEMBUKA BILLING...' : 'BUKA ROOM SEKARANG'}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}

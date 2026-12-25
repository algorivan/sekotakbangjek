import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import type {
  ContentRating,
  CustomPrompt,
  EraFilter,
  GameId,
  PlayFormat,
  RoomSettings,
  RoomStateView,
  TimerSpeed,
} from '@sekotakbangjek/shared';
import { GAME_METADATA } from '@sekotakbangjek/shared';
import { AvatarDisplay } from './AvatarDisplay';
import { CustomPromptModal } from './CustomPromptModal';

interface LobbyViewProps {
  room: RoomStateView;
  onUpdateSettings: (patch: Partial<RoomSettings>) => void;
  onAddBot: () => void;
  onRemoveBot: (botId?: string) => void;
  onKickPlayer: (participantId: string) => void;
  onStartGame: () => void;
  onAddCustomPrompt: (
    payload: {
      gameId: 'bacotan' | 'ngibul';
      era: '2000s' | '2010s' | '2020s';
      rating: ContentRating;
      prompt: string;
      truth?: string;
      contextNote?: string;
    },
    cb: (err?: string) => void
  ) => void;
  onRemoveCustomPrompt: (promptId: string) => void;
  onImportPrompts: (prompts: Array<Omit<CustomPrompt, 'id'>>, cb: (msg: string) => void) => void;
}

export function LobbyView({
  room,
  onUpdateSettings,
  onAddBot,
  onRemoveBot,
  onKickPlayer,
  onStartGame,
  onAddCustomPrompt,
  onRemoveCustomPrompt,
  onImportPrompts,
}: LobbyViewProps) {
  const [qrUrl, setQrUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [showCustomModal, setShowCustomModal] = useState(false);

  const joinLink =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname.replace(/\/join\/[a-zA-Z0-9]+$/, '/')}?room=${room.roomCode}`
      : `/?room=${room.roomCode}`;

  useEffect(() => {
    QRCode.toDataURL(joinLink, {
      margin: 1,
      width: 220,
      color: { dark: '#0d1b1e', light: '#ffffff' },
    })
      .then(setQrUrl)
      .catch(() => {});
  }, [joinLink]);

  const activePlayers = room.participants
    .filter((p) => p.role === 'player')
    .sort((a, b) => (a.seatNumber ?? 99) - (b.seatNumber ?? 99));
  const audienceList = room.participants.filter((p) => p.role === 'audience');
  const bots = activePlayers.filter((p) => p.isBot);
  const canControl = room.me.canControlRoom;

  const copyLink = () => {
    navigator.clipboard?.writeText(joinLink).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const slots = Array.from({ length: 8 }, (_, idx) => {
    const seat = idx + 1;
    const occupant = activePlayers.find((p) => p.seatNumber === seat);
    return { seat, occupant };
  });

  return (
    <div className="lobby-grid">
      {/* Left: Room Code, QR, and Warnet PC-01..PC-08 Seats */}
      <section className="win-window">
        <div className="win-titlebar">
          <span>
            BILLING WARNET EXPLORER —{' '}
            {room.settings.displayMode === 'tv_host' ? 'MODE TV + CONTROLLER' : 'MODE ALL-IN-ONE'}
          </span>
          <span>{activePlayers.length}/8 PC AKTIF</span>
        </div>

        <div className="win-body">
          <div className="room-code-hero">
            <div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem', opacity: 0.85 }}>
                KODE ROOM — SCAN QR ATAU BUKA LINK:
              </div>
              <div className="room-code-digits" id="lobby-room-code">
                {room.roomCode}
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-amber btn-sm" onClick={copyLink}>
                  {copied ? 'LINK TERSALIN!' : 'SALIN LINK JOIN'}
                </button>
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.78rem',
                    color: 'var(--ink-light-muted)',
                    alignSelf: 'center',
                  }}
                >
                  Penonton: {room.audienceCount}
                </span>
              </div>
            </div>

            {qrUrl && (
              <div className="qr-box" title="Scan QR untuk gabung room dari HP">
                <img src={qrUrl} alt={`QR Code gabung room ${room.roomCode}`} />
              </div>
            )}
          </div>

          <div className="pc-slots-grid">
            {slots.map(({ seat, occupant }) =>
              occupant ? (
                <div
                  key={seat}
                  className={`pc-slot ${!occupant.connected && !occupant.isBot ? 'disconnected' : ''}`}
                >
                  <AvatarDisplay avatar={occupant.avatar} size={44} />
                  <div className="pc-meta">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span className="pc-badge">PC-0{seat}</span>
                      <span className="pc-name">{occupant.name}</span>
                    </div>
                    <div className="pc-tags">
                      {occupant.id === room.me.id && <span className="tag-chip">LO</span>}
                      {occupant.isHost && <span className="tag-chip vip">HOST</span>}
                      {occupant.isVip && !occupant.isHost && (
                        <span className="tag-chip vip">VIP</span>
                      )}
                      {occupant.isBot && <span className="tag-chip bot">SMART BOT</span>}
                      {!occupant.connected && !occupant.isBot && (
                        <span className="tag-chip pedas">PUTUS</span>
                      )}
                    </div>
                  </div>
                  {canControl && occupant.id !== room.me.id && !occupant.isHost && (
                    <button
                      type="button"
                      className="btn btn-chrome btn-sm"
                      title={occupant.isBot ? 'Hapus Bot' : 'Keluarkan pemain'}
                      onClick={() =>
                        occupant.isBot ? onRemoveBot(occupant.id) : onKickPlayer(occupant.id)
                      }
                    >
                      X
                    </button>
                  )}
                </div>
              ) : (
                <div key={seat} className="pc-slot empty">
                  <span className="pc-badge" style={{ opacity: 0.6 }}>
                    PC-0{seat}
                  </span>
                  <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--ink-muted)' }}>
                    Kursi kosong — nunggu warga masuk...
                  </span>
                </div>
              )
            )}
          </div>

          {audienceList.length > 0 && (
            <div className="paper-note" style={{ marginTop: 12, fontSize: '0.84rem' }}>
              <strong>Penonton / Audience ({audienceList.length}):</strong>{' '}
              {audienceList.map((a) => a.name).join(', ')}
            </div>
          )}

          <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
            {canControl && (
              <>
                <button
                  id="btn-add-bot"
                  type="button"
                  className="btn btn-blue btn-sm"
                  onClick={onAddBot}
                  disabled={activePlayers.length >= 8}
                >
                  + Tambah Smart Bot
                </button>
                <button
                  type="button"
                  className="btn btn-chrome btn-sm"
                  onClick={() => onRemoveBot()}
                  disabled={bots.length === 0}
                >
                  - Hapus Bot ({bots.length})
                </button>
              </>
            )}
            <button
              id="btn-custom-prompts"
              type="button"
              className="btn btn-paper btn-sm"
              onClick={() => setShowCustomModal(true)}
            >
              Custom Prompt ({room.customPrompts.length})
            </button>
          </div>
        </div>
      </section>

      {/* Right: Host Game Control Panel */}
      <section className="win-window">
        <div className="win-titlebar vermilion">
          <span>PANEL KONTROL OPERATOR</span>
          <span>{canControl ? 'AKSES HOST/VIP' : 'VIEW ONLY'}</span>
        </div>

        <div className="win-body">
          {/* Play Format */}
          <div className="setting-group">
            <div className="field-label">Format Sesi</div>
            <div className="segmented-row">
              {(
                [
                  { id: 'single', label: '1 Mini-Game (~8 mnt)' },
                  { id: 'marathon', label: 'MARATHON 3 GAME!' },
                ] as Array<{ id: PlayFormat; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={!canControl}
                  className={`seg-btn ${room.settings.playFormat === opt.id ? 'active' : ''}`}
                  onClick={() => onUpdateSettings({ playFormat: opt.id })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Mini-Game Selector */}
          {room.settings.playFormat === 'single' ? (
            <div className="setting-group">
              <div className="field-label">Pilih Mini-Game</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {(['bacotan', 'ngibul', 'linimasa'] as GameId[]).map((gid) => {
                  const meta = GAME_METADATA[gid];
                  const active = room.settings.gameId === gid;
                  return (
                    <button
                      key={gid}
                      id={`select-game-${gid}`}
                      type="button"
                      disabled={!canControl}
                      className="paper-note"
                      onClick={() => onUpdateSettings({ gameId: gid })}
                      style={{
                        textAlign: 'left',
                        cursor: canControl ? 'pointer' : 'default',
                        background: active ? 'var(--accent-amber)' : 'var(--paper-white)',
                        borderWidth: active ? 3 : 2,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong style={{ fontFamily: 'var(--font-display)', fontSize: '1.05rem' }}>
                          {meta.name} — {meta.tagline}
                        </strong>
                        <span className="tag-chip">{meta.badge}</span>
                      </div>
                      <div style={{ fontSize: '0.82rem', marginTop: 4, color: 'var(--ink-dark)' }}>
                        {meta.shortDesc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="paper-note" style={{ marginBottom: 14, background: 'hsl(44, 88%, 85%)' }}>
              <strong>MODE MARATHON AKTIF:</strong> Ketiga mini-game (BACOTAN → NGIBUL → LINIMASA)
              dimainkan berurutan dengan skor akumulatif untuk mencari Juara Umum Tongkrongan!
            </div>
          )}

          {/* Era Filter */}
          <div className="setting-group">
            <div className="field-label">Filter Era Tren Indonesia</div>
            <div className="segmented-row">
              {(
                [
                  { id: 'all', label: 'All 2000–2026' },
                  { id: '2000s', label: '2000–2009' },
                  { id: '2010s', label: '2010–2019' },
                  { id: '2020s', label: '2020–2026' },
                ] as Array<{ id: EraFilter; label: string }>
              ).map((era) => (
                <button
                  key={era.id}
                  type="button"
                  disabled={!canControl}
                  className={`seg-btn ${room.settings.eraFilter === era.id ? 'active' : ''}`}
                  onClick={() => onUpdateSettings({ eraFilter: era.id })}
                >
                  {era.label}
                </button>
              ))}
            </div>
          </div>

          {/* Content Rating Toggle */}
          <div className="setting-group">
            <div className="field-label">Batas Konten &amp; Sensor Bahasa</div>
            <div className="segmented-row">
              <button
                id="rating-pedas"
                type="button"
                disabled={!canControl}
                className={`seg-btn ${room.settings.contentRating === 'pedas' ? 'active-hot' : ''}`}
                onClick={() => onUpdateSettings({ contentRating: 'pedas' })}
              >
                MODE PEDAS (DEWASA / NO SENSOR)
              </button>
              <button
                id="rating-aman"
                type="button"
                disabled={!canControl}
                className={`seg-btn ${room.settings.contentRating === 'aman' ? 'active-safe' : ''}`}
                onClick={() => onUpdateSettings({ contentRating: 'aman' })}
              >
                MODE AMAN (SENSOR KANTOR)
              </button>
            </div>
          </div>

          {/* Timer Speed */}
          <div className="setting-group">
            <div className="field-label">Kecepatan Timer Billing</div>
            <div className="segmented-row">
              {(
                [
                  { id: 'santai', label: 'Santai (65d)' },
                  { id: 'normal', label: 'Normal (48d)' },
                  { id: 'ngebut', label: 'Ngebut (30d)' },
                ] as Array<{ id: TimerSpeed; label: string }>
              ).map((spd) => (
                <button
                  key={spd.id}
                  type="button"
                  disabled={!canControl}
                  className={`seg-btn ${room.settings.timerSpeed === spd.id ? 'active' : ''}`}
                  onClick={() => onUpdateSettings({ timerSpeed: spd.id })}
                >
                  {spd.label}
                </button>
              ))}
            </div>
          </div>

          {canControl ? (
            <button
              id="btn-start-game"
              type="button"
              className="btn btn-lime btn-lg btn-block"
              disabled={activePlayers.length < 2}
              onClick={onStartGame}
            >
              {activePlayers.length < 2
                ? 'BUTUH MINIMAL 2 PEMAIN (ATAU TAMBAH BOT)'
                : `MULAI BILLING ${
                    room.settings.playFormat === 'marathon'
                      ? 'MARATHON'
                      : room.settings.gameId.toUpperCase()
                  }!`}
            </button>
          ) : (
            <div className="paper-note" style={{ textAlign: 'center', fontWeight: 700 }}>
              Menunggu Host / VIP menekan tombol Mulai... Sambil nunggu, boleh lempar stiker atau tes
              Soundboard MyInstants di bawah!
            </div>
          )}
        </div>
      </section>

      {showCustomModal && (
        <CustomPromptModal
          prompts={room.customPrompts}
          canDelete={canControl}
          onAdd={onAddCustomPrompt}
          onRemove={onRemoveCustomPrompt}
          onImport={onImportPrompts}
          onClose={() => setShowCustomModal(false)}
        />
      )}
    </div>
  );
}

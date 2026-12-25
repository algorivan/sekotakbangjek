import { useEffect, useRef, useState } from 'react';
import type {
  ContentRating,
  CustomPrompt,
  DisplayMode,
  GameCueId,
  PlayerAvatar,
  ReactionBurst,
  RoomSettings,
  RoomStateView,
} from '@sekotakbangjek/shared';
import {
  clearStoredSession,
  getSocket,
  isStaticP2PMode,
  loadStoredSession,
  saveStoredSession,
} from './socket';
import { soundEngine } from './audio/soundEngine';
import { LandingPage } from './components/LandingPage';
import { LobbyView } from './components/LobbyView';
import { PodiumView } from './components/PodiumView';
import { CountdownBadge } from './components/CountdownBadge';
import { ReactionAndSoundDock } from './components/ReactionAndSoundDock';
import { BacotanStage } from './components/games/BacotanStage';
import { NgibulStage } from './components/games/NgibulStage';
import { LinimasaStage } from './components/games/LinimasaStage';
import { CoretanStage } from './components/games/CoretanStage';

function extractInitialRoomCode(): string {
  if (typeof window === 'undefined') return '';
  const params = new URLSearchParams(window.location.search);
  const queryRoom = params.get('room');
  if (queryRoom) return queryRoom.toUpperCase().slice(0, 4);
  const match = window.location.pathname.match(/\/join\/([a-zA-Z]{4})/);
  return match ? match[1].toUpperCase() : '';
}

export function App() {
  const [room, setRoom] = useState<RoomStateView | null>(null);
  const [connected, setConnected] = useState(isStaticP2PMode());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [crtEnabled, setCrtEnabled] = useState(true);
  const [muted, setMuted] = useState(false);
  const [bgmEnabled, setBgmEnabled] = useState(true);
  const [reactions, setReactions] = useState<Array<ReactionBurst & { leftPct: number }>>([]);
  const [activeSoundBanner, setActiveSoundBanner] = useState<{
    label: string;
    senderName: string;
  } | null>(null);

  const prevPhaseKeyRef = useRef<string>('');
  const prevPlayerCountRef = useRef<number>(0);
  const hasAutoMutedRef = useRef(false);
  const initialRoomCode = useRef(extractInitialRoomCode()).current;

  // Apply CRT class on root body
  useEffect(() => {
    document.body.classList.toggle('crt-enabled', crtEnabled);
    return () => document.body.classList.remove('crt-enabled');
  }, [crtEnabled]);

  useEffect(() => {
    soundEngine.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    soundEngine.setBgmEnabled(bgmEnabled);
  }, [bgmEnabled]);

  useEffect(() => {
    soundEngine.startBgm();
  }, []);

  // Socket lifecycle + auto-reconnect
  useEffect(() => {
    const socket = getSocket();

    const tryReconnect = () => {
      const saved = loadStoredSession();
      if (!saved) return;
      if (isStaticP2PMode() && saved.isP2PHost) {
        clearStoredSession();
        return;
      }
      socket.emit(
        'room:reconnect',
        { roomCode: saved.roomCode, sessionToken: saved.sessionToken },
        (res) => {
          if (!res.ok) {
            clearStoredSession();
          }
        }
      );
    };

    const onConnect = () => {
      setConnected(true);
      tryReconnect();
    };

    const onDisconnect = () => {
      setConnected(false);
    };

    const onRoomState = (nextState: RoomStateView) => {
      setRoom(nextState);
      setError(null);

      // Smart audio default: HP Controller in tv_host mode defaults to muted so phones don't echo the TV
      if (!hasAutoMutedRef.current) {
        hasAutoMutedRef.current = true;
        if (nextState.settings.displayMode === 'tv_host' && nextState.me.role !== 'host_tv') {
          setMuted(true);
        }
      }

      // Trigger MyInstants Indonesia audio cues on key game transitions
      if (nextState.phase === 'lobby' && nextState.activePlayerCount > prevPlayerCountRef.current && prevPlayerCountRef.current > 0) {
        soundEngine.playCue('join');
      }
      prevPlayerCountRef.current = nextState.activePlayerCount;

      const phaseKey = `${nextState.phase}:${nextState.game?.gameId ?? ''}:${nextState.game?.subPhase ?? ''}:${
        nextState.game?.round ?? ''
      }:${
        nextState.game?.gameId === 'bacotan' || nextState.game?.gameId === 'coretan'
          ? nextState.game.matchupIndex
          : nextState.game?.questionIndex ?? ''
      }`;

      if (phaseKey !== prevPhaseKeyRef.current) {
        prevPhaseKeyRef.current = phaseKey;
        soundEngine.playWhoosh();
        if (nextState.phase === 'lobby') {
          soundEngine.playMcLine('mc-lobby');
        } else if (nextState.phase === 'podium') {
          soundEngine.playCue('victory');
          setTimeout(() => soundEngine.playMcLine('mc-podium'), 900);
        } else if (nextState.game) {
          const sp = nextState.game.subPhase;
          if (sp === 'intro') {
            soundEngine.playCue('intro');
            const mcIntro =
              nextState.game.gameId === 'bacotan'
                ? 'mc-bacotan'
                : nextState.game.gameId === 'ngibul'
                  ? 'mc-ngibul'
                  : 'mc-linimasa';
            setTimeout(() => soundEngine.playMcLine(mcIntro), 650);
          } else if (sp === 'reveal' || sp === 'final_reveal') {
            if (
              (nextState.game.gameId === 'bacotan' || nextState.game.gameId === 'coretan') &&
              nextState.game.currentMatchup?.options.some((o) => o.isSapuBersih)
            ) {
              soundEngine.playCue('sapuBersih');
              setTimeout(() => soundEngine.playMcLine('mc-sapu-bersih'), 700);
            } else if (
              nextState.game.gameId === 'ngibul' &&
              nextState.game.options.some((o) => !o.isTruth && (o.fooledPlayerIds?.length ?? 0) > 0)
            ) {
              soundEngine.playCue('hoaxTrap');
            } else {
              soundEngine.playCue('reveal');
            }
          } else if (sp === 'year_reveal' || sp === 'order_reveal') {
            soundEngine.playCue('ding');
          }
        }
      }
    };

    const onReaction = (burst: ReactionBurst) => {
      const leftPct = 10 + Math.random() * 72;
      setReactions((prev) => [...prev.slice(-14), { ...burst, leftPct }]);
      const cueKey = `sticker_${burst.stickerId}` as GameCueId;
      soundEngine.playCue(cueKey);
      setTimeout(() => {
        setReactions((prev) => prev.filter((r) => r.id !== burst.id));
      }, 2500);
    };

    const onSound = (payload: { soundId: string; label: string; senderName: string }) => {
      soundEngine.playMyInstantsById(payload.soundId, 'ding');
      setActiveSoundBanner({ label: payload.label, senderName: payload.senderName });
      setTimeout(() => {
        setActiveSoundBanner((cur) => (cur?.label === payload.label ? null : cur));
      }, 2600);
    };

    const onKicked = (payload: { reason: string }) => {
      clearStoredSession();
      setRoom(null);
      setError(payload.reason);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('room:state', onRoomState);
    socket.on('room:reaction', onReaction);
    socket.on('room:sound', onSound);
    socket.on('room:kicked', onKicked);

    if (socket.connected) {
      onConnect();
    }

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('room:state', onRoomState);
      socket.off('room:reaction', onReaction);
      socket.off('room:sound', onSound);
      socket.off('room:kicked', onKicked);
    };
  }, []);

  const socket = getSocket();

  const handleCreateRoom = (displayMode: DisplayMode, hostName: string, avatar: PlayerAvatar) => {
    setBusy(true);
    setError(null);
    hasAutoMutedRef.current = false;
    socket.emit('room:create', { displayMode, hostName, avatar }, (res) => {
      setBusy(false);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      saveStoredSession({
        roomCode: res.data.roomCode,
        sessionToken: res.data.sessionToken,
        participantId: res.data.participantId,
        isP2PHost: isStaticP2PMode(),
      });
      soundEngine.playCue('join');
    });
  };

  const handleJoinRoom = (
    roomCode: string,
    name: string,
    avatar: PlayerAvatar,
    asAudience: boolean
  ) => {
    setBusy(true);
    setError(null);
    hasAutoMutedRef.current = false;
    socket.emit('room:join', { roomCode, name, avatar, asAudience }, (res) => {
      setBusy(false);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      saveStoredSession({
        roomCode: res.data.roomCode,
        sessionToken: res.data.sessionToken,
        participantId: res.data.participantId,
        isP2PHost: false,
      });
    });
  };

  const handleLeaveRoom = () => {
    socket.emit('room:leave', () => {
      clearStoredSession();
      setRoom(null);
      hasAutoMutedRef.current = false;
    });
  };

  const isPhoneController =
    room !== null && room.settings.displayMode === 'tv_host' && room.me.role !== 'host_tv';

  return (
    <div className="app-shell">
      {/* Warnet Billing Topbar */}
      <header className="billing-topbar">
        <div className="topbar-brand">
          <span className="brand-badge">SEKOTAK BANG JEK</span>
          {isStaticP2PMode() && <span className="tag-chip aman">P2P ONLINE</span>}
          {room && (
            <span className="room-chip">
              ROOM: {room.roomCode}
              <span style={{ opacity: 0.7 }}>
                ({room.me.role === 'host_tv' ? 'TV HOST' : room.me.role === 'audience' ? 'PENONTON' : room.me.name})
              </span>
            </span>
          )}
          {!connected && (
            <span className="tag-chip pedas">RECONNECTING...</span>
          )}
        </div>

        <div className="topbar-controls">
          <button
            type="button"
            className={`btn btn-sm ${bgmEnabled && !muted ? 'btn-lime' : 'btn-chrome'}`}
            onClick={() => {
              soundEngine.playToggle(!bgmEnabled);
              setBgmEnabled((b) => !b);
            }}
          >
            {bgmEnabled ? 'BGM: ON' : 'BGM: OFF'}
          </button>
          <button
            type="button"
            className={`btn btn-sm ${muted ? 'btn-chrome' : 'btn-amber'}`}
            onClick={() => setMuted((m) => !m)}
          >
            {muted ? 'AUDIO: OFF' : 'AUDIO: ON'}
          </button>
          <button
            type="button"
            className={`btn btn-sm ${crtEnabled ? 'btn-blue' : 'btn-chrome'}`}
            onClick={() => {
              soundEngine.playToggle(!crtEnabled);
              setCrtEnabled((c) => !c);
            }}
          >
            {crtEnabled ? 'CRT: ON' : 'CRT: OFF'}
          </button>
          {room && (
            <button
              type="button"
              className="btn btn-paper btn-sm"
              onClick={() => {
                soundEngine.playClick();
                handleLeaveRoom();
              }}
            >
              KELUAR
            </button>
          )}
        </div>
      </header>

      {/* Main Stage */}
      <main className={`main-stage ${isPhoneController ? 'controller-mode' : ''}`}>
        {!room ? (
          <LandingPage
            initialRoomCode={initialRoomCode}
            busy={busy}
            error={error}
            onCreateRoom={handleCreateRoom}
            onJoinRoom={handleJoinRoom}
          />
        ) : room.phase === 'lobby' ? (
          <LobbyView
            room={room}
            onUpdateSettings={(patch: Partial<RoomSettings>) =>
              socket.emit('room:updateSettings', patch)
            }
            onAddBot={() => socket.emit('room:addBot')}
            onRemoveBot={(botId?: string) => socket.emit('room:removeBot', { botId })}
            onKickPlayer={(participantId: string) =>
              socket.emit('room:kickPlayer', { participantId })
            }
            onStartGame={() =>
              socket.emit('game:start', (res) => {
                if (!res.ok) setError(res.error);
              })
            }
            onAddCustomPrompt={(payload, cb) =>
              socket.emit('room:addCustomPrompt', payload, (res) =>
                cb(res.ok ? undefined : res.error)
              )
            }
            onRemoveCustomPrompt={(promptId: string) =>
              socket.emit('room:removeCustomPrompt', { promptId })
            }
            onImportPrompts={(prompts: Array<Omit<CustomPrompt, 'id'>>, cb) =>
              socket.emit('room:importPrompts', { prompts }, (res) =>
                cb(res.ok ? `Berhasil import ${res.data.importedCount} soal!` : res.error)
              )
            }
          />
        ) : room.phase === 'playing' && room.game ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Shared Active Game Header Bar */}
            <div className="stage-header-bar">
              <div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span className="brand-badge" style={{ background: 'var(--accent-vermilion)' }}>
                    {room.game.gameId.toUpperCase()}
                  </span>
                  <span className="tag-chip vip">RONDE {room.game.round}/3</span>
                  {room.settings.playFormat === 'marathon' && (
                    <span className="tag-chip bot">
                      MARATHON {room.marathonIndex + 1}/{room.marathonQueue.length}
                    </span>
                  )}
                  <span className={`tag-chip ${room.settings.contentRating}`}>
                    {room.settings.contentRating === 'pedas' ? 'PEDAS' : 'AMAN'}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <CountdownBadge
                  phaseEndsAt={room.phaseEndsAt}
                  serverNow={room.serverNow}
                  enableTickSound={!muted}
                />
                {room.me.canControlRoom && (
                  <button
                    id="btn-host-next"
                    type="button"
                    className="btn btn-chrome btn-sm"
                    onClick={() => socket.emit('game:hostNext')}
                    title="Lanjut paksa ke fase berikutnya"
                  >
                    SKIP / LANJUT &gt;&gt;
                  </button>
                )}
              </div>
            </div>

            {/* Bang Jek MC Commentary */}
            <div className="mc-bubble">
              <span className="mc-tag">BANG JEK</span>
              <span style={{ fontWeight: 700, fontSize: '0.96rem' }}>{room.game.mcComment}</span>
            </div>

            {/* Active Mini-Game Stage */}
            {room.game.gameId === 'bacotan' && (
              <BacotanStage
                room={room}
                game={room.game}
                onSubmitAnswer={(promptId, answer, cb) =>
                  socket.emit('bacotan:submitAnswer', { promptId, answer }, (res) =>
                    cb(res.ok ? undefined : res.error)
                  )
                }
                onVote={(optionId, cb) =>
                  socket.emit('bacotan:vote', { optionId }, (res) =>
                    cb(res.ok ? undefined : res.error)
                  )
                }
                onVoteFinal={(medals, cb) =>
                  socket.emit('bacotan:voteFinal', medals, (res) =>
                    cb(res.ok ? undefined : res.error)
                  )
                }
              />
            )}

            {room.game.gameId === 'ngibul' && (
              <NgibulStage
                room={room}
                game={room.game}
                onSubmitLie={(lie, cb) =>
                  socket.emit('ngibul:submitLie', { lie }, (res) =>
                    cb(res.ok ? undefined : res.error)
                  )
                }
                onVoteOption={(optionId, cb) =>
                  socket.emit('ngibul:voteOption', { optionId }, (res) =>
                    cb(res.ok ? undefined : res.error)
                  )
                }
                onLikeLie={(optionId, cb) =>
                  socket.emit('ngibul:likeLie', { optionId }, (res) =>
                    cb(res.ok ? undefined : res.error)
                  )
                }
              />
            )}

            {room.game.gameId === 'linimasa' && (
              <LinimasaStage
                room={room}
                game={room.game}
                onSubmitYear={(year, cb) =>
                  socket.emit('linimasa:submitYear', { year }, (res) =>
                    cb(res.ok ? undefined : res.error)
                  )
                }
                onSubmitOrder={(order, cb) =>
                  socket.emit('linimasa:submitOrder', { order }, (res) =>
                    cb(res.ok ? undefined : res.error)
                  )
                }
                onSubmitWager={(wager, cb) =>
                  socket.emit('linimasa:submitWager', { wager }, (res) =>
                    cb(res.ok ? undefined : res.error)
                  )
                }
                onSubmitFinalAnswer={(choiceId, cb) =>
                  socket.emit('linimasa:submitFinalAnswer', { choiceId }, (res) =>
                    cb(res.ok ? undefined : res.error)
                  )
                }
              />
            )}

            {room.game.gameId === 'coretan' && (
              <CoretanStage
                room={room}
                game={room.game}
                onSubmitDrawing={(promptId, title, imageDataUrl, cb) =>
                  socket.emit('coretan:submitDrawing', { promptId, title, imageDataUrl }, (res) =>
                    cb(res.ok ? undefined : res.error)
                  )
                }
                onVote={(optionId, cb) =>
                  socket.emit('coretan:vote', { optionId }, (res) =>
                    cb(res.ok ? undefined : res.error)
                  )
                }
                onVoteFinal={(medals, cb) =>
                  socket.emit('coretan:voteFinal', medals, (res) =>
                    cb(res.ok ? undefined : res.error)
                  )
                }
              />
            )}
          </div>
        ) : room.phase === 'podium' && room.podium ? (
          <PodiumView
            podium={room.podium}
            roomCode={room.roomCode}
            canControl={room.me.canControlRoom}
            onNextOrReplay={() => socket.emit('game:hostNext')}
            onReturnToLobby={() => socket.emit('game:returnToLobby')}
          />
        ) : null}
      </main>

      {/* Bottom Live Reaction Stickers + MyInstants Indonesia Soundboard Dock (active inside rooms) */}
      {room && (
        <ReactionAndSoundDock
          reactions={reactions}
          activeSoundBanner={activeSoundBanner}
          onSendReaction={(stickerId) => socket.emit('room:sendReaction', { stickerId })}
          onPlaySound={(soundId) => socket.emit('room:playSound', { soundId })}
        />
      )}
    </div>
  );
}

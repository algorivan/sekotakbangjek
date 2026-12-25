import Peer, { type DataConnection } from 'peerjs';
import type {
  AckResponse,
  ClientToServerEvents,
  CustomPrompt,
  DisplayMode,
  InternalRoom,
  PlayerAvatar,
  RoomSettings,
  ServerToClientEvents,
} from '@sekotakbangjek/shared';
import {
  GameController,
  getMyInstantsSound,
  RoomManager,
  safeUuid,
} from '@sekotakbangjek/shared';

type EventName = keyof ServerToClientEvents | 'connect' | 'disconnect';
type Listener = (...args: unknown[]) => void;

interface WireRequest {
  kind: 'req';
  reqId: string;
  event: keyof ClientToServerEvents;
  payload?: unknown;
}

interface WireAck {
  kind: 'ack';
  reqId: string;
  res: AckResponse<unknown>;
}

interface WireEvent {
  kind: 'evt';
  event: keyof ServerToClientEvents;
  payload: unknown;
}

interface BcPing {
  kind: 'bc-ping';
  guestId: string;
}

interface BcPong {
  kind: 'bc-pong';
  guestId: string;
}

interface BcEnvelope {
  kind: 'bc-msg';
  from: string;
  to: string; // 'host' | guestId | '*'
  msg: WireRequest | WireAck | WireEvent;
}

type WireMessage = WireRequest | WireAck | WireEvent;

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:global.stun.twilio.com:3478' },
];

const PEER_PREFIX = 'sekotakbangjek-room-';

export interface GameSocketLike {
  readonly connected: boolean;
  on<E extends keyof ServerToClientEvents>(event: E, listener: ServerToClientEvents[E]): unknown;
  on(event: 'connect' | 'disconnect', listener: () => void): unknown;
  off<E extends keyof ServerToClientEvents>(event: E, listener: ServerToClientEvents[E]): unknown;
  off(event: 'connect' | 'disconnect', listener: () => void): unknown;
  emit<E extends keyof ClientToServerEvents>(
    event: E,
    ...args: Parameters<ClientToServerEvents[E]>
  ): unknown;
}

/**
 * Serverless Peer-to-Peer WebRTC transport for GitHub Pages (algorivan.me/sekotakbangjek/).
 * - Host runs the exact authoritative RoomManager + GameController locally in-browser and listens
 *   on PeerJS (`sekotakbangjek-room-<CODE>`) + same-browser BroadcastChannel.
 * - Guests connect over WebRTC DataChannels (cross-device online) or BroadcastChannel (multi-tab).
 */
export class PeerP2PTransport implements GameSocketLike {
  public connected = true;

  private readonly listeners = new Map<EventName, Set<Listener>>();
  private mode: 'idle' | 'host' | 'guest' = 'idle';

  // Host state
  private roomManager: RoomManager | null = null;
  private gameController: GameController | null = null;
  private hostPeer: Peer | null = null;
  private hostRoomCode: string | null = null;
  private readonly hostConns = new Map<string, DataConnection>();
  private readonly lastSoundByPeer = new Map<string, number>();

  // Guest state
  private guestPeer: Peer | null = null;
  private guestConn: DataConnection | null = null;
  private guestId = `g-${safeUuid().slice(0, 8)}`;
  private guestUseBc = false;
  private readonly pendingAcks = new Map<
    string,
    { resolve: (res: AckResponse<unknown>) => void; timer: ReturnType<typeof setTimeout> }
  >();

  // Same-browser fast bridge (supports instant multi-tab play/testing too)
  private bc: BroadcastChannel | null = null;

  constructor() {
    setTimeout(() => {
      this.connected = true;
      this.dispatchLocal('connect');
    }, 0);
  }

  public on(event: EventName, listener: Listener): this {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(listener);
    return this;
  }

  public off(event: EventName, listener: Listener): this {
    this.listeners.get(event)?.delete(listener);
    return this;
  }

  private dispatchLocal(event: EventName, ...args: unknown[]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of set) {
      try {
        fn(...args);
      } catch (err) {
        console.error('[p2p] listener error', err);
      }
    }
  }

  private cleanupAll(): void {
    if (this.roomManager) {
      this.roomManager.stopCleanupLoop();
      if (this.hostRoomCode && this.gameController) {
        const rmRoom = this.roomManager.getRoom(this.hostRoomCode);
        if (rmRoom) this.gameController.clearRoomTimers(rmRoom);
      }
    }
    this.roomManager = null;
    this.gameController = null;
    this.hostRoomCode = null;

    for (const conn of this.hostConns.values()) {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }
    this.hostConns.clear();
    this.lastSoundByPeer.clear();

    try {
      this.hostPeer?.destroy();
    } catch {
      // ignore
    }
    this.hostPeer = null;

    try {
      this.guestConn?.close();
    } catch {
      // ignore
    }
    this.guestConn = null;

    try {
      this.guestPeer?.destroy();
    } catch {
      // ignore
    }
    this.guestPeer = null;

    try {
      this.bc?.close();
    } catch {
      // ignore
    }
    this.bc = null;

    for (const pending of this.pendingAcks.values()) {
      clearTimeout(pending.timer);
      pending.resolve({ ok: false, error: 'Koneksi room terputus.' });
    }
    this.pendingAcks.clear();

    this.guestUseBc = false;
    this.mode = 'idle';
  }

  public emit<E extends keyof ClientToServerEvents>(
    event: E,
    ...args: Parameters<ClientToServerEvents[E]>
  ): this {
    let payload: unknown;
    let ack: ((res: AckResponse<unknown>) => void) | undefined;

    if (args.length === 1 && typeof args[0] === 'function') {
      ack = args[0] as (res: AckResponse<unknown>) => void;
    } else if (args.length >= 1) {
      payload = args[0];
      if (typeof args[1] === 'function') {
        ack = args[1] as (res: AckResponse<unknown>) => void;
      }
    }

    if (event === 'room:create') {
      this.startAsHost(
        payload as { displayMode: DisplayMode; hostName?: string; avatar?: PlayerAvatar },
        ack
      );
      return this;
    }

    if (event === 'room:join' || event === 'room:reconnect') {
      const code = String((payload as { roomCode?: string })?.roomCode ?? '')
        .trim()
        .toUpperCase();
      this.connectAsGuest(code, event, payload, ack);
      return this;
    }

    if (event === 'room:leave') {
      if (this.mode === 'guest') {
        this.sendToHost(event, payload, () => {
          this.cleanupAll();
          ack?.({ ok: true, data: {} });
        });
      } else {
        this.cleanupAll();
        ack?.({ ok: true, data: {} });
      }
      return this;
    }

    if (this.mode === 'host') {
      this.handleHostAction('local-host', event, payload, ack);
    } else if (this.mode === 'guest') {
      this.sendToHost(event, payload, ack);
    } else {
      ack?.({ ok: false, error: 'Belum terhubung ke room.' });
    }

    return this;
  }

  /* ===================== HOST ENGINE IN BROWSER ===================== */

  private startAsHost(
    payload: { displayMode: DisplayMode; hostName?: string; avatar?: PlayerAvatar },
    ack?: (res: AckResponse<unknown>) => void
  ): void {
    this.cleanupAll();
    this.mode = 'host';

    let gc!: GameController;
    const rm = new RoomManager((expired) => {
      gc.clearRoomTimers(expired);
    });

    const broadcastState = (room: InternalRoom) => {
      for (const participant of room.participants.values()) {
        if (participant.isBot || !participant.socketId || !participant.connected) continue;
        const view = gc.buildRoomStateView(room, participant);
        this.sendEventToSocket(participant.socketId, 'room:state', view);
      }
    };

    gc = new GameController(broadcastState);
    rm.startCleanupLoop();

    this.roomManager = rm;
    this.gameController = gc;

    const displayMode = payload?.displayMode === 'tv_host' ? 'tv_host' : 'all_in_one';
    const { room, participant } = rm.createRoom(
      'local-host',
      displayMode,
      payload?.hostName,
      payload?.avatar
    );
    this.hostRoomCode = room.roomCode;

    // 1. Open BroadcastChannel for instant multi-tab play in same browser
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(`sekotakbangjek-${room.roomCode}`);
      this.bc = bc;
      bc.onmessage = (ev: MessageEvent) => {
        const data = ev.data as BcPing | BcEnvelope;
        if (!data || typeof data !== 'object') return;
        if (data.kind === 'bc-ping') {
          const pong: BcPong = { kind: 'bc-pong', guestId: data.guestId };
          bc.postMessage(pong);
        } else if (data.kind === 'bc-msg' && data.to === 'host' && data.msg.kind === 'req') {
          const req = data.msg;
          this.handleHostAction(data.from, req.event, req.payload, (res) => {
            const replyEnv: BcEnvelope = {
              kind: 'bc-msg',
              from: 'host',
              to: data.from,
              msg: { kind: 'ack', reqId: req.reqId, res },
            };
            bc.postMessage(replyEnv);
          });
        }
      };
    }

    // 2. Open PeerJS WebRTC Host so remote phones/laptops join online via Room Code / QR!
    try {
      const peer = new Peer(`${PEER_PREFIX}${room.roomCode}`, {
        config: { iceServers: ICE_SERVERS },
      });
      this.hostPeer = peer;

      peer.on('connection', (conn) => {
        const peerSocketId = `rtc-${conn.peer}`;
        this.hostConns.set(peerSocketId, conn);

        conn.on('data', (raw) => {
          const msg = raw as WireMessage;
          if (!msg || typeof msg !== 'object' || msg.kind !== 'req') return;
          this.handleHostAction(peerSocketId, msg.event, msg.payload, (res) => {
            try {
              conn.send({ kind: 'ack', reqId: msg.reqId, res } satisfies WireAck);
            } catch {
              // ignore send error on closed peer
            }
          });
        });

        conn.on('close', () => {
          this.hostConns.delete(peerSocketId);
          this.lastSoundByPeer.delete(peerSocketId);
          const disc = this.roomManager?.handleDisconnect(peerSocketId);
          if (disc) broadcastState(disc.room);
        });

        conn.on('error', () => {
          this.hostConns.delete(peerSocketId);
        });
      });

      peer.on('error', (err) => {
        // Keep local room + bots working seamlessly even if public PeerJS signaling hiccups
        console.warn('[p2p-host] signaling warning:', err?.type ?? err);
      });
    } catch (err) {
      console.warn('[p2p-host] WebRTC init skipped:', err);
    }

    ack?.({
      ok: true,
      data: {
        roomCode: room.roomCode,
        participantId: participant.id,
        sessionToken: participant.sessionToken,
        role: participant.role,
      },
    });
    broadcastState(room);
  }

  private sendEventToSocket<E extends keyof ServerToClientEvents>(
    socketId: string,
    event: E,
    payload: Parameters<ServerToClientEvents[E]>[0]
  ): void {
    if (socketId === 'local-host') {
      this.dispatchLocal(event, payload);
      return;
    }

    const conn = this.hostConns.get(socketId);
    if (conn && conn.open) {
      try {
        conn.send({ kind: 'evt', event, payload } satisfies WireEvent);
      } catch {
        // ignore
      }
      return;
    }

    if (this.bc && socketId.startsWith('bc-')) {
      const env: BcEnvelope = {
        kind: 'bc-msg',
        from: 'host',
        to: socketId,
        msg: { kind: 'evt', event, payload },
      };
      this.bc.postMessage(env);
    }
  }

  private broadcastRoomEvent<E extends keyof ServerToClientEvents>(
    room: InternalRoom,
    event: E,
    payload: Parameters<ServerToClientEvents[E]>[0]
  ): void {
    for (const p of room.participants.values()) {
      if (!p.isBot && p.socketId && p.connected) {
        this.sendEventToSocket(p.socketId, event, payload);
      }
    }
  }

  private broadcastStateNow(room: InternalRoom): void {
    if (!this.gameController) return;
    for (const p of room.participants.values()) {
      if (!p.isBot && p.socketId && p.connected) {
        const view = this.gameController.buildRoomStateView(room, p);
        this.sendEventToSocket(p.socketId, 'room:state', view);
      }
    }
  }

  private handleHostAction(
    socketId: string,
    event: keyof ClientToServerEvents,
    payload: unknown,
    ack?: (res: AckResponse<unknown>) => void
  ): void {
    const rm = this.roomManager;
    const gc = this.gameController;
    if (!rm || !gc) {
      ack?.({ ok: false, error: 'Host room tidak aktif.' });
      return;
    }

    const reply = (res: AckResponse<unknown>) => ack?.(res);

    if (event === 'room:join') {
      const p = payload as {
        roomCode: string;
        name: string;
        avatar: PlayerAvatar;
        asAudience?: boolean;
      };
      const res = rm.joinRoom(socketId, p?.roomCode ?? '', p?.name ?? '', p?.avatar, Boolean(p?.asAudience));
      if (!res.ok) return reply({ ok: false, error: res.error });
      reply({
        ok: true,
        data: {
          roomCode: res.room.roomCode,
          participantId: res.participant.id,
          sessionToken: res.participant.sessionToken,
          role: res.participant.role,
        },
      });
      this.broadcastStateNow(res.room);
      return;
    }

    if (event === 'room:reconnect') {
      const p = payload as { roomCode: string; sessionToken: string };
      const res = rm.reconnect(socketId, p?.roomCode ?? '', p?.sessionToken ?? '');
      if (!res.ok) return reply({ ok: false, error: res.error });
      reply({
        ok: true,
        data: {
          roomCode: res.room.roomCode,
          participantId: res.participant.id,
          sessionToken: res.participant.sessionToken,
          role: res.participant.role,
        },
      });
      this.broadcastStateNow(res.room);
      return;
    }

    if (event === 'room:leave') {
      const left = rm.leaveRoom(socketId);
      if (left) this.broadcastStateNow(left.room);
      reply({ ok: true, data: {} });
      return;
    }

    const session = rm.getSessionBySocket(socketId);
    if (!session) return reply({ ok: false, error: 'Sesi tidak ditemukan.' });
    const { room, participant } = session;

    switch (event) {
      case 'room:updateSettings': {
        const res = rm.updateSettings(room, participant, payload as Partial<RoomSettings>);
        if (!res.ok) return reply({ ok: false, error: res.error ?? 'Gagal ubah setting.' });
        this.broadcastStateNow(room);
        return reply({ ok: true, data: {} });
      }
      case 'room:addBot': {
        const res = rm.addBot(room, participant);
        if (!res.ok) return reply({ ok: false, error: res.error ?? 'Gagal tambah bot.' });
        this.broadcastStateNow(room);
        return reply({ ok: true, data: {} });
      }
      case 'room:removeBot': {
        const res = rm.removeBot(room, participant, (payload as { botId?: string })?.botId);
        if (!res.ok) return reply({ ok: false, error: res.error ?? 'Gagal hapus bot.' });
        this.broadcastStateNow(room);
        return reply({ ok: true, data: {} });
      }
      case 'room:kickPlayer': {
        const res = rm.kickParticipant(
          room,
          participant,
          (payload as { participantId?: string })?.participantId ?? ''
        );
        if (!res.ok) return reply({ ok: false, error: res.error ?? 'Gagal kick.' });
        if (res.kickedSocketId) {
          this.sendEventToSocket(res.kickedSocketId, 'room:kicked', {
            reason: 'Kamu dikeluarkan dari bilik oleh Host.',
          });
        }
        this.broadcastStateNow(room);
        return reply({ ok: true, data: {} });
      }
      case 'room:addCustomPrompt': {
        const res = rm.addCustomPrompt(room, payload as Omit<CustomPrompt, 'id'>);
        if (!res.ok) return reply({ ok: false, error: res.error });
        this.broadcastStateNow(room);
        return reply({ ok: true, data: { prompt: res.prompt } });
      }
      case 'room:removeCustomPrompt': {
        if (!rm.canControl(participant)) {
          return reply({ ok: false, error: 'Hanya Host/VIP yang bisa menghapus custom prompt.' });
        }
        rm.removeCustomPrompt(room, (payload as { promptId?: string })?.promptId ?? '');
        this.broadcastStateNow(room);
        return reply({ ok: true, data: {} });
      }
      case 'room:importPrompts': {
        const list = (payload as { prompts?: Array<Omit<CustomPrompt, 'id'>> })?.prompts ?? [];
        let importedCount = 0;
        for (const item of list.slice(0, 25)) {
          const res = rm.addCustomPrompt(room, item);
          if (res.ok) importedCount++;
        }
        this.broadcastStateNow(room);
        return reply({ ok: true, data: { importedCount } });
      }
      case 'room:sendReaction': {
        const burst = rm.createReaction(
          participant,
          (payload as { stickerId?: string })?.stickerId ?? ''
        );
        if (burst) this.broadcastRoomEvent(room, 'room:reaction', burst);
        return;
      }
      case 'room:playSound': {
        const now = Date.now();
        const prev = this.lastSoundByPeer.get(socketId) ?? 0;
        if (now - prev < 1400) return;
        const sound = getMyInstantsSound((payload as { soundId?: string })?.soundId ?? '');
        if (!sound || !sound.inSoundboard) return;
        this.lastSoundByPeer.set(socketId, now);
        this.broadcastRoomEvent(room, 'room:sound', {
          soundId: sound.id,
          label: sound.label,
          senderName: participant.name,
        });
        return;
      }
      case 'game:start': {
        if (!rm.canControl(participant)) {
          return reply({ ok: false, error: 'Hanya Host atau VIP yang bisa mulai game.' });
        }
        const res = gc.startGame(room);
        return res.ok
          ? reply({ ok: true, data: {} })
          : reply({ ok: false, error: res.error ?? 'Gagal mulai game.' });
      }
      case 'game:hostNext': {
        if (!rm.canControl(participant)) {
          return reply({ ok: false, error: 'Hanya Host atau VIP yang bisa lewati fase.' });
        }
        const res = gc.hostAdvancePhase(room);
        return res.ok
          ? reply({ ok: true, data: {} })
          : reply({ ok: false, error: res.error ?? 'Gagal lanjut fase.' });
      }
      case 'game:returnToLobby': {
        if (!rm.canControl(participant)) {
          return reply({ ok: false, error: 'Hanya Host atau VIP yang bisa kembali ke Lobby.' });
        }
        gc.returnToLobby(room);
        return reply({ ok: true, data: {} });
      }
      case 'bacotan:submitAnswer': {
        const p = payload as { promptId?: string; answer?: string };
        const res = gc.handleBacotanSubmitAnswer(room, participant, p?.promptId ?? '', p?.answer ?? '');
        return res.ok ? reply({ ok: true, data: {} }) : reply({ ok: false, error: res.error ?? 'Gagal.' });
      }
      case 'bacotan:vote': {
        const res = gc.handleBacotanVote(room, participant, (payload as { optionId?: string })?.optionId ?? '');
        return res.ok ? reply({ ok: true, data: {} }) : reply({ ok: false, error: res.error ?? 'Gagal.' });
      }
      case 'bacotan:voteFinal': {
        const res = gc.handleBacotanFinalVote(
          room,
          participant,
          (payload as { gold?: string; silver?: string; bronze?: string }) ?? {}
        );
        return res.ok ? reply({ ok: true, data: {} }) : reply({ ok: false, error: res.error ?? 'Gagal.' });
      }
      case 'ngibul:submitLie': {
        const res = gc.handleNgibulSubmitLie(room, participant, (payload as { lie?: string })?.lie ?? '');
        return res.ok ? reply({ ok: true, data: {} }) : reply({ ok: false, error: res.error ?? 'Gagal.' });
      }
      case 'ngibul:voteOption': {
        const res = gc.handleNgibulVote(room, participant, (payload as { optionId?: string })?.optionId ?? '');
        return res.ok ? reply({ ok: true, data: {} }) : reply({ ok: false, error: res.error ?? 'Gagal.' });
      }
      case 'ngibul:likeLie': {
        const res = gc.handleNgibulNgakak(room, participant, (payload as { optionId?: string })?.optionId ?? '');
        return res.ok ? reply({ ok: true, data: {} }) : reply({ ok: false, error: res.error ?? 'Gagal.' });
      }
      case 'linimasa:submitYear': {
        const res = gc.handleLinimasaYear(room, participant, Number((payload as { year?: number })?.year ?? 2015));
        return res.ok ? reply({ ok: true, data: {} }) : reply({ ok: false, error: res.error ?? 'Gagal.' });
      }
      case 'linimasa:submitOrder': {
        const order = (payload as { order?: string[] })?.order ?? [];
        const res = gc.handleLinimasaOrder(room, participant, Array.isArray(order) ? order : []);
        return res.ok ? reply({ ok: true, data: {} }) : reply({ ok: false, error: res.error ?? 'Gagal.' });
      }
      case 'linimasa:submitWager': {
        const res = gc.handleLinimasaWager(room, participant, Number((payload as { wager?: number })?.wager ?? 0));
        return res.ok ? reply({ ok: true, data: {} }) : reply({ ok: false, error: res.error ?? 'Gagal.' });
      }
      case 'linimasa:submitFinalAnswer': {
        const res = gc.handleLinimasaFinalAnswer(room, participant, (payload as { choiceId?: string })?.choiceId ?? '');
        return res.ok ? reply({ ok: true, data: {} }) : reply({ ok: false, error: res.error ?? 'Gagal.' });
      }
      case 'coretan:submitDrawing': {
        const p = payload as { promptId?: string; title?: string; imageDataUrl?: string };
        const res = gc.handleCoretanSubmitDrawing(
          room,
          participant,
          p?.promptId ?? '',
          p?.title ?? '',
          p?.imageDataUrl ?? ''
        );
        return res.ok ? reply({ ok: true, data: {} }) : reply({ ok: false, error: res.error ?? 'Gagal.' });
      }
      case 'coretan:vote': {
        const res = gc.handleCoretanVote(room, participant, (payload as { optionId?: string })?.optionId ?? '');
        return res.ok ? reply({ ok: true, data: {} }) : reply({ ok: false, error: res.error ?? 'Gagal.' });
      }
      case 'coretan:voteFinal': {
        const res = gc.handleCoretanFinalVote(
          room,
          participant,
          (payload as { gold?: string; silver?: string; bronze?: string }) ?? {}
        );
        return res.ok ? reply({ ok: true, data: {} }) : reply({ ok: false, error: res.error ?? 'Gagal.' });
      }
    }
  }

  /* ===================== GUEST CONNECTION (WEBRTC / BC) ===================== */

  private async connectAsGuest(
    roomCode: string,
    event: 'room:join' | 'room:reconnect',
    payload: unknown,
    ack?: (res: AckResponse<unknown>) => void
  ): Promise<void> {
    if (!roomCode || roomCode.length < 4) {
      ack?.({ ok: false, error: 'Masukkan 4 huruf Kode Room yang valid.' });
      return;
    }

    this.cleanupAll();
    this.mode = 'guest';
    this.guestId = `bc-${safeUuid().slice(0, 8)}`;

    // 1. Fast probe: check if Host is open in another tab of the same browser (220ms)
    const foundSameBrowser = await this.probeBroadcastChannel(roomCode);
    if (foundSameBrowser) {
      this.guestUseBc = true;
      this.sendToHost(event, payload, (res) => {
        if (!res.ok) this.cleanupAll();
        ack?.(res);
      });
      return;
    }

    // 2. Otherwise connect online across devices via PeerJS WebRTC DataChannel!
    try {
      const peer = new Peer({ config: { iceServers: ICE_SERVERS } });
      this.guestPeer = peer;

      const settled = { done: false };
      const failOnce = (msg: string) => {
        if (settled.done) return;
        settled.done = true;
        this.cleanupAll();
        ack?.({ ok: false, error: msg });
      };

      const timeout = setTimeout(() => {
        failOnce(
          `Room "${roomCode}" gak ketemu atau Host sedang offline. Pastikan layar Host masih terbuka!`
        );
      }, 10_000);

      peer.on('open', () => {
        const conn = peer.connect(`${PEER_PREFIX}${roomCode}`, { reliable: true });
        this.guestConn = conn;

        conn.on('open', () => {
          if (settled.done) return;
          clearTimeout(timeout);
          settled.done = true;

          conn.on('data', (raw) => this.handleGuestWireMessage(raw as WireMessage));
          conn.on('close', () => {
            this.dispatchLocal('disconnect');
          });

          this.sendToHost(event, payload, (res) => {
            if (!res.ok) this.cleanupAll();
            ack?.(res);
          });
        });

        conn.on('error', () => {
          clearTimeout(timeout);
          failOnce(`Gagal nyambung ke Room "${roomCode}". Cek lagi kodenya ya!`);
        });
      });

      peer.on('error', (err) => {
        clearTimeout(timeout);
        const type = (err as { type?: string })?.type;
        if (type === 'peer-unavailable') {
          failOnce(`Room "${roomCode}" gak ketemu. Pastikan 4 huruf kodenya benar dan Host aktif.`);
        } else {
          failOnce('Gagal menghubungi jaringan P2P. Cek koneksi internet lo lalu coba lagi.');
        }
      });
    } catch {
      this.cleanupAll();
      ack?.({ ok: false, error: 'Browser tidak mendukung koneksi WebRTC P2P.' });
    }
  }

  private probeBroadcastChannel(roomCode: string): Promise<boolean> {
    if (typeof BroadcastChannel === 'undefined') return Promise.resolve(false);

    return new Promise((resolve) => {
      const bc = new BroadcastChannel(`sekotakbangjek-${roomCode}`);
      let resolved = false;
      const timer = setTimeout(() => {
        if (!resolved) {
          resolved = true;
          bc.close();
          resolve(false);
        }
      }, 220);

      bc.onmessage = (ev: MessageEvent) => {
        const data = ev.data as BcPong | BcEnvelope;
        if (!data || typeof data !== 'object') return;
        if (data.kind === 'bc-pong' && data.guestId === this.guestId && !resolved) {
          resolved = true;
          clearTimeout(timer);
          this.bc = bc;
          bc.onmessage = (e2: MessageEvent) => {
            const env = e2.data as BcEnvelope;
            if (env?.kind === 'bc-msg' && env.to === this.guestId) {
              this.handleGuestWireMessage(env.msg);
            }
          };
          resolve(true);
        }
      };

      const ping: BcPing = { kind: 'bc-ping', guestId: this.guestId };
      bc.postMessage(ping);
    });
  }

  private handleGuestWireMessage(msg: WireMessage): void {
    if (!msg || typeof msg !== 'object') return;
    if (msg.kind === 'ack') {
      const entry = this.pendingAcks.get(msg.reqId);
      if (entry) {
        clearTimeout(entry.timer);
        this.pendingAcks.delete(msg.reqId);
        entry.resolve(msg.res);
      }
    } else if (msg.kind === 'evt') {
      this.dispatchLocal(msg.event, msg.payload);
    }
  }

  private sendToHost(
    event: keyof ClientToServerEvents,
    payload: unknown,
    ack?: (res: AckResponse<unknown>) => void
  ): void {
    const reqId = safeUuid().slice(0, 12);
    const req: WireRequest = { kind: 'req', reqId, event, payload };

    if (ack) {
      const timer = setTimeout(() => {
        this.pendingAcks.delete(reqId);
        ack({ ok: false, error: 'Host tidak merespons (timeout).' });
      }, 8000);
      this.pendingAcks.set(reqId, { resolve: ack, timer });
    }

    if (this.guestUseBc && this.bc) {
      const env: BcEnvelope = {
        kind: 'bc-msg',
        from: this.guestId,
        to: 'host',
        msg: req,
      };
      this.bc.postMessage(env);
      return;
    }

    if (this.guestConn && this.guestConn.open) {
      this.guestConn.send(req);
      return;
    }

    if (ack) {
      const pending = this.pendingAcks.get(reqId);
      if (pending) {
        clearTimeout(pending.timer);
        this.pendingAcks.delete(reqId);
      }
      ack({ ok: false, error: 'Koneksi ke Host terputus.' });
    }
  }
}

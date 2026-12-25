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
  loadSlangLexicon,
  RoomManager,
  safeUuid,
} from '@sekotakbangjek/shared';

interface WireRequest {
  kind: 'req';
  reqId?: string;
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

interface SocketAttachment {
  socketId: string;
}

/**
 * One Cloudflare Durable Object instance = one 4-letter game room.
 * Uses the WebSocket Hibernation API so idle rooms cost near-zero GB-seconds
 * and ping/pong heartbeats are answered automatically at the edge.
 */
export class GameRoomDO implements DurableObject {
  private readonly roomManager: RoomManager;
  private readonly gameController: GameController;
  private readonly lastSoundBySocket = new Map<string, number>();
  private roomCode: string | null = null;

  constructor(private readonly ctx: DurableObjectState) {
    loadSlangLexicon();

    // Auto-reply to lightweight client "ping" frames without waking the Durable Object
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));

    this.roomManager = new RoomManager((expiredRoom) => {
      this.gameController.clearRoomTimers(expiredRoom);
    });

    this.gameController = new GameController((room) => {
      this.broadcastRoomState(room);
    });
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    // Internal status check used by Worker /api/room/new to avoid 4-letter room code collisions
    if (url.pathname === '/status') {
      const hasActiveRoom = this.roomManager.getRoomCount() > 0;
      return Response.json({ active: hasActiveRoom, roomCode: this.roomCode });
    }

    const upgradeHeader = request.headers.get('Upgrade');
    if (!upgradeHeader || upgradeHeader.toLowerCase() !== 'websocket') {
      return new Response('Expected WebSocket upgrade', { status: 426 });
    }

    const codeParam = url.searchParams.get('roomCode')?.trim().toUpperCase();
    if (codeParam && codeParam.length === 4) {
      this.roomCode = codeParam;
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    const socketId = `ws-${safeUuid().slice(0, 12)}`;
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ socketId } satisfies SocketAttachment);

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== 'string') return;
    if (message === 'ping') {
      ws.send('pong');
      return;
    }

    let req: WireRequest;
    try {
      req = JSON.parse(message) as WireRequest;
    } catch {
      return;
    }

    if (!req || req.kind !== 'req' || !req.event) return;

    const attachment = ws.deserializeAttachment() as SocketAttachment | null;
    const socketId = attachment?.socketId;
    if (!socketId) return;

    const reply = <T>(res: AckResponse<T>) => {
      if (!req.reqId) return;
      this.sendJson(ws, { kind: 'ack', reqId: req.reqId, res });
    };

    try {
      this.handleEvent(socketId, req.event, req.payload, reply);
    } catch (err) {
      reply({
        ok: false,
        error: err instanceof Error ? err.message : 'Terjadi kesalahan di server room.',
      });
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    this.handleSocketDisconnect(ws);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    this.handleSocketDisconnect(ws);
  }

  private handleSocketDisconnect(ws: WebSocket): void {
    const attachment = ws.deserializeAttachment() as SocketAttachment | null;
    const socketId = attachment?.socketId;
    if (!socketId) return;

    this.lastSoundBySocket.delete(socketId);
    const disconnected = this.roomManager.handleDisconnect(socketId);
    if (disconnected) {
      this.broadcastRoomState(disconnected.room);
    }
  }

  private getWebSocketById(socketId: string): WebSocket | undefined {
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as SocketAttachment | null;
      if (att?.socketId === socketId) {
        return ws;
      }
    }
    return undefined;
  }

  private sendJson(ws: WebSocket, data: WireAck | WireEvent): void {
    try {
      ws.send(JSON.stringify(data));
    } catch {
      // Socket already closed
    }
  }

  private sendToSocket<E extends keyof ServerToClientEvents>(
    socketId: string,
    event: E,
    payload: Parameters<ServerToClientEvents[E]>[0]
  ): void {
    const ws = this.getWebSocketById(socketId);
    if (!ws) return;
    this.sendJson(ws, { kind: 'evt', event, payload });
  }

  private broadcastToRoom<E extends keyof ServerToClientEvents>(
    event: E,
    payload: Parameters<ServerToClientEvents[E]>[0]
  ): void {
    const encoded = JSON.stringify({ kind: 'evt', event, payload } satisfies WireEvent);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(encoded);
      } catch {
        // Ignore stale socket
      }
    }
  }

  private broadcastRoomState(room: InternalRoom): void {
    const socketById = new Map<string, WebSocket>();
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as SocketAttachment | null;
      if (att?.socketId) {
        socketById.set(att.socketId, ws);
      }
    }

    for (const participant of room.participants.values()) {
      if (!participant.isBot && participant.socketId && participant.connected) {
        const ws = socketById.get(participant.socketId);
        if (!ws) continue;
        const view = this.gameController.buildRoomStateView(room, participant);
        this.sendJson(ws, { kind: 'evt', event: 'room:state', payload: view });
      }
    }
  }

  private handleEvent(
    socketId: string,
    event: keyof ClientToServerEvents,
    rawPayload: unknown,
    reply: <T>(res: AckResponse<T>) => void
  ): void {
    const p = (rawPayload ?? {}) as Record<string, unknown>;

    switch (event) {
      case 'room:create': {
        const displayMode: DisplayMode = p.displayMode === 'tv_host' ? 'tv_host' : 'all_in_one';
        const { room, participant } = this.roomManager.createRoom(
          socketId,
          displayMode,
          typeof p.hostName === 'string' ? p.hostName : undefined,
          p.avatar as PlayerAvatar | undefined,
          this.roomCode ?? undefined
        );
        this.roomCode = room.roomCode;
        reply({
          ok: true,
          data: {
            roomCode: room.roomCode,
            participantId: participant.id,
            sessionToken: participant.sessionToken,
            role: participant.role,
          },
        });
        this.broadcastRoomState(room);
        return;
      }

      case 'room:join': {
        const targetCode = String(p.roomCode ?? this.roomCode ?? '');
        const res = this.roomManager.joinRoom(
          socketId,
          targetCode,
          String(p.name ?? ''),
          p.avatar as PlayerAvatar,
          Boolean(p.asAudience)
        );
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
        this.broadcastRoomState(res.room);
        return;
      }

      case 'room:reconnect': {
        const targetCode = String(p.roomCode ?? this.roomCode ?? '');
        const res = this.roomManager.reconnect(
          socketId,
          targetCode,
          String(p.sessionToken ?? '')
        );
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
        this.broadcastRoomState(res.room);
        return;
      }

      case 'room:leave': {
        const left = this.roomManager.leaveRoom(socketId);
        if (left) {
          this.broadcastRoomState(left.room);
        }
        reply({ ok: true, data: {} });
        return;
      }

      case 'room:updateSettings': {
        const session = this.roomManager.getSessionBySocket(socketId);
        if (!session) return reply({ ok: false, error: 'Sesi tidak ditemukan.' });
        const res = this.roomManager.updateSettings(
          session.room,
          session.participant,
          p as Partial<RoomSettings>
        );
        if (!res.ok) return reply({ ok: false, error: res.error ?? 'Gagal ubah setting.' });
        this.broadcastRoomState(session.room);
        reply({ ok: true, data: {} });
        return;
      }

      case 'room:addBot': {
        const session = this.roomManager.getSessionBySocket(socketId);
        if (!session) return reply({ ok: false, error: 'Sesi tidak ditemukan.' });
        const res = this.roomManager.addBot(session.room, session.participant);
        if (!res.ok) return reply({ ok: false, error: res.error ?? 'Gagal tambah bot.' });
        this.broadcastRoomState(session.room);
        reply({ ok: true, data: {} });
        return;
      }

      case 'room:removeBot': {
        const session = this.roomManager.getSessionBySocket(socketId);
        if (!session) return reply({ ok: false, error: 'Sesi tidak ditemukan.' });
        const res = this.roomManager.removeBot(
          session.room,
          session.participant,
          typeof p.botId === 'string' ? p.botId : undefined
        );
        if (!res.ok) return reply({ ok: false, error: res.error ?? 'Gagal hapus bot.' });
        this.broadcastRoomState(session.room);
        reply({ ok: true, data: {} });
        return;
      }

      case 'room:kickPlayer': {
        const session = this.roomManager.getSessionBySocket(socketId);
        if (!session) return reply({ ok: false, error: 'Sesi tidak ditemukan.' });
        const res = this.roomManager.kickParticipant(
          session.room,
          session.participant,
          String(p.participantId ?? '')
        );
        if (!res.ok) return reply({ ok: false, error: res.error ?? 'Gagal kick pemain.' });
        if (res.kickedSocketId) {
          this.sendToSocket(res.kickedSocketId, 'room:kicked', {
            reason: 'Kamu dikeluarkan dari bilik oleh Host.',
          });
        }
        this.broadcastRoomState(session.room);
        reply({ ok: true, data: {} });
        return;
      }

      case 'room:addCustomPrompt': {
        const session = this.roomManager.getSessionBySocket(socketId);
        if (!session) return reply({ ok: false, error: 'Sesi tidak ditemukan.' });
        const res = this.roomManager.addCustomPrompt(
          session.room,
          p as unknown as Omit<CustomPrompt, 'id'>
        );
        if (!res.ok) return reply({ ok: false, error: res.error });
        this.broadcastRoomState(session.room);
        reply({ ok: true, data: { prompt: res.prompt } });
        return;
      }

      case 'room:removeCustomPrompt': {
        const session = this.roomManager.getSessionBySocket(socketId);
        if (!session) return reply({ ok: false, error: 'Sesi tidak ditemukan.' });
        if (!this.roomManager.canControl(session.participant)) {
          return reply({ ok: false, error: 'Hanya Host/VIP yang bisa menghapus custom prompt.' });
        }
        this.roomManager.removeCustomPrompt(session.room, String(p.promptId ?? ''));
        this.broadcastRoomState(session.room);
        reply({ ok: true, data: {} });
        return;
      }

      case 'room:importPrompts': {
        const session = this.roomManager.getSessionBySocket(socketId);
        if (!session) return reply({ ok: false, error: 'Sesi tidak ditemukan.' });
        const list = Array.isArray(p.prompts)
          ? (p.prompts as Array<Omit<CustomPrompt, 'id'>>).slice(0, 25)
          : [];
        let importedCount = 0;
        for (const item of list) {
          const res = this.roomManager.addCustomPrompt(session.room, item);
          if (res.ok) importedCount++;
        }
        this.broadcastRoomState(session.room);
        reply({ ok: true, data: { importedCount } });
        return;
      }

      case 'room:sendReaction': {
        const session = this.roomManager.getSessionBySocket(socketId);
        if (!session) return;
        const burst = this.roomManager.createReaction(
          session.participant,
          String(p.stickerId ?? '')
        );
        if (burst) {
          this.broadcastToRoom('room:reaction', burst);
        }
        return;
      }

      case 'room:playSound': {
        const session = this.roomManager.getSessionBySocket(socketId);
        if (!session) return;
        const now = Date.now();
        const prev = this.lastSoundBySocket.get(socketId) ?? 0;
        if (now - prev < 1400) return;
        const sound = getMyInstantsSound(String(p.soundId ?? ''));
        if (!sound || !sound.inSoundboard) return;
        this.lastSoundBySocket.set(socketId, now);
        this.broadcastToRoom('room:sound', {
          soundId: sound.id,
          label: sound.label,
          senderName: session.participant.name,
        });
        return;
      }

      /* ===================== GAME LIFECYCLE ===================== */

      case 'game:start': {
        const session = this.roomManager.getSessionBySocket(socketId);
        if (!session) return reply({ ok: false, error: 'Sesi tidak ditemukan.' });
        if (!this.roomManager.canControl(session.participant)) {
          return reply({ ok: false, error: 'Hanya Host atau VIP yang bisa mulai game.' });
        }
        const res = this.gameController.startGame(session.room);
        if (!res.ok) return reply({ ok: false, error: res.error ?? 'Gagal memulai game.' });
        reply({ ok: true, data: {} });
        return;
      }

      case 'game:hostNext': {
        const session = this.roomManager.getSessionBySocket(socketId);
        if (!session) return reply({ ok: false, error: 'Sesi tidak ditemukan.' });
        if (!this.roomManager.canControl(session.participant)) {
          return reply({ ok: false, error: 'Hanya Host atau VIP yang bisa lewati fase.' });
        }
        const res = this.gameController.hostAdvancePhase(session.room);
        if (!res.ok) return reply({ ok: false, error: res.error ?? 'Gagal lanjut fase.' });
        reply({ ok: true, data: {} });
        return;
      }

      case 'game:returnToLobby': {
        const session = this.roomManager.getSessionBySocket(socketId);
        if (!session) return reply({ ok: false, error: 'Sesi tidak ditemukan.' });
        if (!this.roomManager.canControl(session.participant)) {
          return reply({ ok: false, error: 'Hanya Host atau VIP yang bisa kembali ke Lobby.' });
        }
        this.gameController.returnToLobby(session.room);
        reply({ ok: true, data: {} });
        return;
      }

      /* ===================== BACOTAN ===================== */

      case 'bacotan:submitAnswer': {
        const session = this.roomManager.getSessionBySocket(socketId);
        if (!session) return reply({ ok: false, error: 'Sesi tidak ditemukan.' });
        const res = this.gameController.handleBacotanSubmitAnswer(
          session.room,
          session.participant,
          String(p.promptId ?? ''),
          String(p.answer ?? '')
        );
        if (!res.ok) return reply({ ok: false, error: res.error ?? 'Gagal kirim jawaban.' });
        reply({ ok: true, data: {} });
        return;
      }

      case 'bacotan:vote': {
        const session = this.roomManager.getSessionBySocket(socketId);
        if (!session) return reply({ ok: false, error: 'Sesi tidak ditemukan.' });
        const res = this.gameController.handleBacotanVote(
          session.room,
          session.participant,
          String(p.optionId ?? '')
        );
        if (!res.ok) return reply({ ok: false, error: res.error ?? 'Gagal vote.' });
        reply({ ok: true, data: {} });
        return;
      }

      case 'bacotan:voteFinal': {
        const session = this.roomManager.getSessionBySocket(socketId);
        if (!session) return reply({ ok: false, error: 'Sesi tidak ditemukan.' });
        const res = this.gameController.handleBacotanFinalVote(
          session.room,
          session.participant,
          p as { gold?: string; silver?: string; bronze?: string }
        );
        if (!res.ok) return reply({ ok: false, error: res.error ?? 'Gagal kirim medali.' });
        reply({ ok: true, data: {} });
        return;
      }

      /* ===================== NGIBUL ===================== */

      case 'ngibul:submitLie': {
        const session = this.roomManager.getSessionBySocket(socketId);
        if (!session) return reply({ ok: false, error: 'Sesi tidak ditemukan.' });
        const res = this.gameController.handleNgibulSubmitLie(
          session.room,
          session.participant,
          String(p.lie ?? '')
        );
        if (!res.ok) return reply({ ok: false, error: res.error ?? 'Gagal kirim bohongan.' });
        reply({ ok: true, data: {} });
        return;
      }

      case 'ngibul:voteOption': {
        const session = this.roomManager.getSessionBySocket(socketId);
        if (!session) return reply({ ok: false, error: 'Sesi tidak ditemukan.' });
        const res = this.gameController.handleNgibulVote(
          session.room,
          session.participant,
          String(p.optionId ?? '')
        );
        if (!res.ok) return reply({ ok: false, error: res.error ?? 'Gagal tebak fakta.' });
        reply({ ok: true, data: {} });
        return;
      }

      case 'ngibul:likeLie': {
        const session = this.roomManager.getSessionBySocket(socketId);
        if (!session) return reply({ ok: false, error: 'Sesi tidak ditemukan.' });
        const res = this.gameController.handleNgibulNgakak(
          session.room,
          session.participant,
          String(p.optionId ?? '')
        );
        if (!res.ok) return reply({ ok: false, error: res.error ?? 'Gagal klik NGAKAK.' });
        reply({ ok: true, data: {} });
        return;
      }

      /* ===================== LINIMASA ===================== */

      case 'linimasa:submitYear': {
        const session = this.roomManager.getSessionBySocket(socketId);
        if (!session) return reply({ ok: false, error: 'Sesi tidak ditemukan.' });
        const res = this.gameController.handleLinimasaYear(
          session.room,
          session.participant,
          Number(p.year ?? 2015)
        );
        if (!res.ok) return reply({ ok: false, error: res.error ?? 'Gagal kirim tahun.' });
        reply({ ok: true, data: {} });
        return;
      }

      case 'linimasa:submitOrder': {
        const session = this.roomManager.getSessionBySocket(socketId);
        if (!session) return reply({ ok: false, error: 'Sesi tidak ditemukan.' });
        const res = this.gameController.handleLinimasaOrder(
          session.room,
          session.participant,
          Array.isArray(p.order) ? (p.order as string[]) : []
        );
        if (!res.ok) return reply({ ok: false, error: res.error ?? 'Gagal kirim urutan.' });
        reply({ ok: true, data: {} });
        return;
      }

      case 'linimasa:submitWager': {
        const session = this.roomManager.getSessionBySocket(socketId);
        if (!session) return reply({ ok: false, error: 'Sesi tidak ditemukan.' });
        const res = this.gameController.handleLinimasaWager(
          session.room,
          session.participant,
          Number(p.wager ?? 0)
        );
        if (!res.ok) return reply({ ok: false, error: res.error ?? 'Gagal pasang taruhan.' });
        reply({ ok: true, data: {} });
        return;
      }

      case 'linimasa:submitFinalAnswer': {
        const session = this.roomManager.getSessionBySocket(socketId);
        if (!session) return reply({ ok: false, error: 'Sesi tidak ditemukan.' });
        const res = this.gameController.handleLinimasaFinalAnswer(
          session.room,
          session.participant,
          String(p.choiceId ?? '')
        );
        if (!res.ok) return reply({ ok: false, error: res.error ?? 'Gagal kirim jawaban final.' });
        reply({ ok: true, data: {} });
        return;
      }

      /* ===================== CORETAN ===================== */

      case 'coretan:submitDrawing': {
        const session = this.roomManager.getSessionBySocket(socketId);
        if (!session) return reply({ ok: false, error: 'Sesi tidak ditemukan.' });
        const res = this.gameController.handleCoretanSubmitDrawing(
          session.room,
          session.participant,
          String(p.promptId ?? ''),
          String(p.title ?? ''),
          String(p.imageDataUrl ?? '')
        );
        if (!res.ok) return reply({ ok: false, error: res.error ?? 'Gagal kirim gambar.' });
        reply({ ok: true, data: {} });
        return;
      }

      case 'coretan:vote': {
        const session = this.roomManager.getSessionBySocket(socketId);
        if (!session) return reply({ ok: false, error: 'Sesi tidak ditemukan.' });
        const res = this.gameController.handleCoretanVote(
          session.room,
          session.participant,
          String(p.optionId ?? '')
        );
        if (!res.ok) return reply({ ok: false, error: res.error ?? 'Gagal vote gambar.' });
        reply({ ok: true, data: {} });
        return;
      }

      case 'coretan:voteFinal': {
        const session = this.roomManager.getSessionBySocket(socketId);
        if (!session) return reply({ ok: false, error: 'Sesi tidak ditemukan.' });
        const res = this.gameController.handleCoretanFinalVote(
          session.room,
          session.participant,
          p as { gold?: string; silver?: string; bronze?: string }
        );
        if (!res.ok) return reply({ ok: false, error: res.error ?? 'Gagal kirim medali.' });
        reply({ ok: true, data: {} });
        return;
      }
    }
  }
}

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { Server as SocketIOServer } from 'socket.io';
import type {
  AckResponse,
  ClientToServerEvents,
  InternalRoom,
  ServerToClientEvents,
} from '@sekotakbangjek/shared';
import {
  GameController,
  getLexiconStats,
  getMyInstantsSound,
  loadSlangLexicon,
  MYINSTANTS_SOUNDS,
  RoomManager,
} from '@sekotakbangjek/shared';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface AppServerInstance {
  app: express.Express;
  httpServer: http.Server;
  io: SocketIOServer<ClientToServerEvents, ServerToClientEvents>;
  roomManager: RoomManager;
  gameController: GameController;
  close: () => Promise<void>;
}

const sfxCache = new Map<string, Buffer>();

export function createAppServer(options?: { testFastMode?: boolean }): AppServerInstance {
  // Warm up slang lexicon into memory at startup (<2ms)
  loadSlangLexicon();

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '2mb' }));

  const httpServer = http.createServer(app);
  const io = new SocketIOServer<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: { origin: '*' },
    pingInterval: 20_000,
    pingTimeout: 25_000,
    maxHttpBufferSize: 2_000_000,
  });

  let gameController!: GameController;

  const roomManager = new RoomManager((expiredRoom) => {
    gameController.clearRoomTimers(expiredRoom);
  });

  const broadcastRoomState = (room: InternalRoom) => {
    for (const participant of room.participants.values()) {
      if (!participant.isBot && participant.socketId && participant.connected) {
        const view = gameController.buildRoomStateView(room, participant);
        io.to(participant.socketId).emit('room:state', view);
      }
    }
  };

  gameController = new GameController(broadcastRoomState);
  if (options?.testFastMode) {
    gameController.testFastMode = true;
  }

  roomManager.startCleanupLoop();

  // Track simple per-socket soundboard cooldown to prevent spam
  const lastSoundBySocket = new Map<string, number>();

  /* ===================== HTTP ENDPOINTS ===================== */

  app.get('/healthz', (_req, res) => {
    res.json({
      status: 'ok',
      app: 'sekotakbangjek',
      activeRooms: roomManager.getRoomCount(),
      slangLexicon: getLexiconStats(),
      soundLibraryCount: MYINSTANTS_SOUNDS.length,
      uptimeSec: Math.round(process.uptime()),
    });
  });

  // Caching proxy for allowlisted MyInstants Indonesia MP3 audio files
  // Eliminates browser CORS/Referer issues and speeds up repeated room triggers
  app.get('/api/sfx/:soundId', async (req, res) => {
    const sound = getMyInstantsSound(req.params.soundId);
    if (!sound) {
      res.status(404).json({ error: 'Sound tidak ada di katalog MyInstants Indonesia.' });
      return;
    }

    const cached = sfxCache.get(sound.id);
    if (cached) {
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(cached);
      return;
    }

    try {
      const upstreamUrl = `https://www.myinstants.com/media/sounds/${encodeURIComponent(
        sound.myinstantsFile
      )}`;
      const upstream = await fetch(upstreamUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; sekotakbangjek/1.0)',
        },
        signal: AbortSignal.timeout(7000),
      });
      if (!upstream.ok) {
        res.status(502).json({ error: `Upstream MyInstants returned ${upstream.status}` });
        return;
      }
      const arrayBuf = await upstream.arrayBuffer();
      const buf = Buffer.from(arrayBuf);
      // Cache audio clips up to 1.5MB each in memory
      if (buf.length > 0 && buf.length <= 1_500_000) {
        sfxCache.set(sound.id, buf);
      }
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(buf);
    } catch {
      res.status(502).json({ error: 'Gagal memuat audio dari MyInstants.' });
    }
  });

  // Serve Vite production bundle when built
  const clientDistCandidates = [
    path.resolve(__dirname, '../../client/dist'),
    path.resolve(process.cwd(), 'client/dist'),
    path.resolve(process.cwd(), '../client/dist'),
  ];
  const clientDist = clientDistCandidates.find((dir) => fs.existsSync(path.join(dir, 'index.html')));
  if (clientDist) {
    app.use(express.static(clientDist));
    app.get(/^(?!\/socket\.io|\/api\/|\/healthz).*$/, (_req, res) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  /* ===================== SOCKET.IO HANDLERS ===================== */

  const reply = <T>(
    ack: ((res: AckResponse<T>) => void) | undefined,
    res: AckResponse<T>
  ) => {
    if (typeof ack === 'function') ack(res);
  };

  io.on('connection', (socket) => {
    socket.on('room:create', (payload, ack) => {
      try {
        const displayMode = payload?.displayMode === 'tv_host' ? 'tv_host' : 'all_in_one';
        const { room, participant } = roomManager.createRoom(
          socket.id,
          displayMode,
          payload?.hostName,
          payload?.avatar
        );
        socket.join(room.roomCode);
        reply(ack, {
          ok: true,
          data: {
            roomCode: room.roomCode,
            participantId: participant.id,
            sessionToken: participant.sessionToken,
            role: participant.role,
          },
        });
        broadcastRoomState(room);
      } catch (err) {
        reply(ack, { ok: false, error: err instanceof Error ? err.message : 'Gagal membuat room.' });
      }
    });

    socket.on('room:join', (payload, ack) => {
      const res = roomManager.joinRoom(
        socket.id,
        payload?.roomCode ?? '',
        payload?.name ?? '',
        payload?.avatar,
        Boolean(payload?.asAudience)
      );
      if (!res.ok) {
        reply(ack, { ok: false, error: res.error });
        return;
      }
      socket.join(res.room.roomCode);
      reply(ack, {
        ok: true,
        data: {
          roomCode: res.room.roomCode,
          participantId: res.participant.id,
          sessionToken: res.participant.sessionToken,
          role: res.participant.role,
        },
      });
      broadcastRoomState(res.room);
    });

    socket.on('room:reconnect', (payload, ack) => {
      const res = roomManager.reconnect(
        socket.id,
        payload?.roomCode ?? '',
        payload?.sessionToken ?? ''
      );
      if (!res.ok) {
        reply(ack, { ok: false, error: res.error });
        return;
      }
      socket.join(res.room.roomCode);
      reply(ack, {
        ok: true,
        data: {
          roomCode: res.room.roomCode,
          participantId: res.participant.id,
          sessionToken: res.participant.sessionToken,
          role: res.participant.role,
        },
      });
      broadcastRoomState(res.room);
    });

    socket.on('room:leave', (ack) => {
      const left = roomManager.leaveRoom(socket.id);
      if (left) {
        socket.leave(left.room.roomCode);
        broadcastRoomState(left.room);
      }
      reply(ack, { ok: true, data: {} });
    });

    socket.on('room:updateSettings', (patch, ack) => {
      const session = roomManager.getSessionBySocket(socket.id);
      if (!session) return reply(ack, { ok: false, error: 'Sesi tidak ditemukan.' });
      const res = roomManager.updateSettings(session.room, session.participant, patch);
      if (!res.ok) return reply(ack, { ok: false, error: res.error ?? 'Gagal ubah setting.' });
      broadcastRoomState(session.room);
      reply(ack, { ok: true, data: {} });
    });

    socket.on('room:addBot', (ack) => {
      const session = roomManager.getSessionBySocket(socket.id);
      if (!session) return reply(ack, { ok: false, error: 'Sesi tidak ditemukan.' });
      const res = roomManager.addBot(session.room, session.participant);
      if (!res.ok) return reply(ack, { ok: false, error: res.error ?? 'Gagal tambah bot.' });
      broadcastRoomState(session.room);
      reply(ack, { ok: true, data: {} });
    });

    socket.on('room:removeBot', (payload, ack) => {
      const session = roomManager.getSessionBySocket(socket.id);
      if (!session) return reply(ack, { ok: false, error: 'Sesi tidak ditemukan.' });
      const res = roomManager.removeBot(session.room, session.participant, payload?.botId);
      if (!res.ok) return reply(ack, { ok: false, error: res.error ?? 'Gagal hapus bot.' });
      broadcastRoomState(session.room);
      reply(ack, { ok: true, data: {} });
    });

    socket.on('room:kickPlayer', (payload, ack) => {
      const session = roomManager.getSessionBySocket(socket.id);
      if (!session) return reply(ack, { ok: false, error: 'Sesi tidak ditemukan.' });
      const res = roomManager.kickParticipant(
        session.room,
        session.participant,
        payload?.participantId ?? ''
      );
      if (!res.ok) return reply(ack, { ok: false, error: res.error ?? 'Gagal kick pemain.' });
      if (res.kickedSocketId) {
        io.to(res.kickedSocketId).emit('room:kicked', {
          reason: 'Kamu dikeluarkan dari bilik oleh Host.',
        });
      }
      broadcastRoomState(session.room);
      reply(ack, { ok: true, data: {} });
    });

    socket.on('room:addCustomPrompt', (payload, ack) => {
      const session = roomManager.getSessionBySocket(socket.id);
      if (!session) return reply(ack, { ok: false, error: 'Sesi tidak ditemukan.' });
      const res = roomManager.addCustomPrompt(session.room, payload);
      if (!res.ok) return reply(ack, { ok: false, error: res.error });
      broadcastRoomState(session.room);
      reply(ack, { ok: true, data: { prompt: res.prompt } });
    });

    socket.on('room:removeCustomPrompt', (payload, ack) => {
      const session = roomManager.getSessionBySocket(socket.id);
      if (!session) return reply(ack, { ok: false, error: 'Sesi tidak ditemukan.' });
      if (!roomManager.canControl(session.participant)) {
        return reply(ack, { ok: false, error: 'Hanya Host/VIP yang bisa menghapus custom prompt.' });
      }
      roomManager.removeCustomPrompt(session.room, payload?.promptId ?? '');
      broadcastRoomState(session.room);
      reply(ack, { ok: true, data: {} });
    });

    socket.on('room:importPrompts', (payload, ack) => {
      const session = roomManager.getSessionBySocket(socket.id);
      if (!session) return reply(ack, { ok: false, error: 'Sesi tidak ditemukan.' });
      const list = Array.isArray(payload?.prompts) ? payload.prompts.slice(0, 25) : [];
      let importedCount = 0;
      for (const item of list) {
        const res = roomManager.addCustomPrompt(session.room, item);
        if (res.ok) importedCount++;
      }
      broadcastRoomState(session.room);
      reply(ack, { ok: true, data: { importedCount } });
    });

    socket.on('room:sendReaction', (payload) => {
      const session = roomManager.getSessionBySocket(socket.id);
      if (!session) return;
      const burst = roomManager.createReaction(session.participant, payload?.stickerId ?? '');
      if (burst) {
        io.to(session.room.roomCode).emit('room:reaction', burst);
      }
    });

    socket.on('room:playSound', (payload) => {
      const session = roomManager.getSessionBySocket(socket.id);
      if (!session) return;
      const now = Date.now();
      const prev = lastSoundBySocket.get(socket.id) ?? 0;
      if (now - prev < 1400) return; // gentle cooldown so room audio stays fun, not chaotic noise
      const sound = getMyInstantsSound(payload?.soundId ?? '');
      if (!sound || !sound.inSoundboard) return;
      lastSoundBySocket.set(socket.id, now);
      io.to(session.room.roomCode).emit('room:sound', {
        soundId: sound.id,
        label: sound.label,
        senderName: session.participant.name,
      });
    });

    /* ===================== GAME LIFECYCLE ===================== */

    socket.on('game:start', (ack) => {
      const session = roomManager.getSessionBySocket(socket.id);
      if (!session) return reply(ack, { ok: false, error: 'Sesi tidak ditemukan.' });
      if (!roomManager.canControl(session.participant)) {
        return reply(ack, { ok: false, error: 'Hanya Host atau VIP yang bisa mulai game.' });
      }
      const res = gameController.startGame(session.room);
      if (!res.ok) return reply(ack, { ok: false, error: res.error ?? 'Gagal memulai game.' });
      reply(ack, { ok: true, data: {} });
    });

    socket.on('game:hostNext', (ack) => {
      const session = roomManager.getSessionBySocket(socket.id);
      if (!session) return reply(ack, { ok: false, error: 'Sesi tidak ditemukan.' });
      if (!roomManager.canControl(session.participant)) {
        return reply(ack, { ok: false, error: 'Hanya Host atau VIP yang bisa lewati fase.' });
      }
      const res = gameController.hostAdvancePhase(session.room);
      if (!res.ok) return reply(ack, { ok: false, error: res.error ?? 'Gagal lanjut fase.' });
      reply(ack, { ok: true, data: {} });
    });

    socket.on('game:returnToLobby', (ack) => {
      const session = roomManager.getSessionBySocket(socket.id);
      if (!session) return reply(ack, { ok: false, error: 'Sesi tidak ditemukan.' });
      if (!roomManager.canControl(session.participant)) {
        return reply(ack, { ok: false, error: 'Hanya Host atau VIP yang bisa kembali ke Lobby.' });
      }
      gameController.returnToLobby(session.room);
      reply(ack, { ok: true, data: {} });
    });

    /* ===================== BACOTAN ===================== */

    socket.on('bacotan:submitAnswer', (payload, ack) => {
      const session = roomManager.getSessionBySocket(socket.id);
      if (!session) return reply(ack, { ok: false, error: 'Sesi tidak ditemukan.' });
      const res = gameController.handleBacotanSubmitAnswer(
        session.room,
        session.participant,
        payload?.promptId ?? '',
        payload?.answer ?? ''
      );
      if (!res.ok) return reply(ack, { ok: false, error: res.error ?? 'Gagal kirim jawaban.' });
      reply(ack, { ok: true, data: {} });
    });

    socket.on('bacotan:vote', (payload, ack) => {
      const session = roomManager.getSessionBySocket(socket.id);
      if (!session) return reply(ack, { ok: false, error: 'Sesi tidak ditemukan.' });
      const res = gameController.handleBacotanVote(
        session.room,
        session.participant,
        payload?.optionId ?? ''
      );
      if (!res.ok) return reply(ack, { ok: false, error: res.error ?? 'Gagal vote.' });
      reply(ack, { ok: true, data: {} });
    });

    socket.on('bacotan:voteFinal', (payload, ack) => {
      const session = roomManager.getSessionBySocket(socket.id);
      if (!session) return reply(ack, { ok: false, error: 'Sesi tidak ditemukan.' });
      const res = gameController.handleBacotanFinalVote(
        session.room,
        session.participant,
        payload ?? {}
      );
      if (!res.ok) return reply(ack, { ok: false, error: res.error ?? 'Gagal kirim medali.' });
      reply(ack, { ok: true, data: {} });
    });

    /* ===================== NGIBUL ===================== */

    socket.on('ngibul:submitLie', (payload, ack) => {
      const session = roomManager.getSessionBySocket(socket.id);
      if (!session) return reply(ack, { ok: false, error: 'Sesi tidak ditemukan.' });
      const res = gameController.handleNgibulSubmitLie(
        session.room,
        session.participant,
        payload?.lie ?? ''
      );
      if (!res.ok) return reply(ack, { ok: false, error: res.error ?? 'Gagal kirim bohongan.' });
      reply(ack, { ok: true, data: {} });
    });

    socket.on('ngibul:voteOption', (payload, ack) => {
      const session = roomManager.getSessionBySocket(socket.id);
      if (!session) return reply(ack, { ok: false, error: 'Sesi tidak ditemukan.' });
      const res = gameController.handleNgibulVote(
        session.room,
        session.participant,
        payload?.optionId ?? ''
      );
      if (!res.ok) return reply(ack, { ok: false, error: res.error ?? 'Gagal tebak fakta.' });
      reply(ack, { ok: true, data: {} });
    });

    socket.on('ngibul:likeLie', (payload, ack) => {
      const session = roomManager.getSessionBySocket(socket.id);
      if (!session) return reply(ack, { ok: false, error: 'Sesi tidak ditemukan.' });
      const res = gameController.handleNgibulNgakak(
        session.room,
        session.participant,
        payload?.optionId ?? ''
      );
      if (!res.ok) return reply(ack, { ok: false, error: res.error ?? 'Gagal klik NGAKAK.' });
      reply(ack, { ok: true, data: {} });
    });

    /* ===================== LINIMASA ===================== */

    socket.on('linimasa:submitYear', (payload, ack) => {
      const session = roomManager.getSessionBySocket(socket.id);
      if (!session) return reply(ack, { ok: false, error: 'Sesi tidak ditemukan.' });
      const res = gameController.handleLinimasaYear(
        session.room,
        session.participant,
        Number(payload?.year ?? 2015)
      );
      if (!res.ok) return reply(ack, { ok: false, error: res.error ?? 'Gagal kirim tahun.' });
      reply(ack, { ok: true, data: {} });
    });

    socket.on('linimasa:submitOrder', (payload, ack) => {
      const session = roomManager.getSessionBySocket(socket.id);
      if (!session) return reply(ack, { ok: false, error: 'Sesi tidak ditemukan.' });
      const res = gameController.handleLinimasaOrder(
        session.room,
        session.participant,
        Array.isArray(payload?.order) ? payload.order : []
      );
      if (!res.ok) return reply(ack, { ok: false, error: res.error ?? 'Gagal kirim urutan.' });
      reply(ack, { ok: true, data: {} });
    });

    socket.on('linimasa:submitWager', (payload, ack) => {
      const session = roomManager.getSessionBySocket(socket.id);
      if (!session) return reply(ack, { ok: false, error: 'Sesi tidak ditemukan.' });
      const res = gameController.handleLinimasaWager(
        session.room,
        session.participant,
        Number(payload?.wager ?? 0)
      );
      if (!res.ok) return reply(ack, { ok: false, error: res.error ?? 'Gagal pasang taruhan.' });
      reply(ack, { ok: true, data: {} });
    });

    socket.on('linimasa:submitFinalAnswer', (payload, ack) => {
      const session = roomManager.getSessionBySocket(socket.id);
      if (!session) return reply(ack, { ok: false, error: 'Sesi tidak ditemukan.' });
      const res = gameController.handleLinimasaFinalAnswer(
        session.room,
        session.participant,
        payload?.choiceId ?? ''
      );
      if (!res.ok) return reply(ack, { ok: false, error: res.error ?? 'Gagal kirim jawaban final.' });
      reply(ack, { ok: true, data: {} });
    });

    /* ===================== CORETAN ===================== */

    socket.on('coretan:submitDrawing', (payload, ack) => {
      const session = roomManager.getSessionBySocket(socket.id);
      if (!session) return reply(ack, { ok: false, error: 'Sesi tidak ditemukan.' });
      const res = gameController.handleCoretanSubmitDrawing(
        session.room,
        session.participant,
        payload?.promptId ?? '',
        payload?.title ?? '',
        payload?.imageDataUrl ?? ''
      );
      if (!res.ok) return reply(ack, { ok: false, error: res.error ?? 'Gagal kirim gambar.' });
      reply(ack, { ok: true, data: {} });
    });

    socket.on('coretan:vote', (payload, ack) => {
      const session = roomManager.getSessionBySocket(socket.id);
      if (!session) return reply(ack, { ok: false, error: 'Sesi tidak ditemukan.' });
      const res = gameController.handleCoretanVote(
        session.room,
        session.participant,
        payload?.optionId ?? ''
      );
      if (!res.ok) return reply(ack, { ok: false, error: res.error ?? 'Gagal vote gambar.' });
      reply(ack, { ok: true, data: {} });
    });

    socket.on('coretan:voteFinal', (payload, ack) => {
      const session = roomManager.getSessionBySocket(socket.id);
      if (!session) return reply(ack, { ok: false, error: 'Sesi tidak ditemukan.' });
      const res = gameController.handleCoretanFinalVote(
        session.room,
        session.participant,
        payload ?? {}
      );
      if (!res.ok) return reply(ack, { ok: false, error: res.error ?? 'Gagal kirim medali.' });
      reply(ack, { ok: true, data: {} });
    });

    socket.on('disconnect', () => {
      lastSoundBySocket.delete(socket.id);
      const disconnected = roomManager.handleDisconnect(socket.id);
      if (disconnected) {
        broadcastRoomState(disconnected.room);
      }
    });
  });

  const close = async () => {
    roomManager.stopCleanupLoop();
    await new Promise<void>((resolve) => {
      io.close(() => {
        httpServer.close(() => resolve());
      });
    });
  };

  return { app, httpServer, io, roomManager, gameController, close };
}

// Start server directly when run as main entrypoint
const isDirectRun =
  process.argv[1] &&
  (process.argv[1].endsWith('index.ts') || process.argv[1].endsWith('index.js'));

if (isDirectRun) {
  const port = Number(process.env.PORT ?? 8080);
  const server = createAppServer();
  server.httpServer.listen(port, '0.0.0.0', () => {
    console.log(`[sekotakbangjek] Server warnet aktif di http://0.0.0.0:${port}`);
  });
}

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as ioc, type Socket } from 'socket.io-client';
import type {
  AckResponse,
  ClientToServerEvents,
  RoomStateView,
  ServerToClientEvents,
  SessionJoinResult,
} from '@sekotakbangjek/shared';
import { createAppServer, type AppServerInstance } from '../index.js';

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

function emitAck<T>(
  socket: ClientSocket,
  event: keyof ClientToServerEvents,
  payload?: unknown
): Promise<AckResponse<T>> {
  return new Promise((resolve) => {
    if (payload === undefined) {
      (socket as unknown as { emit: (e: string, cb: (r: AckResponse<T>) => void) => void }).emit(
        event,
        resolve
      );
    } else {
      (
        socket as unknown as {
          emit: (e: string, p: unknown, cb: (r: AckResponse<T>) => void) => void;
        }
      ).emit(event, payload, resolve);
    }
  });
}

function waitForState(
  socket: ClientSocket,
  predicate: (state: RoomStateView) => boolean,
  timeoutMs = 5000
): Promise<RoomStateView> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off('room:state', handler);
      reject(new Error('Timed out waiting for matching room:state'));
    }, timeoutMs);

    const handler = (state: RoomStateView) => {
      if (predicate(state)) {
        clearTimeout(timer);
        socket.off('room:state', handler);
        resolve(state);
      }
    };
    socket.on('room:state', handler);
  });
}

describe('Socket.IO End-to-End Multiplayer Flow', () => {
  let srv: AppServerInstance;
  let baseUrl: string;
  const sockets: ClientSocket[] = [];

  const connectClient = async (): Promise<ClientSocket> => {
    const s: ClientSocket = ioc(baseUrl, { transports: ['websocket'] });
    sockets.push(s);
    await new Promise<void>((resolve) => s.on('connect', () => resolve()));
    return s;
  };

  beforeAll(async () => {
    srv = createAppServer({ testFastMode: true });
    await new Promise<void>((resolve) => {
      srv.httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = srv.httpServer.address();
    const port = typeof addr === 'object' && addr ? addr.port : 8080;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    for (const s of sockets) s.disconnect();
    await srv.close();
  });

  it('runs TV Host + 2 Players + 1 Bot + 1 Audience through Live Reactions, Soundboard, Reconnect, and full LINIMASA -> Podium', async () => {
    const tv = await connectClient();
    const p1 = await connectClient();
    const p2 = await connectClient();
    const aud = await connectClient();

    // 1. TV creates room in tv_host mode
    const created = await emitAck<SessionJoinResult>(tv, 'room:create', {
      displayMode: 'tv_host',
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const roomCode = created.data.roomCode;

    // 2. Two human players + 1 Audience join + 1 Bot added
    const j1 = await emitAck<SessionJoinResult>(p1, 'room:join', {
      roomCode,
      name: 'Rivan',
      avatar: { type: 'preset', presetId: 'anak-warnet' },
    });
    const j2 = await emitAck<SessionJoinResult>(p2, 'room:join', {
      roomCode,
      name: 'Sari',
      avatar: { type: 'preset', presetId: 'anak-jaksel' },
    });
    const jAud = await emitAck<SessionJoinResult>(aud, 'room:join', {
      roomCode,
      name: 'Netizen62',
      avatar: { type: 'preset', presetId: 'ibu-wa-group' },
      asAudience: true,
    });

    expect(j1.ok && j2.ok && jAud.ok).toBe(true);
    if (!j1.ok || !j2.ok || !jAud.ok) return;
    expect(jAud.data.role).toBe('audience');

    const botAdd = await emitAck(tv, 'room:addBot');
    expect(botAdd.ok).toBe(true);

    // 3. Test Live Reaction Sticker & MyInstants Soundboard broadcast
    const reactionPromise = new Promise<string>((resolve) => {
      tv.once('room:reaction', (burst) => resolve(burst.label));
    });
    aud.emit('room:sendReaction', { stickerId: 'hoaks' });
    expect(await reactionPromise).toBe('HOAKS!');

    const soundPromise = new Promise<string>((resolve) => {
      tv.once('room:sound', (payload) => resolve(payload.soundId));
    });
    aud.emit('room:playSound', { soundId: 'prikitiw' });
    expect(await soundPromise).toBe('prikitiw');

    // 4. Switch to LINIMASA and start game!
    await emitAck(tv, 'room:updateSettings', { gameId: 'linimasa', playFormat: 'single' });
    const yearGuessReady = waitForState(
      p1,
      (s) => s.phase === 'playing' && s.game?.gameId === 'linimasa' && s.game.subPhase === 'year_guess'
    );
    const startRes = await emitAck(tv, 'game:start');
    expect(startRes.ok).toBe(true);
    await yearGuessReady;

    // 5. Verify p2 can disconnect and reconnect mid-game via sessionToken
    p2.disconnect();
    const p2Re = await connectClient();
    const reconRes = await emitAck<SessionJoinResult>(p2Re, 'room:reconnect', {
      roomCode,
      sessionToken: j2.data.sessionToken,
    });
    expect(reconRes.ok).toBe(true);

    // 6. Fast-forward through LINIMASA phases via Host Skip until Podium + Gelar Tongkrongan!
    let reachedPodium: RoomStateView | null = null;
    for (let step = 0; step < 20; step++) {
      const nextP = waitForState(tv, (s) => s.phase === 'podium' || s.phase === 'playing', 2000);
      await emitAck(tv, 'game:hostNext');
      const st = await nextP;
      if (st.phase === 'podium') {
        reachedPodium = st;
        break;
      }
    }

    expect(reachedPodium).not.toBeNull();
    expect(reachedPodium?.podium?.rankings.length).toBe(3); // 2 humans + 1 bot
    expect(reachedPodium?.podium?.awards.length).toBeGreaterThan(0);

    // 7. Verify /healthz endpoint reports healthy server + slang lexicon + MyInstants catalog
    const healthRes = await fetch(`${baseUrl}/healthz`);
    const health = (await healthRes.json()) as {
      status: string;
      soundLibraryCount: number;
      slangLexicon: { totalMappings: number };
    };
    expect(health.status).toBe('ok');
    expect(health.soundLibraryCount).toBeGreaterThan(15);
    expect(health.slangLexicon.totalMappings).toBeGreaterThan(2000);
  });

  it('runs CORETAN drawing duel with human drawing + Smart Bot auto-illustrator through Podium Gallery', async () => {
    const host = await connectClient();
    const p2 = await connectClient();

    const created = await emitAck<SessionJoinResult>(host, 'room:create', {
      displayMode: 'all_in_one',
      hostName: 'Pelukis1',
      avatar: { type: 'preset', presetId: 'anak-warnet' },
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const roomCode = created.data.roomCode;

    const j2 = await emitAck<SessionJoinResult>(p2, 'room:join', {
      roomCode,
      name: 'Pelukis2',
      avatar: { type: 'preset', presetId: 'anak-skena' },
    });
    expect(j2.ok).toBe(true);

    // Add 1 Smart Bot (3 players total -> exercises Trio Duel!)
    const addBot = await emitAck(host, 'room:addBot');
    expect(addBot.ok).toBe(true);

    // Add a custom CORETAN prompt too
    const addCustom = await emitAck(host, 'room:addCustomPrompt', {
      gameId: 'coretan',
      era: '2020s',
      rating: 'pedas',
      prompt: 'Wujud Khodam Penunggu Warung Kopi',
    });
    expect(addCustom.ok).toBe(true);

    const setRes = await emitAck(host, 'room:updateSettings', {
      gameId: 'coretan',
      playFormat: 'single',
    });
    expect(setRes.ok).toBe(true);

    const drawReady = waitForState(
      host,
      (s) => s.phase === 'playing' && s.game?.gameId === 'coretan' && s.game.subPhase === 'draw'
    );
    const startRes = await emitAck(host, 'game:start');
    expect(startRes.ok).toBe(true);
    const drawState = await drawReady;

    // Submit a valid base64 PNG/SVG drawing from host
    const promptId =
      drawState.game?.gameId === 'coretan' ? drawState.game.myPrompt?.promptId ?? '' : '';
    expect(promptId.length).toBeGreaterThan(0);

    const sampleSvg =
      'data:image/svg+xml;base64,' +
      Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>').toString(
        'base64'
      );
    const drawSubmit = await emitAck(host, 'coretan:submitDrawing', {
      promptId,
      title: 'Khodam Es Teh Manis',
      imageDataUrl: sampleSvg,
    });
    expect(drawSubmit.ok).toBe(true);

    // Fast-forward through all 3 rounds of CORETAN to Podium
    let reachedPodium: RoomStateView | null = null;
    for (let step = 0; step < 20; step++) {
      const nextP = waitForState(host, (s) => s.phase === 'podium' || s.phase === 'playing', 2000);
      await emitAck(host, 'game:hostNext');
      const st = await nextP;
      if (st.phase === 'podium') {
        reachedPodium = st;
        break;
      }
    }

    expect(reachedPodium).not.toBeNull();
    expect(reachedPodium?.podium?.completedGameId).toBe('coretan');
    expect(reachedPodium?.podium?.gallery?.length ?? 0).toBeGreaterThanOrEqual(6);
    expect(
      reachedPodium?.podium?.gallery?.some((art) => art.title === 'Khodam Es Teh Manis')
    ).toBe(true);
    expect(
      reachedPodium?.podium?.awards.some((aw) => aw.id === 'picasso-warnet')
    ).toBe(true);
  });
});

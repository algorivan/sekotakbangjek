import {
  getLexiconStats,
  getMyInstantsSound,
  loadSlangLexicon,
  MYINSTANTS_SOUNDS,
} from '@sekotakbangjek/shared';
import { GameRoomDO } from './GameRoomDO';

export { GameRoomDO };

export interface Env {
  GAME_ROOMS: DurableObjectNamespace;
  ASSETS?: Fetcher;
}

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // No I or O to avoid confusion

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function generateRoomCode(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
  }
  return code;
}

function jsonWithCors(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
    },
  });
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const { pathname } = url;

    /* ===================== HEALTH CHECK ===================== */
    if (pathname === '/healthz') {
      loadSlangLexicon();
      return jsonWithCors({
        status: 'ok',
        app: 'sekotakbangjek',
        runtime: 'cloudflare-workers-durable-objects',
        slangLexicon: getLexiconStats(),
        soundLibraryCount: MYINSTANTS_SOUNDS.length,
      });
    }

    /* ===================== ALLOCATE FRESH 4-LETTER ROOM CODE ===================== */
    if (pathname === '/api/room/new' && request.method === 'POST') {
      for (let attempt = 0; attempt < 10; attempt++) {
        const candidate = generateRoomCode();
        const stub = env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName(candidate));
        const statusRes = await stub.fetch('https://room.internal/status');
        const statusJson = (await statusRes.json()) as { active?: boolean };
        if (!statusJson.active) {
          return jsonWithCors({ roomCode: candidate });
        }
      }
      return jsonWithCors({ roomCode: generateRoomCode() });
    }

    /* ===================== MYINSTANTS SFX EDGE CACHE PROXY ===================== */
    if (pathname.startsWith('/api/sfx/')) {
      const soundId = decodeURIComponent(pathname.slice('/api/sfx/'.length));
      const sound = getMyInstantsSound(soundId);
      if (!sound) {
        return jsonWithCors({ error: 'Sound tidak ada di katalog MyInstants Indonesia.' }, 404);
      }

      const cache = caches.default;
      const cacheKey = new Request(url.toString(), { method: 'GET' });
      const cached = await cache.match(cacheKey);
      if (cached) {
        return cached;
      }

      try {
        const upstreamUrl = `https://www.myinstants.com/media/sounds/${encodeURIComponent(
          sound.myinstantsFile
        )}`;
        const upstream = await fetch(upstreamUrl, {
          headers: { 'User-Agent': 'Mozilla/5.0 (compatible; sekotakbangjek/1.0)' },
        });
        if (!upstream.ok) {
          return jsonWithCors({ error: `Upstream MyInstants returned ${upstream.status}` }, 502);
        }
        const response = new Response(upstream.body, {
          status: 200,
          headers: {
            'Content-Type': 'audio/mpeg',
            'Cache-Control': 'public, max-age=86400',
            ...CORS_HEADERS,
          },
        });
        ctx.waitUntil(cache.put(cacheKey, response.clone()));
        return response;
      } catch {
        return jsonWithCors({ error: 'Gagal memuat audio dari MyInstants.' }, 502);
      }
    }

    /* ===================== WEBSOCKET ROOM ROUTING (1 ROOM = 1 DO) ===================== */
    if (pathname.startsWith('/ws/')) {
      const roomCode = pathname.slice('/ws/'.length).trim().toUpperCase();
      if (!/^[A-Z0-9]{4}$/.test(roomCode)) {
        return jsonWithCors({ error: 'Kode room harus 4 huruf.' }, 400);
      }

      const id = env.GAME_ROOMS.idFromName(roomCode);
      const stub = env.GAME_ROOMS.get(id);
      const doUrl = new URL(request.url);
      doUrl.searchParams.set('roomCode', roomCode);

      return stub.fetch(new Request(doUrl.toString(), request));
    }

    /* ===================== STATIC SPA ASSETS (VITE BUILD) ===================== */
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('SEKOTAK BANG JEK Worker API ready. Connect via /ws/<ROOM_CODE>.', {
      status: 200,
      headers: CORS_HEADERS,
    });
  },
};

import { io } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@sekotakbangjek/shared';
import { PeerP2PTransport, type GameSocketLike } from './p2p/peerTransport';

export type TypedSocket = GameSocketLike;

export interface StoredSession {
  roomCode: string;
  sessionToken: string;
  participantId: string;
  isP2PHost?: boolean;
}

const SESSION_KEY = 'sekotakbangjek_session_v1';

export function isStaticP2PMode(): boolean {
  if (import.meta.env.VITE_STATIC_P2P === 'true') return true;
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host.endsWith('github.io') || host === 'algorivan.me' || host.endsWith('.algorivan.me')) {
      return true;
    }
  }
  return false;
}

export function loadStoredSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    if (parsed.roomCode && parsed.sessionToken) return parsed;
    return null;
  } catch {
    return null;
  }
}

export function saveStoredSession(session: StoredSession): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // ignore storage errors
  }
}

export function clearStoredSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}

let socketInstance: TypedSocket | null = null;

export function getSocket(): TypedSocket {
  if (!socketInstance) {
    if (isStaticP2PMode()) {
      socketInstance = new PeerP2PTransport();
    } else {
      socketInstance = io({
        autoConnect: true,
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 800,
        reconnectionDelayMax: 4000,
      }) as unknown as GameSocketLike & {
        on: <E extends keyof ServerToClientEvents>(e: E, l: ServerToClientEvents[E]) => unknown;
        emit: <E extends keyof ClientToServerEvents>(
          e: E,
          ...a: Parameters<ClientToServerEvents[E]>
        ) => unknown;
      };
    }
  }
  return socketInstance;
}

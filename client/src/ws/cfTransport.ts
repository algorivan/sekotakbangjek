import type {
  AckResponse,
  ClientToServerEvents,
  ServerToClientEvents,
} from '@sekotakbangjek/shared';
import { safeUuid } from '@sekotakbangjek/shared';
import type { GameSocketLike } from '../p2p/peerTransport';

type EventName = keyof ServerToClientEvents | 'connect' | 'disconnect';
type Listener = (...args: unknown[]) => void;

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

/**
 * Native WebSocket transport for Cloudflare Workers + Durable Objects.
 * Each 4-letter room code maps directly to a dedicated Durable Object at `/ws/<ROOM_CODE>`.
 */
export class CloudflareWsTransport implements GameSocketLike {
  public connected = true;

  private readonly listeners = new Map<EventName, Set<Listener>>();
  private ws: WebSocket | null = null;
  private activeRoomCode: string | null = null;
  private intentionalClose = false;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;

  private readonly pendingAcks = new Map<
    string,
    {
      resolve: (res: AckResponse<unknown>) => void;
      timer: ReturnType<typeof setTimeout>;
    }
  >();

  constructor(private readonly backendHttpOrigin?: string) {}

  private getHttpBase(): string {
    if (this.backendHttpOrigin) {
      return this.backendHttpOrigin.replace(/\/+$/, '');
    }
    if (typeof window !== 'undefined') {
      return window.location.origin;
    }
    return '';
  }

  private getWsBase(): string {
    const httpBase = this.getHttpBase();
    if (httpBase.startsWith('https://')) {
      return `wss://${httpBase.slice('https://'.length)}`;
    }
    if (httpBase.startsWith('http://')) {
      return `ws://${httpBase.slice('http://'.length)}`;
    }
    return httpBase;
  }

  public on<E extends keyof ServerToClientEvents>(
    event: E,
    listener: ServerToClientEvents[E]
  ): this;
  public on(event: 'connect' | 'disconnect', listener: () => void): this;
  public on(event: EventName, listener: Listener): this {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(listener);
    return this;
  }

  public off<E extends keyof ServerToClientEvents>(
    event: E,
    listener: ServerToClientEvents[E]
  ): this;
  public off(event: 'connect' | 'disconnect', listener: () => void): this;
  public off(event: EventName, listener: Listener): this {
    this.listeners.get(event)?.delete(listener);
    return this;
  }

  private emitLocal(event: EventName, ...args: unknown[]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of Array.from(set)) {
      try {
        fn(...args);
      } catch (err) {
        console.error('[cf-ws] listener error', err);
      }
    }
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
      void this.handleCreateRoom(payload, ack);
      return this;
    }

    if (event === 'room:join' || event === 'room:reconnect') {
      void this.handleJoinOrReconnect(event, payload, ack);
      return this;
    }

    if (event === 'room:leave') {
      void this.handleLeaveRoom(ack);
      return this;
    }

    void this.sendRequest(event, payload, ack);
    return this;
  }

  private async handleCreateRoom(
    payload: unknown,
    ack?: (res: AckResponse<unknown>) => void
  ): Promise<void> {
    try {
      const res = await fetch(`${this.getHttpBase()}/api/room/new`, {
        method: 'POST',
      });
      if (!res.ok) {
        ack?.({ ok: false, error: 'Gagal menghubungi server Cloudflare untuk membuat room.' });
        return;
      }
      const data = (await res.json()) as { roomCode?: string };
      const roomCode = data.roomCode?.trim().toUpperCase();
      if (!roomCode || roomCode.length !== 4) {
        ack?.({ ok: false, error: 'Server tidak mengembalikan kode room yang valid.' });
        return;
      }

      await this.connectToRoom(roomCode);
      await this.sendRequest('room:create', payload, ack);
    } catch {
      ack?.({ ok: false, error: 'Tidak bisa terhubung ke server Cloudflare. Cek koneksi internet.' });
    }
  }

  private async handleJoinOrReconnect(
    event: 'room:join' | 'room:reconnect',
    payload: unknown,
    ack?: (res: AckResponse<unknown>) => void
  ): Promise<void> {
    const p = (payload ?? {}) as { roomCode?: string };
    const roomCode = String(p.roomCode ?? '')
      .trim()
      .toUpperCase();
    if (!/^[A-Z0-9]{4}$/.test(roomCode)) {
      ack?.({ ok: false, error: 'Kode room harus 4 huruf.' });
      return;
    }

    try {
      await this.connectToRoom(roomCode);
      await this.sendRequest(event, { ...p, roomCode }, (res) => {
        if (!res.ok) {
          // Don't auto-reconnect loop if join/reconnect was rejected (e.g. room not found)
          this.closeSocketCleanly();
        }
        ack?.(res);
      });
    } catch {
      ack?.({ ok: false, error: `Gagal terhubung ke room "${roomCode}". Coba lagi.` });
    }
  }

  private async handleLeaveRoom(ack?: (res: AckResponse<unknown>) => void): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      await this.sendRequest('room:leave', undefined, undefined, 2500);
    }
    this.closeSocketCleanly();
    ack?.({ ok: true, data: {} });
  }

  private async connectToRoom(roomCode: string): Promise<void> {
    if (
      this.ws &&
      this.ws.readyState === WebSocket.OPEN &&
      this.activeRoomCode === roomCode
    ) {
      return;
    }

    this.closeSocketCleanly();
    this.intentionalClose = false;
    this.activeRoomCode = roomCode;

    const wsUrl = `${this.getWsBase()}/ws/${encodeURIComponent(roomCode)}`;

    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      const openTimeout = setTimeout(() => {
        if (ws.readyState !== WebSocket.OPEN) {
          ws.close();
          reject(new Error('WebSocket connection timeout'));
        }
      }, 8000);

      ws.addEventListener('open', () => {
        clearTimeout(openTimeout);
        this.connected = true;
        this.reconnectAttempts = 0;
        this.startHeartbeat();
        this.emitLocal('connect');
        resolve();
      });

      ws.addEventListener('message', (ev) => {
        if (typeof ev.data !== 'string' || ev.data === 'pong') return;
        this.handleIncomingMessage(ev.data);
      });

      ws.addEventListener('error', () => {
        if (ws.readyState !== WebSocket.OPEN) {
          clearTimeout(openTimeout);
          reject(new Error('WebSocket connection error'));
        }
      });

      ws.addEventListener('close', () => {
        clearTimeout(openTimeout);
        this.stopHeartbeat();
        if (this.ws === ws) {
          this.ws = null;
        }
        this.rejectAllPending('Koneksi ke server terputus.');

        if (!this.intentionalClose && this.activeRoomCode) {
          this.connected = false;
          this.emitLocal('disconnect');
          this.scheduleReconnect();
        }
      });
    });
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer || !this.activeRoomCode || this.intentionalClose) return;
    const delay = Math.min(800 * Math.pow(1.6, this.reconnectAttempts), 4000);
    this.reconnectAttempts += 1;

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.activeRoomCode || this.intentionalClose) return;
      void this.connectToRoom(this.activeRoomCode).catch(() => {
        this.scheduleReconnect();
      });
    }, delay);
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.pingTimer = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        try {
          this.ws.send('ping');
        } catch {
          // ignore
        }
      }
    }, 25_000);
  }

  private stopHeartbeat(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private closeSocketCleanly(): void {
    this.intentionalClose = true;
    this.activeRoomCode = null;
    this.stopHeartbeat();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.rejectAllPending('Koneksi ditutup.');
    if (this.ws) {
      try {
        this.ws.close(1000, 'client_leave');
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.connected = true;
  }

  private rejectAllPending(reason: string): void {
    for (const [reqId, pending] of this.pendingAcks.entries()) {
      clearTimeout(pending.timer);
      pending.resolve({ ok: false, error: reason });
      this.pendingAcks.delete(reqId);
    }
  }

  private handleIncomingMessage(raw: string): void {
    let msg: WireAck | WireEvent;
    try {
      msg = JSON.parse(raw) as WireAck | WireEvent;
    } catch {
      return;
    }

    if (msg.kind === 'ack') {
      const pending = this.pendingAcks.get(msg.reqId);
      if (pending) {
        clearTimeout(pending.timer);
        this.pendingAcks.delete(msg.reqId);
        pending.resolve(msg.res);
      }
      return;
    }

    if (msg.kind === 'evt') {
      this.emitLocal(msg.event, msg.payload);
    }
  }

  private sendRequest(
    event: keyof ClientToServerEvents,
    payload: unknown,
    ack?: (res: AckResponse<unknown>) => void,
    timeoutMs = 8000
  ): Promise<void> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      ack?.({ ok: false, error: 'Belum terhubung ke room. Coba lagi sebentar.' });
      return Promise.resolve();
    }

    if (!ack) {
      const req: WireRequest = { kind: 'req', event, payload };
      this.ws.send(JSON.stringify(req));
      return Promise.resolve();
    }

    const reqId = safeUuid().slice(0, 12);
    const req: WireRequest = { kind: 'req', reqId, event, payload };

    return new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        this.pendingAcks.delete(reqId);
        ack({ ok: false, error: 'Server tidak merespons tepat waktu.' });
        resolve();
      }, timeoutMs);

      this.pendingAcks.set(reqId, {
        timer,
        resolve: (res) => {
          ack(res);
          resolve();
        },
      });

      try {
        this.ws!.send(JSON.stringify(req));
      } catch {
        clearTimeout(timer);
        this.pendingAcks.delete(reqId);
        ack({ ok: false, error: 'Gagal mengirim data ke server.' });
        resolve();
      }
    });
  }
}

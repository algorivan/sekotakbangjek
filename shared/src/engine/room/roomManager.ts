import type {
  ContentRating,
  CustomPrompt,
  DisplayMode,
  EraTag,
  PlayerAvatar,
  ReactionBurst,
  RoomSettings,
} from '../../types.js';
import { PRESET_AVATARS, REACTION_STICKERS } from '../../avatars.js';
import { sanitizeDisplayName, sanitizePlayerText } from '../content/profanityFilter.js';
import { safeUuid, shortId } from '../uuid.js';
import { BOT_PERSONAS } from './botEngine.js';
import { createEmptyStats, type InternalParticipant, type InternalRoom } from './types.js';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // No I or O to avoid confusion
const MAX_ACTIVE_PLAYERS = 8;
const ROOM_IDLE_TTL_MS = 30 * 60 * 1000;

export class RoomManager {
  private readonly rooms = new Map<string, InternalRoom>();
  private readonly socketIndex = new Map<string, { roomCode: string; participantId: string }>();
  private cleanupInterval: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly onRoomExpired?: (room: InternalRoom) => void) {}

  public startCleanupLoop(): void {
    if (this.cleanupInterval) return;
    this.cleanupInterval = setInterval(() => {
      const now = Date.now();
      for (const [code, room] of this.rooms.entries()) {
        const hasConnected = Array.from(room.participants.values()).some(
          (p) => !p.isBot && p.connected
        );
        if (!hasConnected && now - room.lastActivityAt > ROOM_IDLE_TTL_MS) {
          this.onRoomExpired?.(room);
          this.rooms.delete(code);
        }
      }
    }, 60_000);
    const maybeNodeTimer = this.cleanupInterval as unknown as { unref?: () => void };
    maybeNodeTimer?.unref?.();
  }

  public stopCleanupLoop(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
  }

  public getRoomCount(): number {
    return this.rooms.size;
  }

  public getRoom(roomCode: string): InternalRoom | undefined {
    return this.rooms.get(roomCode.trim().toUpperCase());
  }

  public getSessionBySocket(
    socketId: string
  ): { room: InternalRoom; participant: InternalParticipant } | undefined {
    const ref = this.socketIndex.get(socketId);
    if (!ref) return undefined;
    const room = this.rooms.get(ref.roomCode);
    if (!room) return undefined;
    const participant = room.participants.get(ref.participantId);
    if (!participant) return undefined;
    return { room, participant };
  }

  private generateUniqueRoomCode(): string {
    for (let attempt = 0; attempt < 200; attempt++) {
      let code = '';
      for (let i = 0; i < 4; i++) {
        code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return safeUuid().replace(/-/g, '').slice(0, 4).toUpperCase();
  }

  private getNextSeatNumber(room: InternalRoom): number {
    const used = new Set(
      Array.from(room.participants.values())
        .filter((p) => p.role === 'player' && p.seatNumber !== undefined)
        .map((p) => p.seatNumber!)
    );
    for (let seat = 1; seat <= MAX_ACTIVE_PLAYERS; seat++) {
      if (!used.has(seat)) return seat;
    }
    return MAX_ACTIVE_PLAYERS;
  }

  public createRoom(
    socketId: string,
    displayMode: DisplayMode,
    hostName?: string,
    avatar?: PlayerAvatar,
    forcedRoomCode?: string
  ): { room: InternalRoom; participant: InternalParticipant } {
    const normalizedForced = forcedRoomCode?.trim().toUpperCase();
    const roomCode =
      normalizedForced && normalizedForced.length === 4 && !this.rooms.has(normalizedForced)
        ? normalizedForced
        : this.generateUniqueRoomCode();
    const now = Date.now();
    const defaultSettings: RoomSettings = {
      gameId: 'bacotan',
      playFormat: 'single',
      displayMode,
      eraFilter: 'all',
      contentRating: 'pedas',
      timerSpeed: 'normal',
    };

    const room: InternalRoom = {
      roomCode,
      phase: 'lobby',
      settings: defaultSettings,
      participants: new Map(),
      customPrompts: [],
      createdAt: now,
      lastActivityAt: now,
      phaseEndsAt: null,
      activeTimer: null,
      botTimers: [],
      marathonQueue: ['bacotan'],
      marathonIndex: 0,
      usedPromptIds: new Set(),
      bacotanState: null,
      ngibulState: null,
      linimasaState: null,
      coretanState: null,
      podium: null,
    };

    const participantId = shortId('p');
    const sessionToken = safeUuid();
    const role = displayMode === 'tv_host' ? 'host_tv' : 'player';
    const resolvedAvatar: PlayerAvatar = avatar ?? {
      type: 'preset',
      presetId: PRESET_AVATARS[0].id,
    };

    const host: InternalParticipant = {
      id: participantId,
      sessionToken,
      socketId,
      name:
        role === 'host_tv'
          ? 'Layar Utama TV'
          : sanitizeDisplayName(hostName ?? 'Host Warnet', defaultSettings.contentRating),
      role,
      isHost: true,
      isVip: role === 'player',
      isBot: false,
      avatar: resolvedAvatar,
      connected: true,
      score: 0,
      roundDelta: 0,
      marathonScore: 0,
      seatNumber: role === 'player' ? 1 : undefined,
      stats: createEmptyStats(),
    };

    room.participants.set(host.id, host);
    this.rooms.set(roomCode, room);
    this.socketIndex.set(socketId, { roomCode, participantId: host.id });

    return { room, participant: host };
  }

  public joinRoom(
    socketId: string,
    roomCodeRaw: string,
    nameRaw: string,
    avatar: PlayerAvatar,
    asAudience = false
  ): { ok: true; room: InternalRoom; participant: InternalParticipant } | { ok: false; error: string } {
    const room = this.getRoom(roomCodeRaw);
    if (!room) {
      return { ok: false, error: `Room "${roomCodeRaw.toUpperCase()}" gak ketemu. Cek lagi 4 huruf kodenya!` };
    }

    const activePlayers = Array.from(room.participants.values()).filter((p) => p.role === 'player');
    const mustBeAudience = asAudience || room.phase !== 'lobby' || activePlayers.length >= MAX_ACTIVE_PLAYERS;
    const role = mustBeAudience ? 'audience' : 'player';

    const cleanName = sanitizeDisplayName(nameRaw, room.settings.contentRating);
    // Avoid duplicate names cleanly
    const existingNames = new Set(
      Array.from(room.participants.values()).map((p) => p.name.toLowerCase())
    );
    let finalName = cleanName;
    let suffix = 2;
    while (existingNames.has(finalName.toLowerCase())) {
      finalName = `${cleanName.slice(0, 15)} ${suffix++}`;
    }

    // Validate drawing dataUrl size to prevent payload abuse
    const safeAvatar: PlayerAvatar =
      avatar?.type === 'drawing' &&
      typeof avatar.dataUrl === 'string' &&
      avatar.dataUrl.startsWith('data:image/') &&
      avatar.dataUrl.length <= 140_000
        ? avatar
        : avatar?.type === 'preset' && PRESET_AVATARS.some((a) => a.id === avatar.presetId)
          ? avatar
          : { type: 'preset', presetId: PRESET_AVATARS[activePlayers.length % PRESET_AVATARS.length].id };

    const hasHumanVip = Array.from(room.participants.values()).some(
      (p) => p.role === 'player' && !p.isBot && p.isVip
    );

    const participant: InternalParticipant = {
      id: shortId('p'),
      sessionToken: safeUuid(),
      socketId,
      name: finalName,
      role,
      isHost: false,
      isVip: role === 'player' && !hasHumanVip,
      isBot: false,
      avatar: safeAvatar,
      connected: true,
      score: 0,
      roundDelta: 0,
      marathonScore: 0,
      seatNumber: role === 'player' ? this.getNextSeatNumber(room) : undefined,
      stats: createEmptyStats(),
    };

    room.participants.set(participant.id, participant);
    room.lastActivityAt = Date.now();
    this.socketIndex.set(socketId, { roomCode: room.roomCode, participantId: participant.id });

    return { ok: true, room, participant };
  }

  public reconnect(
    socketId: string,
    roomCodeRaw: string,
    sessionToken: string
  ): { ok: true; room: InternalRoom; participant: InternalParticipant } | { ok: false; error: string } {
    const room = this.getRoom(roomCodeRaw);
    if (!room) {
      return { ok: false, error: 'Room sudah tutup atau tidak ditemukan.' };
    }

    const participant = Array.from(room.participants.values()).find(
      (p) => !p.isBot && p.sessionToken === sessionToken
    );
    if (!participant) {
      return { ok: false, error: 'Sesi sebelumnya sudah kadaluarsa.' };
    }

    if (participant.socketId) {
      this.socketIndex.delete(participant.socketId);
    }

    participant.socketId = socketId;
    participant.connected = true;
    room.lastActivityAt = Date.now();
    this.socketIndex.set(socketId, { roomCode: room.roomCode, participantId: participant.id });

    return { ok: true, room, participant };
  }

  public handleDisconnect(socketId: string): { room: InternalRoom; participant: InternalParticipant } | undefined {
    const session = this.getSessionBySocket(socketId);
    if (!session) return undefined;

    this.socketIndex.delete(socketId);
    session.participant.socketId = null;
    session.participant.connected = false;
    session.room.lastActivityAt = Date.now();

    return session;
  }

  public leaveRoom(socketId: string): { room: InternalRoom; participant: InternalParticipant } | undefined {
    const session = this.getSessionBySocket(socketId);
    if (!session) return undefined;

    this.socketIndex.delete(socketId);
    const { room, participant } = session;

    if (room.phase === 'lobby' || participant.role === 'audience') {
      room.participants.delete(participant.id);
      this.ensureHostOrVip(room);
    } else {
      participant.socketId = null;
      participant.connected = false;
    }

    room.lastActivityAt = Date.now();
    return session;
  }

  private ensureHostOrVip(room: InternalRoom): void {
    const humans = Array.from(room.participants.values()).filter((p) => !p.isBot);
    if (humans.length === 0) return;

    if (!humans.some((p) => p.isHost)) {
      const nextHost = humans.find((p) => p.role === 'host_tv') ?? humans.find((p) => p.role === 'player') ?? humans[0];
      if (nextHost) nextHost.isHost = true;
    }

    const humanPlayers = humans.filter((p) => p.role === 'player');
    if (humanPlayers.length > 0 && !humanPlayers.some((p) => p.isVip)) {
      humanPlayers[0].isVip = true;
    }
  }

  public canControl(participant: InternalParticipant): boolean {
    return participant.isHost || participant.isVip;
  }

  public updateSettings(
    room: InternalRoom,
    actor: InternalParticipant,
    patch: Partial<RoomSettings>
  ): { ok: boolean; error?: string } {
    if (!this.canControl(actor)) {
      return { ok: false, error: 'Cuma Host atau VIP yang bisa ubah pengaturan room.' };
    }
    if (room.phase !== 'lobby') {
      return { ok: false, error: 'Pengaturan hanya bisa diubah di Lobby.' };
    }

    if (patch.gameId && ['bacotan', 'ngibul', 'linimasa', 'coretan'].includes(patch.gameId)) {
      room.settings.gameId = patch.gameId;
    }
    if (patch.playFormat && ['single', 'marathon'].includes(patch.playFormat)) {
      room.settings.playFormat = patch.playFormat;
    }
    if (patch.eraFilter && ['all', '2000s', '2010s', '2020s'].includes(patch.eraFilter)) {
      room.settings.eraFilter = patch.eraFilter;
    }
    if (patch.contentRating && ['pedas', 'aman'].includes(patch.contentRating)) {
      room.settings.contentRating = patch.contentRating;
    }
    if (patch.timerSpeed && ['santai', 'normal', 'ngebut'].includes(patch.timerSpeed)) {
      room.settings.timerSpeed = patch.timerSpeed;
    }

    room.lastActivityAt = Date.now();
    return { ok: true };
  }

  public addBot(
    room: InternalRoom,
    actor: InternalParticipant
  ): { ok: boolean; error?: string; bot?: InternalParticipant } {
    if (!this.canControl(actor)) {
      return { ok: false, error: 'Cuma Host atau VIP yang bisa nambah Bot.' };
    }
    if (room.phase !== 'lobby') {
      return { ok: false, error: 'Bot hanya bisa ditambah di Lobby.' };
    }
    const activePlayers = Array.from(room.participants.values()).filter((p) => p.role === 'player');
    if (activePlayers.length >= MAX_ACTIVE_PLAYERS) {
      return { ok: false, error: 'Slot 8 PC warnet sudah penuh!' };
    }

    const usedPersonas = new Set(
      activePlayers.filter((p) => p.isBot).map((p) => p.botPersonaId)
    );
    const persona =
      BOT_PERSONAS.find((b) => !usedPersonas.has(b.id)) ??
      BOT_PERSONAS[activePlayers.length % BOT_PERSONAS.length];

    const duplicateCount = activePlayers.filter((p) =>
      p.name.startsWith(persona.name)
    ).length;

    const bot: InternalParticipant = {
      id: shortId('bot'),
      sessionToken: `bot-${safeUuid()}`,
      socketId: null,
      name: duplicateCount > 0 ? `${persona.name}${duplicateCount + 1}` : persona.name,
      role: 'player',
      isHost: false,
      isVip: false,
      isBot: true,
      botPersonaId: persona.id,
      avatar: persona.avatar,
      connected: true,
      score: 0,
      roundDelta: 0,
      marathonScore: 0,
      seatNumber: this.getNextSeatNumber(room),
      stats: createEmptyStats(),
    };

    room.participants.set(bot.id, bot);
    room.lastActivityAt = Date.now();
    return { ok: true, bot };
  }

  public removeBot(
    room: InternalRoom,
    actor: InternalParticipant,
    botId?: string
  ): { ok: boolean; error?: string } {
    if (!this.canControl(actor)) {
      return { ok: false, error: 'Cuma Host atau VIP yang bisa hapus Bot.' };
    }
    if (room.phase !== 'lobby') {
      return { ok: false, error: 'Bot hanya bisa dihapus di Lobby.' };
    }

    const bots = Array.from(room.participants.values()).filter((p) => p.isBot);
    const target = botId ? bots.find((b) => b.id === botId) : bots[bots.length - 1];
    if (!target) {
      return { ok: false, error: 'Tidak ada Bot di room.' };
    }
    room.participants.delete(target.id);
    room.lastActivityAt = Date.now();
    return { ok: true };
  }

  public kickParticipant(
    room: InternalRoom,
    actor: InternalParticipant,
    targetId: string
  ): { ok: boolean; error?: string; kickedSocketId?: string | null; kickedName?: string } {
    if (!this.canControl(actor)) {
      return { ok: false, error: 'Cuma Host atau VIP yang bisa kick pemain.' };
    }
    if (actor.id === targetId) {
      return { ok: false, error: 'Masa mau nge-kick diri sendiri?' };
    }
    const target = room.participants.get(targetId);
    if (!target) return { ok: false, error: 'Pemain tidak ditemukan.' };
    if (target.isHost) return { ok: false, error: 'Host utama tidak bisa di-kick.' };

    const kickedSocketId = target.socketId;
    if (kickedSocketId) {
      this.socketIndex.delete(kickedSocketId);
    }
    room.participants.delete(targetId);
    this.ensureHostOrVip(room);
    room.lastActivityAt = Date.now();
    return { ok: true, kickedSocketId, kickedName: target.name };
  }

  public addCustomPrompt(
    room: InternalRoom,
    payload: {
      gameId: 'bacotan' | 'ngibul' | 'coretan';
      era: EraTag;
      rating: ContentRating;
      prompt: string;
      truth?: string;
      contextNote?: string;
    }
  ): { ok: true; prompt: CustomPrompt } | { ok: false; error: string } {
    if (room.customPrompts.length >= 40) {
      return { ok: false, error: 'Maksimal 40 Custom Prompt per room.' };
    }
    const cleanPrompt = sanitizePlayerText(payload.prompt, room.settings.contentRating).slice(0, 180);
    if (cleanPrompt.length < 8) {
      return { ok: false, error: 'Teks soal terlalu pendek (minimal 8 karakter).' };
    }
    let cleanTruth: string | undefined;
    if (payload.gameId === 'ngibul') {
      cleanTruth = sanitizePlayerText(payload.truth ?? '', room.settings.contentRating).slice(0, 80);
      if (!cleanTruth) {
        return { ok: false, error: 'Soal NGIBUL wajib punya jawaban fakta asli!' };
      }
    }

    const created: CustomPrompt = {
      id: shortId('cp'),
      gameId: payload.gameId,
      era: payload.era,
      rating: payload.rating,
      prompt: cleanPrompt,
      truth: cleanTruth,
      contextNote: payload.contextNote?.trim().slice(0, 140),
    };
    room.customPrompts.push(created);
    room.lastActivityAt = Date.now();
    return { ok: true, prompt: created };
  }

  public removeCustomPrompt(room: InternalRoom, promptId: string): boolean {
    const before = room.customPrompts.length;
    room.customPrompts = room.customPrompts.filter((p) => p.id !== promptId);
    return room.customPrompts.length < before;
  }

  public createReaction(
    participant: InternalParticipant,
    stickerId: string
  ): ReactionBurst | null {
    const sticker = REACTION_STICKERS.find((s) => s.id === stickerId);
    if (!sticker) return null;
    return {
      id: shortId('rx'),
      stickerId: sticker.id,
      label: sticker.label,
      senderName: participant.name,
      senderRole: participant.role,
      createdAt: Date.now(),
    };
  }
}

import type {
  CustomPrompt,
  GameId,
  ParticipantPublic,
  ParticipantRole,
  PlayerAvatar,
  PodiumView,
  RoomPhase,
  RoomSettings,
} from '../../types.js';

export interface PlayerStats {
  sapuBersihCount: number;
  bacotanVotesReceived: number;
  ngibulFooldCount: number;
  ngibulTruthFoundCount: number;
  ngakakReceived: number;
  linimasaExactYears: number;
  linimasaTotalYearDiff: number;
  linimasaYearGuesses: number;
  coretanVotesReceived: number;
  coretanSapuBersihCount: number;
  coretanWorksCreated: number;
  fastestSubmitCount: number;
}

export interface InternalParticipant {
  id: string;
  sessionToken: string;
  socketId: string | null;
  name: string;
  role: ParticipantRole;
  isHost: boolean;
  isVip: boolean;
  isBot: boolean;
  botPersonaId?: string;
  avatar: PlayerAvatar;
  connected: boolean;
  score: number;
  roundDelta: number;
  marathonScore: number;
  seatNumber?: number;
  stats: PlayerStats;
}

export function createEmptyStats(): PlayerStats {
  return {
    sapuBersihCount: 0,
    bacotanVotesReceived: 0,
    ngibulFooldCount: 0,
    ngibulTruthFoundCount: 0,
    ngakakReceived: 0,
    linimasaExactYears: 0,
    linimasaTotalYearDiff: 0,
    linimasaYearGuesses: 0,
    coretanVotesReceived: 0,
    coretanSapuBersihCount: 0,
    coretanWorksCreated: 0,
    fastestSubmitCount: 0,
  };
}

export function toPublicParticipant(p: InternalParticipant): ParticipantPublic {
  return {
    id: p.id,
    name: p.name,
    role: p.role,
    isHost: p.isHost,
    isVip: p.isVip,
    isBot: p.isBot,
    botPersona: p.botPersonaId,
    avatar: p.avatar,
    connected: p.connected,
    score: p.score,
    marathonScore: p.marathonScore,
    seatNumber: p.seatNumber,
  };
}

export interface InternalRoom {
  roomCode: string;
  phase: RoomPhase;
  settings: RoomSettings;
  participants: Map<string, InternalParticipant>;
  customPrompts: CustomPrompt[];
  createdAt: number;
  lastActivityAt: number;
  phaseEndsAt: number | null;
  activeTimer: ReturnType<typeof setTimeout> | null;
  botTimers: Array<ReturnType<typeof setTimeout>>;
  marathonQueue: GameId[];
  marathonIndex: number;
  usedPromptIds: Set<string>;
  // Game-specific internal states (attached dynamically by GameController)
  bacotanState: unknown | null;
  ngibulState: unknown | null;
  linimasaState: unknown | null;
  coretanState: unknown | null;
  podium: PodiumView | null;
}

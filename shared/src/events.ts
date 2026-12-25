import type {
  ContentRating,
  CustomPrompt,
  DisplayMode,
  EraTag,
  PlayerAvatar,
  ReactionBurst,
  RoomSettings,
  RoomStateView,
} from './types.js';

export interface AckSuccess<T = Record<string, never>> {
  ok: true;
  data: T;
}

export interface AckError {
  ok: false;
  error: string;
}

export type AckResponse<T = Record<string, never>> = AckSuccess<T> | AckError;

export interface SessionJoinResult {
  roomCode: string;
  participantId: string;
  sessionToken: string;
  role: 'host_tv' | 'player' | 'audience';
}

export interface ClientToServerEvents {
  'room:create': (
    payload: {
      displayMode: DisplayMode;
      hostName?: string;
      avatar?: PlayerAvatar;
    },
    ack: (res: AckResponse<SessionJoinResult>) => void
  ) => void;

  'room:join': (
    payload: {
      roomCode: string;
      name: string;
      avatar: PlayerAvatar;
      asAudience?: boolean;
    },
    ack: (res: AckResponse<SessionJoinResult>) => void
  ) => void;

  'room:reconnect': (
    payload: {
      roomCode: string;
      sessionToken: string;
    },
    ack: (res: AckResponse<SessionJoinResult>) => void
  ) => void;

  'room:leave': (ack?: (res: AckResponse) => void) => void;

  'room:updateSettings': (
    patch: Partial<RoomSettings>,
    ack?: (res: AckResponse) => void
  ) => void;

  'room:addBot': (ack?: (res: AckResponse) => void) => void;

  'room:removeBot': (
    payload: { botId?: string },
    ack?: (res: AckResponse) => void
  ) => void;

  'room:kickPlayer': (
    payload: { participantId: string },
    ack?: (res: AckResponse) => void
  ) => void;

  'room:addCustomPrompt': (
    payload: {
      gameId: 'bacotan' | 'ngibul' | 'coretan';
      era: EraTag;
      rating: ContentRating;
      prompt: string;
      truth?: string;
      contextNote?: string;
    },
    ack?: (res: AckResponse<{ prompt: CustomPrompt }>) => void
  ) => void;

  'room:removeCustomPrompt': (
    payload: { promptId: string },
    ack?: (res: AckResponse) => void
  ) => void;

  'room:importPrompts': (
    payload: { prompts: Array<Omit<CustomPrompt, 'id'>> },
    ack?: (res: AckResponse<{ importedCount: number }>) => void
  ) => void;

  'room:sendReaction': (payload: { stickerId: string }) => void;

  'room:playSound': (payload: { soundId: string }) => void;

  'game:start': (ack?: (res: AckResponse) => void) => void;
  'game:hostNext': (ack?: (res: AckResponse) => void) => void;
  'game:returnToLobby': (ack?: (res: AckResponse) => void) => void;

  // BACOTAN actions
  'bacotan:submitAnswer': (
    payload: { promptId: string; answer: string },
    ack?: (res: AckResponse) => void
  ) => void;
  'bacotan:vote': (
    payload: { optionId: string },
    ack?: (res: AckResponse) => void
  ) => void;
  'bacotan:voteFinal': (
    payload: { gold?: string; silver?: string; bronze?: string },
    ack?: (res: AckResponse) => void
  ) => void;

  // NGIBUL actions
  'ngibul:submitLie': (
    payload: { lie: string },
    ack?: (res: AckResponse) => void
  ) => void;
  'ngibul:voteOption': (
    payload: { optionId: string },
    ack?: (res: AckResponse) => void
  ) => void;
  'ngibul:likeLie': (
    payload: { optionId: string },
    ack?: (res: AckResponse) => void
  ) => void;

  // LINIMASA actions
  'linimasa:submitYear': (
    payload: { year: number },
    ack?: (res: AckResponse) => void
  ) => void;
  'linimasa:submitOrder': (
    payload: { order: string[] },
    ack?: (res: AckResponse) => void
  ) => void;
  'linimasa:submitWager': (
    payload: { wager: number },
    ack?: (res: AckResponse) => void
  ) => void;
  'linimasa:submitFinalAnswer': (
    payload: { choiceId: string },
    ack?: (res: AckResponse) => void
  ) => void;

  // CORETAN actions
  'coretan:submitDrawing': (
    payload: { promptId: string; title: string; imageDataUrl: string },
    ack?: (res: AckResponse) => void
  ) => void;
  'coretan:vote': (
    payload: { optionId: string },
    ack?: (res: AckResponse) => void
  ) => void;
  'coretan:voteFinal': (
    payload: { gold?: string; silver?: string; bronze?: string },
    ack?: (res: AckResponse) => void
  ) => void;
}

export interface ServerToClientEvents {
  'room:state': (state: RoomStateView) => void;
  'room:reaction': (burst: ReactionBurst) => void;
  'room:sound': (payload: { soundId: string; label: string; senderName: string }) => void;
  'room:kicked': (payload: { reason: string }) => void;
  'room:toast': (payload: { message: string; tone?: 'info' | 'warn' | 'good' }) => void;
}

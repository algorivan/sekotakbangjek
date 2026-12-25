export type GameId = 'bacotan' | 'ngibul' | 'linimasa' | 'coretan';
export type PlayFormat = 'single' | 'marathon';
export type DisplayMode = 'tv_host' | 'all_in_one';
export type EraTag = '2000s' | '2010s' | '2020s';
export type EraFilter = 'all' | EraTag;
export type ContentRating = 'pedas' | 'aman';
export type TimerSpeed = 'santai' | 'normal' | 'ngebut';
export type ParticipantRole = 'host_tv' | 'player' | 'audience';

export type RoomPhase = 'lobby' | 'playing' | 'podium';

export type PlayerAvatar =
  | { type: 'preset'; presetId: string }
  | { type: 'drawing'; dataUrl: string };

export interface RoomSettings {
  gameId: GameId;
  playFormat: PlayFormat;
  displayMode: DisplayMode;
  eraFilter: EraFilter;
  contentRating: ContentRating;
  timerSpeed: TimerSpeed;
}

export interface ParticipantPublic {
  id: string;
  name: string;
  role: ParticipantRole;
  isHost: boolean;
  isVip: boolean;
  isBot: boolean;
  botPersona?: string;
  avatar: PlayerAvatar;
  connected: boolean;
  score: number;
  marathonScore: number;
  seatNumber?: number;
}

export interface CustomPrompt {
  id: string;
  gameId: 'bacotan' | 'ngibul' | 'coretan';
  era: EraTag;
  rating: ContentRating;
  prompt: string;
  truth?: string;
  contextNote?: string;
}

export interface ReactionBurst {
  id: string;
  stickerId: string;
  label: string;
  senderName: string;
  senderRole: ParticipantRole;
  createdAt: number;
}

export interface AwardCard {
  id: string;
  title: string;
  subtitle: string;
  winnerId: string;
  winnerName: string;
  winnerAvatar: PlayerAvatar;
  statText: string;
}

export interface ScoreboardEntry {
  playerId: string;
  name: string;
  avatar: PlayerAvatar;
  score: number;
  delta: number;
  marathonScore: number;
  isBot: boolean;
}

/* ======================== BACOTAN VIEW ======================== */

export interface BacotanPromptAssignment {
  promptId: string;
  text: string;
  era: EraTag;
  category: string;
  submitted: boolean;
  myAnswer?: string;
}

export interface BacotanMatchupOptionView {
  optionId: string;
  text: string;
  authorId?: string;
  authorName?: string;
  authorAvatar?: PlayerAvatar;
  votes?: number;
  audienceVotes?: number;
  voterNames?: string[];
  pointsEarned?: number;
  isSapuBersih?: boolean;
}

export interface BacotanFinalEntryView {
  entryId: string;
  text: string;
  authorId?: string;
  authorName?: string;
  authorAvatar?: PlayerAvatar;
  isMine?: boolean;
  goldCount?: number;
  silverCount?: number;
  bronzeCount?: number;
  totalPoints?: number;
}

export interface BacotanView {
  gameId: 'bacotan';
  subPhase:
    | 'intro'
    | 'write'
    | 'vote'
    | 'reveal'
    | 'final_write'
    | 'final_vote'
    | 'final_reveal'
    | 'scoreboard';
  round: 1 | 2 | 3;
  mcComment: string;
  submittedPlayerIds: string[];
  myPrompts: BacotanPromptAssignment[];
  matchupIndex: number;
  totalMatchups: number;
  currentMatchup?: {
    promptId: string;
    promptText: string;
    era: EraTag;
    category: string;
    options: BacotanMatchupOptionView[];
    canVote: boolean;
    myVoteOptionId?: string;
    votedPlayerIds: string[];
    audienceVoteCount: number;
  };
  finalStage?: {
    promptId: string;
    promptText: string;
    era: EraTag;
    hint: string;
    entries: BacotanFinalEntryView[];
    myMedals?: { gold?: string; silver?: string; bronze?: string };
    votedPlayerIds: string[];
  };
  scoreboard?: ScoreboardEntry[];
}

/* ======================== NGIBUL VIEW ======================== */

export interface NgibulOptionView {
  optionId: string;
  text: string;
  isMine?: boolean;
  isTruth?: boolean;
  authorIds?: string[];
  authorNames?: string[];
  fooledPlayerIds?: string[];
  fooledNames?: string[];
  ngakakCount?: number;
  pointsForAuthor?: number;
}

export interface NgibulView {
  gameId: 'ngibul';
  subPhase: 'intro' | 'lie' | 'vote' | 'reveal' | 'scoreboard';
  round: 1 | 2 | 3;
  questionIndex: number;
  totalQuestions: number;
  isDoublePoints: boolean;
  category: string;
  era: EraTag;
  blankedPrompt: string;
  mcComment: string;
  submittedPlayerIds: string[];
  myLieSubmitted: boolean;
  myLieText?: string;
  options: NgibulOptionView[];
  myVoteOptionId?: string;
  myNgakakOptionId?: string;
  votedPlayerIds: string[];
  audienceTruthVotes?: number;
  truthText?: string;
  year?: number;
  contextNote?: string;
  scoreboard?: ScoreboardEntry[];
}

/* ======================== LINIMASA VIEW ======================== */

export interface LinimasaYearResult {
  playerId: string;
  playerName: string;
  avatar: PlayerAvatar;
  guess: number;
  diff: number;
  pointsEarned: number;
  speedBonus: number;
  isExact: boolean;
}

export interface LinimasaOrderResult {
  playerId: string;
  playerName: string;
  avatar: PlayerAvatar;
  exactCount: number;
  isPerfect: boolean;
  pointsEarned: number;
}

export interface LinimasaFinalResult {
  playerId: string;
  playerName: string;
  avatar: PlayerAvatar;
  wager: number;
  choiceId?: string;
  isCorrect: boolean;
  delta: number;
}

export interface LinimasaView {
  gameId: 'linimasa';
  subPhase:
    | 'intro'
    | 'year_guess'
    | 'year_reveal'
    | 'order_guess'
    | 'order_reveal'
    | 'wager'
    | 'final_question'
    | 'final_reveal'
    | 'scoreboard';
  round: 1 | 2 | 3;
  questionIndex: number;
  totalQuestions: number;
  mcComment: string;
  submittedPlayerIds: string[];
  yearQuestion?: {
    id: string;
    title: string;
    clue: string;
    category: string;
    era: EraTag;
    myGuess?: number;
    actualYear?: number;
    contextNote?: string;
    results?: LinimasaYearResult[];
  };
  orderQuestion?: {
    id: string;
    prompt: string;
    items: Array<{ itemId: string; title: string; clue: string; year?: number }>;
    myOrder?: string[];
    correctOrder?: string[];
    results?: LinimasaOrderResult[];
  };
  finalWager?: {
    category: string;
    hint: string;
    myWager?: number;
    minWager: number;
    maxWager: number;
  };
  finalQuestion?: {
    id: string;
    prompt: string;
    category: string;
    choices: Array<{ choiceId: string; label: string }>;
    myChoiceId?: string;
    myWager?: number;
    correctChoiceId?: string;
    contextNote?: string;
    results?: LinimasaFinalResult[];
  };
  scoreboard?: ScoreboardEntry[];
}

/* ======================== CORETAN VIEW ======================== */

export interface CoretanPromptAssignment {
  promptId: string;
  text: string;
  era: EraTag;
  category: string;
  titlePlaceholder: string;
  submitted: boolean;
  myTitle?: string;
  myImageDataUrl?: string;
}

export interface CoretanMatchupOptionView {
  optionId: string;
  title: string;
  imageDataUrl: string;
  authorId?: string;
  authorName?: string;
  authorAvatar?: PlayerAvatar;
  votes?: number;
  audienceVotes?: number;
  voterNames?: string[];
  pointsEarned?: number;
  isSapuBersih?: boolean;
}

export interface CoretanFinalEntryView {
  entryId: string;
  title: string;
  imageDataUrl: string;
  authorId?: string;
  authorName?: string;
  authorAvatar?: PlayerAvatar;
  isMine?: boolean;
  goldCount?: number;
  silverCount?: number;
  bronzeCount?: number;
  totalPoints?: number;
}

export interface CoretanView {
  gameId: 'coretan';
  subPhase:
    | 'intro'
    | 'draw'
    | 'vote'
    | 'reveal'
    | 'final_draw'
    | 'final_vote'
    | 'final_reveal'
    | 'scoreboard';
  round: 1 | 2 | 3;
  mcComment: string;
  submittedPlayerIds: string[];
  myPrompt?: CoretanPromptAssignment;
  matchupIndex: number;
  totalMatchups: number;
  currentMatchup?: {
    promptId: string;
    promptText: string;
    era: EraTag;
    category: string;
    options: CoretanMatchupOptionView[];
    canVote: boolean;
    myVoteOptionId?: string;
    votedPlayerIds: string[];
    audienceVoteCount: number;
  };
  finalStage?: {
    promptId: string;
    promptText: string;
    era: EraTag;
    hint: string;
    titlePlaceholder: string;
    entries: CoretanFinalEntryView[];
    myMedals?: { gold?: string; silver?: string; bronze?: string };
    votedPlayerIds: string[];
  };
  scoreboard?: ScoreboardEntry[];
}

export type ActiveGameView = BacotanView | NgibulView | LinimasaView | CoretanView;

/* ======================== PODIUM & ROOM SNAPSHOT ======================== */

export interface PodiumArtworkItem {
  id: string;
  round: 1 | 2 | 3;
  promptText: string;
  category: string;
  title: string;
  imageDataUrl: string;
  authorId: string;
  authorName: string;
  authorAvatar: PlayerAvatar;
  votes: number;
  pointsEarned: number;
  isWinner: boolean;
  isSapuBersih: boolean;
}

export interface PodiumView {
  completedGameId: GameId;
  isMarathon: boolean;
  isMarathonFinal: boolean;
  marathonStep: number;
  marathonTotal: number;
  nextMarathonGame?: GameId;
  rankings: Array<{
    playerId: string;
    name: string;
    avatar: PlayerAvatar;
    score: number;
    marathonScore: number;
    rank: number;
    isBot: boolean;
  }>;
  awards: AwardCard[];
  mcClosing: string;
  gallery?: PodiumArtworkItem[];
}

export interface RoomStateView {
  roomCode: string;
  phase: RoomPhase;
  settings: RoomSettings;
  me: {
    id: string;
    name: string;
    role: ParticipantRole;
    isHost: boolean;
    isVip: boolean;
    canControlRoom: boolean;
    avatar: PlayerAvatar;
  };
  participants: ParticipantPublic[];
  activePlayerCount: number;
  audienceCount: number;
  customPrompts: CustomPrompt[];
  phaseEndsAt: number | null;
  serverNow: number;
  marathonQueue: GameId[];
  marathonIndex: number;
  game: ActiveGameView | null;
  podium: PodiumView | null;
}

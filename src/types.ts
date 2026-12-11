export type BubbleCategory = 'newyear' | 'wish';

export type BubbleStatus = 'floating' | 'shielded' | 'saved' | 'popped';

export type AppTab = 'home' | 'status' | 'countdown' | 'about';

export interface BubbleItem {
  id: string;
  ownerId: string;
  senderName: string;
  message: string;
  category: BubbleCategory;
  status: BubbleStatus;
  /** True once an unpopped bubble cleanly crosses the top edge of the screen */
  saved?: boolean;
  /** False once popped or saved so it never reappears on the canvas */
  active?: boolean;
  savedAt?: number;
  /** Number of taps taken by other players on a Golden Shielded bubble (0..4) */
  shieldHits?: number;
  createdAt: number;
  poppedBy?: string;
  poppedAt?: number;
  slotIndex?: number; // 1..4 for user's own challenge bubbles
  /** Normalized horizontal starting position [0.12..0.88] */
  xRatio: number;
  /** Compact diameter in CSS px: strictly 68px to 92px */
  diameter: number;
  /** Upward drift speed in px/sec */
  speed: number;
  /** Phase offset for organic horizontal sway */
  swayPhase: number;
}

export interface PopEvent {
  id: string;
  bubbleId: string;
  actorName: string;
  targetOwnerName: string;
  category: BubbleCategory;
  message: string;
  timestamp: number;
}

export interface ToastNotice {
  id: string;
  message: string;
  tone: 'neutral' | 'gold' | 'warning' | 'emerald';
}

export interface UserSession {
  playerId: string;
  displayName: string;
  challengeCategory: BubbleCategory;
  bubblesPoppedByUser: number;
  shieldUsedInRound: boolean;
  roundId: string;
}

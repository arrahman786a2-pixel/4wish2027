import type { BubbleCategory, BubbleItem, UserSession } from '../types';

const STORAGE_SESSION_KEY = '4wish2027_bh4_session_v1';
const STALE_BUBBLE_KEYS = ['4wish2027_bh4_my_bubbles_v1', 'ny2027_bh4_my_bubbles_v1'];

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/** Clears any stale locally cached test bubbles from earlier sessions */
export function clearStaleLocalBubbles() {
  try {
    for (const key of STALE_BUBBLE_KEYS) {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage access errors
  }
}

export function loadUserSession(): UserSession {
  try {
    const raw = localStorage.getItem(STORAGE_SESSION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UserSession>;
      if (parsed.playerId) {
        return {
          playerId: parsed.playerId,
          displayName: parsed.displayName ?? '',
          challengeCategory: parsed.challengeCategory ?? 'newyear',
          bubblesPoppedByUser: parsed.bubblesPoppedByUser ?? 0,
          shieldUsedInRound: false,
          roundId: parsed.roundId ?? createId('round'),
        };
      }
    }
  } catch {
    // Ignore storage access errors
  }

  return {
    playerId: createId('player'),
    displayName: '',
    challengeCategory: 'newyear',
    bubblesPoppedByUser: 0,
    shieldUsedInRound: false,
    roundId: createId('round'),
  };
}

export function saveUserSession(session: UserSession) {
  try {
    localStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota errors
  }
}

export function createUserBubble(params: {
  ownerId: string;
  senderName: string;
  message: string;
  category: BubbleCategory;
  slotIndex: number;
}): BubbleItem {
  // Spread the 4 staggered bubbles gracefully across the viewport width
  const laneAnchors = [0.24, 0.72, 0.38, 0.62];
  const baseLane = laneAnchors[(params.slotIndex - 1) % laneAnchors.length];
  const xRatio = Math.max(0.16, Math.min(0.84, baseLane + randomBetween(-0.06, 0.06)));

  const now = Date.now();
  return {
    id: createId('my'),
    ownerId: params.ownerId,
    senderName: params.senderName,
    message: params.message.trim().slice(0, 25),
    category: params.category,
    status: 'floating',
    saved: false,
    active: true,
    shieldHits: 0,
    launchedAt: now,
    createdAt: now,
    slotIndex: params.slotIndex,
    xRatio,
    diameter: Math.round(randomBetween(64, 74)),
    speed: randomBetween(26, 32),
    speedVariance: randomBetween(0.92, 1.08),
    swayPhase: randomBetween(0, Math.PI * 2),
  };
}

/**
 * ============================================================================
 * 4wish2027 — PRODUCTION FIREBASE FIRESTORE REAL-TIME SYNC
 * ============================================================================
 *
 * Plug-and-play setup:
 *   Option A: Set VITE_FIREBASE_* environment variables in your host/.env
 *   Option B: Paste your Firebase Web App credentials directly into the
 *             `"PASTE_YOUR_KEY_HERE"` fallbacks in `firebaseConfig` below.
 *
 * Recommended Firestore Security Rules (Firebase Console -> Firestore -> Rules):
 *   rules_version = '2';
 *   service cloud.firestore {
 *     match /databases/{database}/documents {
 *       match /bubbles/{bubbleId} {
 *         allow read, write: if true;
 *       }
 *     }
 *   }
 * ============================================================================
 */

import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import {
  getFirestore,
  collection,
  addDoc,
  getDocs,
  onSnapshot,
  updateDoc,
  deleteDoc,
  doc,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  type Firestore,
  type FirestoreError,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import type { BubbleCategory, BubbleItem } from './types';

export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'PASTE_YOUR_KEY_HERE',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'PASTE_YOUR_KEY_HERE',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'PASTE_YOUR_KEY_HERE',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'PASTE_YOUR_KEY_HERE',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || 'PASTE_YOUR_KEY_HERE',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || 'PASTE_YOUR_KEY_HERE',
};

const BUBBLES_COLLECTION = 'bubbles';

/** Only query bubbles launched within the last 45 seconds so late joiners never download old docs */
export const ACTIVE_BUBBLE_WINDOW_MS = 45_000;
/** Hard cap on simultaneous active bubbles queried and rendered on screen */
export const MAX_ACTIVE_SKY_BUBBLES = 25;
/** Background auto-clean threshold for a user's own expired bubbles */
export const EXPIRED_CLEANUP_AGE_MS = 2 * 60 * 1000;
/** Short debounce window to collapse rapid multi-taps on a shielded bubble into minimal writes */
const SHIELD_HIT_DEBOUNCE_MS = 220;

export type CloudSyncState = 'local' | 'connected' | 'permission_denied';

function isPlaceholder(value: string | undefined): boolean {
  if (!value) return true;
  const trimmed = value.trim();
  if (!trimmed) return true;
  const upper = trimmed.toUpperCase();
  return (
    upper === 'PASTE_YOUR_KEY_HERE' ||
    upper.startsWith('PASTE_') ||
    upper.startsWith('YOUR_') ||
    upper.includes('PLACEHOLDER')
  );
}

/** True when real Firebase credentials are configured via env vars or firebaseConfig */
export const isFirebaseConfigured: boolean =
  !isPlaceholder(firebaseConfig.apiKey) && !isPlaceholder(firebaseConfig.projectId);

let firebaseApp: FirebaseApp | null = null;
let firestoreDb: Firestore | null = null;

if (isFirebaseConfigured) {
  try {
    firebaseApp = initializeApp(firebaseConfig);
    firestoreDb = getFirestore(firebaseApp);
  } catch (err) {
    console.warn('[4wish2027] Firebase initialization skipped:', err);
  }
}

export const db = firestoreDb;

interface FirestoreBubbleDoc {
  ownerId: string;
  senderName: string;
  type: BubbleCategory;
  message: string;
  shielded: boolean;
  shieldHits: number;
  popped: boolean;
  saved?: boolean;
  active?: boolean;
  poppedBy: string | null;
  launchedAt?: number;
  createdAt?: Timestamp | number | null;
  slotIndex?: number;
  xRatio?: number;
  diameter?: number;
  speed?: number;
  speedVariance?: number;
  swayPhase?: number;
}

/**
 * Per-bubble write guard (`isUpdating` + debounced shield-hit queue + committed state cache)
 * so rapid multi-taps or repeated state triggers never waste Firestore `updateDoc` writes.
 */
interface BubbleWriteState {
  isUpdating: boolean;
  shieldActivated: boolean;
  popCommitted: boolean;
  savedCommitted: boolean;
  committedShieldHits: number;
  pendingShieldHits: number | null;
  pendingPop: { poppedBy: string; brokeShield: boolean } | null;
  debounceTimer: number | null;
}

const bubbleWriteStates = new Map<string, BubbleWriteState>();

function getOrCreateWriteState(bubbleId: string): BubbleWriteState {
  let state = bubbleWriteStates.get(bubbleId);
  if (!state) {
    // Keep cache bounded during long high-traffic midnight sessions
    if (bubbleWriteStates.size > 240) {
      const oldestKey = bubbleWriteStates.keys().next().value;
      if (oldestKey) {
        const oldState = bubbleWriteStates.get(oldestKey);
        if (oldState?.debounceTimer !== null && oldState?.debounceTimer !== undefined) {
          window.clearTimeout(oldState.debounceTimer);
        }
        bubbleWriteStates.delete(oldestKey);
      }
    }
    state = {
      isUpdating: false,
      shieldActivated: false,
      popCommitted: false,
      savedCommitted: false,
      committedShieldHits: 0,
      pendingShieldHits: null,
      pendingPop: null,
      debounceTimer: null,
    };
    bubbleWriteStates.set(bubbleId, state);
  }
  return state;
}

function clearShieldHitTimer(state: BubbleWriteState) {
  if (state.debounceTimer !== null) {
    window.clearTimeout(state.debounceTimer);
    state.debounceTimer = null;
  }
}

async function flushBubbleWriteState(bubbleId: string): Promise<void> {
  if (!isFirebaseConfigured || !firestoreDb) return;
  const state = bubbleWriteStates.get(bubbleId);
  if (!state || state.isUpdating) return;

  // Priority 1: Terminal pop write supersedes any queued intermediate shield hits
  if (state.pendingPop && !state.popCommitted) {
    const { poppedBy, brokeShield } = state.pendingPop;
    state.pendingPop = null;
    state.pendingShieldHits = null;
    clearShieldHitTimer(state);
    state.isUpdating = true;
    state.popCommitted = true;

    try {
      const patch: Record<string, unknown> = {
        popped: true,
        active: false,
        poppedBy,
      };
      if (brokeShield) {
        patch.shieldHits = 4;
      }
      await updateDoc(doc(firestoreDb, BUBBLES_COLLECTION, bubbleId), patch);
    } catch {
      // Handled gracefully in local mode
    } finally {
      state.isUpdating = false;
    }
    return;
  }

  // Priority 2: Highest pending shield-hit count (only if strictly greater than last written)
  if (
    state.pendingShieldHits !== null &&
    !state.popCommitted &&
    !state.savedCommitted &&
    state.pendingShieldHits > state.committedShieldHits
  ) {
    const targetHits = state.pendingShieldHits;
    state.pendingShieldHits = null;
    state.isUpdating = true;

    try {
      await updateDoc(doc(firestoreDb, BUBBLES_COLLECTION, bubbleId), {
        shieldHits: targetHits,
      });
      state.committedShieldHits = Math.max(state.committedShieldHits, targetHits);
    } catch {
      // Handled gracefully in local mode
    } finally {
      state.isUpdating = false;
    }

    // If another tap or pop arrived while the write was in flight, flush the latest state once
    if (
      state.pendingPop ||
      (state.pendingShieldHits !== null && state.pendingShieldHits > state.committedShieldHits)
    ) {
      void flushBubbleWriteState(bubbleId);
    }
  }
}

/** Deterministic pseudo-random fallback from a Firestore doc ID so all clients place a bubble consistently */
function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function mapDocToBubbleItem(docId: string, data: Partial<FirestoreBubbleDoc>): BubbleItem | null {
  if (!data.ownerId || !data.message) return null;

  const seed = hashString(docId);
  const createdAtMs =
    typeof data.createdAt === 'number'
      ? data.createdAt
      : data.createdAt && typeof (data.createdAt as Timestamp).toMillis === 'function'
        ? (data.createdAt as Timestamp).toMillis()
        : Date.now();
  const launchedAtMs =
    typeof data.launchedAt === 'number' && Number.isFinite(data.launchedAt)
      ? data.launchedAt
      : createdAtMs;

  const isSaved = Boolean(data.saved) && !data.popped;
  const status: BubbleItem['status'] = data.popped
    ? 'popped'
    : isSaved
      ? 'saved'
      : data.shielded
        ? 'shielded'
        : 'floating';

  return {
    id: docId,
    ownerId: data.ownerId,
    senderName: data.senderName || 'Player',
    message: data.message,
    category: data.type === 'wish' ? 'wish' : 'newyear',
    status,
    saved: isSaved,
    active: data.active ?? (!data.popped && !isSaved),
    shieldHits: typeof data.shieldHits === 'number' ? data.shieldHits : 0,
    launchedAt: launchedAtMs,
    createdAt: createdAtMs,
    poppedBy: data.poppedBy ?? undefined,
    slotIndex: typeof data.slotIndex === 'number' ? data.slotIndex : undefined,
    xRatio: typeof data.xRatio === 'number' ? data.xRatio : 0.16 + seed * 0.68,
    diameter:
      typeof data.diameter === 'number'
        ? Math.max(56, Math.min(74, data.diameter))
        : Math.round(60 + seed * 14),
    speed: typeof data.speed === 'number' ? data.speed : 26 + seed * 6,
    speedVariance:
      typeof data.speedVariance === 'number'
        ? Math.max(0.92, Math.min(1.08, data.speedVariance))
        : 0.92 + seed * 0.16,
    swayPhase: typeof data.swayPhase === 'number' ? data.swayPhase : seed * Math.PI * 2,
  };
}

/**
 * Attempts silent Firebase Anonymous Auth if enabled in the user's project
 * (so rules requiring `request.auth != null` pass automatically).
 */
async function tryAnonymousSignIn(): Promise<void> {
  if (!firebaseApp) return;
  try {
    const auth = getAuth(firebaseApp);
    if (!auth.currentUser) {
      await signInAnonymously(auth);
    }
  } catch {
    // Anonymous Auth not enabled on this project — continue gracefully without auth
  }
}

/**
 * Subscribes ONLY to bubbles launched within the last 45 seconds
 * (`where('launchedAt', '>=', Date.now() - 45000)`, `orderBy('launchedAt', 'desc')`, `limit(25)`)
 * so new users joining during heavy midnight traffic never download old/expired bubbles
 * and mobile devices stay capped at 25 simultaneous active bubbles.
 */
export function subscribeToLiveBubbles(
  onUpdate: (bubbles: BubbleItem[]) => void,
  onPermissionError?: (code: string) => void
): Unsubscribe {
  if (!isFirebaseConfigured || !firestoreDb) {
    return () => {};
  }

  let unsubSnapshot: Unsubscribe | null = null;
  let cancelled = false;

  const startSubscription = async () => {
    await tryAnonymousSignIn();
    if (cancelled || !firestoreDb) return;

    const activeWindowCutoff = Date.now() - ACTIVE_BUBBLE_WINDOW_MS;
    const activeBubblesQuery = query(
      collection(firestoreDb, BUBBLES_COLLECTION),
      where('launchedAt', '>=', activeWindowCutoff),
      orderBy('launchedAt', 'desc'),
      limit(MAX_ACTIVE_SKY_BUBBLES)
    );

    unsubSnapshot = onSnapshot(
      activeBubblesQuery,
      (snapshot) => {
        const items: BubbleItem[] = [];
        snapshot.forEach((docSnap) => {
          const mapped = mapDocToBubbleItem(
            docSnap.id,
            docSnap.data() as Partial<FirestoreBubbleDoc>
          );
          if (
            mapped &&
            mapped.status !== 'popped' &&
            mapped.status !== 'saved' &&
            mapped.active !== false
          ) {
            items.push(mapped);
          }
        });
        onUpdate(items.slice(0, MAX_ACTIVE_SKY_BUBBLES));
      },
      (error: FirestoreError) => {
        console.warn(
          `[4wish2027] Firestore sync paused (${error.code}): falling back to Local Test Mode. Update Firestore security rules for the "bubbles" collection to enable live multi-user sync.`
        );
        onPermissionError?.(error.code);
      }
    );
  };

  void startSubscription();

  return () => {
    cancelled = true;
    unsubSnapshot?.();
  };
}

/**
 * Subscribes to the current player's own bubble documents (`where('ownerId', '==', ownerId)`, bounded by `limit(12)`)
 * so saved and popped statuses remain synced in real time on the Status tab and Story Card
 * even after bubbles exit the active 45-second sky window.
 */
export function subscribeToMyRoundBubbles(
  ownerId: string,
  onUpdate: (bubbles: BubbleItem[]) => void,
  onPermissionError?: (code: string) => void
): Unsubscribe {
  if (!isFirebaseConfigured || !firestoreDb || !ownerId) {
    return () => {};
  }

  let unsubSnapshot: Unsubscribe | null = null;
  let cancelled = false;

  const startSubscription = async () => {
    await tryAnonymousSignIn();
    if (cancelled || !firestoreDb) return;

    const myBubblesQuery = query(
      collection(firestoreDb, BUBBLES_COLLECTION),
      where('ownerId', '==', ownerId),
      limit(12)
    );

    unsubSnapshot = onSnapshot(
      myBubblesQuery,
      (snapshot) => {
        const items: BubbleItem[] = [];
        snapshot.forEach((docSnap) => {
          const mapped = mapDocToBubbleItem(
            docSnap.id,
            docSnap.data() as Partial<FirestoreBubbleDoc>
          );
          if (mapped) items.push(mapped);
        });
        items.sort((a, b) => b.launchedAt - a.launchedAt);
        onUpdate(items);
      },
      (error: FirestoreError) => {
        if (error.code !== 'failed-precondition') {
          onPermissionError?.(error.code);
        }
      }
    );
  };

  void startSubscription();

  return () => {
    cancelled = true;
    unsubSnapshot?.();
  };
}

/**
 * Writes a newly launched bubble to Firestore with `launchedAt: Date.now()` alongside `serverTimestamp()`.
 */
export async function launchBubbleToFirestore(bubble: BubbleItem): Promise<string | null> {
  if (!isFirebaseConfigured || !firestoreDb) return null;

  try {
    const payload: Record<string, unknown> = {
      ownerId: bubble.ownerId,
      senderName: bubble.senderName,
      type: bubble.category,
      message: bubble.message,
      shielded: false,
      shieldHits: 0,
      popped: false,
      saved: false,
      active: true,
      poppedBy: null,
      launchedAt: bubble.launchedAt || Date.now(),
      createdAt: serverTimestamp(),
      xRatio: bubble.xRatio,
      diameter: bubble.diameter,
      speed: bubble.speed,
      speedVariance: bubble.speedVariance ?? 1,
      swayPhase: bubble.swayPhase,
    };
    if (typeof bubble.slotIndex === 'number') {
      payload.slotIndex = bubble.slotIndex;
    }

    const docRef = await addDoc(collection(firestoreDb, BUBBLES_COLLECTION), payload);
    return docRef.id;
  } catch {
    return null;
  }
}

/**
 * Activates the Golden Shield on a surviving bubble document in Firestore.
 * Guarded by per-bubble `isUpdating` and `shieldActivated` flags so `updateDoc` fires at most once.
 */
export async function activateShieldInFirestore(bubbleId: string): Promise<void> {
  if (!isFirebaseConfigured || !firestoreDb) return;
  const state = getOrCreateWriteState(bubbleId);
  if (state.isUpdating || state.shieldActivated || state.popCommitted || state.savedCommitted) {
    return;
  }

  state.isUpdating = true;
  state.shieldActivated = true;
  try {
    await updateDoc(doc(firestoreDb, BUBBLES_COLLECTION, bubbleId), {
      shielded: true,
      shieldHits: 0,
    });
  } catch {
    state.shieldActivated = false;
  } finally {
    state.isUpdating = false;
  }
}

/**
 * Debounced + `isUpdating`-guarded `shieldHits` update (1..3) on another player's shielded bubble.
 * Collapses rapid multi-taps so Firestore writes only once per settled hit state (or skips
 * completely if the 4th pop tap fires within the debounce window).
 */
export function recordShieldHitInFirestore(bubbleId: string, nextHits: number): void {
  if (!isFirebaseConfigured || !firestoreDb) return;
  const clampedHits = Math.max(1, Math.min(3, Math.floor(nextHits)));
  const state = getOrCreateWriteState(bubbleId);

  if (state.popCommitted || state.savedCommitted) return;
  if (clampedHits <= state.committedShieldHits) return;
  if (state.pendingShieldHits !== null && clampedHits <= state.pendingShieldHits) return;

  state.pendingShieldHits = clampedHits;
  clearShieldHitTimer(state);

  state.debounceTimer = window.setTimeout(() => {
    state.debounceTimer = null;
    void flushBubbleWriteState(bubbleId);
  }, SHIELD_HIT_DEBOUNCE_MS);
}

/**
 * Marks a bubble as popped in Firestore (either unshielded 1-tap or 4th shield-break tap).
 * Guarded by `isUpdating` + `popCommitted` so rapid double-taps fire `updateDoc` strictly once,
 * and cancels any queued intermediate `shieldHits` write.
 */
export async function popBubbleInFirestore(
  bubbleId: string,
  poppedBy: string,
  brokeShield = false
): Promise<void> {
  if (!isFirebaseConfigured || !firestoreDb) return;
  const state = getOrCreateWriteState(bubbleId);
  if (state.popCommitted || state.pendingPop) return;

  clearShieldHitTimer(state);
  state.pendingShieldHits = null;
  state.pendingPop = { poppedBy, brokeShield };

  if (!state.isUpdating) {
    await flushBubbleWriteState(bubbleId);
  }
}

/**
 * Marks a bubble as saved (`saved: true, active: false`) in Firestore ONLY for the bubble's owner
 * (`ownerId === currentUserId`) and strictly once per bubble (guarded by `isUpdating` + `savedCommitted`).
 */
export async function markBubbleSavedInFirestore(
  bubbleId: string,
  ownerId: string,
  currentUserId: string
): Promise<void> {
  if (!isFirebaseConfigured || !firestoreDb) return;
  // Never trigger duplicate writes from other viewers' screens
  if (!ownerId || !currentUserId || ownerId !== currentUserId) return;

  const state = getOrCreateWriteState(bubbleId);
  if (state.isUpdating || state.savedCommitted || state.popCommitted) return;

  clearShieldHitTimer(state);
  state.isUpdating = true;
  state.savedCommitted = true;

  try {
    await updateDoc(doc(firestoreDb, BUBBLES_COLLECTION, bubbleId), {
      saved: true,
      active: false,
    });
  } catch {
    // Handled gracefully in local mode
  } finally {
    state.isUpdating = false;
  }
}

/**
 * Deletes specific bubble documents from Firestore (e.g. when clearing a previous round).
 */
export async function deleteBubblesFromFirestore(bubbleIds: string[]): Promise<void> {
  if (!isFirebaseConfigured || !firestoreDb || bubbleIds.length === 0) return;
  try {
    await Promise.all(
      bubbleIds.map((id) => deleteDoc(doc(firestoreDb!, BUBBLES_COLLECTION, id)))
    );
  } catch {
    // Handled gracefully in local mode
  }
}

/**
 * Quietly deletes any of the current user's own expired bubbles older than 2 minutes (`deleteDoc`)
 * in the background when launching new bubbles so the Firestore collection stays lightweight and fast.
 */
export async function cleanupExpiredOwnerBubblesInFirestore(
  ownerId: string,
  excludeIds: string[] = [],
  maxAgeMs = EXPIRED_CLEANUP_AGE_MS
): Promise<void> {
  if (!isFirebaseConfigured || !firestoreDb || !ownerId) return;

  try {
    const excluded = new Set(excludeIds);
    const cutoff = Date.now() - maxAgeMs;
    const ownerQuery = query(
      collection(firestoreDb, BUBBLES_COLLECTION),
      where('ownerId', '==', ownerId),
      limit(25)
    );
    const snapshot = await getDocs(ownerQuery);
    const expiredIds: string[] = [];

    snapshot.forEach((docSnap) => {
      if (excluded.has(docSnap.id)) return;
      const data = docSnap.data() as Partial<FirestoreBubbleDoc>;
      const createdAtMs =
        typeof data.createdAt === 'number'
          ? data.createdAt
          : data.createdAt && typeof (data.createdAt as Timestamp).toMillis === 'function'
            ? (data.createdAt as Timestamp).toMillis()
            : 0;
      const launchedAtMs =
        typeof data.launchedAt === 'number' && Number.isFinite(data.launchedAt)
          ? data.launchedAt
          : createdAtMs;

      if (launchedAtMs > 0 && launchedAtMs <= cutoff) {
        expiredIds.push(docSnap.id);
      }
    });

    if (expiredIds.length > 0) {
      await Promise.all(
        expiredIds.map((id) => deleteDoc(doc(firestoreDb!, BUBBLES_COLLECTION, id)))
      );
    }
  } catch {
    // Quiet background cleanup — never interrupt the launch flow
  }
}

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
  onSnapshot,
  updateDoc,
  deleteDoc,
  doc,
  query,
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
  createdAt?: Timestamp | number | null;
  slotIndex?: number;
  xRatio?: number;
  diameter?: number;
  speed?: number;
  swayPhase?: number;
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
    createdAt: createdAtMs,
    poppedBy: data.poppedBy ?? undefined,
    slotIndex: typeof data.slotIndex === 'number' ? data.slotIndex : undefined,
    xRatio: typeof data.xRatio === 'number' ? data.xRatio : 0.16 + seed * 0.68,
    diameter:
      typeof data.diameter === 'number'
        ? Math.max(56, Math.min(74, data.diameter))
        : Math.round(60 + seed * 14),
    speed: typeof data.speed === 'number' ? data.speed : 34 + seed * 10,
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
 * Subscribes to the live `bubbles` Firestore collection (`orderBy('createdAt', 'desc'), limit(50)`).
 * Automatically attempts anonymous sign-in first and falls back cleanly on permission errors.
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

    const bubblesQuery = query(
      collection(firestoreDb, BUBBLES_COLLECTION),
      orderBy('createdAt', 'desc'),
      limit(50)
    );

    unsubSnapshot = onSnapshot(
      bubblesQuery,
      (snapshot) => {
        const items: BubbleItem[] = [];
        snapshot.forEach((docSnap) => {
          const mapped = mapDocToBubbleItem(
            docSnap.id,
            docSnap.data() as Partial<FirestoreBubbleDoc>
          );
          if (mapped) items.push(mapped);
        });
        onUpdate(items);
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
 * Writes a newly launched bubble to Firestore using `addDoc` and `serverTimestamp()`.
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
      createdAt: serverTimestamp(),
      xRatio: bubble.xRatio,
      diameter: bubble.diameter,
      speed: bubble.speed,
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
 */
export async function activateShieldInFirestore(bubbleId: string): Promise<void> {
  if (!isFirebaseConfigured || !firestoreDb) return;
  try {
    await updateDoc(doc(firestoreDb, BUBBLES_COLLECTION, bubbleId), {
      shielded: true,
      shieldHits: 0,
    });
  } catch {
    // Handled gracefully in local mode
  }
}

/**
 * Increments `shieldHits` (1..3) on another player's shielded bubble in Firestore.
 */
export async function recordShieldHitInFirestore(
  bubbleId: string,
  nextHits: number
): Promise<void> {
  if (!isFirebaseConfigured || !firestoreDb) return;
  try {
    await updateDoc(doc(firestoreDb, BUBBLES_COLLECTION, bubbleId), {
      shieldHits: nextHits,
    });
  } catch {
    // Handled gracefully in local mode
  }
}

/**
 * Marks a bubble as popped in Firestore (either unshielded 1-tap or 4th shield-break tap).
 */
export async function popBubbleInFirestore(
  bubbleId: string,
  poppedBy: string,
  brokeShield = false
): Promise<void> {
  if (!isFirebaseConfigured || !firestoreDb) return;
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
  }
}

/**
 * Marks a bubble as saved (`saved: true, active: false`) in Firestore
 * once it passes completely above the top edge of the screen unpopped.
 */
export async function markBubbleSavedInFirestore(bubbleId: string): Promise<void> {
  if (!isFirebaseConfigured || !firestoreDb) return;
  try {
    await updateDoc(doc(firestoreDb, BUBBLES_COLLECTION, bubbleId), {
      saved: true,
      active: false,
    });
  } catch {
    // Handled gracefully in local mode
  }
}

/**
 * Deletes a user's bubble documents from Firestore when resetting a round.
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

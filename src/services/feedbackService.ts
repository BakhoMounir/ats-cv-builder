import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  collection,
  doc,
  getDoc,
  getFirestore,
  increment,
  serverTimestamp,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';

export const FEEDBACK_UNLOCK_KEY = 'ats-cv-builder:feedback-submitted:v1';
export const LOCAL_COUNTER_KEY = 'ats-cv-builder:local-helped-count:v1';
export const MAX_FEEDBACK_COMMENT_LENGTH = 1000;

export interface FeedbackSubmission {
  rating: number;
  helpful: boolean;
  comment: string;
}

export interface FeedbackSubmitResult {
  ok: boolean;
  mode: 'firebase' | 'local';
  message: string;
}

function getFirebaseConfig() {
  if (import.meta.env.MODE === 'test') return null;
  const apiKey = (import.meta.env.VITE_FIREBASE_API_KEY ?? '').trim();
  const authDomain = (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? '').trim();
  const projectId = (import.meta.env.VITE_FIREBASE_PROJECT_ID ?? '').trim();
  const appId = (import.meta.env.VITE_FIREBASE_APP_ID ?? '').trim();

  if (!apiKey || !projectId) return null;
  return {
    apiKey,
    authDomain: authDomain || `${projectId}.firebaseapp.com`,
    projectId,
    appId: appId || undefined,
  };
}

export function isFirebaseConfigured(): boolean {
  return getFirebaseConfig() !== null;
}

let cachedDb: Firestore | null = null;

function getDb(): Firestore | null {
  if (cachedDb) return cachedDb;
  const config = getFirebaseConfig();
  if (!config) return null;
  const app: FirebaseApp = getApps().length > 0 ? getApps()[0] : initializeApp(config);
  cachedDb = getFirestore(app);
  return cachedDb;
}

export function hasSubmittedFeedbackLocally(): boolean {
  try {
    return window.localStorage.getItem(FEEDBACK_UNLOCK_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markFeedbackSubmittedLocally(): void {
  try {
    window.localStorage.setItem(FEEDBACK_UNLOCK_KEY, 'true');
  } catch {
    // ignore unavailable storage
  }
}

function readLocalHelpedCount(): number {
  try {
    const raw = window.localStorage.getItem(LOCAL_COUNTER_KEY);
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function incrementLocalHelpedCount(): number {
  const next = readLocalHelpedCount() + 1;
  try {
    window.localStorage.setItem(LOCAL_COUNTER_KEY, String(next));
  } catch {
    // ignore unavailable storage
  }
  return next;
}

/**
 * Loads the global count of students helped from Firestore (`stats/global`) once per page load
 * (1 read per visit instead of a live listener, keeping Firestore free-tier usage minimal).
 * Falls back gracefully to local browser count when Firebase config is not yet set.
 */
export function subscribeToStudentsHelped(
  onCount: (count: number) => void,
): () => void {
  const db = getDb();
  if (!db) {
    onCount(readLocalHelpedCount());
    return () => {};
  }

  let cancelled = false;
  const statsRef = doc(db, 'stats', 'global');
  getDoc(statsRef)
    .then((snap) => {
      if (cancelled) return;
      if (snap.exists()) {
        const val = snap.data().studentsHelped;
        if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
          onCount(val);
          return;
        }
      }
      onCount(0);
    })
    .catch(() => {
      // Keep UI usable even if Firestore is temporarily unreachable or over quota
      if (!cancelled) {
        onCount(readLocalHelpedCount());
      }
    });

  return () => {
    cancelled = true;
  };
}

/**
 * Submits anonymous feedback (rating, helpfulness, optional comment) and increments
 * the global `stats/global.studentsHelped` counter by 1. Never sends CV data.
 */
export async function submitFeedback(
  input: FeedbackSubmission,
): Promise<FeedbackSubmitResult> {
  const rating = Math.round(input.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return {
      ok: false,
      mode: isFirebaseConfigured() ? 'firebase' : 'local',
      message: 'Please choose a rating between 1 and 5.',
    };
  }

  const comment = input.comment.trim().slice(0, MAX_FEEDBACK_COMMENT_LENGTH);
  const helpful = Boolean(input.helpful);

  const db = getDb();
  if (!db) {
    if (!hasSubmittedFeedbackLocally()) {
      incrementLocalHelpedCount();
    }
    markFeedbackSubmittedLocally();
    return {
      ok: true,
      mode: 'local',
      message:
        'Thank you for your feedback! Your CV preview and exports are now unlocked.',
    };
  }

  try {
    const batch = writeBatch(db);
    const feedbackRef = doc(collection(db, 'feedback'));
    batch.set(feedbackRef, {
      rating,
      helpful,
      comment,
      createdAt: serverTimestamp(),
    });

    const statsRef = doc(db, 'stats', 'global');
    batch.set(
      statsRef,
      {
        studentsHelped: increment(1),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );

    await batch.commit();
    markFeedbackSubmittedLocally();
    return {
      ok: true,
      mode: 'firebase',
      message: 'Thank you for your feedback! Your CV preview and exports are now unlocked.',
    };
  } catch {
    // Fail open so students are never locked out of their CV if Firestore is offline or over quota
    if (!hasSubmittedFeedbackLocally()) {
      incrementLocalHelpedCount();
    }
    markFeedbackSubmittedLocally();
    return {
      ok: true,
      mode: 'local',
      message: 'Thank you for your feedback! Your CV preview and exports are now unlocked.',
    };
  }
}

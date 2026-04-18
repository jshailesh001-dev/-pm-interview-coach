// ============================================
// Firestore Persistence Module
// ============================================

import {
  getFirestore,
  collection,
  addDoc,
  query,
  where,
  orderBy,
  getDocs,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';
import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import firebaseConfig from '../lib/firebase-config.js';

// Reuse the existing Firebase app or initialize
const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
const db = getFirestore(app);

/**
 * Save a completed interview result.
 */
export async function saveInterviewResult({ userId, userEmail, track, categories, scores, durationSeconds }) {
  const docRef = await addDoc(collection(db, 'interviews'), {
    userId,
    userEmail,
    track,
    categories,
    overall: scores.overall,
    label: scores.label,
    dimensions: scores.dimensions,
    strengths: scores.strengths,
    improvements: scores.improvements,
    nextSteps: scores.nextSteps || [],
    overallFeedback: scores.overallFeedback,
    durationSeconds: durationSeconds || 0,
    createdAt: serverTimestamp(),
  });
  return docRef.id;
}

/**
 * Save user feedback for an interview.
 */
export async function saveInterviewFeedback({ userId, interviewId, rating, positive, negative }) {
  const docRef = await addDoc(collection(db, 'feedback'), {
    userId,
    interviewId,
    rating,
    positive: positive || '',
    negative: negative || '',
    createdAt: serverTimestamp(),
  });
  return docRef.id;
}

/**
 * Get interview history for a user, most recent first.
 */
export async function getInterviewHistory(userId, limitCount = 20) {
  const q = query(
    collection(db, 'interviews'),
    where('userId', '==', userId),
    orderBy('createdAt', 'desc'),
  );
  const snapshot = await getDocs(q);
  const results = [];
  snapshot.forEach(doc => {
    results.push({ id: doc.id, ...doc.data() });
  });
  return results.slice(0, limitCount);
}

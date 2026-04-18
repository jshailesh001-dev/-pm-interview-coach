// ============================================
// Firebase Authentication Module
// ============================================

import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  signOut,
  updateProfile
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';

import firebaseConfig from '../lib/firebase-config.js';

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

// Auth state callback
let onAuthChange = null;

// Listen for auth state changes
onAuthStateChanged(auth, (user) => {
  if (onAuthChange) onAuthChange(user);
});

/**
 * Register a callback for auth state changes
 */
export function onAuth(callback) {
  onAuthChange = callback;
  // Fire immediately with current state
  if (auth.currentUser) callback(auth.currentUser);
}

/**
 * Sign in with email and password
 */
export async function loginWithEmail(email, password) {
  const result = await signInWithEmailAndPassword(auth, email, password);
  return result.user;
}

/**
 * Sign up with email, password, and display name
 */
export async function signupWithEmail(name, email, password) {
  const result = await createUserWithEmailAndPassword(auth, email, password);
  await updateProfile(result.user, { displayName: name });
  return result.user;
}

/**
 * Sign in with Google popup
 */
export async function loginWithGoogle() {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

/**
 * Sign out
 */
export async function logout() {
  await signOut(auth);
}

/**
 * Get current user
 */
export function getCurrentUser() {
  return auth.currentUser;
}

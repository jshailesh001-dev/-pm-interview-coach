// ============================================
// Firebase Storage Module (Resume PDFs)
// ============================================

import {
  getStorage,
  ref,
  uploadBytes,
  getDownloadURL,
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-storage.js';
import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import firebaseConfig from '../lib/firebase-config.js';

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
const storage = getStorage(app);

/**
 * Upload a resume PDF to Firebase Storage.
 * @param {string} userId - Firebase Auth UID
 * @param {File} file - The PDF File object
 * @returns {{ url: string, path: string }}
 */
export async function uploadResume(userId, file) {
  const timestamp = Date.now();
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = `resumes/${userId}/${timestamp}_${safeName}`;
  const storageRef = ref(storage, path);

  await uploadBytes(storageRef, file, {
    contentType: 'application/pdf',
  });

  const url = await getDownloadURL(storageRef);
  return { url, path };
}

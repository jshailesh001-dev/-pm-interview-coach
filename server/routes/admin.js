// ============================================
// Admin Dashboard API Routes
// ============================================

import { Router } from 'express';

const router = Router();

// Whitelisted admin emails
const ADMIN_EMAILS = ['jshailesh001@gmail.com'];

/**
 * Simple admin check middleware.
 * Expects x-user-email header from the client (Firebase auth verified client-side).
 * For MVP this is sufficient — production would verify Firebase ID tokens server-side.
 */
function requireAdmin(req, res, next) {
  const email = req.headers['x-user-email'];
  if (!email || !ADMIN_EMAILS.includes(email.toLowerCase())) {
    return res.status(403).json({ error: 'Access denied. Admin only.' });
  }
  next();
}

// In-memory stats (MVP — will be replaced with Firestore)
const stats = {
  totalInterviews: 0,
  completedInterviews: 0,
  avgScore: 0,
  scoreSum: 0,
  trackBreakdown: { 'ai-pm': 0, 'ai-enabled-pm': 0 },
  categoryBreakdown: {},
  recentSessions: [],
};

/**
 * Record a completed interview (called internally after scoring).
 */
export function recordInterviewStats({ track, categories, scores }) {
  stats.totalInterviews++;
  if (scores) {
    stats.completedInterviews++;
    stats.scoreSum += scores.overall;
    stats.avgScore = stats.scoreSum / stats.completedInterviews;
  }
  stats.trackBreakdown[track] = (stats.trackBreakdown[track] || 0) + 1;
  (categories || []).forEach(cat => {
    stats.categoryBreakdown[cat] = (stats.categoryBreakdown[cat] || 0) + 1;
  });
  stats.recentSessions.unshift({
    track,
    categories,
    score: scores?.overall || null,
    label: scores?.label || 'Incomplete',
    timestamp: new Date().toISOString(),
  });
  // Keep only last 50
  if (stats.recentSessions.length > 50) stats.recentSessions.length = 50;
}

/**
 * GET /api/admin/stats
 * Returns dashboard statistics.
 */
router.get('/stats', requireAdmin, (req, res) => {
  res.json(stats);
});

/**
 * GET /api/admin/check
 * Check if current user is an admin.
 */
router.get('/check', (req, res) => {
  const email = req.headers['x-user-email'];
  res.json({ isAdmin: ADMIN_EMAILS.includes((email || '').toLowerCase()) });
});

export default router;

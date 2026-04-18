// ============================================
// Interview API Routes
// ============================================

import { Router } from 'express';
import { chat, generateJSON } from '../middleware/gemini.js';
import { recordInterviewStats } from './admin.js';
import {
  buildInterviewerSystemPrompt,
  buildScoringSystemPrompt,
  formatTranscriptForScoring,
} from '../prompts/interviewer.js';
import {
  getQuestions,
  getTips,
  formatQuestionsForPrompt,
  formatQuestionsForScoring,
  formatTipsForPrompt,
} from '../data/knowledge-base-loader.js';

const router = Router();

// In-memory session store (good enough for single-user MVP)
const sessions = new Map();

/**
 * POST /api/interview/start
 * Body: { track, category, resumeText?, jdText? }
 * Returns: { sessionId, message }
 */
router.post('/start', async (req, res) => {
  try {
    const { track, categories, resumeText, jdText } = req.body;

    if (!track || !categories?.length) {
      return res.status(400).json({ error: 'track and at least one category are required' });
    }

    // Pull curated questions and tips from the knowledge base
    const kbQuestions = getQuestions({ track, categories, limit: 6 });
    const kbTips = getTips({ track, limit: 8 });
    const kbQuestionsBlock = formatQuestionsForPrompt(kbQuestions);
    const kbTipsBlock = formatTipsForPrompt(kbTips);

    const systemPrompt = buildInterviewerSystemPrompt({
      track, categories, resumeText, jdText, kbQuestionsBlock, kbTipsBlock,
    });

    // Get the opening question from Gemini
    const greeting = await chat(systemPrompt, [], 'Begin the interview.');

    const sessionId = crypto.randomUUID();
    sessions.set(sessionId, {
      track,
      categories,
      systemPrompt,
      kbQuestions, // remember which KB questions were used for scoring calibration
      // Gemini chat history format
      history: [
        { role: 'user', parts: [{ text: 'Begin the interview.' }] },
        { role: 'model', parts: [{ text: greeting }] },
      ],
      // Our transcript (for scoring)
      transcript: [
        { role: 'model', text: greeting },
      ],
      questionCount: 1,
      createdAt: Date.now(),
    });

    res.json({ sessionId, message: greeting });
  } catch (err) {
    console.error('Interview start error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/interview/respond
 * Body: { sessionId, message }
 * Returns: { message, isComplete }
 */
router.post('/respond', async (req, res) => {
  try {
    const { sessionId, message } = req.body;

    if (!sessionId || !message) {
      return res.status(400).json({ error: 'sessionId and message are required' });
    }

    const session = sessions.get(sessionId);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    // Add candidate message to transcript
    session.transcript.push({ role: 'user', text: message });

    // Get interviewer response
    const response = await chat(session.systemPrompt, session.history, message);

    // Update history
    session.history.push(
      { role: 'user', parts: [{ text: message }] },
      { role: 'model', parts: [{ text: response }] },
    );

    // Add interviewer response to transcript
    session.transcript.push({ role: 'model', text: response });

    // Check if interview is complete
    const isComplete = response.includes('[INTERVIEW_COMPLETE]');
    const cleanResponse = response.replace('[INTERVIEW_COMPLETE]', '').trim();

    res.json({ message: cleanResponse, isComplete });
  } catch (err) {
    console.error('Interview respond error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/interview/score
 * Body: { sessionId }
 * Returns: { overall, label, dimensions, strengths, improvements, overallFeedback }
 */
router.post('/score', async (req, res) => {
  try {
    const { sessionId } = req.body;

    const session = sessions.get(sessionId);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    // Build scoring prompt with KB calibration data
    const kbScoringBlock = session.kbQuestions?.length
      ? formatQuestionsForScoring(session.kbQuestions)
      : '';

    const scoringPrompt = buildScoringSystemPrompt({
      track: session.track,
      categories: session.categories,
      kbScoringBlock,
    });

    const transcriptText = formatTranscriptForScoring(session.transcript);
    const scores = await generateJSON(scoringPrompt, `Score this interview transcript:\n\n${transcriptText}`);

    // Record stats for admin dashboard
    recordInterviewStats({
      track: session.track,
      categories: session.categories,
      scores,
    });

    // Clean up session after scoring
    sessions.delete(sessionId);

    res.json(scores);
  } catch (err) {
    console.error('Interview score error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

export default router;

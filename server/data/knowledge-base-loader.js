// ============================================
// Knowledge Base Loader & Query Helpers
// ============================================

import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));

let kb = null;

function load() {
  if (!kb) {
    const raw = readFileSync(join(__dirname, 'knowledge-base.json'), 'utf8');
    kb = JSON.parse(raw);
    console.log(`[KB] Loaded ${kb.questions.length} questions, ${kb.tips.length} tips from ${kb.videos.length} videos`);
  }
  return kb;
}

/**
 * Get questions filtered by track and categories.
 * Returns a random subset to keep prompts manageable.
 */
export function getQuestions({ track, categories, limit = 6 }) {
  const { questions } = load();

  // Filter by track and selected categories
  const matching = questions.filter(q =>
    q.track === track && categories.includes(q.type)
  );

  // Shuffle and take a subset — spread across categories
  const byCategory = {};
  for (const q of matching) {
    if (!byCategory[q.type]) byCategory[q.type] = [];
    byCategory[q.type].push(q);
  }

  // Round-robin pick from each category
  const picked = [];
  const catKeys = Object.keys(byCategory);
  let idx = 0;
  while (picked.length < limit && picked.length < matching.length) {
    const cat = catKeys[idx % catKeys.length];
    const pool = byCategory[cat];
    if (pool.length > 0) {
      // Random pick from this category
      const ri = Math.floor(Math.random() * pool.length);
      picked.push(pool.splice(ri, 1)[0]);
    }
    idx++;
  }

  return picked;
}

/**
 * Get tips filtered by track.
 */
export function getTips({ track, limit = 8 }) {
  const { tips } = load();
  const matching = tips.filter(t => t.track === track);

  // Random subset
  const shuffled = [...matching].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, limit);
}

/**
 * Format KB questions into a prompt-friendly block for the interviewer.
 */
export function formatQuestionsForPrompt(questions) {
  if (!questions.length) return '';

  return questions.map((q, i) => {
    let block = `${i + 1}. [${q.difficulty.toUpperCase()}] ${q.question}`;
    if (q.frameworks?.length) {
      block += `\n   Frameworks: ${q.frameworks.join('; ')}`;
    }
    if (q.followUps?.length) {
      block += `\n   Follow-ups: ${q.followUps.slice(0, 2).join(' / ')}`;
    }
    return block;
  }).join('\n\n');
}

/**
 * Format KB questions into a prompt-friendly block for the evaluator/scorer.
 * Includes evaluation criteria and common mistakes.
 */
export function formatQuestionsForScoring(questions) {
  if (!questions.length) return '';

  return questions.map((q, i) => {
    let block = `Q: ${q.question}`;
    if (q.evaluationCriteria) {
      block += `\nWhat good looks like: ${q.evaluationCriteria}`;
    }
    if (q.commonMistakes) {
      block += `\nCommon mistakes: ${q.commonMistakes}`;
    }
    if (q.exampleAnswer) {
      block += `\nStrong answer example (abbreviated): ${q.exampleAnswer.slice(0, 300)}...`;
    }
    return block;
  }).join('\n\n');
}

/**
 * Format tips into a prompt-friendly block.
 */
export function formatTipsForPrompt(tips) {
  if (!tips.length) return '';
  return tips.map(t => `- ${t.text}`).join('\n');
}

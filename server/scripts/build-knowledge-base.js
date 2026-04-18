#!/usr/bin/env node
// ============================================
// YouTube Transcript → Structured Knowledge Base Pipeline
// ============================================
// Fetches YouTube transcripts, sends to Gemini for structured
// Q&A extraction, and saves to server/data/knowledge-base.json
//
// Usage: node server/scripts/build-knowledge-base.js
// Requires: GEMINI_API_KEY in .env

import 'dotenv/config';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { YoutubeTranscript } from 'youtube-transcript/dist/youtube-transcript.esm.js';
import { VIDEO_SOURCES } from './video-sources.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUTPUT_PATH = resolve(__dirname, '../data/knowledge-base.json');
const PROGRESS_PATH = resolve(__dirname, '../data/.pipeline-progress.json');

// Rate limit: Gemini free tier = ~15 RPM. We'll do 1 request every 5s.
const DELAY_MS = 5000;

function getGenAI() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY not set in .env');
  return new GoogleGenerativeAI(apiKey);
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

function extractVideoId(url) {
  const match = url.match(/[?&]v=([^&]+)/);
  return match ? match[1] : null;
}

/**
 * Fetch transcript from YouTube video.
 */
async function fetchTranscript(videoId) {
  try {
    const segments = await YoutubeTranscript.fetchTranscript(videoId);
    // Combine segments into full text
    return segments.map(s => s.text).join(' ');
  } catch (err) {
    console.warn(`  ⚠ Could not fetch transcript for ${videoId}: ${err.message}`);
    return null;
  }
}

/**
 * Send transcript to Gemini to extract structured Q&A pairs.
 */
async function extractQAPairs(genAI, video, transcript) {
  const model = genAI.getGenerativeModel({
    model: 'gemini-2.5-flash',
    systemInstruction: { parts: [{ text: EXTRACTION_PROMPT }] },
    generationConfig: { responseMimeType: 'application/json' },
  });

  const userMsg = `Video: "${video.title}" (${video.channel})
Track: ${video.track}
Categories: ${video.categories.join(', ')}

Transcript:
${transcript.slice(0, 30000)}`;

  const result = await model.generateContent(userMsg);
  const text = result.response.text();
  return JSON.parse(text);
}

const EXTRACTION_PROMPT = `You are an expert at analyzing PM mock interview videos and extracting structured interview knowledge.

Given a YouTube video transcript of a product manager mock interview or interview prep content, extract structured Q&A pairs and interview insights.

For each interview question you identify in the transcript, extract:
1. The question as asked
2. A strong example answer (summarized from the candidate's response)
3. Key frameworks or approaches used
4. Follow-up questions the interviewer asked
5. What made the answer good or bad (interviewer feedback)
6. The difficulty level

Also extract any general interview tips or frameworks discussed.

Respond with ONLY valid JSON in this format:
{
  "questions": [
    {
      "question": "<the interview question>",
      "type": "product-sense" | "execution" | "strategy" | "behavioral" | "ai-ml-technical" | "ai-tools",
      "difficulty": "easy" | "medium" | "hard",
      "exampleAnswer": "<summarized strong answer from the video, 3-5 sentences>",
      "frameworks": ["<framework or approach used>"],
      "followUps": ["<follow-up question 1>", "<follow-up question 2>"],
      "evaluationCriteria": "<what the interviewer said makes a good answer>",
      "commonMistakes": "<pitfalls the video warned about>"
    }
  ],
  "tips": ["<general tip 1>", "<general tip 2>"],
  "keyInsight": "<the single most valuable insight from this video, 1-2 sentences>"
}

Rules:
- Extract 3-8 questions per video depending on content density
- If the video is more educational (not a mock interview), extract the questions it discusses even if no mock answer is given
- Keep example answers concise but substantive — summarize, don't quote verbatim
- For follow-ups, include both what was asked AND plausible follow-ups based on the topic
- Be specific about frameworks (e.g., "CIRCLES method", "North Star metric tree", "RICE prioritization")
- If transcript is unclear or too short, extract what you can and note it in tips`;

/**
 * Load existing progress so we can resume after failures.
 */
function loadProgress() {
  if (existsSync(PROGRESS_PATH)) {
    return JSON.parse(readFileSync(PROGRESS_PATH, 'utf-8'));
  }
  return { completed: [], knowledgeBase: { videos: [], questions: [], tips: [], metadata: {} } };
}

function saveProgress(progress) {
  writeFileSync(PROGRESS_PATH, JSON.stringify(progress, null, 2));
}

// ============================================
// Main Pipeline
// ============================================

async function main() {
  console.log('╔══════════════════════════════════════════════╗');
  console.log('║  YouTube → Knowledge Base Pipeline           ║');
  console.log('║  Processing', VIDEO_SOURCES.length, 'videos                       ║');
  console.log('╚══════════════════════════════════════════════╝\n');

  const genAI = getGenAI();
  const progress = loadProgress();
  const kb = progress.knowledgeBase;

  // Initialize metadata
  kb.metadata = {
    version: '1.0.0',
    buildDate: new Date().toISOString(),
    totalVideos: VIDEO_SOURCES.length,
    tracks: { 'ai-pm': 0, 'ai-enabled-pm': 0 },
    categories: {},
  };

  let successCount = progress.completed.length;
  let failCount = 0;

  for (const video of VIDEO_SOURCES) {
    // Skip already processed
    if (progress.completed.includes(video.id)) {
      console.log(`✓ [${video.id}] Already processed: ${video.title}`);
      continue;
    }

    console.log(`\n▶ [${video.id}] Processing: ${video.title}`);
    console.log(`  Track: ${video.track} | Categories: ${video.categories.join(', ')}`);

    // Step 1: Fetch transcript
    const videoId = extractVideoId(video.url);
    if (!videoId) {
      console.error(`  ✗ Invalid URL: ${video.url}`);
      failCount++;
      continue;
    }

    console.log(`  Fetching transcript for ${videoId}...`);
    const transcript = await fetchTranscript(videoId);

    if (!transcript || transcript.length < 100) {
      console.warn(`  ✗ Transcript too short or unavailable (${transcript?.length || 0} chars)`);
      failCount++;
      continue;
    }

    console.log(`  ✓ Transcript: ${transcript.length} chars`);

    // Step 2: Extract Q&A pairs via Gemini
    console.log(`  Extracting Q&A pairs via Gemini...`);
    try {
      const extracted = await extractQAPairs(genAI, video, transcript);

      // Add source metadata to each question
      const questions = (extracted.questions || []).map((q, i) => ({
        id: `${video.id}_q${i + 1}`,
        sourceVideoId: video.id,
        sourceTitle: video.title,
        sourceChannel: video.channel,
        track: video.track,
        ...q,
      }));

      // Store
      kb.videos.push({
        id: video.id,
        title: video.title,
        url: video.url,
        channel: video.channel,
        track: video.track,
        categories: video.categories,
        questionCount: questions.length,
        keyInsight: extracted.keyInsight || '',
      });

      kb.questions.push(...questions);
      kb.tips.push(...(extracted.tips || []).map(tip => ({
        text: tip,
        sourceVideoId: video.id,
        track: video.track,
      })));

      successCount++;
      progress.completed.push(video.id);
      saveProgress(progress);

      console.log(`  ✓ Extracted ${questions.length} questions, ${(extracted.tips || []).length} tips`);

    } catch (err) {
      console.error(`  ✗ Gemini extraction failed: ${err.message}`);
      failCount++;
    }

    // Rate limit delay
    console.log(`  ⏱ Waiting ${DELAY_MS / 1000}s (rate limit)...`);
    await sleep(DELAY_MS);
  }

  // Compute final metadata
  kb.metadata.totalQuestions = kb.questions.length;
  kb.metadata.totalTips = kb.tips.length;
  kb.metadata.processedVideos = successCount;
  kb.metadata.failedVideos = failCount;

  for (const v of kb.videos) {
    kb.metadata.tracks[v.track] = (kb.metadata.tracks[v.track] || 0) + 1;
    for (const cat of v.categories) {
      kb.metadata.categories[cat] = (kb.metadata.categories[cat] || 0) + 1;
    }
  }

  // Deduplicate tips
  const seenTips = new Set();
  kb.tips = kb.tips.filter(t => {
    const key = t.text.toLowerCase().trim();
    if (seenTips.has(key)) return false;
    seenTips.add(key);
    return true;
  });

  // Write final output
  writeFileSync(OUTPUT_PATH, JSON.stringify(kb, null, 2));

  console.log('\n╔══════════════════════════════════════════════╗');
  console.log('║  Pipeline Complete                            ║');
  console.log('╠══════════════════════════════════════════════╣');
  console.log(`║  Videos processed: ${successCount}/${VIDEO_SOURCES.length}`);
  console.log(`║  Failed: ${failCount}`);
  console.log(`║  Total questions: ${kb.questions.length}`);
  console.log(`║  Total tips: ${kb.tips.length}`);
  console.log(`║  Output: ${OUTPUT_PATH}`);
  console.log('╚══════════════════════════════════════════════╝');

  // Cleanup progress file on full success
  if (failCount === 0) {
    try { const { unlinkSync } = await import('fs'); unlinkSync(PROGRESS_PATH); } catch (e) {}
  }
}

main().catch(err => {
  console.error('Pipeline fatal error:', err);
  process.exit(1);
});

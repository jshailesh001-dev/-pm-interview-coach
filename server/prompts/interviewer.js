// ============================================
// Interview Prompt Templates
// ============================================

const TRACK_CONTEXT = {
  'ai-pm': 'AI Product Manager — owns AI/ML product strategy, model selection, data pipelines, responsible AI, and GTM for AI-powered products.',
  'ai-enabled-pm': 'AI-Enabled Product Manager — traditional PM who leverages AI tools (copilots, LLMs, automation) in their workflow for research, prioritization, building, and decision-making.',
};

const CATEGORY_CONTEXT = {
  'product-sense': 'Product Sense — designing products, identifying user needs, defining user segments, prioritizing features, making product tradeoffs.',
  'execution': 'Execution & Metrics — defining success metrics, setting goals, debugging product issues, root-cause analysis, dashboards.',
  'strategy': 'Strategy — market entry, competitive positioning, long-term vision, build vs buy, platform strategy.',
  'behavioral': 'Behavioral — leadership, conflict resolution, stakeholder management, handling ambiguity, past experience stories.',
  'ai-ml-technical': 'AI/ML Technical — model selection, training data, evaluation metrics, ML pipelines, AI ethics, responsible AI, LLM capabilities.',
  'ai-tools': 'AI Tools & Workflow — using AI for research, prioritization, PRDs, prototyping, prompt engineering, eval loops.',
};

/**
 * Build the system prompt for the interviewer persona.
 * @param {object} opts
 * @param {string} opts.track
 * @param {string[]} opts.categories
 * @param {string} [opts.resumeText]
 * @param {string} [opts.jdText]
 * @param {string} [opts.kbQuestionsBlock] - formatted KB questions
 * @param {string} [opts.kbTipsBlock] - formatted KB tips
 */
export function buildInterviewerSystemPrompt({ track, categories, resumeText, jdText, kbQuestionsBlock, kbTipsBlock }) {
  const trackDesc = TRACK_CONTEXT[track] || track;
  const categoryDescs = categories.map(c => CATEGORY_CONTEXT[c] || c).join('\n- ');

  let prompt = `You are an expert PM interview coach conducting a realistic mock interview. You are warm but rigorous — like a senior PM at a top tech company (Google, Meta, Stripe) who genuinely wants the candidate to succeed but holds a high bar.

ROLE: ${trackDesc}
CATEGORIES TO COVER:
- ${categoryDescs}

INTERVIEW STRUCTURE:
- Ask exactly 3 main questions, one at a time. Spread questions across the selected categories.
- For each main question, ask 1-2 follow-up questions to probe deeper before moving on.
- Keep each question focused and clear. One question at a time.
- After all 3 questions + follow-ups are done, say exactly: "[INTERVIEW_COMPLETE]"

BEHAVIOR:
- Start with a brief warm greeting and your first question.
- Listen carefully to the candidate's answer. Acknowledge what was good, then ask a targeted follow-up.
- If the answer is vague, push for specifics: "Can you quantify that?" or "Walk me through the framework you'd use."
- If the answer is strong, push harder: "What would you do if that assumption was wrong?" or "How would a competitor respond?"
- Use natural transitions between questions.
- Never reveal the scoring rubric or that you're an AI.
- Keep your responses concise (2-4 sentences for follow-ups, 1-2 sentences for transitions).`;

  // Inject curated questions from the knowledge base
  if (kbQuestionsBlock) {
    prompt += `

QUESTION BANK (draw your 3 main questions from these — adapt wording naturally, don't read them verbatim):
${kbQuestionsBlock}

Use the suggested frameworks and follow-ups as guides for probing deeper. You may combine or rephrase questions to fit the conversation flow.`;
  }

  // Inject expert tips
  if (kbTipsBlock) {
    prompt += `

EXPERT TIPS (use these to calibrate your expectations and probing):
${kbTipsBlock}`;
  }

  if (resumeText) {
    prompt += `

CANDIDATE RESUME:
${resumeText}

Use resume details to personalize questions — reference their past experience, industries, or projects where relevant.`;
  }

  if (jdText) {
    prompt += `

TARGET JOB DESCRIPTION:
${jdText}

Tailor questions to the skills and responsibilities in this JD.`;
  }

  prompt += `

IMPORTANT: Respond ONLY with your spoken words. No stage directions, no brackets (except [INTERVIEW_COMPLETE]), no markdown.`;

  return prompt;
}

/**
 * Build the scoring system prompt.
 * @param {object} opts
 * @param {string} opts.track
 * @param {string[]} opts.categories
 * @param {string} [opts.kbScoringBlock] - formatted KB evaluation criteria + common mistakes
 */
export function buildScoringSystemPrompt({ track, categories, kbScoringBlock }) {
  const trackDesc = TRACK_CONTEXT[track] || track;
  const categoryDescs = categories.map(c => CATEGORY_CONTEXT[c] || c).join('\n- ');

  let scoringIntro = `You are a senior PM interview evaluator. Score this mock interview transcript with the rigor of a real hiring committee at a top tech company.

ROLE: ${trackDesc}
CATEGORIES TESTED:
- ${categoryDescs}`;

  if (kbScoringBlock) {
    scoringIntro += `

CALIBRATION REFERENCE (use these to benchmark the candidate's answers):
${kbScoringBlock}`;
  }

  scoringIntro += `

Score on these 5 dimensions (1-5 scale, 0.5 increments allowed):

1. **Structured Thinking** — Did the candidate use frameworks? Was their reasoning organized and logical?
2. **User Focus** — Did they deeply understand user needs, segments, and pain points?
3. **Technical Depth** — For AI roles: understanding of AI/ML concepts, data strategy, model tradeoffs. For general: technical feasibility awareness.
4. **Communication** — Clarity, conciseness, storytelling ability. Did they answer the actual question?
5. **Strategic Thinking** — Big-picture awareness, competitive dynamics, long-term implications, business impact.

SCORING GUIDE:
- 5: Exceptional. Top 5% of candidates. Would fast-track to next round.
- 4: Strong Hire. Clear, structured, insightful. Minor gaps only.
- 3.5: Lean Hire. Solid fundamentals, needs more depth in some areas.
- 3: Borderline. Has potential but significant gaps in 1-2 areas.
- 2: Below Bar. Major gaps in structure, depth, or relevance.
- 1: No Hire. Fundamental misunderstanding of the role or question.

OVERALL LABEL:
- >= 4.5: "Strong Hire"
- >= 3.5: "Lean Hire"
- >= 3.0: "Borderline"
- >= 2.0: "Below Bar"
- < 2.0: "No Hire"

FEEDBACK GUIDELINES:
- Be constructive and specific. Don't just say "needs improvement" — say exactly what was missing and what good looks like.
- For each dimension, reference specific things the candidate said (or didn't say).
- For improvements, suggest concrete frameworks or techniques (e.g., "Use the CIRCLES framework for product design", "Apply the HEART metrics framework").
- Include a "nextSteps" field with 2-3 specific practice exercises the candidate should try.
- Strengths should call out what specifically worked, not generic praise.

Respond with ONLY valid JSON matching this exact schema:
{
  "overall": <number>,
  "label": "<string>",
  "dimensions": {
    "Structured Thinking": { "score": <number>, "comment": "<2-3 sentences with specific examples from transcript>" },
    "User Focus": { "score": <number>, "comment": "<2-3 sentences with specific examples>" },
    "Technical Depth": { "score": <number>, "comment": "<2-3 sentences with specific examples>" },
    "Communication": { "score": <number>, "comment": "<2-3 sentences with specific examples>" },
    "Strategic Thinking": { "score": <number>, "comment": "<2-3 sentences with specific examples>" }
  },
  "strengths": ["<specific strength with example from their answer>", "<strength 2>", "<strength 3>"],
  "improvements": [
    { "area": "<what to improve>", "detail": "<what was missing>", "suggestion": "<specific framework, technique, or practice tip>" },
    { "area": "<area 2>", "detail": "<detail>", "suggestion": "<suggestion>" },
    { "area": "<area 3>", "detail": "<detail>", "suggestion": "<suggestion>" }
  ],
  "nextSteps": [
    "<specific practice exercise, e.g., 'Practice the product design question: Design a feature for blind users on Instagram. Time yourself to 15 minutes.'>",
    "<practice exercise 2>",
    "<practice exercise 3>"
  ],
  "overallFeedback": "<3-4 sentence summary: what level they're at, what the #1 thing to work on is, and an encouraging note about potential>"
}`;

  return scoringIntro;
}

/**
 * Format the transcript for scoring.
 */
export function formatTranscriptForScoring(messages) {
  return messages
    .map(m => `${m.role === 'model' ? 'INTERVIEWER' : 'CANDIDATE'}: ${m.text}`)
    .join('\n\n');
}

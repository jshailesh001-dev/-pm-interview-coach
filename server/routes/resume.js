// ============================================
// Resume Analysis API Routes
// ============================================

import { Router } from 'express';
import { PDFParse } from 'pdf-parse';
import { generateJSON } from '../middleware/gemini.js';

const router = Router();

/**
 * POST /api/resume/analyze
 * Body: { resumeBase64 } (base64-encoded PDF data)
 * Returns: { resumeText, analysis: { suggestedTrack, confidence, reasoning, skills } }
 */
router.post('/analyze', async (req, res) => {
  try {
    const { resumeBase64 } = req.body;

    if (!resumeBase64) {
      return res.status(400).json({ error: 'resumeBase64 is required' });
    }

    // Strip data URL prefix if present
    const base64Data = resumeBase64.replace(/^data:application\/pdf;base64,/, '');
    const pdfBuffer = Buffer.from(base64Data, 'base64');

    // Extract text from PDF — PDFParse constructor takes { data } and loads internally
    const parser = new PDFParse({ data: new Uint8Array(pdfBuffer) });
    const textResult = await parser.getText();
    const resumeText = textResult.text.trim();

    if (!resumeText) {
      return res.status(400).json({ error: 'Could not extract text from PDF. Try a different file.' });
    }

    // Analyze with Gemini
    const analysis = await generateJSON(
      `You are an expert PM career advisor. Analyze this resume and determine whether the candidate is better suited for an AI Product Manager role or an AI-Enabled Product Manager role.

AI Product Manager: Owns AI/ML product strategy, works closely with ML engineers, understands model training, data pipelines, evaluation metrics, responsible AI. Typically has technical background or deep AI/ML domain experience.

AI-Enabled Product Manager: Traditional PM who leverages AI tools in their workflow — uses AI for research, prioritization, prototyping, writing PRDs. Strong product fundamentals, may not have deep ML expertise but understands how to apply AI practically.

Respond with ONLY valid JSON:
{
  "suggestedTrack": "ai-pm" or "ai-enabled-pm",
  "confidence": "high" or "medium" or "low",
  "reasoning": "<2-3 sentences explaining why>",
  "keySkills": ["<skill 1>", "<skill 2>", "<skill 3>", "<skill 4>", "<skill 5>"],
  "experienceLevel": "entry" or "mid" or "senior" or "executive",
  "suggestedCategories": ["<category-id-1>", "<category-id-2>"]
}

Valid category IDs: product-sense, execution, strategy, behavioral, ai-ml-technical, ai-tools`,
      `Analyze this resume:\n\n${resumeText}`
    );

    res.json({ resumeText, analysis });
  } catch (err) {
    console.error('Resume analysis error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

export default router;

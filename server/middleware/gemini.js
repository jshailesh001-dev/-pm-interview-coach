// ============================================
// Gemini API Client
// ============================================

import { GoogleGenerativeAI } from '@google/generative-ai';

let genAI = null;

function getGenAI() {
  if (!genAI) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'your_gemini_api_key_here') {
      throw new Error('GEMINI_API_KEY not configured. Get one at https://aistudio.google.com/apikey');
    }
    genAI = new GoogleGenerativeAI(apiKey);
  }
  return genAI;
}

/**
 * Send a prompt to Gemini and get a text response.
 * Creates a new model instance per call with the given system instruction.
 */
export async function chat(systemPrompt, history, userMessage) {
  const ai = getGenAI();
  const model = ai.getGenerativeModel({
    model: 'gemini-2.5-flash',
    systemInstruction: { parts: [{ text: systemPrompt }] },
  });
  const chatSession = model.startChat({ history });
  const result = await chatSession.sendMessage(userMessage);
  return result.response.text();
}

/**
 * Send a single prompt and get structured JSON back.
 */
export async function generateJSON(systemPrompt, userMessage) {
  const ai = getGenAI();
  const model = ai.getGenerativeModel({
    model: 'gemini-2.5-flash',
    systemInstruction: { parts: [{ text: systemPrompt }] },
    generationConfig: {
      responseMimeType: 'application/json',
    },
  });
  const result = await model.generateContent(userMessage);
  return JSON.parse(result.response.text());
}

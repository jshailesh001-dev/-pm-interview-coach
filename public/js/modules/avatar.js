// ============================================
// 3D Avatar — TalkingHead.js + Browser TTS
// ============================================
// TalkingHead.js renders the 3D avatar and handles lip sync visemes.
// Browser SpeechSynthesis provides the audio voice.
// We generate word timings and feed them to TalkingHead's speakAudio()
// so the avatar's mouth moves in sync with the spoken audio.

import { TalkingHead } from 'talkinghead';

let head = null;
let avatarReady = false;
let speaking = false;

// Professional Avaturn model with proper Mixamo rig + viseme blend shapes
const AVATAR_URL = '/assets/avatar-pro.glb';
const AVATAR_CONFIG = {
  url: '/assets/avatar-pro.glb',
  body: 'F',
  avatarMood: 'happy',
  lipsyncLang: 'en',
  retarget: {
    Hips: { y: 0.03 },
    Spine: { y: 0.02 },
    Spine1: { y: 0.02, z: 0.01 },
    Spine2: { y: 0.02, z: 0.01 },
    Neck: { z: 0.02, y: 0.01 },
    Head: { z: 0.02 },
    LeftShoulder: { rx: -0.5 },
    RightShoulder: { rx: -0.5 },
    scaleToHipsLevel: 1.0,
  },
  baseline: {
    headRotateX: -0.05,
    eyeBlinkLeft: 0.15,
    eyeBlinkRight: 0.15,
  },
};

// Preload browser voices
if (window.speechSynthesis) {
  window.speechSynthesis.getVoices();
  window.speechSynthesis.onvoiceschanged = () => window.speechSynthesis.getVoices();
}

/**
 * Initialize the 3D avatar in the given container element.
 */
export async function init(container) {
  try {
    head = new TalkingHead(container, {
      initialView: 'upper',
      cameraDistance: 0.6,
      cameraX: 0,
      cameraY: 0,
      ambientLightColor: 0xb0b0d0,
      ambientLightIntensity: 2,
      directionalLightColor: 0xffffff,
      directionalLightIntensity: 1.2,
    });

    await head.showAvatar(AVATAR_CONFIG);

    avatarReady = true;
    return true;
  } catch (err) {
    console.error('Avatar init failed:', err);
    avatarReady = false;
    return false;
  }
}

/**
 * Make the avatar speak text with lip sync + audio.
 * Uses browser SpeechSynthesis for voice, generates word timings
 * for TalkingHead's viseme animation.
 */
export async function speak(text, onWord) {
  if (!text) return;
  speaking = true;

  if (avatarReady && head && window.speechSynthesis) {
    try {
      await speakWithLipSync(text, onWord);
      speaking = false;
      return;
    } catch (err) {
      console.warn('Lip sync speech failed, falling back to plain TTS:', err);
    }
  }

  // Fallback: just browser TTS, no lip sync
  await browserSpeak(text);
  speaking = false;
}

/**
 * Speak with synchronized lip animation.
 * Generates estimated word timings from text, starts TalkingHead viseme
 * animation and browser TTS simultaneously so lips move with audio.
 */
function speakWithLipSync(text, onWord) {
  return new Promise((resolve, reject) => {
    // Split text into words and estimate timing
    // Average English speech: ~150 words/min at rate 0.95 ≈ 420ms per word
    const wordList = text.split(/\s+/).filter(w => w.length > 0);
    const msPerWord = 420;
    const words = [];
    const wtimes = [];
    const wdurations = [];

    let currentTime = 200; // Small initial delay
    for (const word of wordList) {
      // Longer words take proportionally longer
      const duration = Math.max(200, msPerWord * (word.length / 5));
      words.push(word);
      wtimes.push(currentTime);
      wdurations.push(duration);
      currentTime += duration;
    }

    // Start lip sync animation on the avatar (visemes only, no audio)
    try {
      head.speakAudio({
        words,
        wtimes,
        wdurations,
      }, { lipsyncLang: 'en' });
    } catch (e) {
      console.warn('speakAudio failed:', e);
    }

    // Start browser TTS audio simultaneously
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = 0.95;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;
    utterance.voice = pickVoice();

    utterance.onend = () => {
      // Stop any remaining lip animation after audio ends
      setTimeout(() => {
        try { head.stopSpeaking(); } catch (e) {}
      }, 400);
      resolve();
    };

    utterance.onerror = (event) => {
      try { head.stopSpeaking(); } catch (e) {}
      if (event.error === 'canceled' || event.error === 'interrupted') {
        resolve();
      } else {
        reject(new Error(event.error));
      }
    };

    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  });
}

/**
 * Fallback: plain browser TTS without lip sync.
 */
function browserSpeak(text) {
  return new Promise((resolve) => {
    if (!window.speechSynthesis) { resolve(); return; }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = 0.95;
    utterance.pitch = 1.0;
    utterance.voice = pickVoice();
    utterance.onend = () => resolve();
    utterance.onerror = () => resolve();
    window.speechSynthesis.speak(utterance);
  });
}

/**
 * Pick the best available English voice.
 */
function pickVoice() {
  const voices = window.speechSynthesis?.getVoices() || [];
  const preferred = [
    'Microsoft Zira',
    'Microsoft Jenny',
    'Google US English',
    'Samantha',
    'Karen',
    'Google UK English Female',
  ];
  for (const name of preferred) {
    const match = voices.find(v => v.name.includes(name));
    if (match) return match;
  }
  return voices.find(v => v.lang.startsWith('en')) || null;
}

/**
 * Stop any ongoing speech and animation.
 */
export function stopSpeaking() {
  window.speechSynthesis?.cancel();
  if (head) {
    try { head.stopSpeaking(); } catch (e) {}
  }
  speaking = false;
}

export function getIsSpeaking() {
  return speaking;
}

export function dispose() {
  stopSpeaking();
  if (head) {
    try { head.dispose(); } catch (e) {}
    head = null;
  }
  avatarReady = false;
}

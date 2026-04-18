// ============================================
// Web Speech API — Browser Speech-to-Text
// ============================================

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

let recognition = null;
let isListening = false;

// Callbacks
let onResult = null;       // (transcript: string) => void — final result
let onInterim = null;      // (transcript: string) => void — partial result while speaking
let onError = null;        // (error: string) => void
let onEnd = null;          // () => void — recognition stopped

/**
 * Check if speech recognition is supported.
 */
export function isSupported() {
  return !!SpeechRecognition;
}

/**
 * Configure callbacks.
 * @param {object} callbacks - { onResult, onInterim, onError, onEnd }
 */
export function configure(callbacks) {
  onResult = callbacks.onResult || null;
  onInterim = callbacks.onInterim || null;
  onError = callbacks.onError || null;
  onEnd = callbacks.onEnd || null;
}

/**
 * Start listening. Returns true if started, false if unsupported or already listening.
 */
export function startListening() {
  if (!SpeechRecognition) {
    if (onError) onError('Speech recognition not supported in this browser. Use Chrome or Edge.');
    return false;
  }

  if (isListening) return true;

  recognition = new SpeechRecognition();
  recognition.lang = 'en-US';
  recognition.continuous = true;         // Keep listening until explicitly stopped
  recognition.interimResults = true;     // Stream partial results for subtitle display
  recognition.maxAlternatives = 1;

  let finalTranscript = '';

  recognition.onresult = (event) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const transcript = event.results[i][0].transcript;
      if (event.results[i].isFinal) {
        finalTranscript += transcript;
      } else {
        interim += transcript;
      }
    }

    if (interim && onInterim) {
      onInterim(finalTranscript + interim);
    }
  };

  recognition.onerror = (event) => {
    // 'no-speech' and 'aborted' are normal when user stops quickly
    if (event.error === 'no-speech' || event.error === 'aborted') return;
    if (onError) onError(`Speech error: ${event.error}`);
  };

  recognition.onend = () => {
    isListening = false;
    // Deliver the final transcript
    if (finalTranscript.trim() && onResult) {
      onResult(finalTranscript.trim());
    }
    if (onEnd) onEnd();
    finalTranscript = '';
  };

  recognition.start();
  isListening = true;
  return true;
}

/**
 * Stop listening. The final transcript will be delivered via onResult callback.
 */
export function stopListening() {
  if (recognition && isListening) {
    recognition.stop();
  }
}

/**
 * Check if currently listening.
 */
export function getIsListening() {
  return isListening;
}

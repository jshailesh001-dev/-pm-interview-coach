// ============================================
// PM Interview Coach — Main App Orchestrator
// ============================================

import { onAuth, loginWithEmail, signupWithEmail, loginWithGoogle, logout as firebaseLogout, getCurrentUser } from './modules/auth.js';
import * as Speech from './modules/speech.js';
import * as Avatar from './modules/avatar.js';
import { saveInterviewResult, saveInterviewFeedback, getInterviewHistory } from './modules/firestore.js';
import { uploadResume } from './modules/storage.js';

// Interview category definitions
const CATEGORIES = {
  'ai-pm': [
    { id: 'product-sense', icon: '\u{1F3AF}', title: 'Product Sense', desc: 'Design AI products, identify user needs, prioritize features' },
    { id: 'execution', icon: '\u{1F4CA}', title: 'Execution & Metrics', desc: 'Define success metrics, set goals, debug product issues' },
    { id: 'strategy', icon: '\u265B', title: 'Strategy', desc: 'Market entry, competitive positioning, long-term vision' },
    { id: 'behavioral', icon: '\u{1F4AC}', title: 'Behavioral', desc: 'Leadership, conflict resolution, stakeholder management' },
    { id: 'ai-ml-technical', icon: '\u{1F9E0}', title: 'AI/ML Technical', desc: 'Model selection, data strategy, ML pipelines, AI ethics' },
  ],
  'ai-enabled-pm': [
    { id: 'product-sense', icon: '\u{1F3AF}', title: 'Product Sense', desc: 'Design products, identify user needs, prioritize features' },
    { id: 'execution', icon: '\u{1F4CA}', title: 'Execution & Metrics', desc: 'Define success metrics, set goals, debug product issues' },
    { id: 'strategy', icon: '\u265B', title: 'Strategy', desc: 'Market entry, competitive positioning, long-term vision' },
    { id: 'behavioral', icon: '\u{1F4AC}', title: 'Behavioral', desc: 'Leadership, conflict resolution, stakeholder management' },
    { id: 'ai-tools', icon: '\u{1F6E0}', title: 'AI Tools & Workflow', desc: 'Using AI for research, prioritization, PRDs, and building' },
  ]
};

// App state
const state = {
  currentScreen: 'auth',
  user: null,
  setupStep: 1,
  resumeFile: null,
  resumeBase64: '',
  resumeText: '',
  resumeAnalysis: null,
  jdText: '',
  selectedTrack: null,
  selectedCategories: [],
  sessionId: null,
  interviewStartTime: null,
  timerInterval: null,
  questionCount: 1,
  isInterviewerSpeaking: false,
  feedbackRating: 0,
  micListenerAttached: false,
  endListenerAttached: false,
  cameraStream: null,
  cameraOn: false,
  cameraNudgeShown: false,
  savedInterviewId: null,
};

// ============================================
// Screen Navigation
// ============================================

function showScreen(screenId) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const screen = document.getElementById(`screen-${screenId}`);
  if (screen) {
    screen.classList.add('active');
    state.currentScreen = screenId;
    window.scrollTo(0, 0);
  }
}

// ============================================
// Auth Screen Logic (Real Firebase Auth)
// ============================================

function showAuthError(message) {
  const existing = document.querySelector('.auth-error');
  if (existing) existing.remove();

  const errorDiv = document.createElement('div');
  errorDiv.className = 'auth-error';
  errorDiv.style.cssText = 'background: var(--error-bg); color: var(--error); padding: var(--space-3) var(--space-4); border-radius: var(--radius-md); font-size: var(--text-sm); margin-bottom: var(--space-4); border: 1px solid var(--error);';
  errorDiv.textContent = message;

  const activeForm = document.getElementById('auth-login').style.display !== 'none'
    ? document.getElementById('auth-login')
    : document.getElementById('auth-signup');
  activeForm.prepend(errorDiv);

  setTimeout(() => errorDiv.remove(), 5000);
}

function formatAuthError(code) {
  const errors = {
    'auth/invalid-email': 'Invalid email address.',
    'auth/user-disabled': 'This account has been disabled.',
    'auth/user-not-found': 'No account found with this email.',
    'auth/wrong-password': 'Incorrect password.',
    'auth/invalid-credential': 'Invalid email or password.',
    'auth/email-already-in-use': 'An account with this email already exists.',
    'auth/weak-password': 'Password must be at least 6 characters.',
    'auth/popup-closed-by-user': 'Google sign-in was cancelled.',
    'auth/network-request-failed': 'Network error. Check your connection.',
  };
  return errors[code] || 'Something went wrong. Please try again.';
}

function setButtonLoading(btn, loading) {
  if (loading) {
    btn.dataset.originalText = btn.textContent;
    btn.innerHTML = '<span class="spinner" style="width:16px;height:16px;border-width:2px"></span> Loading...';
    btn.disabled = true;
  } else {
    btn.textContent = btn.dataset.originalText || btn.textContent;
    btn.disabled = false;
  }
}

async function handleAuthUser(user) {
  if (user) {
    state.user = user;
    const displayName = user.displayName || user.email.split('@')[0];
    const initials = displayName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
    document.getElementById('navbar-avatar-initials').textContent = initials;
    document.getElementById('navbar-user-name').textContent = displayName.split(' ')[0];

    // Check admin access for dashboard link
    try {
      const res = await fetch('/api/admin/check', {
        headers: { 'x-user-email': user.email }
      });
      const { isAdmin } = await res.json();
      const dashBtn = document.getElementById('btn-dashboard');
      if (dashBtn) dashBtn.style.display = isAdmin ? 'inline-flex' : 'none';
    } catch (e) { /* silently fail */ }

    showScreen('setup');
    loadPastInterviews(user.uid);
  } else {
    state.user = null;
    const dashBtn = document.getElementById('btn-dashboard');
    if (dashBtn) dashBtn.style.display = 'none';
    showScreen('auth');
  }
}

function initAuth() {
  const loginForm = document.getElementById('auth-login');
  const signupForm = document.getElementById('auth-signup');
  const toggleLink = document.getElementById('auth-toggle-link');
  const toggleText = document.getElementById('auth-toggle-text');

  let isLogin = true;

  toggleLink.addEventListener('click', (e) => {
    e.preventDefault();
    isLogin = !isLogin;
    loginForm.style.display = isLogin ? 'flex' : 'none';
    signupForm.style.display = isLogin ? 'none' : 'flex';
    toggleText.textContent = isLogin ? "Don't have an account?" : 'Already have an account?';
    toggleLink.textContent = isLogin ? 'Sign up' : 'Sign in';
    const error = document.querySelector('.auth-error');
    if (error) error.remove();
  });

  document.getElementById('btn-login').addEventListener('click', async () => {
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
    if (!email || !password) {
      showAuthError('Please enter both email and password.');
      return;
    }
    const btn = document.getElementById('btn-login');
    setButtonLoading(btn, true);
    try {
      await loginWithEmail(email, password);
    } catch (err) {
      showAuthError(formatAuthError(err.code));
    } finally {
      setButtonLoading(btn, false);
    }
  });

  document.getElementById('btn-signup').addEventListener('click', async () => {
    const name = document.getElementById('signup-name').value.trim();
    const email = document.getElementById('signup-email').value.trim();
    const password = document.getElementById('signup-password').value;
    if (!name || !email || !password) {
      showAuthError('Please fill in all fields.');
      return;
    }
    const btn = document.getElementById('btn-signup');
    setButtonLoading(btn, true);
    try {
      await signupWithEmail(name, email, password);
    } catch (err) {
      showAuthError(formatAuthError(err.code));
    } finally {
      setButtonLoading(btn, false);
    }
  });

  const handleGoogleSignIn = async (btnId) => {
    const btn = document.getElementById(btnId);
    setButtonLoading(btn, true);
    try {
      await loginWithGoogle();
    } catch (err) {
      if (err.code !== 'auth/popup-closed-by-user') {
        showAuthError(formatAuthError(err.code));
      }
    } finally {
      setButtonLoading(btn, false);
    }
  };

  document.getElementById('btn-google-login').addEventListener('click', () => handleGoogleSignIn('btn-google-login'));
  document.getElementById('btn-google-signup').addEventListener('click', () => handleGoogleSignIn('btn-google-signup'));

  document.getElementById('btn-logout').addEventListener('click', async () => {
    await firebaseLogout();
  });
  document.getElementById('btn-scorecard-logout').addEventListener('click', async () => {
    await firebaseLogout();
  });

  onAuth(handleAuthUser);
}

// ============================================
// Past Interviews (Firestore History)
// ============================================

async function loadPastInterviews(userId) {
  const container = document.getElementById('past-interviews');
  const listEl = document.getElementById('past-interviews-list');
  const countBadge = document.getElementById('past-interviews-count');

  try {
    const history = await getInterviewHistory(userId, 10);
    if (!history.length) {
      container.style.display = 'none';
      return;
    }

    container.style.display = 'block';
    countBadge.textContent = history.length;

    listEl.innerHTML = history.map(interview => {
      const trackLabel = interview.track === 'ai-pm' ? 'AI PM' : 'AI-Enabled PM';
      const catNames = (interview.categories || []).map(c => {
        const map = { 'product-sense': 'Product Sense', 'execution': 'Execution', 'strategy': 'Strategy', 'behavioral': 'Behavioral', 'ai-ml-technical': 'AI/ML', 'ai-tools': 'AI Tools' };
        return map[c] || c;
      }).join(', ');
      const date = interview.createdAt?.toDate?.()
        ? interview.createdAt.toDate().toLocaleDateString()
        : 'Recent';
      const duration = interview.durationSeconds
        ? `${Math.floor(interview.durationSeconds / 60)}m`
        : '';

      let scoreColor = 'var(--text-muted)';
      if (interview.overall >= 4.5) scoreColor = 'var(--score-excellent, var(--success))';
      else if (interview.overall >= 3.5) scoreColor = 'var(--score-good, var(--accent))';
      else if (interview.overall >= 3) scoreColor = 'var(--score-borderline, var(--warning))';
      else if (interview.overall >= 2) scoreColor = 'var(--score-poor, var(--error))';

      return `<div class="card" style="padding: var(--space-3) var(--space-4); margin-bottom: var(--space-2); display: flex; align-items: center; justify-content: space-between;">
        <div style="display:flex; flex-direction:column; gap: 2px">
          <div style="font-size: var(--text-sm); font-weight: 500">${trackLabel} — ${catNames}</div>
          <div style="font-size: var(--text-xs); color: var(--text-muted)">${date}${duration ? ' · ' + duration : ''}</div>
        </div>
        <div style="display:flex; align-items:center; gap: var(--space-2)">
          <span style="font-size: var(--text-lg); font-weight: 700; color: ${scoreColor}">${interview.overall}</span>
          <span class="badge" style="font-size:10px; background: color-mix(in srgb, ${scoreColor} 15%, transparent); color: ${scoreColor}">${interview.label}</span>
        </div>
      </div>`;
    }).join('');

    // Toggle expand/collapse
    const toggle = document.getElementById('past-interviews-toggle');
    const arrow = document.getElementById('past-interviews-arrow');
    toggle.onclick = () => {
      const isOpen = listEl.style.display !== 'none';
      listEl.style.display = isOpen ? 'none' : 'block';
      arrow.style.transform = isOpen ? '' : 'rotate(180deg)';
    };
  } catch (err) {
    console.warn('Failed to load interview history:', err);
    container.style.display = 'none';
  }
}

// ============================================
// Setup Screen Logic
// ============================================

function initSetup() {
  const uploadZone = document.getElementById('resume-upload-zone');
  const fileInput = document.getElementById('resume-file-input');
  const uploadedInfo = document.getElementById('resume-uploaded-info');

  uploadZone.addEventListener('click', () => fileInput.click());

  uploadZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    uploadZone.classList.add('dragover');
  });

  uploadZone.addEventListener('dragleave', () => {
    uploadZone.classList.remove('dragover');
  });

  uploadZone.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadZone.classList.remove('dragover');
    const file = e.dataTransfer.files[0];
    if (file && file.type === 'application/pdf') handleResumeUpload(file);
  });

  fileInput.addEventListener('change', (e) => {
    if (e.target.files[0]) handleResumeUpload(e.target.files[0]);
  });

  document.getElementById('btn-remove-resume').addEventListener('click', () => {
    state.resumeFile = null;
    state.resumeText = '';
    state.resumeBase64 = '';
    state.resumeAnalysis = null;
    uploadZone.style.display = 'block';
    uploadZone.classList.remove('uploaded');
    uploadedInfo.style.display = 'none';
    document.getElementById('resume-analysis').style.display = 'none';
    document.getElementById('resume-analyzing').style.display = 'none';
  });

  // Step navigation
  document.getElementById('btn-step1-next').addEventListener('click', () => goToSetupStep(2));
  document.getElementById('btn-step2-back').addEventListener('click', () => goToSetupStep(1));
  document.getElementById('btn-step2-next').addEventListener('click', () => {
    if (state.selectedTrack) goToSetupStep(3);
  });
  document.getElementById('btn-step3-back').addEventListener('click', () => goToSetupStep(2));

  // Track selection
  document.querySelectorAll('.interview-card[data-track]').forEach(card => {
    card.addEventListener('click', () => {
      document.querySelectorAll('.interview-card[data-track]').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      state.selectedTrack = card.dataset.track;
      document.getElementById('btn-step2-next').disabled = false;
    });
  });

  // Start interview
  document.getElementById('btn-start-interview').addEventListener('click', startInterview);

  // New interview button
  document.getElementById('btn-new-interview').addEventListener('click', () => {
    state.selectedTrack = null;
    state.selectedCategories = [];
    state.sessionId = null;
    state.savedInterviewId = null;
    state.setupStep = 1;
    state.questionCount = 1;
    goToSetupStep(1);
    showScreen('setup');
    // Reload history to show the just-completed interview
    if (state.user) loadPastInterviews(state.user.uid);
  });
}

function handleResumeUpload(file) {
  state.resumeFile = file;
  document.getElementById('resume-file-name').textContent = file.name;
  document.getElementById('resume-upload-zone').style.display = 'none';
  document.getElementById('resume-uploaded-info').style.display = 'block';

  // Read PDF as base64 and send to server for analysis
  const reader = new FileReader();
  reader.onload = async () => {
    const base64 = reader.result;
    state.resumeBase64 = base64;

    // Upload to Firebase Storage in the background
    const user = getCurrentUser();
    if (user) {
      uploadResume(user.uid, file)
        .then(({ url }) => console.log('Resume uploaded to Storage:', url))
        .catch(err => console.warn('Resume storage upload failed:', err));
    }

    // Show analyzing state
    document.getElementById('resume-analyzing').style.display = 'block';
    document.getElementById('resume-analysis').style.display = 'none';

    try {
      const res = await fetch('/api/resume/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resumeBase64: base64 }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      state.resumeText = data.resumeText;
      state.resumeAnalysis = data.analysis;

      // Show analysis results
      document.getElementById('resume-analyzing').style.display = 'none';
      document.getElementById('resume-analysis').style.display = 'block';

      const trackName = data.analysis.suggestedTrack === 'ai-pm' ? 'AI Product Manager' : 'AI-Enabled PM';
      document.getElementById('analysis-track-suggestion').textContent = data.analysis.reasoning;
      document.getElementById('analysis-confidence').textContent = data.analysis.confidence.toUpperCase();

      // Show skills as badges
      const skillsDiv = document.getElementById('analysis-skills');
      skillsDiv.innerHTML = (data.analysis.keySkills || []).map(s =>
        `<span class="badge badge-accent">${s}</span>`
      ).join('');

      // Pre-select the suggested track
      state.selectedTrack = data.analysis.suggestedTrack;

    } catch (err) {
      console.error('Resume analysis failed:', err);
      document.getElementById('resume-analyzing').style.display = 'none';
      // Silently fail — user can still pick track manually
      state.resumeText = `[Resume uploaded: ${file.name}]`;
    }
  };
  reader.readAsDataURL(file);
}

function goToSetupStep(step) {
  state.setupStep = step;

  document.getElementById('setup-step-1').style.display = step === 1 ? 'block' : 'none';
  document.getElementById('setup-step-2').style.display = step === 2 ? 'block' : 'none';
  document.getElementById('setup-step-3').style.display = step === 3 ? 'block' : 'none';

  for (let i = 1; i <= 3; i++) {
    const indicator = document.getElementById(`step-${i}-indicator`);
    indicator.classList.remove('active', 'completed');
    if (i === step) indicator.classList.add('active');
    else if (i < step) indicator.classList.add('completed');
  }

  // Pre-select track from resume analysis
  if (step === 2 && state.resumeAnalysis?.suggestedTrack) {
    const suggested = state.resumeAnalysis.suggestedTrack;
    document.querySelectorAll('.interview-card[data-track]').forEach(c => {
      c.classList.toggle('selected', c.dataset.track === suggested);
    });
    state.selectedTrack = suggested;
    document.getElementById('btn-step2-next').disabled = false;
  }

  if (step === 3 && state.selectedTrack) {
    populateCategoryGrid();
  }
}

function populateCategoryGrid() {
  const grid = document.getElementById('category-grid');
  const categories = CATEGORIES[state.selectedTrack] || [];
  grid.innerHTML = '';

  categories.forEach(cat => {
    const card = document.createElement('div');
    card.className = 'interview-card';
    card.dataset.category = cat.id;
    card.innerHTML = `
      <div class="interview-card-icon">${cat.icon}</div>
      <div class="interview-card-title">${cat.title}</div>
      <div class="interview-card-desc">${cat.desc}</div>
    `;
    card.addEventListener('click', () => {
      // Toggle selection (multi-select)
      card.classList.toggle('selected');
      const idx = state.selectedCategories.indexOf(cat.id);
      if (idx >= 0) {
        state.selectedCategories.splice(idx, 1);
      } else {
        state.selectedCategories.push(cat.id);
      }
      document.getElementById('btn-start-interview').disabled = state.selectedCategories.length === 0;
      // Update counter badge
      const countBadge = document.getElementById('category-count');
      if (countBadge) {
        countBadge.textContent = state.selectedCategories.length > 0
          ? `${state.selectedCategories.length} selected`
          : '';
        countBadge.style.display = state.selectedCategories.length > 0 ? 'inline-flex' : 'none';
      }
    });
    grid.appendChild(card);
  });

  // Pre-select suggested categories from resume analysis
  if (state.resumeAnalysis?.suggestedCategories) {
    state.resumeAnalysis.suggestedCategories.forEach(catId => {
      const card = grid.querySelector(`[data-category="${catId}"]`);
      if (card) {
        card.classList.add('selected');
        if (!state.selectedCategories.includes(catId)) {
          state.selectedCategories.push(catId);
        }
      }
    });
    document.getElementById('btn-start-interview').disabled = state.selectedCategories.length === 0;
  } else {
    state.selectedCategories = [];
    document.getElementById('btn-start-interview').disabled = true;
  }
}

// ============================================
// Camera Logic
// ============================================

async function toggleCamera() {
  const cameraBtn = document.getElementById('btn-camera');
  const preview = document.getElementById('camera-preview');
  const video = document.getElementById('camera-video');

  if (state.cameraOn) {
    // Turn off
    if (state.cameraStream) {
      state.cameraStream.getTracks().forEach(t => t.stop());
      state.cameraStream = null;
    }
    video.srcObject = null;
    preview.style.display = 'none';
    cameraBtn.classList.remove('active');
    cameraBtn.classList.add('off');
    state.cameraOn = false;
  } else {
    // Turn on
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      state.cameraStream = stream;
      video.srcObject = stream;
      preview.style.display = 'block';
      cameraBtn.classList.add('active');
      cameraBtn.classList.remove('off');
      state.cameraOn = true;

      // Remove any camera nudge banner
      const nudge = document.getElementById('camera-nudge');
      if (nudge) nudge.remove();
    } catch (err) {
      console.warn('Camera access denied:', err);
      document.getElementById('mic-status').textContent = 'Camera access denied';
      setTimeout(() => {
        document.getElementById('mic-status').textContent = 'Click to speak';
      }, 3000);
    }
  }
}

function showCameraNudge() {
  if (state.cameraNudgeShown || state.cameraOn) return;
  state.cameraNudgeShown = true;

  const controls = document.querySelector('.interview-controls');
  const nudge = document.createElement('div');
  nudge.id = 'camera-nudge';
  nudge.className = 'camera-nudge';
  nudge.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M23 7l-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg> Turn on your camera for a more realistic interview experience';
  nudge.addEventListener('click', toggleCamera);
  controls.parentElement.insertBefore(nudge, controls);

  // Auto-dismiss after 15 seconds
  setTimeout(() => { if (nudge.parentElement) nudge.remove(); }, 15000);
}

function stopCamera() {
  if (state.cameraStream) {
    state.cameraStream.getTracks().forEach(t => t.stop());
    state.cameraStream = null;
  }
  state.cameraOn = false;
  state.cameraNudgeShown = false;
  const preview = document.getElementById('camera-preview');
  if (preview) preview.style.display = 'none';
  const cameraBtn = document.getElementById('btn-camera');
  if (cameraBtn) {
    cameraBtn.classList.remove('active');
    cameraBtn.classList.add('off');
  }
}

// ============================================
// Interview Screen Logic
// ============================================

async function startInterview() {
  showScreen('interview');
  state.interviewStartTime = Date.now();
  state.questionCount = 1;
  startTimer();
  updateQuestionCounter();

  const loading = document.getElementById('avatar-loading');
  loading.style.display = 'flex';
  loading.innerHTML = `
    <div class="spinner spinner-lg"></div>
    <span style="font-size: var(--text-sm); color: var(--text-muted)">Starting interview...</span>
  `;

  // Clear previous transcript
  document.getElementById('transcript-area').innerHTML = '';
  document.getElementById('subtitle-bar').textContent = '';

  // Disable mic while loading
  const micBtn = document.getElementById('btn-mic');
  micBtn.disabled = true;

  try {
    const jdText = document.getElementById('jd-text').value.trim();
    state.jdText = jdText;

    const res = await fetch('/api/interview/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        track: state.selectedTrack,
        categories: state.selectedCategories,
        resumeText: state.resumeText || undefined,
        jdText: jdText || undefined,
      }),
    });

    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error || 'Failed to start interview');
    }

    state.sessionId = data.sessionId;

    // Initialize 3D avatar
    loading.innerHTML = `
      <div class="spinner spinner-lg"></div>
      <span style="font-size: var(--text-sm); color: var(--text-muted)">Loading interviewer avatar...</span>
    `;

    const avatarContainer = document.getElementById('avatar-container');
    const avatarLoaded = await Avatar.init(avatarContainer);

    if (avatarLoaded) {
      loading.style.display = 'none';
    } else {
      // Fallback: show static avatar if 3D fails
      loading.innerHTML = `
        <div style="width:120px; height:120px; border-radius:50%; background: linear-gradient(135deg, var(--accent), #a855f7); display:flex; align-items:center; justify-content:center; font-size:48px">
          \u{1F9D1}\u200D\u{1F4BC}
        </div>
        <span style="font-size: var(--text-sm); color: var(--text-secondary); margin-top: var(--space-2)">AI Interviewer</span>
      `;
    }

    // Display the greeting and speak it
    addTranscriptBubble('interviewer', data.message);
    document.getElementById('subtitle-bar').textContent = data.message;
    state.isInterviewerSpeaking = true;
    micBtn.disabled = true;

    await interviewerSpeak(data.message);

    state.isInterviewerSpeaking = false;
    micBtn.disabled = false;
    document.getElementById('mic-status').textContent = 'Click to speak';

    // Nudge user to turn on camera after first greeting
    if (!state.cameraOn) {
      setTimeout(showCameraNudge, 2000);
    }

  } catch (err) {
    loading.innerHTML = `
      <div style="color: var(--error); text-align: center; padding: var(--space-4)">
        <div style="font-size: var(--text-2xl); margin-bottom: var(--space-2)">&#9888;</div>
        <div style="font-size: var(--text-sm); margin-bottom: var(--space-3)">${err.message}</div>
        <button class="btn btn-secondary btn-sm" onclick="document.getElementById('btn-end-interview').click()">Go Back</button>
      </div>
    `;
    console.error('Failed to start interview:', err);
  }

  // Mic button — attach only once
  if (!state.micListenerAttached) {
    initMicButton();
    document.getElementById('btn-camera').addEventListener('click', toggleCamera);
    state.micListenerAttached = true;
  }

  // End interview — attach only once
  if (!state.endListenerAttached) {
    document.getElementById('btn-end-interview').addEventListener('click', endInterview);
    state.endListenerAttached = true;
  }
}

function initMicButton() {
  const micBtn = document.getElementById('btn-mic');
  const micStatus = document.getElementById('mic-status');

  if (!Speech.isSupported()) {
    micStatus.textContent = 'Speech not supported — use Chrome or Edge';
    micBtn.disabled = true;
    return;
  }

  let isRecording = false;

  Speech.configure({
    onResult: (transcript) => {
      // Final transcript delivered — send to API
      if (transcript) {
        handleCandidateResponse(transcript);
      }
    },
    onInterim: (partial) => {
      // Show live transcription in subtitle bar
      document.getElementById('subtitle-bar').textContent = partial;
    },
    onError: (error) => {
      console.error('Speech error:', error);
      micStatus.textContent = error;
      isRecording = false;
      micBtn.classList.remove('recording');
    },
    onEnd: () => {
      isRecording = false;
      micBtn.classList.remove('recording');
      micStatus.textContent = 'Click to speak';
    },
  });

  micBtn.addEventListener('click', () => {
    if (state.isInterviewerSpeaking) return;
    if (micBtn.disabled) return;

    if (!isRecording) {
      Speech.startListening();
      isRecording = true;
      micBtn.classList.add('recording');
      micStatus.textContent = 'Listening... click to stop';
    } else {
      Speech.stopListening();
      micStatus.textContent = 'Processing...';
    }
  });
}

/**
 * Make the interviewer avatar speak text aloud with lip sync.
 * Falls back to browser TTS if avatar isn't loaded.
 */
async function interviewerSpeak(text) {
  // Update subtitle as words are spoken
  await Avatar.speak(text, (word) => {
    // Could update subtitle word-by-word here if desired
  });
}

async function handleCandidateResponse(transcript) {
  // Show candidate's answer in transcript
  addTranscriptBubble('candidate', transcript);

  // Disable mic while waiting for interviewer response
  const micBtn = document.getElementById('btn-mic');
  const micStatus = document.getElementById('mic-status');
  micBtn.disabled = true;
  micStatus.textContent = 'Interviewer is thinking...';
  state.isInterviewerSpeaking = true;
  document.getElementById('subtitle-bar').textContent = '...';

  try {
    const res = await fetch('/api/interview/respond', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: state.sessionId,
        message: transcript,
      }),
    });

    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error || 'Failed to get response');
    }

    // Show interviewer response and speak it
    addTranscriptBubble('interviewer', data.message);
    document.getElementById('subtitle-bar').textContent = data.message;

    // Speak the response aloud
    await interviewerSpeak(data.message);

    // Check if interview is complete
    if (data.isComplete) {
      await interviewerSpeak('Great job! Let me evaluate your performance.');
      endInterview();
      return;
    }

    // Track question count (rough heuristic: count interviewer messages that end with ?)
    if (data.message.includes('?')) {
      state.questionCount = Math.min(state.questionCount + 1, 3);
      updateQuestionCounter();
    }

  } catch (err) {
    console.error('Response error:', err);
    const errorMsg = 'Sorry, I had a technical issue. Could you repeat that?';
    addTranscriptBubble('interviewer', errorMsg);
    document.getElementById('subtitle-bar').textContent = errorMsg;
    await interviewerSpeak(errorMsg);
  } finally {
    state.isInterviewerSpeaking = false;
    micBtn.disabled = false;
    micStatus.textContent = 'Click to speak';
  }
}

function updateQuestionCounter() {
  document.getElementById('question-counter').textContent = `Q${state.questionCount} / 3`;
}

function startTimer() {
  if (state.timerInterval) clearInterval(state.timerInterval);
  const display = document.getElementById('timer-display');
  state.timerInterval = setInterval(() => {
    const elapsed = Math.floor((Date.now() - state.interviewStartTime) / 1000);
    const mins = String(Math.floor(elapsed / 60)).padStart(2, '0');
    const secs = String(elapsed % 60).padStart(2, '0');
    display.textContent = `${mins}:${secs}`;
  }, 1000);
}

function addTranscriptBubble(role, text) {
  const area = document.getElementById('transcript-area');
  const bubble = document.createElement('div');
  bubble.className = `transcript-bubble ${role}`;
  bubble.textContent = text;
  area.appendChild(bubble);
  area.scrollTop = area.scrollHeight;
}

async function endInterview() {
  clearInterval(state.timerInterval);
  Speech.stopListening();
  Avatar.stopSpeaking();
  Avatar.dispose();
  stopCamera();

  // Show loading state on scorecard
  showScreen('scorecard');

  if (!state.sessionId) {
    renderScorecard(null);
    return;
  }

  // Show scoring loading state
  const scorecardScreen = document.querySelector('.scorecard-screen');
  const originalContent = scorecardScreen.innerHTML;
  scorecardScreen.innerHTML = `
    <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; padding: var(--space-16); gap: var(--space-4)">
      <div class="spinner spinner-lg"></div>
      <h2 style="font-size: var(--text-lg)">Evaluating your interview...</h2>
      <p style="color: var(--text-secondary); font-size: var(--text-sm)">Our AI is reviewing your responses across 5 dimensions.</p>
    </div>
  `;

  try {
    const res = await fetch('/api/interview/score', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: state.sessionId }),
    });

    const scores = await res.json();

    if (!res.ok) {
      throw new Error(scores.error || 'Failed to score interview');
    }

    // Save to Firestore
    const user = getCurrentUser();
    if (user) {
      try {
        const durationSeconds = Math.floor((Date.now() - state.interviewStartTime) / 1000);
        state.savedInterviewId = await saveInterviewResult({
          userId: user.uid,
          userEmail: user.email,
          track: state.selectedTrack,
          categories: state.selectedCategories,
          scores,
          durationSeconds,
        });
        console.log('Interview saved:', state.savedInterviewId);
      } catch (saveErr) {
        console.warn('Failed to save interview to Firestore:', saveErr);
      }
    }

    // Restore original scorecard HTML and render with real data
    scorecardScreen.innerHTML = originalContent;
    renderScorecard(scores);

  } catch (err) {
    console.error('Scoring error:', err);
    // Restore original scorecard and render with fallback
    scorecardScreen.innerHTML = originalContent;
    renderScorecard(null);
  }
}

// ============================================
// Scorecard Logic
// ============================================

function renderScorecard(scores) {
  // Fallback mock scores if API failed
  if (!scores) {
    scores = {
      overall: 0,
      label: 'Not Scored',
      dimensions: {
        'Structured Thinking': { score: 0, comment: 'Could not score — interview ended early or scoring failed.' },
        'User Focus': { score: 0, comment: '' },
        'Technical Depth': { score: 0, comment: '' },
        'Communication': { score: 0, comment: '' },
        'Strategic Thinking': { score: 0, comment: '' },
      },
      strengths: ['Interview was too short to evaluate.'],
      improvements: [{ area: 'Complete the interview', detail: 'The interview ended before enough data was collected.', suggestion: 'Try answering all 3 questions for a full evaluation.' }],
      nextSteps: ['Restart the interview and practice answering all questions to completion.'],
      overallFeedback: 'The interview ended before enough data was collected for a meaningful score. Try again and answer all questions for detailed feedback.'
    };
  }

  // Re-bind event listeners that were lost when innerHTML was replaced
  document.getElementById('btn-new-interview').addEventListener('click', () => {
    state.selectedTrack = null;
    state.selectedCategories = [];
    state.sessionId = null;
    state.savedInterviewId = null;
    state.setupStep = 1;
    state.questionCount = 1;
    goToSetupStep(1);
    showScreen('setup');
    if (state.user) loadPastInterviews(state.user.uid);
  });
  document.getElementById('btn-scorecard-logout').addEventListener('click', async () => {
    await firebaseLogout();
  });

  // Track/category meta
  const trackLabel = state.selectedTrack === 'ai-pm' ? 'AI Product Manager' : 'AI-Enabled PM';
  const allCats = CATEGORIES[state.selectedTrack] || [];
  const catNames = state.selectedCategories
    .map(id => allCats.find(c => c.id === id)?.title)
    .filter(Boolean)
    .join(', ');
  document.getElementById('scorecard-meta').textContent = `${trackLabel} \u2014 ${catNames || 'Interview'}`;

  // Overall score
  const scoreVal = document.getElementById('overall-score-value');
  const scoreCircle = document.getElementById('overall-score-circle');
  scoreVal.textContent = scores.overall;
  document.getElementById('overall-score-label').textContent = scores.label;
  document.getElementById('overall-feedback').textContent = scores.overallFeedback;

  scoreCircle.className = 'score-circle';
  if (scores.overall >= 4.5) scoreCircle.classList.add('score-excellent');
  else if (scores.overall >= 3.5) scoreCircle.classList.add('score-good');
  else if (scores.overall >= 3) scoreCircle.classList.add('score-borderline');
  else if (scores.overall >= 2) scoreCircle.classList.add('score-poor');
  else scoreCircle.classList.add('score-fail');

  // Dimension cards
  const dimContainer = document.getElementById('dimension-cards');
  dimContainer.innerHTML = '';
  for (const [name, data] of Object.entries(scores.dimensions)) {
    let colorVar = '';
    if (data.score >= 4.5) colorVar = 'var(--score-excellent)';
    else if (data.score >= 3.5) colorVar = 'var(--score-good)';
    else if (data.score >= 3) colorVar = 'var(--score-borderline)';
    else if (data.score >= 2) colorVar = 'var(--score-poor)';
    else colorVar = 'var(--score-fail)';

    const card = document.createElement('div');
    card.className = 'dimension-card';
    card.innerHTML = `
      <div class="dimension-name">${name}</div>
      <div class="dimension-score" style="color: ${colorVar}">${data.score}/5</div>
      <div class="progress" style="margin-bottom: var(--space-2)">
        <div class="progress-bar" style="width: ${(data.score / 5) * 100}%; background: ${colorVar}"></div>
      </div>
      <div class="dimension-comment">${data.comment}</div>
    `;
    dimContainer.appendChild(card);
  }

  // Strengths
  const strengthsList = document.getElementById('strengths-list');
  strengthsList.innerHTML = scores.strengths.map(s =>
    `<li><span class="icon" style="color:var(--success)">\u2713</span> ${s}</li>`
  ).join('');

  // Improvements (structured format)
  const improvementsList = document.getElementById('improvements-list');
  if (scores.improvements?.length) {
    const first = scores.improvements[0];
    if (typeof first === 'string') {
      // Simple string format fallback
      improvementsList.innerHTML = scores.improvements.map(s =>
        `<div class="card" style="padding: var(--space-3) var(--space-4); margin-bottom: var(--space-2)">
          <div style="font-size: var(--text-sm); color: var(--text-secondary)"><span style="color:var(--warning)">&#9650;</span> ${s}</div>
        </div>`
      ).join('');
    } else {
      // Structured format with area, detail, suggestion
      improvementsList.innerHTML = scores.improvements.map(imp =>
        `<div class="card" style="padding: var(--space-4); margin-bottom: var(--space-3)">
          <div style="font-weight: 600; font-size: var(--text-sm); margin-bottom: var(--space-2); color: var(--warning)">${imp.area}</div>
          <div style="font-size: var(--text-sm); color: var(--text-secondary); margin-bottom: var(--space-2)">${imp.detail}</div>
          <div style="font-size: var(--text-xs); color: var(--accent); background: var(--accent-subtle); padding: var(--space-2) var(--space-3); border-radius: var(--radius-sm)">
            Tip: ${imp.suggestion}
          </div>
        </div>`
      ).join('');
    }
  }

  // Next Steps
  if (scores.nextSteps?.length) {
    document.getElementById('next-steps-section').style.display = 'block';
    const nextStepsList = document.getElementById('next-steps-list');
    nextStepsList.innerHTML = scores.nextSteps.map(s =>
      `<li><span class="icon" style="color:var(--info)">&#8594;</span> ${s}</li>`
    ).join('');
  }

  // Re-init feedback since DOM was replaced
  initFeedback();
}

// ============================================
// Feedback Logic
// ============================================

function initFeedback() {
  const stars = document.querySelectorAll('#feedback-stars .star');
  stars.forEach(star => {
    star.addEventListener('click', () => {
      const value = parseInt(star.dataset.value);
      state.feedbackRating = value;
      stars.forEach(s => {
        s.classList.toggle('active', parseInt(s.dataset.value) <= value);
      });
    });
  });

  document.getElementById('btn-submit-feedback').addEventListener('click', async () => {
    const feedback = {
      rating: state.feedbackRating,
      positive: document.getElementById('feedback-positive').value,
      negative: document.getElementById('feedback-negative').value,
    };

    const btn = document.getElementById('btn-submit-feedback');
    btn.textContent = 'Saving...';
    btn.disabled = true;

    // Save feedback to Firestore
    const user = getCurrentUser();
    if (user && state.savedInterviewId) {
      try {
        await saveInterviewFeedback({
          userId: user.uid,
          interviewId: state.savedInterviewId,
          rating: feedback.rating,
          positive: feedback.positive,
          negative: feedback.negative,
        });
      } catch (err) {
        console.warn('Failed to save feedback:', err);
      }
    }

    btn.textContent = 'Thank you!';
    btn.style.background = 'var(--success)';
    btn.style.borderColor = 'var(--success)';
  });
}

// ============================================
// Initialize
// ============================================

function init() {
  initAuth();
  initSetup();
  initFeedback();
}

init();

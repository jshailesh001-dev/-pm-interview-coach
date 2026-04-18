# PM Interview Coach

AI-powered mock interview app for Product Managers featuring a 3D talking avatar, real-time voice interaction, and structured scoring.

## Features

- **3D Avatar Interviewer** — Avaturn-based avatar with lip-synced speech using TalkingHead.js and browser TTS
- **6 Interview Categories** — Product Sense, Execution, Strategy, Behavioral, AI/ML Technical, AI Tools
- **Resume Analysis** — Upload your resume (PDF) and get AI-suggested interview tracks
- **Voice Interaction** — Speak your answers using browser speech recognition
- **Camera Toggle** — Enable your webcam for a realistic interview feel
- **Structured Scoring** — Post-interview scorecard across 5 dimensions with actionable improvement suggestions
- **Knowledge Base** — Built from curated YouTube content on PM interviews via an automated extraction pipeline
- **Firebase Auth** — Google sign-in and email/password authentication

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Vanilla JS (ESM modules), CSS |
| 3D Avatar | TalkingHead.js + Avaturn GLB model |
| Speech | Browser Web Speech API (STT + TTS) |
| LLM | Google Gemini 2.5 Flash |
| Auth | Firebase Authentication |
| Backend | Node.js + Express 5 |
| PDF Parsing | pdf-parse |

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) v18 or higher
- A [Google Gemini API key](https://aistudio.google.com/apikey) (free tier available)

### Setup

1. **Clone the repo**
   ```bash
   git clone https://github.com/jshailesh001-dev/-pm-interview-coach.git
   cd -pm-interview-coach
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment variables**
   ```bash
   cp .env.example .env
   ```
   Open `.env` and add your Gemini API key:
   ```
   GEMINI_API_KEY=your_key_here
   PORT=3000
   ```

4. **Start the server**
   ```bash
   npm start
   ```
   Or with auto-reload for development:
   ```bash
   npm run dev
   ```

5. **Open** [http://localhost:3000](http://localhost:3000) in your browser

### Browser Requirements

- Chrome or Edge recommended (best Web Speech API support)
- Microphone access required for voice input
- Camera access optional (for webcam toggle)

## Project Structure

```
public/
  index.html              # Main SPA entry
  dashboard.html          # Admin dashboard
  css/                    # Theme, layout, components
  assets/                 # 3D avatar GLB models
  js/
    app.js                # Main orchestrator
    modules/
      auth.js             # Firebase authentication
      avatar.js           # TalkingHead.js + lip sync
      speech.js           # Web Speech API wrapper
      firestore.js        # Firestore client
      storage.js          # Firebase Storage client
    lib/
      firebase-config.js  # Firebase project config
server/
  index.js                # Express server entry
  middleware/gemini.js     # Gemini API wrapper
  prompts/interviewer.js  # System prompts for interview + scoring
  routes/
    interview.js          # /api/interview — start, respond, score
    resume.js             # /api/resume — PDF upload + analysis
    admin.js              # /api/admin — dashboard stats
  scripts/
    video-sources.js      # Curated YouTube video list
    build-knowledge-base.js  # YouTube transcript extraction pipeline
  data/
    knowledge-base.json   # Extracted PM interview knowledge
```

## License

ISC

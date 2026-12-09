# Findly AI — Autonomous Lost & Found Detective

**Findly AI** is a full-stack, multi-agent Lost & Found Detective built for **PromptWars**. It combines multimodal Google Gemini image analysis (with an honest deterministic fallback), a transparent weighted matching engine, private ownership verification, automated notifications, and dual-party recovery coordination.

---

## Key Features

- **Lost & Found Reporting**: Structured reporting with image upload validation (JPEG/PNG/WebP, max 5 MB), location presets, timestamps, private distinguishing characteristics (Lost), and additional observations (Found).
- **Real Gemini Vision + Honest Fallback**: Extracts structured JSON (`object_category`, `primary_color`, `secondary_colors`, `visible_brand_or_logo`, `shape_and_size`, `distinctive_visual_features`, `other_observable_characteristics`) via Google Gemini (`gemini-2.5-flash`). When `GEMINI_API_KEY` is unavailable, it clearly labels and uses Fallback Vision Mode (`ai_used: false`).
- **Transparent Weighted Matching Engine**: Scores candidate pairs across Category (15%), Color & Appearance (20%), Text Similarity (25%), Vision Features (15%), Location Proximity (15%), and Temporal Consistency (10%), with contradiction penalties and explicit supporting/contradicting evidence.
- **Five Executable AI Agents + Central Orchestrator**:
  1. **Vision Agent**: Multimodal image understanding.
  2. **Matching Agent**: Scans and ranks compatible reports.
  3. **Verification Agent**: Generates private ownership questions and validates answers server-side without ever exposing secret traits to public APIs.
  4. **Notification Agent**: Creates deduplicated in-app alerts.
  5. **Recovery Agent**: Coordinates handover scheduling and dual-party recovery confirmation (`owner` + `finder`).
- **Live Investigation Inspector & Dashboard**: Real-time visibility into each agent's `pending`, `running`, `success`, `failed`, and `skipped` states, execution duration, and JSON outputs.

---

## Architecture

```text
Findly-AI/
├── backend/
│   ├── package.json              # Express, CORS, Multer, Dotenv (Node >= 22 built-in node:sqlite)
│   ├── src/
│   │   ├── server.js             # Express app entry point
│   │   ├── db.js                 # SQLite schema & persistence (reports, matches, challenges, notifications, investigations, agent_runs)
│   │   ├── routes/api.js         # REST API & sanitized public responses
│   │   ├── services/
│   │   │   ├── geminiVision.js   # Google Gemini multimodal vision + honest fallback
│   │   │   └── matchingEngine.js # Transparent weighted scoring & contradiction detection
│   │   ├── agents/
│   │   │   ├── orchestrator.js   # Central workflow coordinator
│   │   │   ├── visionAgent.js
│   │   │   ├── matchingAgent.js
│   │   │   ├── verificationAgent.js
│   │   │   ├── notificationAgent.js
│   │   │   └── recoveryAgent.js
│   │   └── utils/                # ID helpers & Haversine geo distance
│   └── tests/e2e.test.js         # End-to-end 9-stage verification suite
├── frontend/
│   ├── package.json              # React 19, Vite 6, Tailwind CSS 4, Lucide Icons
│   └── src/
│       ├── App.jsx               # Main navigation & state
│       ├── api.js                # Backend REST client
│       └── components/           # Dashboard, ReportForm, Investigations, Matches & Recovery, ReportsList
├── .env.example                  # Environment variable template
├── .gitignore
├── TESTING_REPORT.md             # Observed test & verification report
└── README.md
```

---

## Installation & Setup

### Prerequisites
- **Node.js** v22+ (tested on v25.9.0; uses built-in `node:sqlite`)
- **npm** v10+

### 1. Install Dependencies
```bash
cd backend && npm install
cd ../frontend && npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `backend/.env`:
```env
PORT=4000
GEMINI_API_KEY=your_google_gemini_api_key_here
GEMINI_MODEL=gemini-2.5-flash
CORS_ORIGIN=http://localhost:5173
```
*(If `GEMINI_API_KEY` is left blank, Findly AI runs in clearly labelled Fallback Vision Mode.)*

---

## Running the Application

### Start Backend (`http://localhost:4000`)
```bash
cd backend
npm start
```

### Start Frontend (`http://localhost:5173`)
```bash
cd frontend
npm run dev
```

### Run End-to-End Tests
```bash
cd backend
npm run test:e2e
```

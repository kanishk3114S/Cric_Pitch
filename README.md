<div align="center">

  <img src="frontend/public/favicon.svg" alt="CricScript AI Logo" width="96" height="96" />

  # 🏏 CricScript AI
  ### Autonomous Cricket Documentary Research & Cadence Scriptwriting Studio

  **Stateless • Zero Hallucination • Cadence-Matched Hinglish • True 4K Sports Engine**

  <br />

  [![CI Quality Gate](https://img.shields.io/badge/CI%2FCD-Passing-10b981?style=for-the-badge&logo=githubactions&logoColor=white)](.github/workflows/ci.yml)
  [![Tests](https://img.shields.io/badge/Tests-57%20Passed-10b981?style=for-the-badge&logo=nodedotjs&logoColor=white)](#-quality-assurance--automated-testing)
  [![Security Posture](https://img.shields.io/badge/Security-Vibe--Check%20Certified-10b981?style=for-the-badge&logo=shield&logoColor=white)](security/FINAL_PRODUCTION_READINESS.md)
  [![Architecture](https://img.shields.io/badge/Architecture-Stateless%20Anonymous-15191F?style=for-the-badge&logo=fastapi&logoColor=white)](#-architectural-topology)
  [![Node.js](https://img.shields.io/badge/Node.js-22.x%20LTS-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org)
  [![React](https://img.shields.io/badge/React-19.x-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev)
  [![TailwindCSS](https://img.shields.io/badge/Tailwind-v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)

  <br />

  [Explore Engine Hub](#-the-dual-engine-pipeline) • [Security & Privacy](#-security--privacy-posture) • [Testing & Verification](#-quality-assurance--automated-testing) • [Quickstart](#-quickstart-guide) • [API Specs](#-api-specification) • [Deployment](#-cloud-deployment)

</div>

---

## 📽️ Why CricScript AI?

Creating viral, high-retention cricket documentaries requires two pillars that generic LLM chatbots fail to deliver:

1. **Unassailable Ground-Truth Facts:** Exact ball-by-ball chronologies, reverse-swing physics, pitch deterioration, DRS controversy nuances, locker-room quotes, and high-resolution match photography.
2. **Authentic Narrative Cadence:** High-tension pacing, dramatic `[pause]` acoustic cues, and conversational Hinglish storytelling calibrated under 1,000 words to maximize YouTube and social video retention.

| Feature Dimension | Generic AI Chatbots (ChatGPT / Claude) | 🏏 CricScript AI Studio |
| :--- | :--- | :--- |
| **Fact Grounding** | Prone to match hallucinations & invented scores | **100% Grounded via Multi-Hop Scorecard Research** |
| **Pacing & Cadence** | Flat, robotic, essay-style English paragraphs | **3-Part Hinglish with `[pause]` Acoustic Markers** |
| **Match Context** | Superficial score highlights | **Deep Pitch Dynamics, Reverse-Swing & Quotes** |
| **Retention Budget** | Uncontrolled word length | **Strict Discipline Under 1,000 Words (~7 mins)** |
| **Export Formats** | Plain unformatted markdown | **Executive Print-Ready PDF + Live Teleprompter** |
| **Privacy & Auth** | Forced accounts, telemetry & data logging | **100% Anonymous & Stateless (Zero Identity)** |

---

## 🏛️ The Dual-Engine Pipeline

```mermaid
flowchart TD
    classDef client fill:#15191F,stroke:#292F38,stroke-width:2px,color:#F5F5F5;
    classDef engine1 fill:#064E3B,stroke:#10B981,stroke-width:2px,color:#FFFFFF;
    classDef engine2 fill:#78350F,stroke:#F59E0B,stroke-width:2px,color:#FFFFFF;
    classDef ai fill:#1E232B,stroke:#D91F2B,stroke-width:2px,color:#FFFFFF;

    User["🎬 Cricket Creator"]:::client -->|Choose Workflow| Hub["Engine Hub Control Room"]:::client

    subgraph E1 ["Engine 01 • Deep Research Agent"]
        Hub -->|Investigate Match| E1_Input["Match Topic & Focus Angles"]:::engine1
        E1_Input --> E1_Agent["Autonomous Multi-Hop Search Agent"]:::engine1
        E1_Agent --> Tavily["Tavily Live Cricket Archives"]:::ai
        E1_Agent --> E1_Doc["Verified Research Dossier"]:::engine1
        E1_Doc --> E1_PDF["Executive Print PDF Export"]:::engine1
    end

    subgraph E2 ["Engine 02 • Match Scriptwriter"]
        Hub -->|Script Voiceover| E2_Input["Directorial Brief & Key Points"]:::engine2
        E1_Doc -.->|Optional Context Transfer| E2_Input
        E2_Input --> E2_RAG["Pinecone Cadence-RAG Matcher"]:::ai
        E2_RAG --> Gemini["Google Gemini 3.8 / 3.1 Synthesis"]:::ai
        Gemini --> E2_Script["3-Part Hinglish Teleprompter Script"]:::engine2
    end
```

### 🔍 Engine 01 — Deep Investigative Research Agent
- **Autonomous Multi-Hop Research:** Deploys targeted investigative passes across official scorecards, commentary feeds, and press conference transcripts.
- **Context Extraction:** Surface pitch condition changes, bowler fatigue arcs, critical tactical turning points, and post-match player statements.
- **Editorial PDF Engine:** Zero-disk streaming compilation generating clean, high-contrast, broadcast-ready PDF dossier reports via `PDFKit`.

### 🎙️ Engine 02 — Hinglish Cadence Scriptwriter
- **Cadence-RAG Architecture:** Leverages semantic vector search to retrieve exemplar voiceover chunks, transferring genuine conversational rhythm.
- **3-Part Narrative Arc:** Structures scripts into:
  - `PART 1: INTRO` — High-stakes hook, historical context, and the psychological setting.
  - `PART 2: MAIN` — Ball-by-ball tactical escalation, pressure spikes, and commentary banter.
  - `PART 3: OUTRO` — The climax, historical legacy, and reflective creator sign-off.
- **Teleprompter Acoustic Markers:** Automatically inserts `[pause]` cues so crowd roar, stadium ambience, and dramatic pauses breathe through.

---

## 🎨 Visual Identity & Color System

Designed with a modern sports-technology aesthetic inspired by floodlit international stadiums at night:

| Color Token | Hex Code | Visual Application | Swatch |
| :--- | :--- | :--- | :--- |
| `--bg-app` | `#08090B` | Deep stadium night foundation | `■` `#08090B` |
| `--bg-card` | `#15191F` | Matte carbon card surfaces | `■` `#15191F` |
| `--bg-surface-elevated` | `#1B2028` | Elevated modals, buttons & popovers | `■` `#1B2028` |
| `--border-medium` | `#292F38` | Structural dividing borders | `■` `#292F38` |
| `--accent-primary` | `#D91F2B` | Brand Crimson (Primary CTAs, status beacons) | `■` `#D91F2B` |
| `--accent-emerald` | `#10B981` | Grounded Research & Fact-Verification badges | `■` `#10B981` |
| `--accent-amber` | `#F59E0B` | Scriptwriting Cadence & Voiceover badges | `■` `#F59E0B` |
| `--text-primary` | `#F5F5F5` | High-contrast broadcast typography | `■` `#F5F5F5` |

> [!NOTE]
> Includes verified genuine **3840 × 2160 (16:9 True 4K)** stadium photography of the Melbourne Cricket Ground (MCG) and Barsapara Stadium under floodlights with automated WebP compression and JPEG fallbacks.

---

## 🔒 Security & Privacy Posture

CricScript AI is certified against the **17 core vulnerability categories** of the [Vibe-Check AI Application Security Standard](security/reports/SECURITY_REPORT.md) and OWASP Top 10 guidelines:

- **100% Stateless & Anonymous:** No user accounts, registration, passwords, email capture, or database records containing personal identities.
- **Zero Tracking Cookies:** **0 HTTP session cookies**, **0 advertising pixels**, and **0 tracking cookies**. Browser storage is used solely for local theme preference (`cricscript-theme`).
- **OWASP Hardened Input Boundaries:**
  - Strict schema validation on all inputs ([`validator.js`](backend/middleware/validator.js)).
  - Automatic string length caps (Topics: 3–300 chars, Key Points: max 10 items ≤ 350 chars).
  - Recursive prototype pollution rejection (`__proto__`, `constructor`, `prototype`).
  - Request body limits strictly capped at `150kb`.
- **Zero Secret Leakage:** Server logs confirm API key configuration via boolean presence (`YES`/`NO`) without printing prefixes or credentials.
- **Tightened CORS Policy:** Precompiled domain patterns strictly scope cloud domains to single subdomains (`*.onrender.com`, `*.vercel.app`) with `credentials: false`.
- **Zero-SSRF Guarantee:** The backend never downloads arbitrary user-provided URLs. PDF image references are rendered as client-side text hyperlinks without server-side fetching.
- **Tiered Public Rate Limiting:**
  - `Global API`: 120 requests / 15 minutes per IP.
  - `AI Synthesis`: 15 generations / 15 minutes per IP.
  - `PDF Export`: 30 compilations / 15 minutes per IP.
- **Production Security Headers:** Helmet active with strict `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, and disabled `X-Powered-By`.

> For complete threat modeling and audit details, see [`security/FINAL_PRODUCTION_READINESS.md`](security/FINAL_PRODUCTION_READINESS.md) and [`security/reports/SECURITY_REPORT.md`](security/reports/SECURITY_REPORT.md).

---

## ⚡ Quickstart Guide

### Prerequisites
- **Node.js:** v20.x or higher
- **npm:** v10.x or higher
- **API Keys:** Google Gemini API key ([Google AI Studio](https://aistudio.google.com/apikey)) and Tavily Search key ([Tavily](https://tavily.com)).

### 1. Clone & Environment Setup
```bash
git clone https://github.com/your-org/cricpitch.git
cd cricpitch

# Copy backend environment template
cp backend/.env.example backend/.env
```

Edit `backend/.env` with your API keys:
```env
PORT=5000
NODE_ENV=development
GEMINI_API_KEY=your_gemini_api_key_here
TAVILY_API_KEY=your_tavily_api_key_here
FRONTEND_URL=http://localhost:5173
```

### 2. Install Dependencies
```bash
# Install backend dependencies
npm --prefix backend install

# Install frontend dependencies
npm --prefix frontend install
```

### 3. Launch Development Servers
```bash
# Terminal 1: Backend Gateway (http://localhost:5000)
npm --prefix backend run dev

# Terminal 2: Frontend Studio (http://localhost:5173)
npm --prefix frontend run dev
```

---

## 🌐 API Specification

All endpoints are mounted under `/api/v1` and return structured JSON:

```
GET  /api/v1/health            → Liveness probe (uptime, status, timestamp)
GET  /api/v1/ready             → Readiness probe (upstream provider checks)
POST /api/v1/research/generate → Multi-hop cricket archive investigation
POST /api/v1/research/export-pdf → Compile & stream executive brief PDF
POST /api/v1/scripts/generate  → Synthesize 3-part Hinglish cadence script
```

### Example: Script Generation Request
```bash
curl -X POST http://localhost:5000/api/v1/scripts/generate \
  -H "Content-Type: application/json" \
  -d '{
    "topic": "Virat Kohli 82* vs Pakistan Melbourne 2022",
    "keyPoints": [
      "India 31/4 collapse against Shaheen and Haris Rauf",
      "Partnership with Hardik Pandya steadying the ship",
      "The 19th over straight six off Rauf",
      "Chaotic 20th over finish off Nawaz"
    ]
  }'
```

---

## 🧪 Quality Assurance & Automated Testing

CricScript AI includes a comprehensive, zero-dependency test suite powered by the Node.js Active LTS native test runner (`node:test` + `node:assert/strict`):

```bash
# 1. Run all 57 automated tests across Backend & Frontend (takes ~3.5s)
npm test

# 2. Run Backend tests only (39 tests: validation, error classification, PDF streaming, integration)
npm run test:backend

# 3. Run Frontend tests only (18 tests: error normalization, Zustand stores, SPA routing)
npm run test:frontend

# 4. Run Rust-based static code analysis (Oxlint: 104 rules, 0 errors, 0 warnings)
npm run lint

# 5. Run full dependency security audit (0 vulnerabilities)
npm run audit

# 6. Production bundle compilation (verifies 0 build errors & sourcemap: false)
npm run build
```

> Full test metrics and execution logs: [`security/results/TEST_RESULTS.md`](security/results/TEST_RESULTS.md).

---

## 🚀 Cloud Deployment

CricScript AI is pre-configured for continuous deployment:

```
[ Git Repository ]
       │
       ├─── Push to main ───► [ Unified Render Web Service ] (Recommended)
       │                      ├── Serves Vite 8 SPA (frontend/dist) on /
       │                      └── Handles Stateless API on /api/v1/* (Zero CORS)
       │
       └─── Dual-Deploy ────► [ Vercel (Frontend) ] + [ Render (Backend API) ]
```

- **Unified Single-Service on Render (Recommended):** Handled via [`render.yaml`](render.yaml) blueprint with automatic zero-downtime health checking on `/api/v1/health` and graceful `SIGTERM` container shutdown.
- **Frontend on Vercel:** Handled via [`vercel.json`](vercel.json) with client-side SPA routing, immutable caching (`max-age=31536000`), and production Content-Security-Policy headers.

> For complete step-by-step instructions, see [`DEPLOYMENT.md`](DEPLOYMENT.md).

---

## 📑 Security & Architectural Documentation

Comprehensive audit documentation created during production certification:

- [`security/FINAL_PRODUCTION_READINESS.md`](security/FINAL_PRODUCTION_READINESS.md) — Executive sign-off and audit scorecard.
- [`security/ARCHITECTURE_AUDIT.md`](security/ARCHITECTURE_AUDIT.md) — End-to-end data flow and architectural topology.
- [`security/reports/SECURITY_REPORT.md`](security/reports/SECURITY_REPORT.md) — 17 Vibe-Check vulnerability categories & threat analysis.
- [`security/reports/TESTING_REPORT.md`](security/reports/TESTING_REPORT.md) — Testing architecture and 57-test suite breakdown.
- [`security/reports/PERFORMANCE_REPORT.md`](security/reports/PERFORMANCE_REPORT.md) — Micro-benchmark, latency, and bundle size analysis.
- [`security/reports/PRODUCTION_REPORT.md`](security/reports/PRODUCTION_REPORT.md) — Deployment topology, CI/CD, and secret hygiene.
- [`security/manual/HUMAN_VERIFICATION.md`](security/manual/HUMAN_VERIFICATION.md) — Human review checklist for third-party API quotas.
- [`DEPLOYMENT.md`](DEPLOYMENT.md) — Complete Vercel & Render production deployment guide.
- [`SECURITY.md`](SECURITY.md) — Threat model, OWASP controls, and vulnerability reporting.
- [`INCIDENT_RESPONSE.md`](INCIDENT_RESPONSE.md) — Operational runbook for outages, rate limits, and key rotations.

---

<div align="center">
  <sub>Built with precision for cricket creators. Zero fluff • Stateless • 100% Fact-Grounded.</sub>
</div>

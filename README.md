<div align="center">

  <img src="frontend/public/favicon.svg" alt="CricScript AI Logo" width="96" height="96" />

  # 🏏 CricScript AI
  ### Agentic Cricket Documentary Research & Cadence Scriptwriting Studio

  **Stateless • Tool-Using Gemini Agents • Google Docs MCP Powered • Cadence-Matched Hinglish • True 4K Sports Engine**

  <br />

  [![CI Quality Gate](https://img.shields.io/badge/CI%2FCD-Passing-10b981?style=for-the-badge&logo=githubactions&logoColor=white)](.github/workflows/ci.yml)
  [![Tests](https://img.shields.io/badge/Tests-212%20Passed-10b981?style=for-the-badge&logo=nodedotjs&logoColor=white)](#-quality-assurance--automated-testing)
  [![Google Docs MCP](https://img.shields.io/badge/Google%20Docs-MCP%20Powered-4285F4?style=for-the-badge&logo=googledocs&logoColor=white)](#-agentic-ai--google-docs-mcp-integration)
  [![Security Posture](https://img.shields.io/badge/Security-Vibe--Check%20Certified-10b981?style=for-the-badge&logo=shield&logoColor=white)](security/FINAL_PRODUCTION_READINESS.md)
  [![Node.js](https://img.shields.io/badge/Node.js-22.x%20LTS-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org)
  [![React](https://img.shields.io/badge/React-19.x-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev)
  [![TailwindCSS](https://img.shields.io/badge/Tailwind-v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)

  <br />

  [Dual-Engine Pipeline](#-the-dual-engine-agentic-pipeline) • [Google Docs MCP](#-agentic-ai--google-docs-mcp-integration) • [Security & Privacy](#-security--privacy-posture) • [Quickstart](#-quickstart-guide) • [API Specs](#-api-specification) • [Testing](#-quality-assurance--automated-testing) • [Deployment](#-cloud-deployment)

</div>

---

## 📽️ Why CricScript AI?

Creating viral, high-retention cricket documentaries requires two pillars that generic LLM chatbots fail to deliver — plus seamless handoff into your actual writing workspace:

1. **Unassailable Ground-Truth Facts:** Exact ball-by-ball chronologies, reverse-swing physics, pitch deterioration, DRS controversy nuances, locker-room quotes, and high-resolution match photography.
2. **Authentic Narrative Cadence:** High-tension pacing, dramatic `[pause]` acoustic cues, and conversational Hinglish storytelling calibrated under 1,000 words to maximize YouTube and social video retention.
3. **Google Docs MCP Workspace Integration:** Prompt naturally inside the studio (*"save dossier to Google Docs"*, *"read my Kohli doc and write a script"*, *"update the outro"*) — powered by a custom Model Context Protocol (MCP) server with mandatory human-in-the-loop approval before any doc changes.

| Feature Dimension | Generic AI Chatbots (ChatGPT / Claude) | 🏏 CricScript AI Studio |
| :--- | :--- | :--- |
| **Fact Grounding** | Prone to match hallucinations & invented scores | **100% Grounded via Multi-Hop Scorecard Research** |
| **Pacing & Cadence** | Flat, robotic, essay-style English paragraphs | **3-Part Hinglish with `[pause]` Acoustic Markers** |
| **Agentic Tooling** | Static single-turn text replies | **Bounded Gemini Function-Calling + Agent-Calls-Agent** |
| **Google Docs Sync** | Manual copy-paste | **Native Google Docs + Drive MCP with Approval Modal** |
| **Retention Budget** | Uncontrolled word length | **Strict Discipline Under 1,000 Words (~7 mins)** |
| **Export Formats** | Plain unformatted markdown | **Executive Print PDF + Live Teleprompter + Google Docs** |
| **Privacy & Auth** | Forced accounts, telemetry & data logging | **Google sign-in • No user database • No tracking cookies** |

---

## 🏛️ The Dual-Engine Agentic Pipeline

```mermaid
flowchart TD
    classDef client fill:#15191F,stroke:#292F38,stroke-width:2px,color:#F5F5F5;
    classDef engine1 fill:#064E3B,stroke:#10B981,stroke-width:2px,color:#FFFFFF;
    classDef engine2 fill:#78350F,stroke:#F59E0B,stroke-width:2px,color:#FFFFFF;
    classDef ai fill:#1E232B,stroke:#D91F2B,stroke-width:2px,color:#FFFFFF;
    classDef mcp fill:#172554,stroke:#4285F4,stroke-width:2px,color:#FFFFFF;

    User["🎬 Cricket Creator Prompt"]:::client --> Hub["Engine Hub Control Room"]:::client

    subgraph E1 ["Engine 01 • Research Agent"]
        Hub -->|Topic + Optional Docs Prompt| RA["Research Agent (Deterministic or 8-Step Tool Loop)"]:::engine1
        RA -->|Search Tools| Tavily["Tavily Live Cricket Search & Stats"]:::ai
        RA -->|Synthesize| Dossier["Verified Research Dossier + PDF Export"]:::engine1
    end

    subgraph E2 ["Engine 02 • Hinglish Script Agent"]
        Hub -->|Topic + Optional Docs Prompt| SA["Script Agent (Deterministic or 8-Step Tool Loop)"]:::engine2
        SA -->|Style Retrieval| Pinecone["Pinecone Cadence-RAG / Local Archive"]:::ai
        SA -.->|Agent-Calls-Agent Tool| RA
        SA -->|Synthesize| Script["3-Part Hinglish Teleprompter Script"]:::engine2
    end

    subgraph MCP ["Google Docs MCP Bridge & Approval Gate"]
        RA -->|gdocs_* Tool Calls| MCPC["Shared MCP Client (stdio)"]:::mcp
        SA -->|gdocs_* Tool Calls| MCPC
        MCPC <-->|MCP Protocol| MCPS["Custom Google Docs + Drive MCP Server"]:::mcp
        MCPC -->|Mutating Writes/Deletes Paused| Gate["Human-in-the-Loop Approval Gate"]:::ai
        Gate -->|User Approves| MCPS
        MCPS --> GDocs["Google Docs & Drive APIs"]:::mcp
    end
```

### 🔍 Engine 01 — Deep Investigative Research Agent
- **Dual-Mode Execution:** Runs on a fast deterministic pipeline when no Google Docs action is requested, and automatically engages an **8-step Gemini function-calling loop** when your prompt references Google Docs.
- **Cricket Toolbelt:** `webSearch`, `getPlayerStats`, `getPreMatchForm`, `getPlayerQuotes`, and `getMatchConditions` across official scorecards, commentary feeds, and press conference transcripts.
- **Editorial PDF & Docs Output:** Stream broadcast-ready PDF dossier reports via `PDFKit` or save/update directly into Google Docs.

### 🎙️ Engine 02 — Hinglish Cadence Scriptwriter
- **Cadence-RAG Architecture:** Queries Pinecone (`gemini-embedding-2` / local fallback archive) to retrieve exemplar voiceover chunks, preserving authentic conversational rhythm without factual leakage.
- **Agent-Calls-Agent:** When you ask Engine 02 to research a fresh match and write a script in one shot, `scriptAgent` autonomously invokes `runResearchAgent` as a sub-agent tool first.
- **3-Part Narrative Arc & Teleprompter:** Structures scripts into `PART 1: INTRO`, `PART 2: MAIN`, and `PART 3: OUTRO` with highlighted `[pause]` cues under 1,000 words.

---

## 🤖 Agentic AI & Google Docs MCP Integration

CricScript AI integrates a custom **Model Context Protocol (MCP)** server ([`googleDocsServer.js`](backend/mcp/googleDocsServer.js)) and a shared lazy singleton MCP client ([`mcpClient.js`](backend/mcp/mcpClient.js)) directly into the Express backend — **with zero extra submit buttons in the UI**.

### How It Works in the Studio
1. **Prompt-Driven Intent:** Type natural-language Google Docs instructions directly into your existing Research or Script prompt (or click a subtle prompt-hint pill like `+ Save dossier to Google Docs`).
2. **Live MCP Pipeline Telemetry:** While running, the UI animates the live bridge between **Gemini Agent ↔ Tool Loop ↔ Google Docs MCP**.
3. **Read Tools Execute Automatically:** Searching (`gdocs_list_docs`) and reading existing research/script docs (`gdocs_read_doc`) run seamlessly inside the bounded 8-step agent loop ([`agentLoop.js`](backend/agents/agentLoop.js)).
4. **Mandatory Ask-Before-Change Gate:** Any mutating or destructive Google Docs tool call is **never executed inside the agent loop**. Instead, [`docsActionGate.js`](backend/agents/docsActionGate.js) resolves a human-readable preview (and content diff), stores a single-use 192-bit token in [`confirmationStore.js`](backend/agents/confirmationStore.js) (15-min TTL), and opens the **Approval Modal** in the UI:
   - **Approve & Apply to Google Docs** → executes via `POST /api/v1/agent/confirm-action` and returns a direct **Open in Google Docs** link.
   - **Skip / Keep Local Only** → discards the Docs change cleanly while keeping your generated dossier or script in the studio.

### Exposed Google Docs & Drive MCP Tools

| Tool | Google API | Purpose | Approval Required? |
| :--- | :--- | :--- | :--- |
| `gdocs_list_docs` | Drive API v3 (`files.list`) | Search/list non-trashed Google Docs (folder-scoped or whole Drive) | Auto (Read-Only) |
| `gdocs_read_doc` | Docs API v1 (`documents.get`) | Read document title, text, and paragraph index structure | Auto (Read-Only) |
| `gdocs_create_doc` | Docs API v1 + Drive API v3 | Create a formatted Google Doc (optionally in `GOOGLE_DRIVE_FOLDER_ID`) | **Yes — Modal Preview** |
| `gdocs_append_text` | Docs API v1 (`batchUpdate`) | Insert/append formatted text at start, end, or under a heading | **Yes — Modal Preview** |
| `gdocs_replace_text` | Docs API v1 (`batchUpdate`) | Find & replace text or update an entire heading section | **Yes — Modal Preview** |
| `gdocs_delete_range` | Docs API v1 (`deleteContentRange`) | Remove a specific section or character range (`expectedText` guarded) | **Yes — Red Warning** |
| `gdocs_delete_doc` | Drive API v3 (`files.update`) | Move a Google Doc to **Drive Trash** (30-day recovery safety net) | **Yes — Red Warning** |

> [!TIP]
> **Graceful Degradation:** Signing in with Google is required to use the studio. A creator who declines Docs access can still research and write; prompts that ask for Google Docs offer a **Grant Docs Access** button and keep the brief.

---

## 🎨 Visual Identity & Color System

Designed with a modern sports-technology aesthetic inspired by floodlit international stadiums at night (supporting both **Dark Broadcast** and **Light Editorial** themes):

| Color Token | Hex Code | Visual Application | Swatch |
| :--- | :--- | :--- | :--- |
| `--bg-app` | `#08090B` | Deep stadium night foundation | `■` `#08090B` |
| `--bg-card` | `#15191F` | Matte carbon card surfaces | `■` `#15191F` |
| `--bg-surface-elevated` | `#1B2028` | Elevated modals, buttons & popovers | `■` `#1B2028` |
| `--border-medium` | `#292F38` | Structural dividing borders | `■` `#292F38` |
| `--accent-primary` | `#D91F2B` | Brand Crimson (Primary CTAs, status beacons) | `■` `#D91F2B` |
| `--accent-emerald` | `#10B981` | Grounded Research & Fact-Verification badges | `■` `#10B981` |
| `--accent-amber` | `#F59E0B` | Scriptwriting Cadence & Voiceover badges | `■` `#F59E0B` |
| `--google-docs-blue` | `#4285F4` | Google Docs MCP Powered badge & sync actions | `■` `#4285F4` |

> [!NOTE]
> Includes verified **3840 × 2160 (16:9 True 4K)** stadium photography with automated WebP compression and JPEG fallbacks.

---

## 🔒 Security & Privacy Posture

CricScript AI is certified against the **17 core vulnerability categories** of the [Vibe-Check AI Application Security Standard](security/reports/SECURITY_REPORT.md) and OWASP Top 10 guidelines:

- **Stateless Google Sign-In:** No passwords and no user database. The session is one AES-256-GCM encrypted `HttpOnly` cookie, and each creator's Google token acts only on their own Docs.
- **Isolated MCP Child Process:** [`mcpClient.js`](backend/mcp/mcpClient.js) spawns the Google Docs MCP stdio server with **no secrets** in its environment. The signed-in user's access token travels with each call in protocol metadata, never in tool arguments, prompts or logs.
- **Single-Use Confirmation Tokens & Safe Deletes:** Pending Google Docs writes/deletes use 192-bit random single-use tokens (`15 min` TTL, atomic `takePendingActions` consumption), and document deletion moves files to **Drive Trash** rather than permanently destroying them.
- **No Tracking:** Only the sign-in cookies are set. No analytics or advertising cookies.
- **OWASP Hardened Input Boundaries:**
  - Strict schema validation on all inputs ([`validator.js`](backend/middleware/validator.js)) + Zod validation on all MCP tool arguments ([`googleDocsTools.js`](backend/mcp/googleDocsTools.js)).
  - Recursive prototype pollution rejection (`__proto__`, `constructor`, `prototype`) and `150kb` request body caps.
- **Tiered Public Rate Limiting:**
  - `Global API`: 120 requests / 15 minutes per IP.
  - `AI Synthesis`: 15 generations / 15 minutes per account.
  - `PDF Export`: 30 compilations / 15 minutes per account.
  - `Docs Confirmations`: 40 approve/skip calls / 15 minutes per account.
- **Production Security Headers & Tight CORS:** Helmet CSP, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, disabled `X-Powered-By`, and strict origin allowlists.

> For complete threat modeling and audit details, see [`security/FINAL_PRODUCTION_READINESS.md`](security/FINAL_PRODUCTION_READINESS.md) and [`security/reports/SECURITY_REPORT.md`](security/reports/SECURITY_REPORT.md).

---

## ⚡ Quickstart Guide

### Prerequisites
- **Node.js:** v20.x / v22.x LTS or higher
- **npm:** v10.x or higher
- **Core API Keys:** Google Gemini API key ([Google AI Studio](https://aistudio.google.com/apikey)) and Tavily Search key ([Tavily](https://tavily.com)).
- **Google Sign-In & Docs Keys (required to use the studio):** Google Cloud OAuth 2.0 credentials (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`) with `documents` + `drive` scopes enabled (see [`PRD.md` Section 9](PRD.md) for the step-by-step setup).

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

# Optional: Pinecone Style Vault (falls back to local style archive if omitted)
# PINECONE_API_KEY=your_pinecone_api_key_here
# PINECONE_INDEX_NAME=cricscript-rag

# Optional: Google Docs & Drive MCP Integration
# GOOGLE_CLIENT_ID=your_oauth_client_id
# GOOGLE_CLIENT_SECRET=your_oauth_client_secret
# GOOGLE_REDIRECT_URI=http://localhost:5173/api/v1/auth/google/callback
# SESSION_SECRET=at_least_32_random_characters
# GOOGLE_DRIVE_FOLDER_ID=your_optional_drive_folder_id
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
npm run dev:backend

# Terminal 2: Frontend Studio (http://localhost:5173)
npm run dev:frontend
```

---

## 🌐 API Specification

All endpoints are mounted under `/api/v1` and return structured JSON:

```
GET  /api/v1/health               → Liveness probe (uptime, status, timestamp)
GET  /api/v1/ready                → Readiness probe (Gemini, Tavily, Pinecone & googleDocsMcp status)
POST /api/v1/research/generate    → Research dossier (deterministic or agentic loop + pendingConfirmation)
POST /api/v1/research/export-pdf  → Compile & stream executive brief PDF
POST /api/v1/scripts/generate     → 3-part Hinglish script (deterministic or agentic + sub-agent + Docs MCP)
POST /api/v1/agent/confirm-action → Approve or skip a pending Google Docs MCP change
```

### Example: Agentic Script + Google Docs Request
```bash
curl -X POST http://localhost:5000/api/v1/scripts/generate \
  -H "Content-Type: application/json" \
  -d '{
    "topic": "Virat Kohli 82* vs Pakistan Melbourne 2022 — save script to a new Google Doc",
    "keyPoints": [
      "India 31/4 collapse against Shaheen and Haris Rauf",
      "Partnership with Hardik Pandya steadying the ship",
      "The 19th over straight six off Rauf",
      "Chaotic 20th over finish off Nawaz"
    ]
  }'
```

If a Google Docs write/update/delete is queued, the response includes `data.pendingConfirmation` (with `confirmationToken` and `preview`), which you approve or reject via:
```bash
curl -X POST http://localhost:5000/api/v1/agent/confirm-action \
  -H "Content-Type: application/json" \
  -d '{
    "confirmationToken": "<token_from_pendingConfirmation>",
    "approved": true
  }'
```

---

## 🧪 Quality Assurance & Automated Testing

CricScript AI includes a comprehensive automated test suite powered by the Node.js native test runner (`node:test` + `node:assert/strict`):

```bash
# 1. Run all 212 automated tests across Backend & Frontend
npm test

# 2. Run Backend tests only (146 tests: auth, model fallback, per-user isolation, validation, error classifier, PDF, MCP tools, agent loop, confirmation gate)
npm run test:backend

# 3. Run Frontend tests only (66 tests: auth store, view gating, API normalization, Docs intent/stores, SPA routing)
npm run test:frontend

# 4. Run static code analysis (Oxlint: 104 rules, 0 errors, 0 warnings)
npm run lint

# 5. Run dependency security audit
npm run audit

# 6. Production bundle compilation (verifies 0 build errors)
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
       │                      └── Handles Stateless API + MCP Server on /api/v1/* (Zero CORS)
       │
       └─── Dual-Deploy ────► [ Vercel (Frontend) ] + [ Render (Backend API) ]
```

- **Unified Single-Service on Render (Recommended):** Handled via [`render.yaml`](render.yaml) blueprint with automatic zero-downtime health checking on `/api/v1/health`, readiness checks on `/api/v1/ready` (`googleDocsMcp`), and graceful `SIGTERM` cleanup that shuts down the MCP stdio child process cleanly.
- **Render Environment Variables for MCP:** Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `SESSION_SECRET` (and optional `ADMIN_EMAILS`) in **Render Dashboard → Environment**.
- **Frontend on Vercel:** Handled via [`vercel.json`](vercel.json) with client-side SPA routing, immutable caching (`max-age=31536000`), and production Content-Security-Policy headers.

> For complete step-by-step instructions, see [`DEPLOYMENT.md`](DEPLOYMENT.md) and [`PRD.md` Section 9](PRD.md).

---

## 📑 Security & Architectural Documentation

- [`PRD.md`](PRD.md) — Product Requirements & Phase 2 Google Docs MCP Architecture Blueprint.
- [`security/FINAL_PRODUCTION_READINESS.md`](security/FINAL_PRODUCTION_READINESS.md) — Executive sign-off and audit scorecard.
- [`security/ARCHITECTURE_AUDIT.md`](security/ARCHITECTURE_AUDIT.md) — End-to-end data flow and architectural topology.
- [`security/reports/SECURITY_REPORT.md`](security/reports/SECURITY_REPORT.md) — 17 Vibe-Check vulnerability categories & threat analysis.
- [`security/reports/TESTING_REPORT.md`](security/reports/TESTING_REPORT.md) — Testing architecture and suite breakdown.
- [`security/reports/PERFORMANCE_REPORT.md`](security/reports/PERFORMANCE_REPORT.md) — Micro-benchmark, latency, and bundle size analysis.
- [`DEPLOYMENT.md`](DEPLOYMENT.md) — Complete Vercel & Render production deployment guide.
- [`SECURITY.md`](SECURITY.md) — Threat model, OWASP controls, and vulnerability reporting.
- [`INCIDENT_RESPONSE.md`](INCIDENT_RESPONSE.md) — Operational runbook for outages, rate limits, and key rotations.

---

<div align="center">
  <sub>Built with precision for cricket creators. Agentic • Google Docs MCP Powered • 100% Fact-Grounded.</sub>
</div>

# Architecture & Engineering Audit
**Application:** CricPitch / CricScript AI  
**Version:** 1.0.0 (Stateless Creator Studio Architecture)  
**Date:** November 2026  
**Auditor:** Senior Software Architect, Security Engineer, QA & DevOps Engineer  
**Status:** Complete — Stage 1 Baseline  

---

## 1. Executive System Overview

CricScript AI (CricPitch) is an agentic sports intelligence and documentary scriptwriting platform engineered specifically for cricket creators, video analysts, podcasters, and voiceover artists. The application solves the problem of generic, flat AI sports commentary by combining:
1. **Engine 01 (Autonomous Research Agent):** Multi-hop live and historical web research orchestrated via the Tavily Search API, synthesized into a structured research dossier by Google Gemini (`@google/genai`), and streamed as high-contrast executive PDF dossiers via PDFKit.
2. **Engine 02 (Cadence-RAG Match Scriptwriting Studio):** Hinglish cadence retrieval against a 768-dimensional vector style archive (Pinecone Serverless or local fallback) containing 100+ reference cricket scripts, followed by strict constraint-driven script generation via Google Gemini.

The system is architected as an **anonymous, stateless, utility-first creator studio**. It maintains no user accounts, stores no session cookies or JWT tokens, and does not persist user prompts or generated outputs in a traditional database.

---

## 2. Technology Stack & Runtime Specifications

| Tier | Component | Technology / Library | Version | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| **Runtime** | Backend Runtime | Node.js (ES Modules `type: module`) | `v22.19.0` (Active LTS) | Server execution environment |
| **Backend** | Web Framework | Express.js | `^4.21.2` | REST API routing and static asset serving |
| **Security** | Security Headers | Helmet | `^8.0.0` | HTTP security headers |
| **Security** | Rate Limiting | express-rate-limit | `^8.7.2` | IP-based tiered throttling |
| **Security** | CORS | cors | `^2.8.5` | Cross-Origin Resource Sharing delegation |
| **AI / LLM** | Model SDK | `@google/genai` | `^1.0.0` | Official Google GenAI SDK (Gemini 2.5 / 3.5 / 3.8 / Flash) |
| **Search** | Web Research | Axios -> Tavily Search API | `^1.7.9` | Multi-hop cricket news, stats, and quotes |
| **Vector DB**| Style Retrieval | `@pinecone-database/pinecone` | `^9.1.0` | 768-dim semantic search for Hinglish cadence |
| **Export** | Document Gen | PDFKit | `^0.15.1` | Direct streaming PDF dossier generation |
| **Frontend**| UI Framework | React (Functional + Hooks) | `^19.3.1` | Component UI and reactive rendering |
| **Frontend**| Build Tool | Vite | `^8.3.4` | Development server and Rollup/Rolldown bundler |
| **Frontend**| Styling | Tailwind CSS (Vite plugin) | `^4.3.3` | Utility-first responsive styling and theme variables |
| **Frontend**| State Management| Zustand | `^5.0.16` | Client-side reactive stores (`useResearchStore`, `useScriptStore`) |
| **Frontend**| Animation | Framer Motion | `^14.6.0` | Transitions and view switching |
| **Frontend**| Icons | Lucide React | `^1.61.0` | Consistent iconography |
| **Tooling** | Linter | Oxlint | `^1.88.0` | High-speed Rust-based JavaScript/JSX linter |

---

## 3. Application Architecture & Data Flow

### 3.1 End-to-End Data Flow Diagram

```
                                [ CLIENT BROWSER ]
                         React 19 + Vite 8 SPA (Zustand)
                                        │
                         HTTP / REST (JSON & Binary Stream)
                                        ▼
                  ┌───────────────────────────────────────────┐
                  │          EXPRESS.JS BACKEND (5000)        │
                  │                                           │
                  │  1. Trust Proxy (Hop 1)                   │
                  │  2. Helmet Security Headers               │
                  │  3. Strict CORS Delegate                  │
                  │  4. Request Logger & UUID Tracing         │
                  │  5. 150kb JSON Body Parser                │
                  │  6. Global Rate Limiter (120 req / 15m)   │
                  └─────────────────────┬─────────────────────┘
                                        │
           ┌────────────────────────────┴───────────────────────────┐
           ▼                                                        ▼
┌──────────────────────────────────────┐  ┌──────────────────────────────────────┐
│  /api/v1/research                    │  │  /api/v1/scripts                     │
│  - aiGenerationLimiter (15/15m)      │  │  - aiGenerationLimiter (15/15m)      │
│  - validateResearchInput             │  │  - validateScriptInput               │
└──────────────────┬───────────────────┘  └──────────────────┬───────────────────┘
                   │                                         │
        ┌──────────┴──────────┐                              │
        ▼                     ▼                              ▼
┌──────────────┐      ┌──────────────┐             ┌─────────────────────┐
│ Tavily API   │      │ Gemini Model │             │ Pinecone Vector DB  │
│ (Web Search) │      │ Synthesis    │             │ (or Local Chunks)   │
└──────────────┘      └──────────────┘             └──────────┬──────────┘
        │                     │                               │
        └──────────┬──────────┘                               ▼
                   ▼                               ┌─────────────────────┐
┌──────────────────────────────────────┐           │ Gemini Model        │
│ Ephemeral JSON Dossier               │           │ Script Generation   │
│ (Client Zustand Store)               │           └──────────┬──────────┘
└──────────────────┬───────────────────┘                      │
                   ▼                                          ▼
┌──────────────────────────────────────┐           ┌─────────────────────┐
│ PDFKit Streaming Exporter            │           │ 3-Part Hinglish     │
│ (No temp files on disk)              │           │ Voiceover Script    │
└──────────────────────────────────────┘           └─────────────────────┘
```

---

## 4. Frontend Architecture

### 4.1 Component & View Hierarchy
- `App.jsx`: SPA router driven by browser History API (`popstate`, `pushState`) without heavy external router dependencies.
  - `LandingView.jsx`: High-impact stadium hero, value proposition, feature breakdown, social proof.
  - `EngineHubView.jsx`: Interactive visual selector between Engine 01 (Research) and Engine 02 (Script).
  - `ResearchWorkspaceView.jsx`: Two-panel interactive research laboratory with query builder, multi-hop search parameter tuning, photo still collectors, and full dossier rendering.
  - `ScriptWorkspaceView.jsx`: Cadence scriptwriting studio with narrative turning point managers, preset library, 3-part teleprompter tabs (Intro, Main, Outro), word count calculators, and style blueprint inspect modal.
  - `PrivacyPolicyView.jsx` & `TermsView.jsx`: Legal documentation ensuring compliance.
  - `NotFoundView.jsx`: Graceful 404 handler for invalid routes.

### 4.2 State Management
- State is decoupled into isolated Zustand stores:
  - `useResearchStore.js`: Holds active research topic, focus angles, dossier output, loading state, error objects, and export state.
  - `useScriptStore.js`: Holds script generation parameters, generated 3-part script, word counts, style matches, loading, and error states.
- Themes are managed through `ThemeContext.jsx` with full dark/light CSS variable binding persisted in `localStorage`.

### 4.3 Error Normalization & UI Resilience
- `frontend/src/services/api.js` provides `normalizeApiError()`:
  - Classifies errors into `QUOTA_EXHAUSTED`, `RATE_LIMITED`, `AUTH_FAILURE`, `TIMEOUT`, `VALIDATION_ERROR`, and `SERVER_ERROR`.
  - Maps errors directly to human-actionable troubleshooting hints in `ErrorAlertPanel.jsx`.

---

## 5. Backend Architecture

### 5.1 Route & Controller Separation
- `routes/research.routes.js`: Defines `/api/v1/research/generate` and `/api/v1/research/export-pdf`.
- `routes/script.routes.js`: Defines `/api/v1/scripts/generate`.
- `controllers/research.controller.js`: Orchestrates options extraction, agent invocation, and PDF streaming.
- `controllers/script.controller.js`: Orchestrates script prompt construction and LLM execution.
- `server.js`: Central HTTP server handling static asset fallback, SPA catch-all, health probes (`/api/v1/health`, `/api/v1/ready`), and graceful shutdown signals (`SIGTERM`, `SIGINT`).

### 5.2 Middleware Architecture
1. **`validator.js`**: Enforces strict schema constraints, strips control characters, recursively checks against prototype pollution (`__proto__`, `constructor`, `prototype`), and caps array sizes.
2. **`rateLimiter.js`**: Tiered IP throttling using `express-rate-limit`:
   - Global: 120 req / 15 min.
   - AI Generation: 15 req / 15 min.
   - PDF Export: 30 req / 15 min.
3. **`requestLogger.js`**: Generates or validates `X-Request-ID` (UUID or sanitized regex), tracks execution duration via high-resolution `process.hrtime.bigint()`, and logs structured HTTP metrics without leaking headers or credentials.
4. **`errorClassifier.js` & `errorHandler.js`**: Centralized error interceptor that maps raw upstream AI errors into clean HTTP status codes and actionable client diagnostics.

---

## 6. Database & Persistence Architecture

- **Primary Database Model:** CricScript AI is **Stateless by Design**.
- **User Accounts / Relational Data:** None. No MySQL, PostgreSQL, or MongoDB instance is connected or required.
- **Vector Database (Pinecone Serverless):**
  - Index Name: `cricscript-rag` (or `cricscript-style-vault`).
  - Metric: Cosine similarity on 768-dimensional embeddings.
  - Purpose: Read-only stylistic exemplar lookup. Retrieves cadence structures from 100+ past match scripts.
  - Resilience Fallback: When Pinecone is unconfigured or unreachable, `backend/scriptAgent/pinecone.retriever.js` seamlessly executes keyword scoring against local chunks in `backend/data/processed-chunks/all-chunks.json`.

---

## 7. Authentication, Authorization & Identity Model

- **Zero-Identity Architecture:**
  - No user registration, passwords, email verification, or multi-factor authentication.
  - No session cookies, session stores, or JWT tokens.
  - No Cross-User Data Access (IDOR) is possible because there are no user IDs, private stored records, or persistent tenant databases.
- **API Key Security:**
  - Upstream credentials (`GEMINI_API_KEY`, `TAVILY_API_KEY`, `PINECONE_API_KEY`) are kept exclusively on the backend in environment variables.
  - No secret keys are embedded in frontend source code or transmitted to the client.

---

## 8. External API & Service Integrations

1. **Google Gemini GenAI API (`@google/genai`):**
   - Candidate model failover chain: `gemini-flash-lite-latest`, `gemini-3.5-flash-lite`, `gemini-2.5-flash`, `gemini-2.0-flash`, `gemini-1.5-flash`, `gemini-1.5-pro`, `gemini-3.8-flash`.
   - Timeout: 40 seconds per candidate with `Promise.race`.
   - Progressive JSON repair: Automatic closure of unclosed braces/quotes for long outputs.
2. **Tavily Search API (`https://api.tavily.com/search`):**
   - AI-optimized search queries targeting cricket statistics, match reports, quotes, and pitch reports.
   - 15-second timeout with fallback to empty search results.
3. **Pinecone Serverless:**
   - Vector querying for style exemplars with local fallback.

---

## 9. Deployment & Infrastructure Architecture

### 9.1 Unified Single-Service Deployment (Render)
- Repository contains a unified root `package.json` that builds the Vite frontend (`frontend/dist`) and launches the Express backend (`backend/server.js`).
- Express serves `frontend/dist` statically at `/` while routing API requests at `/api/v1/*`.
- Benefits: Zero CORS issues in production, single domain, zero latency overhead from cross-service network hops.

### 9.2 Alternative Dual-Deployment (Vercel + Render)
- Frontend deployed to Vercel with `vercel.json` rewrites and security headers.
- Backend deployed to Render as an API web service.
- Dynamic CORS origin allowlist supports configured `FRONTEND_URL` and `ALLOWED_ORIGINS`.

---

## 10. Technical Debt & Architectural Risk Assessment

During Stage 1 inspection, the following technical debt and risks were identified:

1. **Information Disclosure in Logging (Medium):**
   - In `backend/server.js` (lines 254-255), `sanitizedGeminiKey.slice(0, 6)` prints the initial characters of the Gemini and Tavily API keys to stdout. In production logs, key prefixes should never be printed.
2. **Gitignore / Public Asset Inconsistency (Medium):**
   - The root `.gitignore` contains `*.txt` on line 42, which unintentionally causes `frontend/public/robots.txt` to be ignored by Git. A fresh clone will not deploy `robots.txt`.
3. **Missing Automated Test Suite (High):**
   - Neither backend nor frontend contains an automated test framework or test files. CI only checks syntax (`node --check server.js`) and linter (`oxlint`).
4. **PDFKit Stream Error Handling (Low/Medium):**
   - In `backend/services/pdf.service.js`, `doc.pipe(res)` is initiated without an explicit `.on('error')` handler on the `doc` stream instance.
5. **Dynamic Regex Compilation in CORS Delegate (Low):**
   - `backend/server.js` dynamically compiles a new `RegExp` for each incoming request matching wildcard origins (`*.onrender.com`, `*.vercel.app`). Pre-compiling regexes avoids garbage collection overhead under high RPS.
6. **Backend CSP Header Configuration (Low):**
   - Helmet has `contentSecurityPolicy: false` on the backend under the assumption that Vercel or HTML meta tags handle CSP. For unified Render deployments, Content-Security-Policy should be actively configured on Express static serving.
7. **Missing Monorepo Root Lockfile (Low):**
   - Root directory contains `package.json` without `package-lock.json`, causing `npm audit` in root to exit with `ENOLOCK`.

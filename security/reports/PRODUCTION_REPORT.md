# Production Configuration & Deployment Audit
**Project:** CricScript AI / CricPitch  
**Auditor:** DevOps & Infrastructure Architect  
**Date:** November 2026  
**Status:** Production Ready  

---

## 1. Hosting & Deployment Topologies

CricScript AI is configured for two distinct deployment topologies, with **Unified Single-Service Deployment** designated as the recommended production architecture:

### 1.1 Architecture 1: Unified Single-Service Deployment (Render - Recommended)
- **Service Type:** Web Service running Node.js.
- **Specification:** Managed via [`render.yaml`](file:///render.yaml).
- **Build Command:**
  ```bash
  npm --prefix frontend install && npm --prefix frontend run build && npm --prefix backend install --omit=dev
  ```
- **Start Command:**
  ```bash
  node backend/server.js
  ```
- **Port & Host:** Binds to `0.0.0.0` on `$PORT` (Render defaults to 10000).
- **Zero-CORS Advantage:** Both frontend SPA and API endpoints originate from the exact same origin (`https://cricscript-ai-backend.onrender.com`).
- **Health Check Path:** `/api/v1/health` (verified by Render deployment orchestrator).

### 1.2 Architecture 2: Dual Deployment (Vercel Frontend + Render Backend)
- **Frontend:** Vercel Static Deployment via [`vercel.json`](file:///vercel.json).
  - Handles client routing rewrites to `/index.html`.
  - Configures strict CSP and Cache-Control headers on static assets (`max-age=31536000, immutable`).
- **Backend:** Express API Web Service on Render.
  - Dynamically permits the Vercel frontend origin via `FRONTEND_URL` or `ALLOWED_ORIGINS`.

---

## 2. Environment Variable & Secret Governance

| Variable Name | Environment | Required | Secret Sensitivity | Description |
| :--- | :---: | :---: | :---: | :--- |
| `NODE_ENV` | Production | Yes | Public | Set to `production`. |
| `PORT` | Production | No | Public | Injected automatically by hosting provider. |
| `GEMINI_API_KEY` | Backend | **Yes** | **Critical Secret** | Google AI Studio key powering synthesis & script agents. |
| `GEMINI_API_KEY_RESEARCH` | Backend | Optional | **Critical Secret** | Optional fallback secondary Gemini key. |
| `TAVILY_API_KEY` | Backend | **Yes** | **High Secret** | Tavily search API key for live multi-hop research. |
| `PINECONE_API_KEY` | Backend | Optional | Medium Secret | Pinecone vector DB key for cloud style vault. |
| `PINECONE_INDEX_NAME` | Backend | Optional | Public | Defaults to `cricscript-rag`. |
| `FRONTEND_URL` | Backend | Dual-Deploy | Public | Whitelists Vercel domain in CORS when not in unified mode. |
| `VITE_API_BASE_URL` | Frontend | Dual-Deploy | Public | Points Vite client to remote backend in dual-deploy mode. |

**Audit Verifications:**
1. Both `.env` and `backend/.env` are in `.gitignore`.
2. Zero secret keys exist in git history or frontend dist assets.
3. Server startup logs confirm key configuration using boolean `YES`/`NO` without character slicing.

---

## 3. Reverse Proxy & Network Configuration

- **Proxy Trust (`app.set('trust proxy', 1)`):** Accurately captures real client IPs from Cloudflare, Render, or Vercel `x-forwarded-for` headers, preventing rate limiter IP masking.
- **Payload Limits:** Body parser enforces `150kb` JSON limit to safeguard against large payload resource starvation.
- **Graceful Shutdown:** `SIGTERM` and `SIGINT` handlers ensure zero connection truncation during rolling container upgrades.

---

## 4. Continuous Integration & Quality Gate (`.github/workflows/ci.yml`)

The repository CI workflow enforces a two-job matrix on every push and pull request:
1. **`backend-gate`:**
   - Installs dependencies with `npm ci`.
   - Executes dependency security audit: `npm audit --audit-level=high`.
   - Validates server syntax: `node --check server.js`.
   - **Executes 39 automated backend and integration tests:** `npm test`.
2. **`frontend-gate`:**
   - Installs dependencies with `npm ci`.
   - Executes dependency security audit: `npm audit --audit-level=high`.
   - Performs Rust-based linter verification: `npm run lint` (Oxlint).
   - **Executes 18 automated frontend tests:** `npm test`.
   - Compiles production bundle: `npm run build` (asserts 0 build errors).

---

## 5. Backup, Disaster Recovery & High Availability

- **Data Minimization:** No user databases or historical interaction logs exist on the server.
- **Disaster Recovery RTO / RPO:**
  - Recovery Time Objective (RTO): `< 2 minutes` (time required to redeploy container from git).
  - Recovery Point Objective (RPO): `0 seconds` (stateless architecture stores no user state on server).
- **Multi-Region Failover:** Can be deployed across multiple Render or AWS regions simultaneously without cross-region database replication complexities.

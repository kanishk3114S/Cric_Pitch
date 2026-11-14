# Backend Engineering & Code-Quality Audit
**Project:** CricScript AI / CricPitch  
**Runtime:** Node.js v22 (ES Modules) + Express.js v4  
**Auditor:** Senior Backend Architect & DevOps Engineer  
**Date:** November 2026  
**Status:** Audit Complete  

---

## 1. Architecture & Middleware Pipeline

The Express backend acts as a stateless, high-resilience gateway between the React client and upstream AI/search services.

### Request Middleware Flow:
1. `app.set('trust proxy', 1)`: Enables accurate IP tracking through Render, Cloudflare, or Vercel edge proxies.
2. `app.disable('x-powered-by')`: Removes server technology fingerprinting.
3. `helmet(...)`: Applies transport security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `HSTS`).
4. `cors(corsOptionsDelegate)`: Handles Origin allowlisting, rejects unauthorized hosts, and returns `credentials: false`.
5. `requestLogger`: Assigns or validates `X-Request-ID` and logs structured request latency.
6. `express.json({ limit: '150kb' })`: Prevents memory exhaustion attacks via large JSON payloads.
7. `globalLimiter`: 120 req / 15 min general guardrail.
8. Route-specific limiters & validators (`aiGenerationLimiter`, `pdfExportLimiter`, `validateResearchInput`, `validateScriptInput`, `validatePdfExportInput`).
9. Controller invocation & response dispatch.
10. `errorHandler`: Centralized error classification and JSON error formatting.

---

## 2. API Surface & Route Validation

| Route | Method | Middleware | Controller Handler | Purpose |
| :--- | :---: | :--- | :--- | :--- |
| `/api/v1/health` | GET | None | Inline | Liveness probe returning uptime & service name |
| `/api/v1/ready` | GET | None | Inline | Readiness probe checking AI key presence |
| `/api/v1/research/generate` | POST | `aiGenerationLimiter`, `validateResearchInput` | `generateResearch` | Multi-hop cricket web research & dossier generation |
| `/api/v1/research/export-pdf`| POST | `pdfExportLimiter`, `validatePdfExportInput` | `exportResearchPDF` | Streams research dossier as high-contrast A4 PDF |
| `/api/v1/scripts/generate` | POST | `aiGenerationLimiter`, `validateScriptInput` | `generateScriptController` | Cadence-RAG Hinglish script generation |
| `/api`, `/api/*` | ALL | None | Inline | Unmatched API 404 handler returning JSON |
| `/*` | GET | None | Inline | Serves compiled Vite SPA index.html for client routing |

---

## 3. Resilience, Fault Tolerance & Upstream AI Handling

### 3.1 Multi-Candidate Model Failover Chain
Both `gemini.client.js` and `script.agent.js` implement an 8-stage candidate model failover sequence:
`gemini-flash-lite-latest` -> `gemini-3.5-flash-lite` -> `gemini-2.5-flash` -> `gemini-2.0-flash` -> `gemini-1.5-flash` -> `gemini-1.5-pro` -> `gemini-3.8-flash` -> `gemini-flash-latest`.
- **40-Second Failover Timeout:** Wrapped in `Promise.race` to prevent hung sockets if an upstream model stalls.
- **Failover Eligibility:** Immediate stop on authentication errors (401/403); automatic failover on 404, 429, 503, 504, or network timeouts.
- **Progressive JSON Repair:** Employs multi-pass bracket matching and quote closure for responses truncated near token limits.

### 3.2 PDFKit Streaming Architecture
- `backend/services/pdf.service.js` streams directly into the Express `res` object via `doc.pipe(res)`.
- Eliminates temporary file creation on disk, preventing storage leaks and multi-tenant file collision vulnerabilities.
- Document contains dynamic multi-page numbering, high-contrast Lord's Turf Green & Amber theme, and clean visual typography.

### 3.3 Graceful Process Termination
- Listens for `SIGTERM` and `SIGINT` signals.
- Initiates `server.close()` allowing existing in-flight requests to complete.
- Implements 10-second unref timeout to prevent zombie processes during container redeployments.

---

## 4. Discovered Backend Vulnerabilities & Technical Debt

1. **Information Disclosure in Startup Logging (Medium):**
   - Lines 254-255 in `server.js` print key prefixes (`sanitizedGeminiKey.slice(0, 6)`). Must be removed.
2. **Missing PDFStream Error Listener (Medium):**
   - If an error occurs on the `PDFDocument` instance during streaming, unhandled event can crash the process. An explicit `doc.on('error', ...)` handler must be added.
3. **CORS Regex Compilation Overhead (Low):**
   - Dynamic regex creation inside `corsOptionsDelegate` should be memoized for performance.
4. **Missing Production CSP on Express Static Serving (Medium):**
   - When serving the unified frontend on Render, Helmet currently disables CSP. A proper CSP should be enforced for unified hosting.

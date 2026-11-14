# Prioritized Remediation Plan
**Application:** CricScript AI / CricPitch  
**Lead:** Senior Full-Stack Security & QA Architect  
**Status:** In Progress — Active Execution  

---

## 1. Prioritized Remediation Matrix

| Task ID | Component | Vulnerability / Issue | Severity | Proposed Fix | Verification Method |
| :---: | :--- | :--- | :---: | :--- | :--- |
| **SEC-01** | `backend/server.js` | API key prefix logging (`.slice(0, 6)`) | **Medium** | Replace with boolean presence checks (`YES` / `NO`), logging zero key characters. | Terminal startup check; regex log inspection. |
| **SEC-02** | `backend/server.js` | Missing backend CSP in unified Render mode | **Medium** | Configure Helmet CSP with strict directives (`default-src 'self'`, `font-src`, `connect-src`, `img-src`, `media-src`). | Header assertion in integration tests. |
| **SEC-03** | `backend/server.js` | Broad wildcard CORS on multi-tenant hosts | **Medium** | Tighten CORS to exact host matching, explicit `FRONTEND_URL` / `ALLOWED_ORIGINS`, and memoized regex. | CORS unit and integration tests. |
| **SEC-04** | `backend/services/pdf.service.js` | PDFKit stream unhandled error | **Medium** | Attach `doc.on('error', ...)` handler and handle response stream cleanup. | Unit test simulating stream fault. |
| **SEC-05** | `.gitignore` | `robots.txt` gitignore suppression | **Low** | Add `!frontend/public/robots.txt` exclusion rule to root `.gitignore`. | `git check-ignore` verification. |
| **SEC-06** | `frontend/vite.config.js` | Implicit source map configuration | **Low** | Explicitly set `build: { sourcemap: false }`. | `npm run build` inspect `dist/assets/`. |
| **SEC-07** | `package.json` | Root monorepo audit and test script | **Low** | Add `audit`, `test`, `test:backend`, `test:frontend` scripts in root `package.json`. | Run `npm run test` and `npm run audit`. |
| **TEST-01**| `backend/test/` | Missing backend automated test suite | **High** | Implement comprehensive Node.js native test suite (`node --test`) covering API routes, middleware, validation, error classification, and PDF generation. | `node --test` execution and report. |
| **TEST-02**| `frontend/src/__tests__/`| Missing frontend automated test suite | **High** | Implement frontend unit and component tests verifying Zustand stores, API error normalization, and views. | Test execution and report. |
| **TEST-03**| `test/integration/` | Missing integration / smoke tests | **High** | Implement full-stack integration tests asserting health probes, rate limiting, and CORS behavior against live Express instance. | Automated test suite execution. |

---

## 2. Execution Phases

### Phase 1: Security Hardening & Bug Fixes (SEC-01 through SEC-07)
1. Sanitize startup logging in `backend/server.js`.
2. Configure production Helmet Content-Security-Policy on backend.
3. Harden CORS origin evaluation and regex memoization.
4. Add safety error handling in `backend/services/pdf.service.js`.
5. Whitelist `!frontend/public/robots.txt` in `.gitignore`.
6. Explicitly set `sourcemap: false` in `frontend/vite.config.js`.
7. Wire root orchestrator scripts in `package.json`.

### Phase 2: Testing Infrastructure & Test Suite Buildout (TEST-01 through TEST-03)
1. Build comprehensive backend test suite (`backend/test/`).
2. Build frontend service, store, and component test suite.
3. Build end-to-end integration test suite.
4. Wire tests into `.github/workflows/ci.yml`.

### Phase 3: Code Quality, Performance & Verification
1. Run Oxlint and backend tests.
2. Verify production build and asset bundles.
3. Generate detailed reports for Frontend, Backend, Testing, Performance, and Production.

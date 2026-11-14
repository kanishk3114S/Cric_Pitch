# Automated Security Scan Results
**Project:** CricScript AI / CricPitch  
**Scan Engine:** npm audit, Git log regex scan, Oxlint Static Analysis, HTTP Header Inspection  
**Date:** November 2026  
**Auditor:** Application Security Lead  

---

## 1. Summary of Scan Results

| Security Control | Tool / Method | Target | Result | Status |
| :--- | :--- | :--- | :--- | :---: |
| **Dependency Vulnerabilities (Backend)** | `npm audit` | `backend/package.json` | 0 vulnerabilities found | ✅ PASS |
| **Dependency Vulnerabilities (Frontend)**| `npm audit` | `frontend/package.json`| 0 vulnerabilities found | ✅ PASS |
| **Secret Scanning (Git History)** | `git log -p -G` | Git commit history | 0 secret matches (`AIza`, `tvly-`, `pcsk_`) | ✅ PASS |
| **Secret Scanning (Frontend Dist)** | Regex scan | `frontend/dist/assets/`| 0 secret strings exposed | ✅ PASS |
| **Static Code Analysis (SAST)** | `oxlint` (Rust-based) | `frontend/` (30 files) | 0 warnings, 0 errors | ✅ PASS |
| **Syntax & Compilation** | `node --check` | `backend/server.js` | Clean syntax, 0 errors | ✅ PASS |
| **Prototype Pollution** | Native integration test | `/api/v1/*` routes | Successfully blocked with HTTP 400 | ✅ PASS |
| **CORS Policy Enforcement** | Live HTTP probe | `/api/v1/health` | Foreign origins rejected (`Origin: null`) | ✅ PASS |
| **HTTP Security Headers** | Live HTTP probe | Express Server | nosniff, SAMEORIGIN, CSP present | ✅ PASS |

---

## 2. Dependency Vulnerability Output

### Backend Audit (`npm --prefix backend audit`)
```
found 0 vulnerabilities
```

### Frontend Audit (`npm --prefix frontend audit`)
```
found 0 vulnerabilities
```

---

## 3. Secret Leak Scan Output

Git commits were searched for known provider API key prefixes:
1. Google AI Studio keys (`AIza...`):
   ```bash
   git log -p -G "AIza"
   # Output: 0 commits matching
   ```
2. Tavily Search keys (`tvly-...`):
   ```bash
   git log -p -G "tvly-"
   # Output: 0 commits matching
   ```
3. Pinecone keys (`pcsk_...`):
   ```bash
   git log -p -G "pcsk_"
   # Output: 0 commits matching
   ```

Compiled frontend assets (`frontend/dist/assets/`) were scanned:
```bash
Select-String -Path "frontend\dist\assets\*.js" -Pattern "AIza|tvly-|pcsk_"
# Output: 0 matches
```

---

## 4. Source Map Exposure Audit

Compiled asset directory inspection (`frontend/dist/assets/`):
- `dist/assets/index-1L6UVipU.css` (70.34 kB)
- `dist/assets/rolldown-runtime-XKyaHtl9.js` (0.72 kB)
- `dist/assets/animation-vendor-HPtay4w-.js` (145.40 kB)
- `dist/assets/index-C7CRDiAd.js` (197.57 kB)
- `dist/assets/react-vendor-DMDsmQPc.js` (210.54 kB)

**Result:** Zero `.map` source map files were emitted to the output directory. `sourcemap: false` is explicitly enforced in `frontend/vite.config.js`.

---

## 5. Security Header Validation

Captured response headers from `GET /api/v1/health`:
- `x-content-type-options`: `nosniff`
- `x-frame-options`: `SAMEORIGIN`
- `content-security-policy`: `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: https: blob:; media-src 'self' https://d8j0ntlcm91z4.cloudfront.net data:; connect-src 'self' http://localhost:5000 http://127.0.0.1:5000 https:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`
- `x-request-id`: UUID v4 or sanitized incoming trace ID
- `x-powered-by`: Header suppressed (disabled)

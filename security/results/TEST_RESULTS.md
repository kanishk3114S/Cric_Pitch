# Automated Test Execution Results
**Application:** CricScript AI / CricPitch  
**Execution Environment:** Node.js v22.19.0 on Windows 11 (x64)  
**Executed At:** November 2026  
**Exit Code:** 0 (All Suites Passed)  

---

## 1. Test Summary

```
================================================================================
TOTAL TESTS RUN:       57
PASSED:                57 (100%)
FAILED:                 0 (0%)
CANCELLED / SKIPPED:    0 (0%)
TOTAL TEST SUITES:     18
TOTAL DURATION:        ~3.5 seconds
================================================================================
```

---

## 2. Backend Suite Execution Log (`npm --prefix backend test`)

```
TAP version 13
# Subtest: Agent Logic & Fallback Resilience Suite
    # Subtest: JSON Extraction and Repair Algorithms
        ok 1 - extracts JSON cleanly from markdown code blocks
        ok 2 - extracts JSON wrapped in conversational LLM commentary
        ok 3 - repairs truncated JSON where closing braces were cut off
    ok 1 - JSON Extraction and Repair Algorithms
    # Subtest: Local Exemplar Keyword Scoring Algorithm
        ok 1 - ranks relevant cricket chunks ahead of irrelevant chunks
    ok 2 - Local Exemplar Keyword Scoring Algorithm
ok 1 - Agent Logic & Fallback Resilience Suite

# Subtest: Full-Stack API Integration & Security Suite
    ok 1 - GET /api/v1/health returns 200 with service metadata
    ok 2 - GET /api/v1/ready returns structured readiness checks
    ok 3 - enforces Helmet security headers on API responses
    ok 4 - attaches and traces X-Request-ID across the request lifecycle
    ok 5 - handles CORS allowed development origin correctly
    ok 6 - handles CORS precompiled wildcard domain correctly (*.onrender.com)
    ok 7 - rejects unauthorized foreign origin under CORS policy
    ok 8 - returns structured 404 JSON on unmatched API routes
    ok 9 - POST /api/v1/research/generate validates missing topic with 400
    ok 10 - POST /api/v1/scripts/generate validates missing topic with 400
    ok 11 - POST /api/v1/research/export-pdf rejects missing dossier with 400
    ok 12 - blocks prototype pollution payloads on API endpoints with 400
ok 2 - Full-Stack API Integration & Security Suite

# Subtest: Error Classifier Suite
    ok 1 - classifies 429 quota exhaustion errors correctly
    ok 2 - classifies transient rate limit errors correctly
    ok 3 - classifies 401 authentication failures correctly
    ok 4 - classifies timeouts and connection aborts
    ok 5 - classifies 400 validation errors
    ok 6 - parses embedded JSON error payloads from upstream APIs
    ok 7 - handles unknown generic errors with graceful 500 fallback
ok 3 - Error Classifier Suite

# Subtest: PDF Service & Streaming Suite
    ok 1 - streams a complete, valid PDF binary with headers and page content
    ok 2 - handles sparse or minimal dossier structures without crashing
ok 4 - PDF Service & Streaming Suite

# Subtest: Input Validation Middleware Suite
    # Subtest: validateResearchInput
        ok 1 - accepts valid topic and options
        ok 2 - rejects missing or empty topic
        ok 3 - rejects topic shorter than 3 characters
        ok 4 - rejects topic longer than 300 characters
        ok 5 - rejects more than 8 preContext angles
        ok 6 - rejects invalid researchLength range
        ok 7 - blocks prototype pollution payload
    ok 1 - validateResearchInput
    # Subtest: validateScriptInput
        ok 1 - accepts valid script parameters
        ok 2 - rejects non-array keyPoints
        ok 3 - rejects more than 10 keyPoints
        ok 4 - rejects keyPoint exceeding 350 characters
    ok 2 - validateScriptInput
    # Subtest: validatePdfExportInput
        ok 1 - accepts valid dossier object
        ok 2 - rejects missing or empty dossier
        ok 3 - rejects dossier missing topic
    ok 3 - validatePdfExportInput
ok 5 - Input Validation Middleware Suite

1..5
# tests 39
# suites 10
# pass 39
# fail 0
# duration_ms 2679
```

---

## 3. Frontend Suite Execution Log (`npm --prefix frontend test`)

```
TAP version 13
# Subtest: Frontend API Service & Error Normalization Suite
    ok 1 - normalizes 429 quota exhaustion response into structured ApiError
    ok 2 - normalizes network connection failure into descriptive NetworkError
    ok 3 - normalizes client-side timeout into TimeoutError
    ok 4 - normalizes 400 validation errors and marks them non-retryable
ok 1 - Frontend API Service & Error Normalization Suite

# Subtest: Frontend SPA Routing & Presets Suite
    # Subtest: View Mapping from URL Path
        ok 1 - maps root and /home to landing view
        ok 2 - maps /hub to hub view
        ok 3 - maps /research and /script to workspace views
        ok 4 - maps /privacy and /terms to legal views
        ok 5 - maps unknown routes to 404 view
    ok 1 - View Mapping from URL Path
    # Subtest: Path Generation from View Key
        ok 1 - returns exact corresponding URL paths for all views
    ok 2 - Path Generation from View Key
    # Subtest: Script Presets Integrity
        ok 1 - verifies all 4 curated presets have valid titles and non-empty points
    ok 3 - Script Presets Integrity
ok 2 - Frontend SPA Routing & Presets Suite

# Subtest: Frontend Zustand State Stores Suite
    # Subtest: useResearchStore
        ok 1 - initializes with empty state
        ok 2 - sets loading state correctly
        ok 3 - saves dossier and clears loading & error states
        ok 4 - records errors and clears loading state
        ok 5 - resets state completely
    ok 1 - useResearchStore
    # Subtest: useScriptStore
        ok 1 - initializes with empty state
        ok 2 - saves script output and clears loading
    ok 2 - useScriptStore
ok 3 - Frontend Zustand State Stores Suite

1..3
# tests 18
# suites 8
# pass 18
# fail 0
# duration_ms 907
```

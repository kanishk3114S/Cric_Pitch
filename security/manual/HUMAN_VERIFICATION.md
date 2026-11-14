# Human Verification & Manual Review Checklist
**Project:** CricScript AI / CricPitch  
**Target:** DevOps & Engineering Leadership  
**Date:** November 2026  

---

## 1. Overview

While all automated tests (57 tests), security header evaluations, vulnerability scans, and bundle builds pass with 100% success, the following operational and third-party account configurations require human verification.

---

## 2. Third-Party Provider Quota & Key Verification

### 2.1 Google AI Studio (Gemini API)
- [ ] Log in to [Google AI Studio](https://aistudio.google.com/) or Google Cloud Console.
- [ ] Confirm `GEMINI_API_KEY` is active and billed or has sufficient free-tier quota.
- [ ] Confirm access to the candidate models:
  - `gemini-2.5-flash`
  - `gemini-3.5-flash-lite`
  - `gemini-3.8-flash`
- [ ] Verify that Google Cloud API restrictions (IP allowlist or HTTP referrer restrictions) do not block requests from Render cloud IP ranges.

### 2.2 Tavily Search API
- [ ] Log in to [Tavily Dashboard](https://app.tavily.com/).
- [ ] Confirm `TAVILY_API_KEY` has active monthly search credits (minimum 1,000 monthly credits recommended for regular research workloads).
- [ ] Test a sample query in the Tavily playground.

### 2.3 Pinecone Serverless (Optional Cloud Vector DB)
- [ ] If using Cloud Pinecone rather than the built-in local style archive fallback:
  - [ ] Log in to [Pinecone Console](https://app.pinecone.io/).
  - [ ] Confirm index `cricscript-rag` exists with 768 dimensions and Cosine metric.
  - [ ] Confirm `PINECONE_API_KEY` is generated and entered into Render dashboard environment variables.

---

## 3. Render Hosting & Environment Configuration

### 3.1 Service Settings on Render Dashboard
- [ ] Go to [Render Dashboard](https://dashboard.render.com/) -> Select `cricscript-ai-studio`.
- [ ] Confirm **Root Directory** is empty (defaults to project root).
- [ ] Confirm **Build Command**:
  ```bash
  npm --prefix frontend install && npm --prefix frontend run build && npm --prefix backend install --omit=dev
  ```
- [ ] Confirm **Start Command**:
  ```bash
  node backend/server.js
  ```
- [ ] Confirm **Health Check Path**: `/api/v1/health`.
- [ ] Confirm the following Environment Variables are configured:
  - `NODE_ENV` = `production`
  - `GEMINI_API_KEY` = `[Your secret Gemini API Key]`
  - `TAVILY_API_KEY` = `[Your secret Tavily API Key]`

---

## 4. Custom Domain & DNS Configuration (Optional)
- [ ] If pointing a custom domain (e.g. `https://cricpitch.com`):
  - [ ] Add CNAME pointing to `[your-service].onrender.com`.
  - [ ] Verify Render automatically provisions Let's Encrypt TLS certificate.
  - [ ] Add custom domain to `ALLOWED_ORIGINS` in Render environment settings if separating frontend and backend.

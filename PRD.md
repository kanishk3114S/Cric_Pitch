# Product Requirements Document (PRD) & Technical Architecture Blueprint

**Project Name:** CricScript AI — Agentic Cricket Research & Personal Cadence-RAG Scriptwriting Studio  
**Document Version:** 2.0.0-STATELESS  
**Author:** Principal AI Systems Architect & Senior MERN/GenAI Engineer  
**Status:** Approved for Implementation  
**Last Updated:** October 2026  

---

## 1. Executive Summary & System Architecture

### 1.1 Problem Statement & Architectural Pivot
Modern generative AI platforms (ChatGPT, Claude, Gemini) default to generic, expository, and academic prose when tasked with sports commentary. They lack the breath pacing, dramatic staccato pauses, and narrative timing required by professional cricket voiceover artists and documentary filmmakers.

In **CricScript AI v2.0**, we eliminate the unnecessary baggage of traditional multi-tenant SaaS (no user authentication, no database bloat). The application is engineered as a **Stateless, Utility-First Creator Studio**:
1. **Zero-Friction Access (No Authentication):** Creators can immediately research topics, upload reference style scripts, and generate production scripts without registration, login barriers, or session tokens.
2. **Lean, Single-Database Footprint (Pinecone Serverless Only):** The backend does **not** persist research dossiers or generated scripts in MongoDB or SQL. Generated outputs are ephemeral and streamed directly back to the client, where users can download them on demand as formatted **PDF**, **Markdown**, or **TXT** files.
3. **Decoupled Style-Vault Vector Store:** Pinecone Serverless is the **sole persistent database** in the entire system. It acts exclusively as a high-dimensional semantic style vault storing 768-dimensional cadence chunks derived from 100–120 reference cricket scripts.
4. **Dynamic Video Production Settings System:** Creators configure target video format (e.g., YouTube Deep-Dive, Short-form/Reels, Tactical Analysis), target duration, pacing, and narrative structure before generation.

---

### 1.2 System Architecture Overview

```
                                      ┌─────────────────────────────────────────────────────────┐
                                      │                      CLIENT LAYER                       │
                                      │        React 18 + Vite + Tailwind CSS + Zustand         │
                                      │                                                         │
                                      │  - Video Settings Panel (Format, Length, Script Type)  │
                                      │  - Research Dossier Viewer & PDF/MD Exporter            │
                                      │  - Teleprompter Script View with [pause] Highlights     │
                                      │  - Visual Storyboard Gallery (FLUX.1-schnell frames)    │
                                      └────────────────────────────┬────────────────────────────┘
                                                                   │ HTTP / REST (Stateless Payloads)
                                                                   ▼
┌────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                                   EXPRESS.JS STATELESS SERVICE LAYER                                                   │
│                                                                                                                                        │
│  [CORS: Open/Configured] ─── [Helmet Security] ─── [Joi Payload Validators] ─── [Central Error Handler]                              │
│                                                                                                                                        │
│  ┌────────────────────────────────────────────────────────────────┐  ┌──────────────────────────────────────────────────────────────┐  │
│  │               ENGINE 1: DEEP RESEARCH PIPELINE                 │  │             ENGINE 2: CADENCE-RAG & STORYBOARD               │  │
│  │                                                                │  │                                                              │  │
│  │  Topic + User Context Notes                                    │  │  In-Memory Research Dossier + Video Settings + Directorial   │  │
│  │       │                                                        │  │       │                                                      │  │
│  │       ▼                                                        │  │       ▼                                                      │  │
│  │  Tavily / Serper Search API                                    │  │  Pinecone Vector Query ($match: sectionType)                 │  │
│  │       │ (Multi-hop live match & historical data)               │  │       │ (Cosine Similarity on 768-dim style chunks)          │  │
│  │       ▼                                                        │  │       ▼                                                      │  │
│  │  Cloud LLM Synthesis (Gemini 2.5 / Groq)                       │  │  Cloud LLM Script Generator (Gemini 2.5 / Groq)                  │  │
│  │       │ (Strict grounding, zero RAG/Pinecone)                  │  │       │ (Enforces cadence + line breaks + visual cues)       │  │
│  │       ▼                                                        │  │       ├─────────────────────────┐                            │  │
│  │  Ephemeral JSON Dossier Output                                 │  │       ▼                         ▼                            │  │
│  │       │                                                        │  │  Structured Script   Hugging Face FLUX.1-schnell             │  │
│  │       ▼                                                        │  │  (Pauses & Cues)                │                            │  │
│  │  PDFKit Streaming Exporter (PDF / MD / TXT)                    │  │                                 ▼                            │  │
│  │                                                                │  │                         Cloudinary CDN (WebP)                │  │
│  └────────────────────────────────────────────────────────────────┘  └──────────────────────────────┬───────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────────────────────────────────────┼──────────────────────────────────┘
                                                                                                      │
                                                                                                      ▼
                                                                                   ┌──────────────────────────────────┐
                                                                                   │       PINECONE SERVERLESS        │
                                                                                   │    (Sole Persistent Database)    │
                                                                                   ├──────────────────────────────────┤
                                                                                   │ - Index: `cricscript-style-vault`│
                                                                                   │ - Dim: 768 (`gemini-embedding-2`) │
                                                                                   │ - Metric: Cosine                 │
                                                                                   │ - Stores author's 100-120 past   │
                                                                                   │   cricket scripts broken into    │
                                                                                   │   cadence & pause chunks         │
                                                                                   └──────────────────────────────────┘
```

---

### 1.3 Data-Flow Architecture Diagrams

#### Engine 1: Deep Research & Instant Document Export
```mermaid
sequenceDiagram
    autonumber
    actor Creator as Creator / Client UI
    participant Express as Express.js Router (/api/v1/research)
    participant SearchService as Live Search Agent (Tavily/Serper)
    participant CloudLLM as Cloud LLM (Gemini 2.5 / Groq)
    participant PDFEngine as PDFKit / Export Service

    Creator->>Express: POST /api/v1/research/generate { topic, userContext, searchDepth }
    Express->>SearchService: Execute Multi-Hop Cricket Web Search
    SearchService-->>Express: Verified Match Stats, Pitch Reports & Articles
    Express->>CloudLLM: Prompt with [User Context + Web Results + JSON Schema]
    Note over CloudLLM: Zero RAG / Zero Vector DB — Strict Fact Grounding
    CloudLLM-->>Express: Validated Dossier JSON (Chronology, Tactics, Stats, Quotes)
    Express-->>Creator: 200 OK { dossier: {...} } (Stored in Client Zustand State)

    opt Instant Export to PDF / MD / TXT
        Creator->>Express: POST /api/v1/research/export-pdf { dossier }
        Express->>PDFEngine: Render Stream with Custom Typography & Tables
        PDFEngine-->>Creator: Application/PDF Binary Stream (Direct Download)
    end
```

#### Engine 2: Cadence-RAG, Video Settings & Storyboard Pipeline
```mermaid
sequenceDiagram
    autonumber
    actor Creator as Creator / Client UI
    participant Express as Express.js Router (/api/v1/scripts)
    participant Embedding as Google Gemini (gemini-embedding-2)
    participant Pinecone as Pinecone Serverless
    participant CloudLLM as Cloud LLM (Gemini 2.5 / Groq)
    participant HF as Hugging Face FLUX.1-schnell
    participant Cloudinary as Cloudinary CDN
    participant PDFEngine as PDFKit Storyboard Exporter

    Creator->>Express: POST /api/v1/scripts/generate { researchDossier, videoSettings, userInstructions }
    
    par Query Pinecone Style Vault
        Express->>Embedding: Embed Query Intent via gemini-embedding-2 (768-dim)
        Embedding-->>Express: 768-dim Query Vector
        Express->>Pinecone: Query top-K Hook chunks (filter: { sectionType: 'cold_open_hook' })
        Pinecone-->>Express: Hook Style Chunks (Pacing & Pause Exemplars)
    and Query Breakdown Style
        Express->>Pinecone: Query top-K Breakdown chunks (filter: { sectionType: 'tactical_breakdown' })
        Pinecone-->>Express: Tactical Breakdown Style Chunks
    end

    Express->>CloudLLM: Synthesize: [Style Exemplars] + [Research Dossier] + [Video Settings] + [Instructions]
    Note over CloudLLM: Generates line-by-line script matching target duration with [pause] tags & FLUX prompts
    CloudLLM-->>Express: Validated JSON Scene Array [{ sceneNumber, voiceover, visualCue, hfImagePrompt }]

    loop For Each Scene in Generated Script
        Express->>HF: POST /models/black-forest-labs/FLUX.1-schnell { inputs: hfImagePrompt }
        HF-->>Express: Raw Image Buffer
        Express->>Cloudinary: Upload Buffer (WebP, 1080p)
        Cloudinary-->>Express: Secure CDN URL
    end

    Express-->>Creator: 200 OK { title, videoSettings, scenes: [...] }

    opt Download Storyboard PDF
        Creator->>Express: POST /api/v1/scripts/export-pdf { projectTitle, videoSettings, scenes }
        Express->>PDFEngine: Render 2-Column Script + Storyboard PDF
        PDFEngine-->>Creator: Application/PDF Stream (Direct Download)
    end
```

---

## 2. Complete Tech Stack Specification (Laptop-Friendly)

| Layer | Technology | Version | Rationale & Trade-off Analysis |
| :--- | :--- | :--- | :--- |
| **Frontend Framework** | React + Vite | React 18.3, Vite 5.x | Ultra-fast local development, instant HMR, zero build overhead. |
| **Styling & Icons** | Tailwind CSS + Lucide Icons | Tailwind 3.4+ | Utility-first styling for dark-mode studio teleprompters, dials, and storyboard galleries. |
| **Client State** | Zustand | 4.5+ | Ephemeral in-memory state manager. Holds the active research dossier, video settings, and storyboard scenes without local storage or database sync. |
| **HTTP Client** | Axios | 1.7+ | Clean REST client configured for streaming binary downloads (PDF/MD) and JSON payloads. |
| **Backend Runtime** | Node.js | v22.x LTS | High-throughput asynchronous I/O with native `fetch` and ES Modules. |
| **Web Server Framework**| Express.js | 4.21+ | Lightweight, unopinionated REST API. No database ORM or auth overhead. Fully verifiable via Postman. |
| **Vector DB (Sole DB)**| Pinecone Serverless | `@pinecone-database/pinecone` 3.x | Zero local RAM footprint, serverless AWS `us-east-1` deployment. Dedicated strictly to indexing the 100–120 reference scripts. |
| **Embedding Model** | Google Gemini (`gemini-embedding-2`) | `@google/genai` 1.0+ | 768 dimensions (configured via `outputDimensionality: 768`). Native cloud execution using existing `GEMINI_API_KEY`. Zero local RAM/GPU footprint, state-of-the-art semantic text representation. |
| **Cloud LLM** | Google Gemini 2.5 Flash / Groq Llama-3.3-70B | Cloud REST APIs | High context capacity (1M+ tokens) for deep dossiers, ultra-fast generation (250+ tok/s on Groq), zero local GPU strain. |
| **Web Research API** | Tavily Search API / Serper.dev | REST v1 | Clean, LLM-optimized search results. Returns scraped markdown summaries and verified factual tables instead of raw HTML. |
| **Image Generation** | Hugging Face Inference API (`FLUX.1-schnell`) | REST API | SOTA cinematic framing and photo-realism for cricket storyboards without running local Stable Diffusion. |
| **Media Hosting** | Cloudinary | Cloudinary v2 SDK | Ephemeral buffer upload to CDN, automatic WebP compression, and reliable image preview URLs. |
| **Document Parsing & Ingestion** | Google Drive API, `pdf-parse`, Mammoth.js | Node.js ecosystem | Automated Google Docs PDF export & local file extraction, preserving double line breaks (`\n\n`), punctuation, and dramatic `[pause]` markers. |
| **PDF Generation** | PDFKit | PDFKit 0.15+ | Programmatic, server-side streaming PDF generator for analytical research dossiers and 2-column storyboard scripts. |

---

## 3. Data Contracts & Vector Schema

Because CricScript AI is a stateless service with **no relational or document database**, all data schemas exist as **Joi / Zod validation contracts** and the **Pinecone Vector Metadata Schema**.

### 3.1 The Production Settings Specification (`VideoSettings`)
Passed from client to backend during script generation to dictate structure, pacing, and tone:

```typescript
interface VideoSettings {
  // Primary Video Format
  videoFormat: 
    | 'youtube_documentary'       // 8-15 min: 4-act narrative arc, rich context, cinematic transitions
    | 'youtube_short_or_reel'     // 45-60 sec: Instant aggressive hook, zero fluff, high staccato
    | 'tactical_analysis'         // 5-8 min: Field placements, ball trajectory, bowling variations
    | 'player_biopic_tribute';    // 6-10 min: Emotional, retrospective, career-defining moments

  // Target Duration & Calculation
  targetDurationMinutes: number; // e.g., 1 (for Shorts), 3, 5, 8, 12
  pacingWpm: number;             // Default: 130 words per minute (industry standard for voiceover)
  targetWordCount: number;       // Auto-calculated: targetDurationMinutes * pacingWpm

  // Narrative Script Type
  scriptType:
    | 'dramatic_storytelling'     // High suspense, psychological tension, heavy [pause] markers
    | 'analytical_breakdown'      // Stats-heavy, technical terminology, crisp delivery
    | 'nostalgic_retrospective';  // Poetic, reflective, solemn tone

  // Extensible Tone & Pacing Presets (Ready for future expansion)
  cadenceProfile: {
    pauseIntensity: 'subtle' | 'moderate' | 'heavy_dramatic';
    sentenceStructure: 'staccato_short' | 'balanced' | 'flowing_broadcast';
  };
}
```

### 3.2 Ephemeral Data Contracts (Joi / TypeScript)

#### 1. Research Dossier Schema (`ResearchDossier`)
```typescript
interface ResearchDossier {
  topic: string;
  userContext: string;
  generatedAt: string;
  searchQueriesExecuted: string[];
  verifiedSources: Array<{
    title: string;
    url: string;
    snippet: string;
  }>;
  synthesizedReport: {
    executiveSummary: string;
    keyChronology: Array<{
      timestampOrDate: string;
      eventDescription: string;
      significance: string;
    }>;
    tacticalAndAnalyticalPoints: Array<{
      subheading: string;
      analysis: string;
      supportingData: string;
    }>;
    verifiedQuotesAndReactions: Array<{
      speaker: string;
      quote: string;
      context: string;
    }>;
    statisticalAnomalies: Array<{
      metric: string;
      value: string;
      historicalContext: string;
    }>;
  };
}
```

#### 2. Generated Script & Storyboard Project Schema (`GeneratedScriptProject`)
```typescript
interface StoryboardScene {
  sceneNumber: number;
  voiceoverTextWithPauses: string; // Preserves \n, ..., —, [pause]
  pacingNote: string;              // Voice coaching for narrator
  visualCue: string;               // Editor instructions (cuts, zooms, archival footage)
  hfImagePrompt: string;           // FLUX.1 technical camera prompt
  cloudinaryUrl?: string;          // Hosted WebP storyboard frame
}

interface GeneratedScriptProject {
  title: string;
  videoSettings: VideoSettings;
  userInstructions: string[];      // 3 to 4 specific directorial notes
  matchedStyleChunks: Array<{
    sectionType: string;
    similarityScore: number;
    verbatimSnippet: string;
  }>;
  scenes: StoryboardScene[];
  estimatedTotalWords: number;
  estimatedDurationSeconds: number;
}
```

### 3.3 Pinecone Serverless Vector Metadata Schema (Sole Database)

- **Index Name:** `cricscript-style-vault`
- **Dimension:** `768` (Matching Google Gemini `gemini-embedding-2` configured with `outputDimensionality: 768`)
- **Metric:** `cosine`
- **Cloud Provider / Region:** AWS `us-east-1` (Serverless free tier)

Each record in Pinecone represents a narrative cadence chunk enriched with both structural and stylistic metadata:

```json
{
  "id": "SCR-001-SECTION-02-CHUNK-03",
  "values": [0.0124, -0.0489, 0.0911, "... 768 float dimensions from gemini-embedding-2"],
  "metadata": {
    "scriptId": "SCR-001",
    "title": "Headingley 2019: Stokes and Leach",
    "sectionType": "turning_point",
    "tone": "tense",
    "pace": "fast",
    "narrativeFunction": "raise the stakes",
    "chunkIndex": 3,
    "avgWordsPerLine": 6.8,
    "pauseStyle": "heavy_dramatic",
    "pauseMarkerFrequency": 0.15,
    "chunkTokenLength": 192,
    "text": "Seventy-three runs needed.\nOne wicket in hand.\n[pause]\nJack Leach cleans his glasses.\nBen Stokes doesn't blink.\nNot once.\n[pause]\nThis wasn't just cricket anymore.",
    "sourceUrl": "https://docs.google.com/document/d/..."
  }
}
```

---

## 4. Deep Dive: Cadence-RAG Ingestion & Vector Retrieval Pipeline

### 4.1 The Source Script Library Architecture
The reference script corpus (initially 5 benchmark scripts, scaling to 100 Google Docs) acts as an authoritative library of sports documentary narrative patterns. The data pipeline is structured locally as:

```
backend/data/
├── raw-scripts/           # Source files (.txt, .docx, or exported .pdf from Google Drive)
├── extracted-text/        # Normalized plain text preserving \n\n, pauses, and headings
├── processed-chunks/      # Segmented JSON chunks with narrative classifications
└── manifest.json          # Master inventory mapping scriptId, title, topic, and sourceUrl
```

### 4.2 Ingestion & Preprocessing Steps (Google Docs → Pinecone)

#### Step 1: Script Inventory & Organization
All source scripts in Google Drive are inventoried in `manifest.json`:
```json
[
  {
    "scriptId": "SCR-001",
    "title": "Headingley 2019 Miracle",
    "topic": "Ashes Rivalry",
    "sourceUrl": "https://docs.google.com/document/d/..."
  }
]
```

#### Step 2: Extraction & Text Normalization
- Scripts are exported/loaded into `backend/data/raw-scripts/`.
- Text is cleaned to remove artifactual headers/footers while strictly safeguarding **paragraph breaks (`\n\n`)**, **staccato punctuation (`...`, `—`)**, and **narrator cues (`[pause]`)**.
- Direct text extraction bypasses multi-page PDF embedding constraints, guaranteeing pristine input quality.

#### Step 3: Hybrid Chunking Strategy
Instead of mechanical fixed-character chunking (which breaks dramatic setups from emotional payoffs), the chunker executes a hybrid approach:
1. **Script-Level Summary Profiles:** High-level narrative arc, baseline pacing, and tone profile for the full script.
2. **Section-Level Narrative Chunks:** Segments aligned with narrative boundaries (target: 400–800 tokens, 80–120 token overlap) classified into:
   - `cold_open_hook`: Aggressive opening, high tension, immediate audience grab.
   - `context_setup`: Background exposition, match stakes, historical rivalry.
   - `tactical_breakdown`: Analytical field settings, pitch deterioration, bowling tactics.
   - `turning_point`: Momentum shift, unexpected breakdown, sudden counter-attack.
   - `climax_outro`: Final crescendo, philosophical resolution, emotional sign-off.
3. **Cadence Feature Extraction:** Automated calculation of `avgWordsPerLine` and `pauseMarkerFrequency` (ratio of `[pause]` markers to total sentences).

#### Step 4: Vector Generation with Gemini Embedding 2
Embeddings are computed natively using Google's `gemini-embedding-2` model via `@google/genai`:
```javascript
import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export async function embedDocument(title, text) {
  const response = await ai.models.embedContent({
    model: "gemini-embedding-2",
    contents: `title: ${title} | text: ${text}`,
    config: {
      outputDimensionality: 768
    }
  });

  const vector = response.embeddings?.[0]?.values;
  if (!vector?.length) {
    throw new Error("Embedding generation failed");
  }
  return vector;
}
```

#### Step 5: Pinecone Batch Upsert & Error Recovery
- Vectors are bundled with full metadata and upserted in batches of 50–100 records into Pinecone Serverless (`cricscript-style-vault`).
- Ingestion states are logged to allow safe retries without duplicate vector generation.

---

### 4.3 RAG Retrieval & Prompt Assembly (Separation of Concerns)

A critical architectural principle of CricScript AI is the strict separation between **Factual Grounding** and **Cadence Guidance**:

| Component | Strict Responsibility | Source of Truth |
| :--- | :--- | :--- |
| **Engine 01 (Research Agent)** | Live match facts, verified scorecards, chronology, dates, quotes, and stats | Tavily Live Web Search + Gemini Grounding |
| **Engine 02 (Pinecone RAG)** | Narrative structure, sentence rhythm, dramatic breath pauses `[pause]`, and emotional tension | 100 Script Style Vault |
| **Gemini LLM Writer** | Synthesizes final teleprompter script combining factual dossier + retrieved style exemplars | Cloud LLM Generation |

When a creator requests a script:
1. **Query Formulation:** The user's brief, desired section type (e.g., `cold_open_hook`), tone (`tense`), and pace (`fast`) are vectorized via `gemini-embedding-2`.
2. **Pinecone Similarity Query:** Top-3 to 5 matching chunks are retrieved based on narrative qualities.
3. **Prompt Synthesis:** Gemini is instructed to use the retrieved chunks for **writing structure and cadence only**, forbidding factual leakage from old scripts, and enforcing factual fidelity from Engine 01's research dossier.

---

## 5. REST API Specification (Postman-First Design)

All endpoints follow standardized JSON responses or binary document streams.  
**No authentication headers or cookies required.**  
Base URL: `http://localhost:5000/api/v1`

---

### 5.1 Deep Research Router (`/api/v1/research`)

#### 1. Generate Research Dossier (Engine 1)
- **Method:** `POST`
- **Route:** `/api/v1/research/generate`
- **Request Body:**
  ```json
  {
    "topic": "The 2019 World Cup Final: Ben Stokes & The Overthrow Incident",
    "userContext": "Focus on the psychological tension of the final 3 overs, the obscure MCC Law 19.8 regarding the overthrow deflection, and Martin Guptill's throw from deep mid-wicket.",
    "searchDepth": "deep"
  }
  ```
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "dossier": {
        "topic": "The 2019 World Cup Final: Ben Stokes & The Overthrow Incident",
        "generatedAt": "2026-10-23T14:30:00.000Z",
        "synthesizedReport": {
          "executiveSummary": "On July 14, 2019, Lord's hosted the greatest and most controversial ODI in cricket history...",
          "keyChronology": [
            { "timestampOrDate": "49.3 Overs", "eventDescription": "Stokes hits Boult to deep midwicket", "significance": "Second run attempted" }
          ],
          "tacticalAndAnalyticalPoints": [
            { "subheading": "The Law 19.8 Discrepancy", "analysis": "Simon Taufel confirmed umpires erred by 1 run because batsmen had not crossed at the moment of the throw.", "supportingData": "MCC Rulebook Clause 19.8" }
          ],
          "verifiedQuotesAndReactions": [
            { "speaker": "Kumar Dharmasena", "quote": "I made an error of judgment, but I'll never regret it.", "context": "Post-tournament interview" }
          ],
          "statisticalAnomalies": [
            { "metric": "Boundary Count Tie-breaker", "value": "26 to 17", "historicalContext": "Rule abolished 3 months later" }
          ]
        }
      }
    },
    "message": "Research dossier successfully compiled"
  }
  ```

#### 2. Export Research Dossier to PDF
- **Method:** `POST`
- **Route:** `/api/v1/research/export-pdf`
- **Request Body:** `{ "dossier": { ... } }`
- **Response (`200 OK`):** Streamed binary `application/pdf` with header:  
  `Content-Disposition: attachment; filename="Cricket-Research-Dossier.pdf"`

#### 3. Export Research Dossier to Markdown
- **Method:** `POST`
- **Route:** `/api/v1/research/export-md`
- **Request Body:** `{ "dossier": { ... } }`
- **Response (`200 OK`):** Streamed text `text/markdown` with header:  
  `Content-Disposition: attachment; filename="Cricket-Research-Dossier.md"`

---

### 5.2 Style Vault Router (`/api/v1/style-vault`)

#### 1. Ingest Scripts into Pinecone
- **Method:** `POST`
- **Route:** `/api/v1/style-vault/ingest`
- **Payload:** `multipart/form-data`
  - `scripts`: Array of `.docx` or `.txt` files (1 to 20 files per batch)
  - `scriptCategory`: `"documentary"` | `"match_analysis"` | `"player_biopic"`
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "filesProcessed": 5,
      "totalCadenceChunksIndexed": 42,
      "pineconeNamespace": "default",
      "status": "ready"
    },
    "message": "Script corpus successfully parsed, embedded via Gemini Embedding 2, and indexed in Pinecone"
  }
  ```

#### 2. Query Style Vault Stats
- **Method:** `GET`
- **Route:** `/api/v1/style-vault/stats`
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "totalVectors": 240,
      "dimension": 768,
      "indexFullness": 0.002
    }
  }
  ```

#### 3. Test Style Retrieval (Postman Verification)
- **Method:** `POST`
- **Route:** `/api/v1/style-vault/test-query`
- **Request Body:**
  ```json
  {
    "queryText": "Nail-biting final over climax with breathless delivery",
    "sectionType": "cold_open_hook",
    "topK": 2
  }
  ```
- **Response (`200 OK`):** Returns top-K matched verbatim chunks with cadence metrics.

#### 4. Purge Style Vault
- **Method:** `DELETE`
- **Route:** `/api/v1/style-vault/purge`
- **Response (`200 OK`):** Wipes vectors in the Pinecone namespace to allow clean re-indexing.

---

### 5.3 Script & Storyboard Studio Router (`/api/v1/scripts`)

#### 1. Generate Script + Storyboard (Engine 2)
- **Method:** `POST`
- **Route:** `/api/v1/scripts/generate`
- **Request Body:**
  ```json
  {
    "researchDossier": { /* Full JSON dossier from Engine 1 */ },
    "videoSettings": {
      "videoFormat": "youtube_documentary",
      "targetDurationMinutes": 8,
      "pacingWpm": 130,
      "scriptType": "dramatic_storytelling",
      "cadenceProfile": {
        "pauseIntensity": "heavy_dramatic",
        "sentenceStructure": "staccato_short"
      }
    },
    "userInstructions": [
      "Open with a suffocating, atmospheric hook focusing on the ticking stadium clock.",
      "Highlight the umpire's confusion without accusing them of bias.",
      "Write in a staccato cadence with frequent [pause] markers for the narrator.",
      "End on an existential note about cricket's cruelest centimeter."
    ]
  }
  ```
- **Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "title": "Chaos at Lord's: The Overthrow That Broke New Zealand",
      "videoSettings": {
        "videoFormat": "youtube_documentary",
        "targetDurationMinutes": 8,
        "targetWordCount": 1040
      },
      "estimatedDurationSeconds": 480,
      "scenesCount": 4,
      "scenes": [
        {
          "sceneNumber": 1,
          "voiceoverTextWithPauses": "Lord's.\nJuly 14, 2019.\nTwenty-four thousand people inside the ground...\nand not a single person breathing.\n[pause]\nThree balls remaining. Eight runs to win.\nThis wasn't sports anymore.\nIt was pure... psychological war.",
          "pacingNote": "Slow, whispered delivery. Hold 1.5s silence at [pause].",
          "visualCue": "Cinematic wide angle: Lord's pavilion under heavy gray London skies, crowd blurred in background, focus on the bowling crease.",
          "hfImagePrompt": "Cinematic 35mm film still of Lord's Cricket Ground during an overcast final over, dramatic low-angle shot, muted green and gray color grade, 8k resolution, photorealistic",
          "cloudinaryUrl": "https://res.cloudinary.com/cricscript/image/upload/v1729550000/scenes/scene_1_lord_finals.webp"
        }
      ]
    },
    "message": "Script and storyboard generation completed successfully"
  }
  ```

#### 2. Regenerate Single Scene Storyboard Image
- **Method:** `POST`
- **Route:** `/api/v1/scripts/regenerate-scene-image`
- **Request Body:**
  ```json
  {
    "sceneNumber": 1,
    "hfImagePrompt": "Cinematic extreme close-up on cricket ball hitting the wooden edge of the bat, dirt particles flying, 85mm anamorphic lens, dramatic afternoon sunlight"
  }
  ```
- **Response (`200 OK`):** Returns new `cloudinaryUrl` for that specific scene.

#### 3. Export Storyboard Script to PDF
- **Method:** `POST`
- **Route:** `/api/v1/scripts/export-pdf`
- **Request Body:**
  ```json
  {
    "projectTitle": "Chaos at Lord's: The Overthrow That Broke New Zealand",
    "videoSettings": { ... },
    "scenes": [ ... ]
  }
  ```
- **Response (`200 OK`):** Streams production-ready 2-column PDF (Voiceover script with pacing notes on left; FLUX storyboard image on right).

---

## 6. Prompt Engineering Blueprints

### 6.1 Prompt 1: The Research Synthesizer (Engine 1)
```text
You are an elite Sports Investigative Journalist and Chief Cricket Analyst for a flagship sports documentary network.
Your task is to analyze the provided raw web search data and user-provided notes, and synthesize them into an unassailable, deeply factual Research Dossier.

[CRITICAL GROUNDING RULES]:
1. Rely EXCLUSIVELY on the verified facts, timestamps, quotes, and statistics contained in the [SEARCH_RESULTS] and [USER_NOTES] provided below.
2. If a detail, statistic, or quote cannot be substantiated from the inputs, DO NOT invent or extrapolate it. Omit it or mark as "Unverified".
3. Completely ignore clickbait or subjective fan commentary. Extract tactical choices, pitch dynamics, and psychological turning points.

[OUTPUT FORMAT REQUIREMENT]:
You must respond with a single, strictly valid JSON object:
{
  "executiveSummary": "Concise 3-paragraph summary of the match/event, analytical significance, and historical fallout.",
  "keyChronology": [
    {
      "timestampOrDate": "Overs mark, date, or match session",
      "eventDescription": "Concise factual breakdown of the event",
      "significance": "Why this specific moment altered the match trajectory"
    }
  ],
  "tacticalAndAnalyticalPoints": [
    {
      "subheading": "Tactical theme (e.g., Short-Ball Theory, Field Setting, Pitch Degradation)",
      "analysis": "In-depth analytical breakdown",
      "supportingData": "Exact statistics or bowling figures"
    }
  ],
  "verifiedQuotesAndReactions": [
    {
      "speaker": "Player, Umpire, or Commentator Name",
      "quote": "Verbatim quote",
      "context": "When and where this was uttered"
    }
  ],
  "statisticalAnomalies": [
    {
      "metric": "e.g., Dot ball percentage in death overs",
      "value": "e.g., 68.4%",
      "historicalContext": "Comparison to tournament average"
    }
  ]
}

[USER_NOTES]:
{{userContext}}

[SEARCH_RESULTS]:
{{searchResults}}
```

---

### 6.2 Prompt 2: Cadence-Transfer & Storyboard Director (Engine 2)
Incorporates the **Video Production Settings** alongside the retrieved style chunks and research dossier.

```text
You are a Master Cricket Storyteller and Script Director executing a Cadence-Transfer generation task.
Your objective is to write an episodic, scene-by-scene cricket script tailored to specific production settings.

[PRODUCTION SETTINGS]:
- Video Format: {{videoSettings.videoFormat}}
- Target Duration: {{videoSettings.targetDurationMinutes}} minutes
- Target Word Count: ~{{videoSettings.targetWordCount}} words (calculated at {{videoSettings.pacingWpm}} WPM)
- Script Type: {{videoSettings.scriptType}}
- Cadence Profile: Pause Intensity = {{videoSettings.cadenceProfile.pauseIntensity}}, Sentence Structure = {{videoSettings.cadenceProfile.sentenceStructure}}

[CONTENT VS. CADENCE SEPARATION]:
- THE "WHAT" (Facts, stats, chronology): Sourced EXCLUSIVELY from [RESEARCH_DOSSIER].
- THE "HOW" (Line breaks, breath pauses, sentence length, dramatic punch): Sourced EXCLUSIVELY from [AUTHOR_STYLE_EXEMPLARS].
- THE "DIRECTORIAL VISION": Sourced EXCLUSIVELY from [USER_INSTRUCTIONS].

[ACOUSTIC DELIVERY INSTRUCTIONS]:
1. Study the punctuation, spacing, and sentence fragments in [AUTHOR_STYLE_EXEMPLARS]. Notice how the author uses:
   - Line breaks (\n) for breath intake.
   - Ellipses (...) for mounting tension.
   - Explicit "[pause]" tags for dramatic silence.
   - Extremely short, staccato single-line punches (e.g., "Silence.", "Nothing.", "Game over.").
2. Emulate this exact acoustic signature. DO NOT write smooth, academic, standard YouTube essay paragraphs.
3. If Video Format is "youtube_short_or_reel", make the first 3 lines hyper-aggressive and hook the viewer in under 3 seconds.

[IMAGE PROMPT DIRECTIVE]:
For each scene, craft an image prompt (`hfImagePrompt`) designed for the FLUX.1-schnell model:
- Specify camera focal length (e.g., 35mm, 85mm anamorphic), lighting (e.g., harsh subcontinent sun, floodlights piercing mist), angle (e.g., dramatic worm's-eye view, telephoto press lens), and mood.
- Avoid generic tokens like "photorealistic, 8k". Use concrete cinematography terms.

[OUTPUT FORMAT REQUIREMENT]:
You must respond with a single, strictly valid JSON object:
{
  "projectTitle": "Compelling, cinematic documentary title",
  "scenes": [
    {
      "sceneNumber": 1,
      "voiceoverTextWithPauses": "Exact lines with \\n and [pause] markers preserved.",
      "pacingNote": "Specific vocal coaching note for the narrator (e.g., 'Whisper the first two lines; pause for 2 seconds after the question; hit the word \"Unforgivable\" hard.')",
      "visualCue": "Editor instructions: archival clips, camera pans, motion graphics overlay.",
      "hfImagePrompt": "Technical cinematography prompt for FLUX.1-schnell."
    }
  ]
}

[AUTHOR_STYLE_EXEMPLARS]:
{{retrievedStyleChunks}}

[RESEARCH_DOSSIER]:
{{verifiedDossierContent}}

[USER_INSTRUCTIONS]:
{{userInstructions}}
```

---

## 7. Phased Implementation Plan (Postman-First Verification)

Each phase is strictly verifiable via Postman before moving to the next.

```mermaid
flowchart TD
    M1["Milestone 1: Stateless Express Core, Security & Production Settings Validator"]
    M2["Milestone 2: Engine 1 (Research Agent + Multi-Format PDF/MD Exporter)"]
    M3["Milestone 3: Cadence Chunker & Pinecone Serverless Ingestion Pipeline"]
    M4["Milestone 4: Engine 2 (Style-RAG Script Generator + Settings Integration)"]
    M5["Milestone 5: Storyboard Pipeline (FLUX.1 + Cloudinary) & 2-Column PDF Exporter"]
    M6["Milestone 6: Frontend Studio Integration (React + Zustand + Tailwind)"]

    M1 --> M2 --> M3 --> M4 --> M5 --> M6
```

---

### Milestone 1: Stateless Express Core, Security & Production Settings Validator
- **Deliverables:**
  - Node.js (v22) + Express.js boilerplate with ES modules (`type: "module"`).
  - Security headers via `helmet` and open CORS configuration for local React client.
  - Joi/Zod validation schemas for `VideoSettings`, `ResearchInput`, and `ScriptGenerationInput`.
  - Centralized error-handling middleware for graceful API error responses.
  - Health-check endpoint `GET /api/v1/health`.
- **Postman Verification Checklist:**
  - [ ] `GET /api/v1/health` returns `200 OK` with system uptime.
  - [ ] Sending invalid video settings (e.g., negative duration, invalid format enum) triggers structured `400 Bad Request`.

---

### Milestone 2: Engine 1 (Deep Research Agent + Multi-Format Exporter)
- **Deliverables:**
  - Tavily / Serper API service integration with fallback error handling.
  - Cloud LLM synthesis service (Gemini 2.5 Flash / Groq) enforcing strict JSON schema grounding.
  - In-memory PDFKit streaming service generating custom-formatted research reports.
  - Markdown text streaming exporter.
- **Postman Verification Checklist:**
  - [ ] `POST /api/v1/research/generate` returns validated JSON research dossier in < 5 seconds.
  - [ ] Confirmed zero database calls or vector queries during research generation.
  - [ ] `POST /api/v1/research/export-pdf` streams valid, downloadable PDF file containing chronology, tactics, and quotes.
  - [ ] `POST /api/v1/research/export-md` streams downloadable Markdown text.

---

### Milestone 3: Cadence Chunker & Pinecone Serverless Ingestion Pipeline (RAG Engine 02 Core)
- **Deliverables:**
  - **Script Corpus Pipeline (`backend/data/`):**
    - `raw-scripts/`: Ingestion directory for Google Docs exported as `.txt`, `.docx`, or `.pdf`.
    - `extracted-text/`: Cleaned text files with preserved line breaks (`\n\n`) and pause markers (`[pause]`).
    - `processed-chunks/`: Hybrid segmented chunks (400–800 tokens) tagged with `sectionType`, `tone`, `pace`, `narrativeFunction`, and `chunkIndex`.
    - `manifest.json`: Master script inventory tracking `scriptId`, `title`, `topic`, and `sourceUrl`.
  - **Text Extraction & Normalization Service:** Ingestion parser protecting staccato dialogue and narrative tension while removing document artifacts.
  - **Cadence & Narrative Chunker (`styleChunker.service.js`):** Classifies passages into `cold_open_hook`, `context_setup`, `tactical_breakdown`, `turning_point`, and `climax_outro`; calculates `avgWordsPerLine` and `pauseMarkerFrequency`.
  - **Gemini Embedding Service (`embedding.service.js`):** Vectorizes chunks using Google Gemini's `gemini-embedding-2` model via `@google/genai` with `outputDimensionality: 768`.
  - **Pinecone Serverless Client (`pinecone.service.js`):** Batch upserts 768-dim vectors into index `cricscript-style-vault` with rich metadata, and executes vector similarity queries with metadata filters.
- **Verification Checklist:**
  - [ ] **Step 1 (Sample Validation):** 5 benchmark scripts exported to `raw-scripts/`, text extracted cleanly to `extracted-text/`, and checked for intact paragraph breaks and `[pause]` markers.
  - [ ] **Step 2 (Chunking & Embedding):** Chunks generated under `processed-chunks/`, successfully embedded via `gemini-embedding-2` (768-dim), and upserted to Pinecone.
  - [ ] **Step 3 (Retrieval Test):** `POST /api/v1/style-vault/test-query` retrieves top-K matching narrative exemplars by `sectionType` (e.g., retrieving tense openings, not merely word-matched text).
  - [ ] **Step 4 (Scale Ingestion):** Automated ingestion of the complete 100-script Google Docs corpus.

---

### Milestone 4: Engine 2 (Style-RAG Script Generator + Settings Integration)
- **Deliverables:**
  - Pinecone retrieval service querying top-K chunks filtered by `sectionType`.
  - Script generation service injecting:
    - Retrieved style exemplars (cadence).
    - In-memory research dossier payload (facts).
    - Production `videoSettings` (format, length, pacing).
    - 3–4 directorial instructions.
  - Cloud LLM prompt execution returning strictly typed scene JSON.
- **Postman Verification Checklist:**
  - [ ] `POST /api/v1/scripts/generate` succeeds using payload with dossier + settings + instructions.
  - [ ] Generated script respects target duration and exhibits authentic line breaks and `[pause]` markers.
  - [ ] Verifies no hallucinated facts from old reference scripts.

---

### Milestone 5: Storyboard Pipeline (FLUX.1 + Cloudinary) & 2-Column PDF Exporter
- **Deliverables:**
  - Hugging Face Inference API client for `black-forest-labs/FLUX.1-schnell`.
  - Cloudinary buffer stream uploader with automatic WebP transformation.
  - Scene image regeneration endpoint for single-frame re-renders.
  - 2-Column Production Storyboard PDFKit exporter (voiceover + pacing on left; FLUX image on right).
- **Postman Verification Checklist:**
  - [ ] `POST /api/v1/scripts/generate` completes text generation and populates each scene with a valid Cloudinary image URL.
  - [ ] `POST /api/v1/scripts/regenerate-scene-image` updates a single scene frame without re-running the entire script.
  - [ ] `POST /api/v1/scripts/export-pdf` streams a clean 2-column storyboard PDF.

---

### Milestone 6: Frontend Studio Integration (React + Zustand + Tailwind)
- **Deliverables:**
  - Dark-mode video studio UI built with React + Vite + Tailwind CSS.
  - Zustand stores managing in-memory research dossiers, video settings, and storyboard scenes.
  - **Video Production Settings Panel:** Form controls for video format (YouTube Doc, Short/Reel, Tactical), duration slider, pacing, and script type.
  - Interactive Research Dossier viewer with one-click PDF/MD download buttons.
  - Style Vault drag-and-drop uploader with Pinecone indexing progress indicators.
  - Storyboard Script Editor featuring:
    - Teleprompter view with highlighted `[pause]` badges.
    - Storyboard image grid with one-click regeneration modals.
    - One-click Storyboard PDF download.
- **Verification Checklist:**
  - [ ] End-to-end user journey tested without authentication barriers:
    `Configure Settings` -> `Run Research` -> `Download Research PDF` -> `Generate Script & Storyboard` -> `Download Final Storyboard PDF`.

---

## 8. Phase 2: Agentic AI & Google Docs MCP Integration Blueprint

**Phase Status:** Planned / Next Implementation Phase  
**Architecture Target:** Upgrade `researchAgent` and `scriptAgent` from deterministic single-pass pipelines into tool-using, MCP-connected agents capable of full Google Docs CRUD (Create, Read, Update, Delete) via natural-language prompts.

---

### 8.1 Core Shift: Deterministic Pipelines → True Agentic System

In v2.0, `runResearchAgent` and `generateHinglishScript` are deterministic workflows: JavaScript code decides what to run, calls Gemini **once** with zero function-calling tools, and returns a fixed JSON response.

Phase 2 upgrades CricScript AI into an **agentic tool-calling architecture** built around three pillars:

1. **Embedded MCP Client in the Express Backend (`@modelcontextprotocol/sdk`):**
   - A singleton MCP Client manager in `backend/mcp/` spawns/connects to a dedicated **Google Docs + Drive MCP Server** (`stdio` transport locally or `Streamable HTTP` in multi-process deployments).
   - At startup (or lazily on first agent call), the client calls `listTools()`, converts the MCP tool JSON schemas into Gemini `functionDeclarations`, and routes any Google Docs tool calls from Gemini to the MCP server.

2. **Gemini Function-Calling Agentic Loop (`while step < maxSteps`):**
   - Instead of a single `ai.models.generateContent()` call, each agent runs a bounded reasoning loop (e.g., `MAX_AGENT_STEPS = 8`):
     1. Send the user's prompt, system instructions, and `tools: [{ functionDeclarations }]` to Gemini (`@google/genai`).
     2. If Gemini emits `functionCalls`, execute each requested tool (local CricPitch tool, sub-agent tool, or MCP tool via the MCP client).
     3. Append the tool execution output (`functionResponse`) back into the model conversation history.
     4. Repeat until Gemini produces the final structured response (or hits `MAX_AGENT_STEPS` / timeout) — or pauses for user confirmation on a destructive action.

3. **Single-Creator OAuth 2.0 & Destructive-Action Guardrails:**
   - **Zero-UI-Login Preservation:** Preserves CricScript's stateless creator-studio UX by authenticating the Google Docs MCP Server against the creator's own Google account using an OAuth 2.0 Refresh Token (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`) stored in `backend/.env` (never exposed to the frontend). *(If multi-user SaaS is ever added later, only the token source swaps from `.env` to a per-session OAuth token).*
   - **Human-in-the-Loop Confirmation for Destructive Operations:** Any destructive Google Docs/Drive action (`gdocs_delete_document`, or large/full-document `gdocs_delete_content` / overwrite) **must not** execute silently. Instead, the agent returns a structured `pendingConfirmation` action token describing the exact target document ID/title and operation, and executes only after the user explicitly confirms via UI/API.

---

### 8.2 Selected Agent Architecture: Option A (Shared MCP Client + Both Agents Upgraded)

Both `researchAgent` and `scriptAgent` connect to the **same shared backend MCP Client**, and both run real tool-using agentic loops while remaining **backward-compatible** with existing v2.0 endpoints.

```mermaid
flowchart TB
    User["Creator Prompt / Studio UI"] --> API["Express API (/api/v1/research, /api/v1/scripts, /api/v1/agent)"]
    API --> RA["Research Agent (Gemini Function-Calling Loop)"]
    API --> SA["Script Agent (Gemini Function-Calling Loop)"]

    RA -->|Local Tools| RT["webSearch (Tavily), getPlayerStats, getPreMatchForm, getPlayerQuotes, getMatchConditions"]
    SA -->|Local Tool| ST["retrieveStyleExemplars (Pinecone / Local Archive)"]
    SA -->|Agent-Calls-Agent Tool| RA

    RA -->|Tool Calls| MCPC["Shared MCP Client (@modelcontextprotocol/sdk)"]
    SA -->|Tool Calls| MCPC

    MCPC <-->|MCP Protocol (stdio / HTTP)| MCPS["Custom Google Docs + Drive MCP Server"]
    MCPS -->|googleapis SDK + OAuth2| GDOCS["Google Docs API (documents.*)"]
    MCPS -->|googleapis SDK + OAuth2| GDRIVE["Google Drive API (files.*)"]
```

#### Agent Tool Ownership

| Agent | Local & Sub-Agent Tools | MCP Tools (Google Docs & Drive) | Example Prompt Behavior |
| :--- | :--- | :--- | :--- |
| **Research Agent** (`backend/researchAgent/`) | `webSearch`, `getPlayerStats`, `getPreMatchForm`, `getPlayerQuotes`, `getMatchConditions` | `gdocs_list_docs`, `gdocs_read_doc`, `gdocs_create_doc`, `gdocs_append_text`, `gdocs_replace_text`, `gdocs_delete_range`, `gdocs_delete_doc` | *"Research the 2019 WC Final overthrow, check if a doc for it already exists, and save or update the research dossier in Google Docs."* |
| **Script Writing Agent** (`backend/scriptAgent/`) | `retrieveStyleExemplars` (Pinecone / local chunks), **`runResearchAgent`** (Agent-calling-Agent tool) | `gdocs_list_docs`, `gdocs_read_doc`, `gdocs_create_doc`, `gdocs_append_text`, `gdocs_replace_text`, `gdocs_delete_range`, `gdocs_delete_doc` | *"Read my '2019 WC Research' Google Doc, generate a 5-min Hinglish script in my cadence, and post it as a new Google Doc"* — OR — *"Research Bumrah's 2024 T20 WC bowling and write the script straight into a Google Doc."* (Script Agent calls Research Agent first, then creates the Doc.) |

> **Backward Compatibility:** Existing deterministic UI flows (`POST /api/v1/research/generate` without a Docs/agent prompt, and `POST /api/v1/scripts/generate` with a supplied `researchDossier`) continue to work fast and predictably. When a user supplies an agentic prompt / Google Docs directive (or calls the unified agent endpoint), the agentic tool loop engages.

---

### 8.3 Google Docs + Google Drive API Split & MCP Server Design

In Google's ecosystem, "Google Docs operations" require **two separate Google APIs**. The custom MCP Server (`backend/mcp-google-docs-server/` or standalone workspace package) wraps `googleapis` and exposes unified tools across both:

| Operation Category | Underlying Google API | MCP Tool Name | Key Parameters | Confirmation Required? |
| :--- | :--- | :--- | :--- | :--- |
| **Search / List Docs** | Google Drive API (`files.list`) | `gdocs_list_docs` | `query`, `limit` | No |
| **Read Doc Content** | Google Docs API (`documents.get`) | `gdocs_read_doc` | `documentId` | No |
| **Create & Post Doc** | Google Docs API (`documents.create` + `batchUpdate`) + Drive (`files.update` for folder placement) | `gdocs_create_doc` | `title`, `content` (formatted sections), `folderId?` | No |
| **Append / Insert Text** | Google Docs API (`documents.get` + `documents.batchUpdate` `insertText`) | `gdocs_append_text` | `documentId`, `text`, `insertAtEnd?` | No |
| **Find & Replace / Edit Section** | Google Docs API (`documents.batchUpdate` `replaceAllText` / targeted range update) | `gdocs_replace_text` | `documentId`, `findText`, `replaceText` | No (unless replacing >50% of doc) |
| **Delete Content Inside Doc** | Google Docs API (`documents.batchUpdate` `deleteContentRange`) | `gdocs_delete_range` | `documentId`, `startIndex`, `endIndex` (or matched section heading) | **Yes** (if deleting full section/large block) |
| **Trash / Delete Entire Doc** | Google Drive API (`files.update` `{ trashed: true }`) | `gdocs_delete_doc` | `documentId`, `permanent?` (default `false` -> Move to Trash) | **Yes (Mandatory)** |

#### Security & Reliability Guardrails for MCP Execution
1. **Trash-by-Default Deletion:** `gdocs_delete_doc` moves documents to Google Drive **Trash** (`trashed: true`) by default rather than permanent deletion (`files.delete`), providing a 30-day recovery safety net.
2. **Optional Folder Sandboxing (`GOOGLE_DRIVE_FOLDER_ID`):** When configured, `gdocs_create_doc` places new docs inside a dedicated CricPitch Drive folder and `gdocs_list_docs` can scope searches cleanly to project documents.
3. **Loop & Token Bounds:** Enforce `MAX_AGENT_STEPS = 8`, per-tool timeouts (`15s`–`40s`), and Joi/Zod argument validation inside every MCP tool handler before calling `googleapis`.
4. **Error Classification Integration:** Map Google OAuth errors (`invalid_grant`, `401`, `403`), quota limits (`429`), and missing document IDs (`404`) through CricScript's `errorClassifier.js` + `AppError` pipeline with clear `actionHint` messages.

---

### 8.4 Phase 2 Verification Checklist (Pre-Implementation Targets)

- [ ] **MCP Server Standalone Test:** MCP server starts via `stdio`, registers all 7 `gdocs_*` tools, and passes `listTools()` inspection.
- [ ] **Agentic Research → Google Docs:** Prompting *"Research [topic] and save it to Google Docs"* triggers `webSearch` / cricket tools -> `gdocs_create_doc` and returns the clickable `https://docs.google.com/document/d/...` URL.
- [ ] **Agent-Calls-Agent Flow:** Prompting Script Agent with *"Research [topic] and write a Hinglish script in Google Docs"* causes `scriptAgent` to invoke `runResearchAgent` -> `retrieveStyleExemplars` -> `gdocs_create_doc`.
- [ ] **Update & Read Flow:** Prompting *"Read my [Doc Title] and rewrite the intro / append a new outro"* calls `gdocs_list_docs` -> `gdocs_read_doc` -> `gdocs_append_text` / `gdocs_replace_text`.
- [ ] **Destructive Confirmation Flow:** Prompting *"Delete [Doc Title]"* pauses with a `pendingConfirmation` payload and only moves the file to Trash after explicit confirmation.

---

### 8.5 Manual Pre-Flight Steps (Complete Before AI Implementation)

Complete these manual setup steps in Google Cloud Console and your local environment **before** instructing an AI coding agent (Claude / Antigravity) to implement Phase 2:

1. **Create or Select a Google Cloud Project**
   - Go to [Google Cloud Console](https://console.cloud.google.com/) and create a project (e.g., `cricpitch-mcp`).

2. **Enable Required Google APIs**
   - In **APIs & Services → Library**, search for and **Enable BOTH**:
     - **Google Docs API** (`docs.googleapis.com`)
     - **Google Drive API** (`drive.googleapis.com`)

3. **Configure the OAuth Consent Screen**
   - Go to **APIs & Services → OAuth consent screen** (Google Auth Platform).
   - Select **External** (unless using a Google Workspace organization account, in which case Internal works too).
   - Fill in App Name (`CricPitch Studio`) and your developer email.
   - Under **Scopes**, add:
     - `https://www.googleapis.com/auth/documents` (read/write/edit inside Google Docs)
     - `https://www.googleapis.com/auth/drive` *(required if you want the agent to find, edit, or delete **existing** Google Docs you created outside CricPitch)* **OR** `https://www.googleapis.com/auth/drive.file` *(safer/stricter: restricts the agent to only Docs created or opened by CricPitch)*.
   - Under **Test users** (while Publishing status is *Testing*), add **your own Gmail address**. *(Important: Unverified Testing apps expire refresh tokens after 7 days unless you stay aware of re-auth or publish internally/keep a quick refresh helper.)*

4. **Create OAuth 2.0 Client Credentials**
   - Go to **APIs & Services → Credentials → Create Credentials → OAuth client ID**.
   - Choose **Web application**.
   - Add Authorized redirect URIs:
     - `https://developers.google.com/oauthplayground` (if using OAuth Playground to grab your refresh token)
     - `http://localhost:5000/api/v1/auth/google/callback` (optional, for local token refresh script)
   - Copy the generated **Client ID** and **Client Secret**.

5. **Generate Your Personal `GOOGLE_REFRESH_TOKEN`**
   - Open [Google OAuth 2.0 Playground](https://developers.google.com/oauthplayground/).
   - Click the top-right gear icon (**Settings**) → check **"Use your own OAuth credentials"** → paste your `Client ID` and `Client Secret`.
   - In Step 1 (Select & authorize APIs), enter both scopes:
     - `https://www.googleapis.com/auth/documents`
     - `https://www.googleapis.com/auth/drive` (or `drive.file`)
   - Click **Authorize APIs**, sign in with your Test User Gmail, and accept permissions.
   - In Step 2, click **Exchange authorization code for tokens** and copy the **`refresh_token`**.

6. **(Optional) Create a Dedicated CricPitch Folder in Google Drive**
   - Create a folder in Google Drive (e.g., `CricPitch Studio Docs`), open it, and copy the folder ID from the URL (`https://drive.google.com/drive/folders/<THIS_FOLDER_ID>`).

7. **Add Credentials to `backend/.env` (and Verify `.gitignore`)**
   - Confirm `.env` is listed in `.gitignore` and `backend/.gitignore` (never commit secrets).
   - Add these keys to `backend/.env`:
     ```env
     # --- Google Docs & Drive MCP Integration (Phase 2) ---
     GOOGLE_CLIENT_ID=your_oauth_client_id
     GOOGLE_CLIENT_SECRET=your_oauth_client_secret
     GOOGLE_REFRESH_TOKEN=your_oauth_refresh_token
     # Optional: scopes new docs into a dedicated Drive folder
     GOOGLE_DRIVE_FOLDER_ID=your_optional_drive_folder_id
     ```
   - *(Also mirror placeholder names in `backend/.env.example` during implementation.)*

8. **Baseline Health Check Before Implementation Starts**
   - Verify Node.js v22+ (`node -v`), confirm `GEMINI_API_KEY`, `TAVILY_API_KEY`, and `PINECONE_API_KEY` are valid in `backend/.env`, and run `npm test` inside `backend/` so you know the v2.0 baseline passes before Phase 2 edits begin.

---

## 9. Phase 3 — Stateless Google OAuth 2.0, Per-User Authorization, Multi-User MCP & Premium UI Architecture

> **Status:** Implemented. Where this section conflicts with Sections 1–8, this section wins. In particular it replaces "No Authentication" (Sections 1.1, 5) and the single shared `GOOGLE_REFRESH_TOKEN` (Sections 8.2, 8.3, 8.5). Those sections are kept as the design history.

### 9.1 Goals

| Before (Phase 2) | Now (Phase 3) |
| :--- | :--- |
| Anyone could run the engines | Research, script, PDF and confirmation endpoints need a signed-in creator |
| One server-wide Google account for every visitor | Each creator works only in their own Google Docs and Drive |
| Long-lived refresh token in the server environment | Tokens live in the creator's own encrypted cookie |
| No database | Still no database |

### 9.2 Stateless Session

- **Cookie `cricpitch_session`:** AES-256-GCM (encrypted and authenticated), key derived from `SESSION_SECRET` with HKDF-SHA256. The cookie name is bound in as additional data, so one sealed cookie cannot be replayed as another.
- **Contents:** Google `sub`, email, name, picture, Docs-scope flag, access token, refresh token and expiry times. The browser cannot read any of it.
- **Attributes:** `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` in production, 7-day lifetime. The sealed value is capped below the browser's 4 KB cookie limit.
- **Silent refresh:** The access token is renewed about 2 minutes before expiry, or 10 minutes before for agent runs, which can take minutes.
- **Trade-off:** With no database there is no server-side session list. Signing out clears the cookie on that device. A stolen cookie stays valid until it expires, the user revokes access in their Google Account, or `SESSION_SECRET` is rotated, which signs everyone out.

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as Express API
    participant G as Google
    participant M as Docs MCP server
    B->>A: GET /api/v1/auth/google?redirectTo=/script
    A-->>B: 302 to Google + sealed transaction cookie (state, PKCE verifier)
    B->>G: Consent
    G-->>B: 302 /api/v1/auth/google/callback?code&state
    B->>A: Callback + transaction cookie
    A->>A: Compare state, then exchange code with PKCE
    A->>G: Exchange code, verify ID token
    A-->>B: Sealed session cookie, 302 /script
    B->>A: POST /api/v1/scripts/generate (cookie + X-Requested-With)
    A->>M: tools/call with this user's token in _meta
    M->>G: Docs / Drive API as this user
```

### 9.3 Authentication API

| Route | Purpose |
| :--- | :--- |
| `GET /api/v1/auth/google` | Starts sign-in. `redirectTo` must be `/hub`, `/research`, `/script` or `/`. `mode=connect-docs` asks for Docs access again. |
| `GET /api/v1/auth/google/callback` | Checks `state`, exchanges the code, sets the session and returns to the app. Failures return `?authError=<flag>`, never a raw error. |
| `GET /api/v1/auth/me` | `{ authenticated, user }` with `sub, email, name, picture, role, hasDocsScope`. Never includes tokens. |
| `POST /api/v1/auth/logout` | Clears the session. `{ "revoke": true }` also withdraws the Google grant. |

### 9.4 Authorization Rules

| Action | Signed out | Signed in, no Docs scope | Signed in with Docs scope |
| :--- | :--- | :--- | :--- |
| Landing, legal pages, `/health`, `/ready` | Yes | Yes | Yes |
| Research, script, PDF export | `401 AUTH_REQUIRED` | Yes | Yes |
| Prompt that asks for Google Docs | `401 AUTH_REQUIRED` | `403 GOOGLE_DOCS_AUTH_REQUIRED` | Yes, own Docs only |
| Approve or skip a pending Docs change | `401 AUTH_REQUIRED` | Only their own | Only their own |

- **Roles:** `creator` by default. `admin` if the verified email is in `ADMIN_EMAILS`, evaluated on every request, so removal applies at once. `requireRole()` is in place for future admin routes; no route needs it today.
- **Confirmation ownership:** Each pending change stores the `sub` that created it. Another account gets `403 CONFIRMATION_FORBIDDEN` and the change is left untouched for its owner. Tokens are 192-bit, single-use and expire after 15 minutes, with at most 20 pending per account.

### 9.5 Per-User Token Propagation to MCP

1. The API wraps the caller's access token in a `DocsCredentials` object that redacts itself when logged or serialized.
2. Each MCP call carries the token in the request's `_meta["cricpitch/google-auth"]`, outside the tool arguments.
3. The MCP server builds a Google client for that single call. It holds no credentials of its own and starts without any secrets in its environment.
4. Tokens never appear in Gemini `functionDeclarations`, prompts, tool results, traces or logs.

### 9.6 CORS, CSRF & Abuse Controls

- **CORS:** Credentials are allowed only for an exact match in `FRONTEND_URL` / `ALLOWED_ORIGINS` or the same origin. `*` is never sent with credentials.
- **CSRF:** Every state-changing request needs `X-Requested-With: XMLHttpRequest` and an allowed `Origin`, on top of `SameSite=Lax`.
- **OAuth:** Random `state`, PKCE (S256), a 10-minute sealed transaction cookie, and an allowlist for return paths to prevent open redirects.
- **Rate limits:** Generation limits count per account instead of per IP, and sign-in has its own limiter.

### 9.7 Environment Variables

| Variable | Required | Description |
| :--- | :--- | :--- |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Yes | OAuth client of type **Web application** |
| `GOOGLE_REDIRECT_URI` | Yes | `<site origin>/api/v1/auth/google/callback`, identical to the value registered with Google |
| `SESSION_SECRET` | Yes | At least 32 random characters. Production refuses sign-in without it. |
| `ADMIN_EMAILS` | No | Comma-separated admin emails |
| `GOOGLE_DRIVE_SCOPE` | No | Unset (default): `drive.file`, only docs the app created. `drive`: the whole Drive, needed to open docs made elsewhere; requires Google's restricted-scope review. |
| `GOOGLE_DRIVE_FOLDER_ID` | No | Folder for new docs. Every creator must have access to it, so leave it empty for a multi-user deployment. |

`GOOGLE_REFRESH_TOKEN` is no longer read and should be removed.

### 9.8 UI/UX Architecture

- **Two art directions, one system.** Dark is a midnight broadcast control room. Light is a sports magazine: white surfaces, near-black type. Both use the same tokens in `frontend/src/index.css`.
- **Theme tokens are Tailwind colors,** so `hover:` and opacity variants work. `dark:` follows the in-app switch, not the operating system.
- **Color has a job.** Crimson is the brand, emerald is research, amber is script, blue is Google Docs. Text uses the `ink-*` tokens, chosen to reach 4.5:1 in both themes.
- **Photography fades out through CSS masks,** so text sits on the theme's own surface rather than on a photo.
- **Motion** animates transform and opacity only, and respects "reduce motion".
- **Accessibility:** visible focus, skip link, labelled fields, arrow-key tabs and preset cards, Escape to close menus and dialogs, 44px touch targets on phones.
- **Nothing typed is lost.** Drafts, results and a pending approval survive the trip to Google in `sessionStorage`. They are restored once, only for the same account, then deleted. Signing out clears them.

| Area | What it does |
| :--- | :--- |
| Landing page | 3D cricket ball you can spin and bowl (three.js, loaded after the page is usable), a real chase that scrolls ball by ball into a script, and archive panels that open to their brief. Reduced-motion and no-WebGL visitors get the full content without the effects. |
| Sign-in gate | Replaces `/hub`, `/research` and `/script` while signed out |
| Profile menu | Identity, role, Docs status, Grant Docs Access, sign out |
| Dossier reader | Sticky section navigation, expandable sections, copy per section |
| Teleprompter | Auto-scroll timed to words per minute, text size, highlighted pauses, dimmed editing cues |

### 9.9 Known Limits

- Pending confirmations are held in memory. Run one backend instance, or use sticky sessions, until a shared store is justified.
- `SameSite=Lax` cookies need the site and API on the same site. See `DEPLOYMENT.md` Section 3 before splitting them across hosts.
- While the Google consent screen is in **Testing**, only listed test users can sign in and Google expires their refresh tokens after 7 days. With the default `drive.file` scope the app can be published without a scope review.

---

*End of Product Requirements Document & Technical Architecture Blueprint (v2.0 + Phase 2 MCP Blueprint + Phase 3 Multi-User OAuth).*

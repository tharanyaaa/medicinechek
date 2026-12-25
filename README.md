# MediCheck — AI-Assisted Fake Medicine Checker for India

> Prototype aligned with **UN SDG 3.8** (access to safe, effective, quality essential medicines) and **SDG 3.b**.
>
> **Disclaimer:** *Indicative check, not a lab test. Consult a pharmacist or doctor.* All 40 medicines, 100 batches, 10 recalls, and 60 community reports in the seed database are **clearly-labelled fictional DEMO records** (no real commercial brands).

---

## Quick Start

```bash
cd medicheck
npm install
npm run seed          # creates data/medicheck.db with fictional demo data (use --force to reset)
npm run dev           # starts Express API (:4000) + Vite PWA (:5173) together
```

Other helpful scripts:

```bash
npm test              # runs 23 Vitest unit tests (verify engine + GS1 + date edge cases)
npm run build         # builds production PWA bundle to dist/
npm run start         # serves API + built dist/ on :4000
```

## Environment Variables (`.env`)

Copy `.env.example` to `.env` (a local `.env` is already created for quick demo startup):

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4000` | Express API port |
| `CORS_ORIGIN` | `http://localhost:5173` | Allowed frontend origin |
| `DB_PATH` | `./data/medicheck.db` | SQLite database location |
| `INSPECTOR_PASSWORD` | `medicheck-demo-2026` | Password protecting `/inspector` dashboard & CSV export |
| `GEMINI_API_KEY` | *(blank)* | Optional. Enables server-side Gemini Vision strip cross-check when set. Leave blank for 100% local Tesseract + ZXing pipeline. |
| `GEMINI_MODEL` | `gemini-2.0-flash` | Gemini model used when `GEMINI_API_KEY` is configured |
| `VITE_API_BASE` | *(blank)* | Optional override for frontend API URL |

> **Security:** Never hard-code API keys in client code.
>
> **SQLite note (Node 24):** `server/db.js` prefers `better-sqlite3` when its native binary is present and automatically falls back to Node's built-in `node:sqlite` (`DatabaseSync`) on Node 22.5+/24+ when C++ build tools aren't installed.

---

## Architecture

```mermaid
flowchart LR
  subgraph Client["React + Vite + Tailwind PWA"]
    Scan["Quality Checks -> Preprocess -> ZXing + Tesseract.js"]
    Review["Editable Review + Confidence Badges"]
    Result["Result Card + Recharts + Voice + Share + Pharmacies"]
    Map["Leaflet Community Map & Filters"]
    Inspector["Inspector Dashboard (/inspector)"]
    Fallback["localStorage Seed Fallback (Offline)"]
  end

  subgraph Shared["Shared Pure Logic"]
    Verify["verify.js (0-100 Weighted Trust Score)"]
    GS1["gs1.js (GTIN Check Digit + DataMatrix Parser)"]
  end

  subgraph Server["Node.js + Express + SQLite"]
    API["REST API + Validation + Rate Limit + CORS"]
    Auth["Inspector Auth (.env)"]
    AI["Optional Gemini Vision Endpoint"]
    DB[("SQLite (better-sqlite3)")]
  end

  Scan --> Review --> Verify
  Verify -->|Online| API --> DB
  Verify -.->|API unreachable| Fallback
  Result --> Map
  Map --> API
  Inspector --> Auth --> API
  Scan -.->|Only if key set| AI
```

---

## Core API Endpoints

| Method & Path | Description |
| --- | --- |
| `GET /api/health` | Service status, DB counts, Gemini flag |
| `POST /api/verify` | Scores extracted medicine fields (0–100) and logs anonymous scan |
| `GET /api/medicines/search?q=` | Fuzzy medicine search via Fuse.js |
| `GET /api/recalls?q=` | Lists demo recalled batches |
| `GET /api/reports?medicine=&days=` | Filtered community reports for Leaflet map |
| `GET /api/reports/stats` | Aggregated counts & top batches/districts |
| `POST /api/reports` | Submits anonymous report; auto-flags batch at `>= 3` reports |
| `POST /api/inspector/login` | Authenticates inspector using `.env` password |
| `GET /api/inspector/overview` | Protected dashboard metrics & flagged batches queue |
| `PATCH /api/inspector/batches/:batchNo` | Protected action: Mark verified / Escalate |
| `GET /api/inspector/export` | Protected CSV export of flagged batches |
| `POST /api/ai/extract` | Optional Gemini Vision cross-check (disabled when key missing) |

---

## 3-Minute Live Demo Script

1. **0:00 – Problem & Home (30s):** Open `http://localhost:5173`. Highlight SDG 3.8/3.b purpose, privacy-first badge (*processed locally unless you tap Report*), language selector (**English / தமிழ் / हिन्दी / తెలుగు**), and toggle **Voice-first mode** to show large text + auto read-aloud.
2. **0:30 – Demo Mode: Genuine vs Expired (45s):** Toggle **Demo Mode ON**. Open **Genuine Strip** → Review step shows editable fields + confidence → Run Trust Score → **GREEN (90+)** with radar/bar breakdown. Go back and open **Expired Batch** → **RED** with bold *"Do not take this medicine"* safety warning.
3. **1:15 – Recalled & Suspicious Packaging (45s):** Open **Recalled Batch** → forced **RED** citing active recall + citizen reports. Tap **Report this batch** (submit a test report in Chennai `600001`). Show **Read aloud**, **Share**, and **Find Jan Aushadhi / Pharmacy**.
4. **2:00 – Live Community Map & Inspector Dashboard (45s):** Open **Map**, tap **Simulate live reports** to add hotspots in real time across India. Open **Inspector** (`/inspector`, password `medicheck-demo-2026`), point out R/Y/G chart, district bar chart, click **Escalate** or **Mark verified**, and export CSV.
5. **2:45 – Offline Resilience & Wrap (15s):** Explain that stopping the backend triggers the amber offline banner and seamlessly falls back to `localStorage` so citizens (and stage demos!) never hit a broken screen.

---

## Limitations & Future Work

- **Not a chemical lab test:** Visual, barcode, text, and database checks can flag anomalies but cannot confirm active pharmaceutical ingredient (API) purity chemically.
- **Demo dataset:** All seeded medicines, manufacturers, recalls, and pharmacies are fictional sample records labelled `DEMO`.
- **OCR variance on foil:** Reflective aluminium blister foils remain challenging on budget cameras; quality checks prompt retakes and human review catches OCR typos.
- **Roadmap for real deployment:**
  - Integrate official **CDSCO / NSQ alert feeds** and **GS1 India** manufacturer registries via signed APIs.
  - Add **tamper-evident track-and-trace** (blockchain/verifiable serial-number ledger) to prevent batch cloning.
  - Train a lightweight **on-device vision model** (MobileNet/ONNX) on genuine reference strip photography for stronger packaging verification.
  - Add **background sync** for offline citizen reports queued in low-connectivity rural PHCs.

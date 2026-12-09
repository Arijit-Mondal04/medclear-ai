# MedClear AI

**Lab reports, in plain language.**  
**Live Demo:** [https://medclear-ai.vercel.app](https://medclear-ai.vercel.app)

MedClear AI is a patient-friendly medical lab report explainer built to help patients and caregivers understand blood tests and diagnostic panels without medical jargon, anxiety, or unnecessary data exposure.

---

## Data Transparency & Reviewer Guide

- **Synthetic Demo Fixture:** The built-in one-click sample (`public/sample-lab-report.png` and the manual CBC preset) is a **Sample CBC Report (Synthetic Demo Data)** provided solely so reviewers can test the application immediately without needing a personal medical record.
- **Live Multimodal Extraction (No Mocked Responses):** Every report—including the sample—is parsed dynamically in real time via `/api/analyze` using Google Gemini (`@google/genai`). Reviewers can upload **any** real or custom lab report image (PNG/JPG) or PDF (such as a CBC, Lipid Profile, Liver/Kidney Function Test, Thyroid Panel, or HbA1c sheet) to verify live extraction.
- **Anti-Hallucination Guardrails:** System prompts instruct the model to extract only biomarkers, values, and reference intervals explicitly present on the uploaded document rather than inferring or fabricating missing numbers.

---

## Key Features

- **Multimodal Report Parsing & Manual Entry:** Upload a photo or PDF of a lab report, load the synthetic CBC sample in one click, or enter biomarker values manually.
- **Visual Biomarker Range Bars:** Every extracted parameter displays the measured value, clinical reference interval, status badge (`Normal`, `Borderline`, `High`, `Low`), and a visual position bar relative to standard thresholds.
- **Plain-Language Insights & Doctor Questions:** Translates clinical terminology into clear explanations alongside practical, context-aware questions to ask a physician at the next visit.
- **Multilingual Explanations & Audio Read-Aloud:** Supports **English**, **Hindi (हिन्दी)**, and **Bengali (বাংলা)** across the workspace, paired with server-backed audio playback (`/api/tts`) for elderly patients, caregivers, and low-vision accessibility.
- **Side-by-Side Report Comparison:** Compare two lab reports across visits via `/api/compare` to track how biomarkers change over time.
- **Caregiver & Clinician Export:** One-click plain-text summary copy for sharing with family caregivers, plus clean print/PDF layouts for clinic visits.
- **Session-Only Privacy & Non-Diagnostic Guardrails:** Processes reports in-memory for the active browser session with no database persistence, includes a one-click **Delete All Data** wipe, and enforces educational, non-diagnostic boundaries.

---

## Tech Stack

- **Framework:** Next.js (App Router), React, TypeScript
- **Styling & Animation:** Tailwind CSS ("Clinical Clarity" design system), Motion
- **AI & Audio Pipeline:** Google Gemini API (`@google/genai`) with server-side TTS and automatic MP3 chunking fallback

---

## Local Development

1. **Clone the repository:**
   ```bash
   git clone [https://github.com/](https://github.com/)<your-github-username>/medclear-ai.git
   cd medclear-ai
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure environment variables:**
   Create a `.env.local` file in the project root and add your Google AI Studio API key:
   ```env
   GEMINI_API_KEY=your_google_ai_studio_api_key
   ```

4. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser.

---

> **Medical Disclaimer:** MedClear AI is built strictly for educational and informational purposes. It does not provide medical diagnoses, treatment plans, or professional clinical advice. Always consult a qualified healthcare provider to interpret lab results and guide medical decisions.
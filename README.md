# MedClear AI

**Lab reports, in plain language.**  
**Live Demo:** [https://medclear-ai.vercel.app](https://medclear-ai.vercel.app)

MedClear AI is a patient-friendly medical lab report explainer designed to help patients and caregivers understand blood tests and diagnostic panels without medical jargon, anxiety, or unnecessary data exposure.

---

## Key Features

- **Multimodal Report Parsing & Manual Entry:** Upload a photo or PDF of a lab report, load the built-in sample Complete Blood Count (CBC) report in one click, or enter biomarker values manually.
- **Visual Biomarker Range Bars:** Every extracted parameter displays the measured value, clinical reference interval, status badge (`Normal`, `Borderline`, `High`, `Low`), and a visual range bar showing where the reading sits relative to standard thresholds.
- **Plain-Language Insights & Doctor Questions:** Translates clinical terminology into accessible explanations alongside practical, context-aware questions to discuss with a physician at the next appointment.
- **Multilingual Explanations & Audio Read-Aloud:** Supports **English**, **Hindi (हिन्दी)**, and **Bengali (বাংলা)** across the workspace, paired with server-backed audio playback (`/api/tts`) for elderly patients, caregivers, and low-vision accessibility.
- **Side-by-Side Report Comparison:** Compare two lab reports across visits to track changes and trends over time.
- **Caregiver & Clinician Export:** One-click plain-text summary copy for sharing with family caregivers, plus clean print/PDF layouts for clinic visits.
- **Session-Only Privacy & Non-Diagnostic Guardrails:** Processes reports in-memory for the active session without storing medical records in a persistent database, includes a one-click **Delete All Data** reset, and enforces educational, non-diagnostic clinical boundaries.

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

## Project Structure

```text
src/
├── app/
│   ├── api/
│   │   ├── analyze/route.ts    # Multimodal lab report extraction & plain-language explanation
│   │   ├── compare/route.ts    # Multi-report trend comparison
│   │   └── tts/route.ts        # Multilingual text-to-speech with MP3 fallback
│   ├── icon.svg                # Brand favicon
│   └── page.tsx                # Main application entry
├── components/                 # Clinical Clarity UI, range bars, language & audio controls
├── data/                       # Built-in sample CBC report data
├── hooks/                      # Audio playback and session state hooks
├── lib/                        # Server-side Gemini client, language configs, helpers
└── types/                      # TypeScript interfaces for lab biomarkers & reports
```

---

> **Medical Disclaimer:** MedClear AI is built strictly for educational and informational purposes. It does not provide medical diagnoses, treatment plans, or professional clinical advice. Always consult a qualified healthcare provider to interpret lab results and guide medical decisions.
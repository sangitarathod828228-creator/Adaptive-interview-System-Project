# PrepPilot AI — Adaptive Technical Interview & Viva Preparation System

## Run in VS Code
1. Extract the ZIP file.
2. Open the `adaptive_interview_system` folder in VS Code.
3. Install the **Live Server** extension (recommended).
4. Right-click `index.html` → **Open with Live Server**.
   - Camera/microphone permissions generally require `localhost` or HTTPS.
   - Internet is needed for the PDF.js CDN and Google Fonts.

## Included in this prototype
- Responsive dashboard-style website UI
- Notes input and browser-local saving
- Text extraction from selectable-text PDFs with PDF.js
- Five-stage, 100-mark assessment flow:
  - MCQ: 20 marks
  - Written answers: 25 marks
  - Technical reasoning: 25 marks
  - Speaking mock interview: 20 marks
  - Trap questions: 10 marks
- One question at a time, next/back controls, progress bar
- Optional browser text-to-speech, speech input, and camera preview
- End-of-session dashboard with stage marks, strengths, weak areas, and recommendations
- English/Hinglish preference selector

## Important project limitations
This is a frontend-only academic prototype. It does **not** include a real AI model, server, database, OCR for scanned PDFs, identity verification, proctoring, or reliable automatic evaluation of written/speaking answers. Written scores are demo estimates based on answer length and keywords; do not use them for real hiring or high-stakes assessment. Camera video stays in the browser and is not recorded or analysed. Speech recognition availability depends on browser support and permissions.

## Suggested next development steps
1. Backend API (Python FastAPI or Node.js/Express) and database (SQLite/PostgreSQL).
2. Secure authentication and per-user assessment history.
3. PDF OCR for scanned documents.
4. AI service integration for question generation and rubric-based feedback, with clear user consent and rate limits.
5. Human-reviewed scoring rubric, accessibility checks, and privacy controls.
6. Store score breakdown by topic and allow users to download a result report.

## Customising questions
Edit the `defaultQuestions` array and `makeNoteQuestions()` function in `script.js`.

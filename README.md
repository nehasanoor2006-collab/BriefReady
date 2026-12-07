# BriefReady — AI-Powered Requirement Clarification Platform

Built for the **CodeAstra India 2026** hackathon.

BriefReady transforms vague client project requests into structured, evidence-backed clarity:
- Confirmed requirements with verbatim quotes from the original request
- Unclear requirements flagged as **To Be Confirmed**
- Missing information (timeline, budget, target roles, hosting, etc.) never invented
- Prioritized clarification questions (High / Medium / Low) ready to copy for the client
- Editable deliverables checklist and structured project brief with Markdown export

## Architecture
- **Frontend:** React + TypeScript + Tailwind CSS + Vite (`frontend/`)
- **Backend:** Python FastAPI + Pydantic + SQLite (`backend/`)
- **LLM Integration:** Backend-only via environment variables (`OPENAI_API_KEY` or `GEMINI_API_KEY`). If no key is configured, BriefReady runs in a clearly labelled **Demo Mode** with deterministic analysis.

## Running Locally

### 1. Backend (FastAPI)
```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
uvicorn app.main:app --reload --port 8000
```

### 2. Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

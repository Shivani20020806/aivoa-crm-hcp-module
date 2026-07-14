# AI-First CRM — HCP Module (Log Interaction Screen)

Production-ready monorepo for an **AI-first CRM Log Interaction** experience: pharmaceutical reps describe HCP visits in natural language; a LangGraph agent (Groq `gemma2-9b-it`) extracts structured fields, updates the form in real time, and can search HCPs, check sample inventory, and schedule follow-ups.

```
Aivoa/
├── backend/          # FastAPI + SQLAlchemy + LangGraph + Groq
├── frontend/         # React + Redux Toolkit + Tailwind + Inter
├── README.md
└── .gitignore
```

---

## Features

| Area | Details |
|------|---------|
| **Structured form** | HCP select, meeting/call type, date/time, attendees, topics, materials, samples, sentiment, outcomes, follow-ups |
| **AI Assistant** | Chat panel that calls `POST /api/chat` and auto-fills the left form when tools run |
| **5 agent tools** | `log_interaction`, `edit_interaction`, `search_hcp`, `check_sample_inventory`, `schedule_followup` |
| **CRUD API** | Manual create/update of interactions plus HCP & sample helper endpoints |
| **DB** | SQLite by default; PostgreSQL via `DATABASE_URL` |

---

## Prerequisites

- **Python** 3.10+ from [python.org](https://www.python.org/downloads/) (official Windows installer / CPython). Avoid MSYS2/MinGW Python — many wheels (e.g. `pydantic-core`) will fail to build there.
- **Node.js** 18+ and npm
- A free [Groq API key](https://console.groq.com) (optional — demo mode works without it, but tools will not run via the LLM)

---

## 1. Backend setup

```bash
cd backend

# Create and activate a virtual environment
python -m venv .venv

# Windows
.venv\Scripts\activate

# macOS / Linux
source .venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Configure environment
copy .env.example .env      # Windows
# cp .env.example .env     # macOS / Linux
```

### Environment variables (`backend/.env`)

| Variable | Description | Example |
|----------|-------------|---------|
| `GROQ_API_KEY` | Groq API key for `gemma2-9b-it` | `gsk_...` |
| `DATABASE_URL` | SQLAlchemy DB URL | `sqlite:///./crm.db` or `postgresql://user:pass@localhost:5432/aivoa_crm` |
| `CORS_ORIGINS` | Allowed frontend origins (comma-separated) | `http://localhost:5173` |

### Run the API

```bash
cd backend
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

- API docs: http://localhost:8000/docs  
- Health: http://localhost:8000/api/health  

Tables are created and mock HCPs/Samples are seeded automatically on startup.

---

## 2. Frontend setup

From the **repo root** (`Aivoa/`):

```bash
npm run install:all
npm run dev
```

Or from `frontend/` directly:

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173 — Vite proxies `/api` to `http://localhost:8000`.

Optional: set `VITE_API_URL` in `frontend/.env` if the API is not on the same host (defaults to relative `/api`).

---

## API reference

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/chat` | Send message to LangGraph agent; returns reply + `form_updates` |
| `POST` | `/api/interactions` | Manually create an interaction |
| `PUT` | `/api/interactions/{id}` | Manually update an interaction |
| `GET` | `/api/hcps` | List / search HCPs (`?q=` optional) |
| `GET` | `/api/samples` | List sample inventory |
| `GET` | `/api/followups` | List pending follow-up tasks |

### Example chat request

```json
{
  "message": "Met with Dr. Sarah Chen today about Cardiozol 20mg, positive meeting, left 2 samples",
  "history": [],
  "form_state": null
}
```

---

## Agent tools

1. **log_interaction** — Parse free text → save interaction → return form field updates  
2. **edit_interaction** — Patch an existing interaction by ID  
3. **search_hcp** — Find HCPs by name or specialty  
4. **check_sample_inventory** — Query product sample stock  
5. **schedule_followup** — Create a pending follow-up task  

---

## UI walkthrough

1. **Left column** — Edit fields manually or wait for the AI to populate them.  
2. **Summarize from Voice Note** — Mock transcription that fills Topics Discussed.  
3. **Right column** — Type a description and click **Log**. When the agent calls `log_interaction`, the form updates immediately via Redux.  
4. **Save Interaction** — Persists the current form via `POST`/`PUT /api/interactions`.

---

## Tech stack

**Backend:** FastAPI, SQLAlchemy, LangGraph, LangChain-Groq, python-dotenv, SQLite/PostgreSQL  

**Frontend:** React 18, Redux Toolkit, Vite, Tailwind CSS, Google Inter font  

---

## Troubleshooting

| Issue | Fix |
|-------|-----|
| Chat says API key not configured | Set a valid `GROQ_API_KEY` in `backend/.env` and restart uvicorn |
| CORS errors | Ensure `CORS_ORIGINS` includes your frontend origin |
| Frontend cannot reach API | Confirm backend is on `:8000` and Vite proxy is active |
| Empty HCP dropdown | Hit `/api/hcps` — restart backend to re-seed if DB was wiped |

---

## License

MIT — built as an assignment reference for the Aivoa AI-First CRM HCP Module.

# BriefReady

Turn unclear project requests into clear, actionable briefs.

## Project Structure

- `backend/` — Python FastAPI server with Pydantic schemas, Google GenAI structured output, and Adaption Labs fallback/stack support.
- `frontend/` — React + TypeScript + Vite + Tailwind CSS UI.

## 1. Backend Setup (VS Code Terminal)

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
```

Edit `backend/.env` and add at least one key:
- `GEMINI_API_KEY` from [Google AI Studio](https://aistudio.google.com/)
- `ADAPTION_API_KEY` from [Adaption Labs](https://docs.adaptionlabs.ai/)

Run the API server:

```powershell
uvicorn main:app --reload --port 8000
```

Run offline backend tests:

```powershell
pytest
```

Run the 10-request evaluation script (once API keys are set):

```powershell
python evaluate.py auto
```

## 2. Frontend Setup (Second VS Code Terminal)

Requires Node.js (v20+ recommended):

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

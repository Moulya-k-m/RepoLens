# RepoLens

**Understand Any Codebase. Instantly.**

RepoLens is an AI-powered GitHub repository analysis platform that fetches public GitHub repositories, performs multi-language static code analysis (Python AST, JavaScript/TypeScript, and configuration metadata), builds interactive dependency graphs with NetworkX and React Flow, computes architectural & complexity insights, and provides a grounded AI repository assistant.

## Features

- **GitHub Repository Integration**: URL validation, metadata retrieval, concurrent bounded file fetching, rate-limit handling, and SQLite caching with optional force re-analysis.
- **Multi-Language Static Analysis**: Python AST extraction (functions, methods, nested functions, classes, inheritance, arguments, docstrings, cyclomatic complexity, `__main__` entry points) plus JS/TS/Go/Rust/Config parsing.
- **Interactive File Explorer & Code Viewer**: Hierarchical directory tree, language filtering, syntax-highlighted code viewer, file responsibility summary, clickable cross-file import navigation, and jump-to-line symbol inspector.
- **Interactive Dependency Graph**: Powered by React Flow & NetworkX with topological/layered layout, minimap, zoom/pan, neighborhood isolation, external package toggle, and circular dependency detection.
- **Code Insights Dashboard**: Recharts visualizations for language breakdown, directory footprint, complexity hotspots, hub modules, class inheritance hierarchies, and circular import cycles.
- **Grounded AI Repository Assistant**: Answers codebase questions using retrieved AST symbols, dependency edges, and source snippets via Gemini API (or OpenAI-compatible API), with deterministic grounded static fallback when no API key is configured.

## Project Structure

```text
RepoLens/
├── backend/
│   ├── app/
│   │   ├── analyzers/      # Python AST, multi-language parser, NetworkX dependency graph
│   │   ├── api/            # FastAPI route handlers (/api/v1/repositories/...)
│   │   ├── core/           # Pydantic settings & configuration
│   │   ├── database/       # SQLAlchemy engine, session, SQLite schema migration
│   │   ├── models/         # Repository, RepositoryFile, Symbol, Dependency, ChatMessage
│   │   ├── schemas/        # Pydantic v2 request/response models
│   │   ├── services/       # GitHub client, analyzer pipeline, grounded AI assistant
│   │   ├── compat.py       # Python 3.14 compatibility patch
│   │   └── main.py         # FastAPI entry point
│   ├── tests/              # Pytest unit & integration tests
│   └── requirements.txt
└── frontend/
    ├── src/
    │   ├── components/     # Dashboard, Explorer, DependencyGraph, CodeInsights, AIAssistant
    │   ├── services/       # Typed API client
    │   ├── test/           # Vitest + Testing Library tests
    │   ├── types/          # TypeScript interfaces
    │   └── utils/          # Syntax highlighter
    ├── package.json
    └── vite.config.ts
```

## Configuration

Copy `.env.example` to `.env` (in the project root or `backend/`) if you want to configure optional keys:

- `GITHUB_TOKEN`: Optional GitHub personal access token for higher API rate limits.
- `GEMINI_API_KEY`: Optional Google Gemini API key to enable full natural-language AI explanations (when omitted, the AI Assistant runs in Grounded Static Analysis Mode).

## Getting Started

### 1. Backend (FastAPI)

```powershell
cd backend
.\venv\Scripts\activate  # or: python -m venv .venv && .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### 2. Frontend (React + Vite)

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser. Vite proxies `/api` and `/health` requests to `http://127.0.0.1:8000`.

## Running Tests

### Backend

```powershell
.\backend\venv\Scripts\python.exe -m pytest backend/tests -v
```

### Frontend

```powershell
cd frontend
npm run typecheck
npm test
npm run build
```

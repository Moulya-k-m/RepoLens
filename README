# RepoLens 🔍
### AI-Powered GitHub Repository Analyzer

RepoLens is an intelligent repository analysis platform that helps developers understand the internal structure, dependencies, complexity, and architecture of GitHub repositories.

Instead of manually exploring hundreds of files, developers can analyze a repository, visualize its dependencies, explore source code, identify structural insights, and interact with an AI assistant that answers questions grounded in the analyzed codebase.

**🌐 Live Demo:** https://repo-lens-psi-kohl.vercel.app

**⚙️ Backend API:** https://repolens-0h5t.onrender.com

**📖 API Documentation:** https://repolens-0h5t.onrender.com/docs

---

## ✨ Features

### 1. Repository Analysis
- Analyze public GitHub repositories.
- Extract repository structure and source files.
- Support multi-language static code parsing.
- Track repository analysis progress.

### 2. Interactive Dependency Graph
- Visualize relationships between source files.
- Explore internal dependencies interactively.
- Identify dependency cycles and structural relationships.

### 3. Code Insights
- Analyze code complexity.
- Identify dependency cycles.
- Generate repository-level structural insights.
- Explore statistics about the analyzed codebase.

### 4. Syntax-Highlighted Code Explorer
- Browse repository files.
- Explore source code with syntax highlighting.
- Search and filter files.
- Inspect individual file details and symbols.

### 5. AI-Powered Assistant
- Ask questions about an analyzed repository.
- Receive context-grounded answers based on repository information.
- Explore code functionality and dependencies through natural language.
- Maintain and manage conversation history.

### 6. Interactive Dashboard
- View repository statistics and analysis summaries.
- Explore visual charts and insights.
- Monitor repository analysis progress.

---

## 🛠️ Tech Stack

| Layer | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite |
| UI & Styling | Tailwind CSS |
| Visualization | Recharts, React Flow |
| Backend | Python, FastAPI |
| Database | SQLite, SQLAlchemy |
| Data Validation | Pydantic |
| Code Analysis | Static parsing, NetworkX |
| AI Integration | Google Gemini |
| Testing | Pytest, Vitest |
| Deployment | Vercel, Render |

---

## 🏗️ Architecture

RepoLens follows a client-server architecture.

- **Frontend:** React application responsible for the dashboard, repository explorer, dependency visualization, code insights, and AI assistant interface.
- **Backend:** FastAPI application responsible for repository analysis, code parsing, dependency extraction, database operations, and AI integration.
- **Database:** SQLite with SQLAlchemy for storing repository analysis information.
- **AI Layer:** Gemini-powered assistant for answering questions using repository context.

---

## 📁 Project Structure

```text
RepoLens/
│
├── backend/
│   ├── app/
│   │   ├── api/
│   │   ├── core/
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── services/
│   │   └── main.py
│   ├── tests/
│   ├── requirements.txt
│   └── start_backend.bat
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── types/
│   │   └── App.tsx
│   ├── package.json
│   └── vite.config.ts
│
├── .gitignore
└── README.md
```

---

## 🚀 Getting Started

### Prerequisites

- Python 3.11 or later
- Node.js and npm
- Git
- Google Gemini API key

### 1. Clone the repository

```bash
git clone https://github.com/Moulya-k-m/RepoLens.git
cd RepoLens
```

### 2. Backend Setup

```bash
cd backend
python -m venv venv
```

Activate the virtual environment.

**Windows:**

```powershell
venv\Scripts\activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

Configure your environment variables using a `.env` file.

```env
LLM_PROVIDER=gemini
GEMINI_API_KEY=your_api_key_here
GEMINI_MODEL=your_supported_gemini_model
```

Start the backend:

```bash
uvicorn app.main:app --reload --port 8000
```

Backend API: `http://localhost:8000`

API documentation: `http://localhost:8000/docs`

### 3. Frontend Setup

Open a new terminal:

```bash
cd frontend
npm install
```

Create a `.env` file in the frontend directory:

```env
VITE_API_BASE_URL=http://localhost:8000
```

Start the development server:

```bash
npm run dev
```

Frontend: `http://localhost:5173`

---

## 🧪 Testing

### Backend Tests

```bash
cd backend
pytest
```

### Frontend Tests

```bash
cd frontend
npm run test
```

### TypeScript Type Checking

```bash
npm run typecheck
```

### Production Build

```bash
npm run build
```

---

## ☁️ Deployment

RepoLens is deployed using:

| Component | Platform |
|---|---|
| Frontend | Vercel |
| Backend | Render |

**Live Application:** https://repo-lens-psi-kohl.vercel.app

**Backend Health Check:** https://repolens-0h5t.onrender.com/health

The frontend communicates with the deployed backend through the `VITE_API_BASE_URL` environment variable.

Sensitive API keys are configured through hosting environment variables and should never be committed to the repository.

---

## 🔐 Environment Variables

### Backend

| Variable | Description |
|---|---|
| `LLM_PROVIDER` | AI provider selection |
| `GEMINI_API_KEY` | Google Gemini API key |
| `GEMINI_MODEL` | Gemini model selection |
| `GITHUB_TOKEN` | Optional GitHub API token |
| `DATABASE_URL` | Database connection URL |

### Frontend

| Variable | Description |
|---|---|
| `VITE_API_BASE_URL` | Backend API base URL |

---

## 🎯 Project Objectives

- Simplify the understanding of complex GitHub repositories.
- Automate structural and dependency analysis.
- Make codebase exploration more interactive.
- Identify potential architectural issues.
- Provide an AI-assisted interface for understanding source code.

---

## 🔮 Future Enhancements

- Advanced repository comparison.
- Deeper code quality and maintainability analysis.
- Enhanced security and vulnerability insights.
- More comprehensive programming language support.
- Advanced AI-assisted code navigation.

---

## 👩‍💻 Author

**Moulya K M**

B.E. Computer Science and Engineering – Artificial Intelligence and Machine Learning

GitHub: [Moulya-k-m](https://github.com/Moulya-k-m)

---

*RepoLens — Explore your codebase. Understand your architecture. Build smarter.*

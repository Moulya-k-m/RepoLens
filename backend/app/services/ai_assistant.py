import logging
import re
from typing import Any

import httpx
from sqlalchemy.orm import Session

from app.core.settings import settings
from app.models.repository import ChatMessage, Dependency, Repository, RepositoryFile, Symbol
from app.services.analyzer_service import compute_insights_from_db

logger = logging.getLogger(__name__)

_STOPWORDS = {
    "what", "does", "this", "that", "these", "those", "the", "a", "an", "is", "are",
    "was", "were", "be", "been", "how", "why", "where", "when", "which", "who",
    "can", "could", "would", "should", "do", "did", "in", "on", "at", "to", "for",
    "of", "with", "from", "by", "about", "into", "and", "or", "not", "it", "its",
    "project", "repo", "repository", "codebase", "explain", "tell", "me", "please",
    "show", "find", "understand", "first", "interact", "work", "works", "begin",
    "start", "purpose", "file", "module", "function", "class",
}


def _tokenize_question(question: str) -> list[str]:
    tokens = re.findall(r"[A-Za-z0-9_./\-]+", question.lower())
    return [t for t in tokens if len(t) > 1 and t not in _STOPWORDS]


class RepositoryAIAssistant:
    """
    Grounded AI assistant that answers questions about an analyzed repository
    using real AST symbols, dependency graphs, insights, and retrieved source code.
    Falls back cleanly to deterministic grounded static synthesis when no LLM API key is configured.
    """

    def __init__(self, db: Session):
        self.db = db

    def is_llm_configured(self) -> tuple[bool, str, str]:
        provider = (settings.llm_provider or "gemini").lower()
        if provider == "openai" and settings.openai_api_key:
            return True, "openai", settings.openai_model
        if settings.gemini_api_key:
            return True, "gemini", settings.gemini_model
        if settings.openai_api_key:
            return True, "openai", settings.openai_model
        return False, "static-analysis", "grounded-retriever-v1"

    def _retrieve_context(
        self,
        repo: Repository,
        question: str,
        active_file_path: str | None = None,
    ) -> dict[str, Any]:
        insights = repo.insights_json or compute_insights_from_db(self.db, repo)
        files = self.db.query(RepositoryFile).filter(RepositoryFile.repository_id == repo.id).all()
        symbols = self.db.query(Symbol).filter(Symbol.repository_id == repo.id).all()
        deps = self.db.query(Dependency).filter(Dependency.repository_id == repo.id).all()

        symbols_by_file: dict[int, list[Symbol]] = {}
        for s in symbols:
            symbols_by_file.setdefault(s.file_id, []).append(s)

        deps_by_source: dict[str, list[Dependency]] = {}
        deps_by_target: dict[str, list[Dependency]] = {}
        for d in deps:
            deps_by_source.setdefault(d.source_file, []).append(d)
            if d.target_file:
                deps_by_target.setdefault(d.target_file, []).append(d)

        tokens = _tokenize_question(question)
        q_lower = question.lower()

        scored_files: list[tuple[int, RepositoryFile, list[str]]] = []
        hub_paths = {h["path"] for h in (insights.get("hub_modules", {}).get("most_imported") or [])}

        for f in files:
            score = 0
            reasons: list[str] = []
            path_l = f.path.lower()
            name_l = f.name.lower()

            if active_file_path and f.path == active_file_path:
                score += 60
                reasons.append("Currently active file in explorer")

            if f.path.lower() in q_lower or name_l in q_lower:
                score += 45
                reasons.append("Explicitly mentioned in question")

            for tok in tokens:
                if tok in path_l:
                    score += 18
                    reasons.append(f"Path matches '{tok}'")
                if f.summary and tok in f.summary.lower():
                    score += 6

            file_syms = symbols_by_file.get(f.id, [])
            matched_syms: list[Symbol] = []
            for sym in file_syms:
                sym_l = sym.name.lower()
                if sym_l in q_lower:
                    score += 30
                    matched_syms.append(sym)
                    reasons.append(f"Defines symbol '{sym.name}'")
                elif any(tok in sym_l for tok in tokens):
                    score += 12
                    matched_syms.append(sym)
                elif sym.docstring and any(tok in sym.docstring.lower() for tok in tokens):
                    score += 6

            if name_l in ("readme.md", "readme.rst"):
                score += 14 if any(w in q_lower for w in ("what", "do", "does", "overview", "contribute", "install", "about")) else 6
                reasons.append("Project README")
            if f.is_entry_point:
                score += 12 if any(w in q_lower for w in ("begin", "start", "entry", "execution", "architecture", "first")) else 4
                reasons.append("Detected entry point")
            if f.is_config:
                score += 8 if any(w in q_lower for w in ("depend", "package", "setup", "config", "build", "contribute", "test")) else 2
            if f.path in hub_paths:
                score += 8
                reasons.append("Core imported module")

            if score > 0:
                scored_files.append((score, f, list(dict.fromkeys(reasons))))

        scored_files.sort(key=lambda x: (x[0], x[1].lines_count), reverse=True)
        top_entries = scored_files[:6]

        # Ensure at least README or entry point if nothing scored high
        if not top_entries and files:
            fallback = sorted(
                files,
                key=lambda f: (f.name.lower().startswith("readme"), f.is_entry_point, f.lines_count),
                reverse=True,
            )[:4]
            top_entries = [(1, f, ["Repository file"]) for f in fallback]

        references: list[dict[str, Any]] = []
        snippets: list[str] = []

        for _, f, reasons in top_entries:
            file_syms = symbols_by_file.get(f.id, [])
            out_deps = [d for d in deps_by_source.get(f.path, []) if d.is_internal and d.target_file]
            in_deps = deps_by_target.get(f.path, [])

            # Pick first matching symbol or first symbol
            chosen_sym = None
            for sym in file_syms:
                if sym.name.lower() in q_lower or any(tok in sym.name.lower() for tok in tokens):
                    chosen_sym = sym
                    break
            if not chosen_sym and file_syms:
                chosen_sym = file_syms[0]

            references.append({
                "file_path": f.path,
                "file_id": f.id,
                "symbol_name": chosen_sym.name if chosen_sym else None,
                "line_number": chosen_sym.line_number if chosen_sym else 1,
                "reason": "; ".join(reasons[:2]) if reasons else (f.role or "Relevant file"),
            })

            # Extract relevant code excerpt
            lines = (f.content or "").splitlines()
            if chosen_sym and len(lines) > 90:
                start = max(0, chosen_sym.line_number - 6)
                end = min(len(lines), (chosen_sym.end_line_number or chosen_sym.line_number + 40) + 5)
                excerpt_lines = [f"{i + 1}: {lines[i]}" for i in range(start, min(end, start + 90))]
            else:
                excerpt_lines = [f"{i + 1}: {lines[i]}" for i in range(min(len(lines), 90))]

            sym_summary = ", ".join(f"{s.symbol_type} {s.name} (L{s.line_number})" for s in file_syms[:12])
            out_summary = ", ".join(sorted({d.target_file for d in out_deps if d.target_file})[:8])
            in_summary = ", ".join(sorted({d.source_file for d in in_deps})[:8])

            snippets.append(
                f"=== FILE: {f.path} (Role: {f.role or 'Module'}, Language: {f.language}, Lines: {f.lines_count}) ===\n"
                f"Summary: {f.summary or 'N/A'}\n"
                f"Symbols: {sym_summary or 'None'}\n"
                f"Imports internal files: {out_summary or 'None'}\n"
                f"Imported by: {in_summary or 'None'}\n"
                f"Code Excerpt:\n" + "\n".join(excerpt_lines)
            )

        return {
            "insights": insights,
            "files": files,
            "symbols": symbols,
            "deps": deps,
            "deps_by_source": deps_by_source,
            "deps_by_target": deps_by_target,
            "symbols_by_file": symbols_by_file,
            "top_files": top_entries,
            "references": references,
            "snippets_text": "\n\n".join(snippets),
        }

    def _build_system_prompt(self, repo: Repository, ctx: dict[str, Any]) -> str:
        insights = ctx["insights"]
        langs = ", ".join(f"{l['language']} ({l['percentage']}%)" for l in insights.get("languages", [])[:6])
        entry_pts = ", ".join(e["path"] for e in insights.get("entry_points", [])[:6]) or "None explicitly detected"
        configs = ", ".join(c["path"] for c in insights.get("config_files", [])[:8]) or "None"
        hubs = ", ".join(f"{h['path']} ({h['in_degree']} dependents)" for h in (insights.get("hub_modules", {}).get("most_imported") or [])[:5]) or "None"
        cycles = insights.get("circular_dependencies") or []
        ext_pkgs = ", ".join(p["name"] for p in insights.get("top_external_packages", [])[:12]) or "None"

        return (
            "You are RepoLens AI, an expert software architecture assistant.\n"
            "STRICT GROUNDING RULES:\n"
            "1. Answer ONLY using facts from the repository metadata, analysis metrics, and retrieved code snippets below.\n"
            "2. NEVER invent or guess file paths, function names, class names, line numbers, or dependencies.\n"
            "3. When referencing a file or symbol, wrap exact paths in backticks like `path/to/file.py`.\n"
            "4. If the retrieved context does not contain enough information to answer part of a question, say so explicitly.\n\n"
            f"REPOSITORY METADATA:\n"
            f"- Name: {repo.owner}/{repo.name} ({repo.url})\n"
            f"- Description: {repo.description or 'None'}\n"
            f"- Primary Language: {repo.language or 'Unknown'}\n"
            f"- Languages Breakdown: {langs}\n"
            f"- Metrics: {repo.analyzed_files_count or repo.python_files} analyzed files (of {repo.total_files} total), "
            f"{repo.total_directories} directories, {repo.total_lines} lines, "
            f"{repo.total_functions} functions/methods, {repo.total_classes} classes, {repo.total_dependencies} imports\n"
            f"- Entry Points: {entry_pts}\n"
            f"- Key Config Files: {configs}\n"
            f"- Core Hub Modules: {hubs}\n"
            f"- Circular Dependencies Count: {len(cycles)}\n"
            f"- Top External Dependencies: {ext_pkgs}\n\n"
            f"RETRIEVED FILES & SOURCE CODE:\n{ctx['snippets_text']}"
        )

    def _call_gemini(self, system_prompt: str, question: str, history: list[ChatMessage]) -> str:
        api_url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{settings.gemini_model}:generateContent?key={settings.gemini_api_key}"
        )
        contents = []
        for msg in history[-6:]:
            role = "model" if msg.role == "assistant" else "user"
            contents.append({"role": role, "parts": [{"text": msg.content}]})
        contents.append({"role": "user", "parts": [{"text": question}]})

        payload = {
            "systemInstruction": {"parts": [{"text": system_prompt}]},
            "contents": contents,
            "generationConfig": {
                "temperature": 0.2,
                "maxOutputTokens": 1200,
            },
        }
        with httpx.Client(timeout=30.0) as client:
            res = client.post(api_url, json=payload)
            if res.status_code != 200:
                raise RuntimeError(f"Gemini API error (HTTP {res.status_code}): {res.text[:300]}")
            data = res.json()
            candidates = data.get("candidates") or []
            if not candidates:
                raise RuntimeError("Gemini API returned no candidates.")
            parts = candidates[0].get("content", {}).get("parts") or []
            return "\n".join(p.get("text", "") for p in parts if p.get("text")).strip()

    def _call_openai(self, system_prompt: str, question: str, history: list[ChatMessage]) -> str:
        api_url = f"{settings.openai_base_url.rstrip('/')}/chat/completions"
        messages = [{"role": "system", "content": system_prompt}]
        for msg in history[-6:]:
            messages.append({"role": msg.role, "content": msg.content})
        messages.append({"role": "user", "content": question})

        headers = {
            "Authorization": f"Bearer {settings.openai_api_key}",
            "Content-Type": "application/json",
        }
        payload = {
            "model": settings.openai_model,
            "messages": messages,
            "temperature": 0.2,
            "max_tokens": 1200,
        }
        with httpx.Client(timeout=30.0) as client:
            res = client.post(api_url, json=payload, headers=headers)
            if res.status_code != 200:
                raise RuntimeError(f"OpenAI-compatible API error (HTTP {res.status_code}): {res.text[:300]}")
            data = res.json()
            return data["choices"][0]["message"]["content"].strip()

    def _build_static_grounded_answer(
        self,
        repo: Repository,
        question: str,
        ctx: dict[str, Any],
        active_file_path: str | None = None,
    ) -> str:
        """
        Generates a factual, strictly grounded answer directly from analyzed repository data
        when no external LLM API key is configured.
        """
        q = question.lower()
        insights = ctx["insights"]
        files: list[RepositoryFile] = ctx["files"]
        top_entries = ctx["top_files"]
        entry_points = insights.get("entry_points", [])
        config_files = insights.get("config_files", [])
        hubs = insights.get("hub_modules", {}).get("most_imported", [])
        ext_pkgs = insights.get("top_external_packages", [])
        langs = insights.get("languages", [])
        dirs = insights.get("directory_summary", [])
        cycles = insights.get("circular_dependencies", [])

        lines: list[str] = []

        if any(w in q for w in ("begin", "start", "entry", "execution")):
            lines.append(f"### Execution Entry Points for `{repo.owner}/{repo.name}`")
            if entry_points:
                for ep in entry_points[:6]:
                    lines.append(f"- `{ep['path']}` ({ep['language']}) — {ep['reason']}")
            else:
                lines.append("No explicit `__main__` guard or standard entry filename was detected in the indexed files.")
            if hubs:
                lines.append("\n**Most Depended-On Core Modules:**")
                for h in hubs[:4]:
                    lines.append(f"- `{h['path']}` — imported by {h['in_degree']} internal modules ({h['lines']} lines)")

        elif any(w in q for w in ("architecture", "structure", "overview", "what does this project do", "first")):
            lines.append(f"### Repository Overview: `{repo.owner}/{repo.name}`")
            if repo.description:
                lines.append(f"> {repo.description}\n")
            lines.append(
                f"Indexed **{repo.analyzed_files_count or repo.python_files}** files across **{repo.total_directories}** directories "
                f"({repo.total_lines:,} lines, {repo.total_functions:,} functions/methods, {repo.total_classes:,} classes)."
            )
            if langs:
                lang_str = ", ".join(f"**{l['language']}** ({l['percentage']}%)" for l in langs[:5])
                lines.append(f"- **Languages:** {lang_str}")
            if dirs:
                dir_str = ", ".join(f"`{d['directory']}` ({d['files']} files)" for d in dirs[:6])
                lines.append(f"- **Top Directories:** {dir_str}")
            if entry_points:
                lines.append("- **Entry Points:** " + ", ".join(f"`{e['path']}`" for e in entry_points[:5]))
            if hubs:
                lines.append("- **Recommended Files to Read First:** " + ", ".join(f"`{h['path']}` ({h['in_degree']} incoming imports)" for h in hubs[:4]))
            if ext_pkgs:
                lines.append("- **Key External Packages:** " + ", ".join(f"`{p['name']}`" for p in ext_pkgs[:8]))
            if cycles:
                lines.append(f"- **Circular Imports Detected:** {len(cycles)} cycle(s) in the dependency graph.")

        elif any(w in q for w in ("contribute", "contributing", "setup", "install", "test")):
            lines.append(f"### Getting Started & Contributing to `{repo.owner}/{repo.name}`")
            if config_files:
                lines.append("**Configuration & Setup Files Detected:**")
                for cf in config_files[:8]:
                    lines.append(f"- `{cf['path']}` ({cf['language']})")
            test_count = insights.get("test_files_count", 0)
            lines.append(f"\n- **Test Files Indexed:** {test_count} test file(s).")
            readme_file = next((f for f in files if f.name.lower().startswith("readme")), None)
            if readme_file and readme_file.content:
                excerpt = "\n".join(readme_file.content.splitlines()[:15])
                lines.append(f"\n**Excerpt from `{readme_file.path}`:**\n```markdown\n{excerpt}\n```")

        else:
            # File / symbol / interaction specific query
            lines.append(f"### Grounded Code Findings in `{repo.owner}/{repo.name}`")
            if active_file_path and any(w in q for w in ("this file", "purpose", "current")):
                lines.append(f"Focused on active file `{active_file_path}`:\n")

            for _, f, reasons in top_entries[:4]:
                syms = ctx["symbols_by_file"].get(f.id, [])
                out_d = sorted({d.target_file for d in ctx["deps_by_source"].get(f.path, []) if d.is_internal and d.target_file})
                in_d = sorted({d.source_file for d in ctx["deps_by_target"].get(f.path, [])})

                lines.append(f"#### `{f.path}` ({f.role or 'Module'}, {f.lines_count} lines)")
                if f.summary:
                    lines.append(f"{f.summary}")
                if syms:
                    sym_list = ", ".join(
                        f"`{s.name}` ({s.symbol_type}, L{s.line_number})" for s in syms[:8]
                    )
                    lines.append(f"- **Defined Symbols:** {sym_list}")
                    for s in syms[:3]:
                        if s.docstring:
                            first_line = s.docstring.strip().splitlines()[0]
                            lines.append(f"  - `{s.name}` docstring: *{first_line}*")
                if out_d:
                    lines.append("- **Imports Internal Files:** " + ", ".join(f"`{p}`" for p in out_d[:6]))
                if in_d:
                    lines.append("- **Imported By:** " + ", ".join(f"`{p}`" for p in in_d[:6]))
                lines.append("")

        return "\n".join(lines).strip()

    def ask(
        self,
        repo: Repository,
        question: str,
        active_file_path: str | None = None,
    ) -> dict[str, Any]:
        question = question.strip()
        if not question:
            raise ValueError("Question cannot be empty.")

        # Load recent chat history
        history = (
            self.db.query(ChatMessage)
            .filter(ChatMessage.repository_id == repo.id)
            .order_by(ChatMessage.created_at.asc())
            .all()
        )

        # Save user message
        user_msg = ChatMessage(
            repository_id=repo.id,
            role="user",
            content=question,
            references=None,
            llm_configured=False,
        )
        self.db.add(user_msg)
        self.db.flush()

        ctx = self._retrieve_context(repo, question, active_file_path=active_file_path)
        configured, provider, model = self.is_llm_configured()
        notice: str | None = None
        used_llm = False

        if configured:
            system_prompt = self._build_system_prompt(repo, ctx)
            try:
                if provider == "gemini":
                    answer = self._call_gemini(system_prompt, question, history)
                else:
                    answer = self._call_openai(system_prompt, question, history)
                used_llm = True
            except Exception as exc:
                logger.warning("LLM provider %s failed, falling back to static grounded synthesis: %s", provider, exc)
                answer = self._build_static_grounded_answer(repo, question, ctx, active_file_path)
                notice = (
                    f"AI provider ({provider}) request failed ({exc}). "
                    "Showing deterministic response grounded in static AST & dependency analysis."
                )
        else:
            answer = self._build_static_grounded_answer(repo, question, ctx, active_file_path)
            notice = (
                "No LLM API key is configured (set GEMINI_API_KEY in .env to enable full natural-language AI explanations). "
                "Showing a grounded response built directly from static code analysis and retrieved source files."
            )

        assistant_msg = ChatMessage(
            repository_id=repo.id,
            role="assistant",
            content=answer,
            references=ctx["references"],
            llm_configured=used_llm,
        )
        self.db.add(assistant_msg)
        self.db.commit()
        self.db.refresh(assistant_msg)

        return {
            "id": assistant_msg.id,
            "answer": answer,
            "llm_configured": used_llm,
            "provider": provider if used_llm else "static-analysis",
            "model": model if used_llm else "grounded-retriever-v1",
            "notice": notice,
            "references": ctx["references"],
            "created_at": assistant_msg.created_at,
        }

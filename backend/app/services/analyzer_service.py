import logging
import os
from collections import Counter, defaultdict
from datetime import datetime, timezone
from typing import Any

from sqlalchemy.orm import Session

from app.analyzers.ast_parser import FileAnalysisResult, MultiLanguageAnalyzer
from app.analyzers.graph_builder import DependencyGraphBuilder
from app.core.settings import settings
from app.models.repository import Dependency, Repository, RepositoryFile, Symbol
from app.services.github import GitHubService, validate_github_url

logger = logging.getLogger(__name__)


def build_insights_from_analysis(
    file_results: dict[str, FileAnalysisResult],
    file_sizes: dict[str, int],
    dependencies: list[Any],
    graph_data: dict[str, Any],
    tree_meta: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Compute structured architectural insights directly from parsed analysis data."""
    lang_stats: dict[str, dict[str, Any]] = {}
    dir_stats: dict[str, dict[str, Any]] = {}
    entry_points: list[dict[str, Any]] = []
    config_files: list[dict[str, Any]] = []
    class_relationships: list[dict[str, Any]] = []
    function_complexities: list[dict[str, Any]] = []
    file_complexities: list[dict[str, Any]] = []
    test_files_count = 0
    source_files_count = 0

    total_lines_all = sum(r.lines_count for r in file_results.values()) or 1

    for path, res in file_results.items():
        lang = res.language
        if lang not in lang_stats:
            lang_stats[lang] = {"language": lang, "files": 0, "lines": 0, "bytes": 0}
        lang_stats[lang]["files"] += 1
        lang_stats[lang]["lines"] += res.lines_count
        lang_stats[lang]["bytes"] += file_sizes.get(path, 0)

        top_dir = path.split("/")[0] if "/" in path else "(root)"
        if top_dir not in dir_stats:
            dir_stats[top_dir] = {"directory": top_dir, "files": 0, "lines": 0}
        dir_stats[top_dir]["files"] += 1
        dir_stats[top_dir]["lines"] += res.lines_count

        if res.role == "Test":
            test_files_count += 1
        elif not res.is_config and res.role != "Documentation":
            source_files_count += 1

        if res.is_entry_point:
            reason = "Contains __main__ execution guard" if res.has_main_guard else "Primary entry filename"
            entry_points.append({
                "path": path,
                "role": res.role,
                "language": res.language,
                "reason": reason,
            })

        if res.is_config:
            config_files.append({
                "path": path,
                "name": os.path.basename(path),
                "language": res.language,
                "metadata": res.package_metadata or None,
            })

        if res.language in ("Python", "JavaScript", "TypeScript"):
            file_complexities.append({
                "path": path,
                "language": res.language,
                "complexity": res.complexity,
                "lines": res.lines_count,
                "symbols_count": len(res.symbols),
            })

        for sym in res.symbols:
            if sym.symbol_type == "class" and sym.bases:
                class_relationships.append({
                    "class_name": sym.name,
                    "file_path": path,
                    "line_number": sym.line_number,
                    "bases": sym.bases,
                })
            if sym.symbol_type in ("function", "method", "nested_function") and sym.complexity > 1:
                function_complexities.append({
                    "name": sym.name,
                    "parent_name": sym.parent_name,
                    "file_path": path,
                    "line_number": sym.line_number,
                    "complexity": sym.complexity,
                })

    languages = sorted(lang_stats.values(), key=lambda x: (x["lines"], x["files"]), reverse=True)
    for item in languages:
        item["percentage"] = round((item["lines"] / total_lines_all) * 100, 1)

    directory_summary = sorted(dir_stats.values(), key=lambda x: x["files"], reverse=True)[:15]
    top_complex_files = sorted(file_complexities, key=lambda x: x["complexity"], reverse=True)[:10]
    top_complex_functions = sorted(function_complexities, key=lambda x: x["complexity"], reverse=True)[:10]

    avg_complexity = (
        round(sum(f["complexity"] for f in file_complexities) / len(file_complexities), 2)
        if file_complexities
        else 0.0
    )
    max_complexity = max((f["complexity"] for f in file_complexities), default=0)

    nodes = graph_data.get("nodes", [])
    most_imported = sorted(
        [n for n in nodes if n.get("in_degree", 0) > 0],
        key=lambda x: (x["in_degree"], x["lines"]),
        reverse=True,
    )[:8]
    most_importing = sorted(
        [n for n in nodes if n.get("out_degree", 0) > 0],
        key=lambda x: (x["out_degree"], x["lines"]),
        reverse=True,
    )[:8]

    ext_counter = Counter(
        d.imported_module.split(".")[0]
        for d in dependencies
        if not d.is_internal and d.imported_module and not d.imported_module.startswith(".")
    )
    top_external_packages = [{"name": name, "count": cnt} for name, cnt in ext_counter.most_common(15)]

    return {
        "languages": languages,
        "entry_points": entry_points[:15],
        "config_files": config_files[:20],
        "circular_dependencies": graph_data.get("circular_dependencies", []),
        "complexity_summary": {
            "average_file_complexity": avg_complexity,
            "max_file_complexity": max_complexity,
            "analyzed_code_files": len(file_complexities),
            "top_complex_files": top_complex_files,
            "top_complex_functions": top_complex_functions,
        },
        "hub_modules": {
            "most_imported": [
                {
                    "path": n["id"],
                    "in_degree": n.get("in_degree", 0),
                    "out_degree": n.get("out_degree", 0),
                    "lines": n.get("lines", 0),
                }
                for n in most_imported
            ],
            "most_importing": [
                {
                    "path": n["id"],
                    "in_degree": n.get("in_degree", 0),
                    "out_degree": n.get("out_degree", 0),
                    "lines": n.get("lines", 0),
                }
                for n in most_importing
            ],
        },
        "class_relationships": class_relationships[:50],
        "top_external_packages": top_external_packages,
        "directory_summary": directory_summary,
        "test_files_count": test_files_count,
        "source_files_count": source_files_count,
        "tree_truncated": bool((tree_meta or {}).get("truncated", False)),
        "total_repo_files": (tree_meta or {}).get("total_repo_files", len(file_results)),
    }


def compute_insights_from_db(db: Session, repo: Repository) -> dict[str, Any]:
    """Fallback insight computation from stored DB rows for legacy indexed repositories."""
    files = db.query(RepositoryFile).filter(RepositoryFile.repository_id == repo.id).all()
    symbols = db.query(Symbol).filter(Symbol.repository_id == repo.id).all()
    deps = db.query(Dependency).filter(Dependency.repository_id == repo.id).all()

    symbols_by_file: dict[int, list[Symbol]] = defaultdict(list)
    for sym in symbols:
        symbols_by_file[sym.file_id].append(sym)

    file_results: dict[str, FileAnalysisResult] = {}
    file_sizes: dict[str, int] = {}
    for f in files:
        res = MultiLanguageAnalyzer.analyze_source(f.path, f.content or "")
        file_results[f.path] = res
        file_sizes[f.path] = f.size

    builder = DependencyGraphBuilder(file_results)
    resolved_deps, graph_data = builder.build()
    if not resolved_deps and deps:
        resolved_deps = deps

    return build_insights_from_analysis(file_results, file_sizes, resolved_deps, graph_data)


class RepositoryAnalyzerService:
    def __init__(self, db: Session, github_token: str | None = None):
        self.db = db
        self.github_service = GitHubService(token=github_token)

    def _update_progress(self, repo: Repository, stage: str, percent: int, message: str) -> None:
        repo.progress_stage = stage
        repo.progress_percent = percent
        repo.progress_message = message
        self.db.commit()

    def prepare_analysis(self, url: str, force_refresh: bool = False) -> tuple[Repository, bool]:
        """
        Validate URL and return (Repository, already_cached).
        If the repository was already analyzed and force_refresh is False, returns (repo, True).
        """
        owner, repo_name, normalized_url = validate_github_url(url)

        repo = self.db.query(Repository).filter(Repository.url == normalized_url).first()
        if repo and repo.status == "completed" and not force_refresh:
            return repo, True

        if not repo:
            repo = Repository(
                owner=owner,
                name=repo_name,
                url=normalized_url,
                status="analyzing",
                progress_stage="validating",
                progress_percent=5,
                progress_message=f"Validated repository {owner}/{repo_name}",
            )
            self.db.add(repo)
            self.db.commit()
            self.db.refresh(repo)
        else:
            repo.status = "analyzing"
            repo.error_message = None
            repo.progress_stage = "validating"
            repo.progress_percent = 5
            repo.progress_message = f"Starting re-analysis for {owner}/{repo_name}"
            self.db.query(Symbol).filter(Symbol.repository_id == repo.id).delete()
            self.db.query(Dependency).filter(Dependency.repository_id == repo.id).delete()
            self.db.query(RepositoryFile).filter(RepositoryFile.repository_id == repo.id).delete()
            self.db.commit()

        return repo, False

    def run_pipeline(self, repo: Repository) -> Repository:
        """Execute the full repository analysis pipeline for an existing Repository record."""
        owner = repo.owner
        repo_name = repo.name

        try:
            # 1. Fetch metadata
            self._update_progress(repo, "fetching_metadata", 15, f"Fetching GitHub metadata for {owner}/{repo_name}...")
            metadata = self.github_service.get_repository_metadata(owner, repo_name)
            repo.description = metadata.get("description")
            repo.language = metadata.get("language")
            repo.default_branch = metadata.get("default_branch", "main")
            repo.stars_count = metadata.get("stargazers_count", 0)
            repo.forks_count = metadata.get("forks_count", 0)
            repo.open_issues_count = metadata.get("open_issues_count", 0)
            self.db.commit()

            # 2. Fetch file tree
            self._update_progress(repo, "fetching_tree", 30, f"Scanning directory tree on branch '{repo.default_branch}'...")
            tree_info = None
            if hasattr(self.github_service, "get_file_tree_with_stats"):
                candidate = self.github_service.get_file_tree_with_stats(owner, repo_name, repo.default_branch)
                if isinstance(candidate, dict) and isinstance(candidate.get("files"), list):
                    tree_info = candidate

            if tree_info is not None:
                file_tree = tree_info["files"]
                total_directories = tree_info.get("total_directories", 0)
                total_repo_files = tree_info.get("total_repo_files", len(file_tree))
            else:
                file_tree = self.github_service.get_file_tree(owner, repo_name, repo.default_branch)
                dirs = {os.path.dirname(f["path"]) for f in file_tree if "/" in f["path"]}
                total_directories = len(dirs)
                total_repo_files = len(file_tree)
                tree_info = {"truncated": False, "total_repo_files": total_repo_files}

            repo.total_files = total_repo_files
            repo.total_directories = total_directories
            self.db.commit()

            # 3. Retrieve source files
            self._update_progress(
                repo,
                "downloading_files",
                45,
                f"Downloading {len(file_tree)} supported files...",
            )

            fetched_contents: dict[str, str] = {}
            # Use batch fetch when available and not overridden by a simple mock
            used_batch = False
            if hasattr(self.github_service, "fetch_files_batch"):
                try:
                    batch_res = self.github_service.fetch_files_batch(owner, repo_name, repo.default_branch, file_tree)
                    if isinstance(batch_res, dict) and (batch_res or not file_tree):
                        fetched_contents = batch_res
                        used_batch = True
                except Exception:
                    used_batch = False

            if not used_batch:
                cumulative_size = 0
                for item in file_tree:
                    path = item["path"]
                    if cumulative_size + (item.get("size", 0) or 0) > settings.max_repo_size_bytes:
                        logger.warning("Reached max repo size limit (%d bytes)", settings.max_repo_size_bytes)
                        break
                    content = self.github_service.fetch_file_content(owner, repo_name, repo.default_branch, path)
                    if content is not None:
                        cumulative_size += len(content.encode("utf-8"))
                        fetched_contents[path] = content

            # 4. Parse files (Python AST + multi-language)
            self._update_progress(
                repo,
                "parsing_code",
                65,
                f"Parsing syntax, symbols, and imports across {len(fetched_contents)} files...",
            )

            file_results: dict[str, FileAnalysisResult] = {}
            file_sizes: dict[str, int] = {}
            total_lines = 0
            python_count = 0

            for item in file_tree:
                path = item["path"]
                content = fetched_contents.get(path)
                if content is None:
                    continue

                analysis = MultiLanguageAnalyzer.analyze_source(path, content)
                file_results[path] = analysis
                size_bytes = len(content.encode("utf-8"))
                file_sizes[path] = size_bytes
                total_lines += analysis.lines_count
                if analysis.language == "Python":
                    python_count += 1

                db_file = RepositoryFile(
                    repository_id=repo.id,
                    path=path,
                    name=item["name"],
                    size=size_bytes,
                    lines_count=analysis.lines_count,
                    language=analysis.language,
                    content=content,
                    complexity=analysis.complexity,
                    role=analysis.role,
                    summary=analysis.summary,
                    is_entry_point=analysis.is_entry_point,
                    is_config=analysis.is_config,
                )
                self.db.add(db_file)
                self.db.flush()

                for sym in analysis.symbols:
                    db_sym = Symbol(
                        repository_id=repo.id,
                        file_id=db_file.id,
                        name=sym.name,
                        symbol_type=sym.symbol_type,
                        parent_name=sym.parent_name,
                        line_number=sym.line_number,
                        end_line_number=sym.end_line_number,
                        docstring=sym.docstring,
                        arguments=sym.arguments,
                        bases=sym.bases,
                        complexity=sym.complexity,
                    )
                    self.db.add(db_sym)

            # 5. Build Dependency Graph
            self._update_progress(repo, "building_graph", 82, "Resolving internal imports and dependency graph...")
            graph_builder = DependencyGraphBuilder(file_results)
            dependencies, graph_data = graph_builder.build()

            for dep in dependencies:
                db_dep = Dependency(
                    repository_id=repo.id,
                    source_file=dep.source_file,
                    target_file=dep.target_file,
                    imported_module=dep.imported_module,
                    imported_symbol=dep.imported_symbol,
                    is_internal=dep.is_internal,
                    line_number=dep.line_number,
                )
                self.db.add(db_dep)

            # 6. Compute insights & finalize
            self._update_progress(repo, "computing_insights", 94, "Computing architectural insights and complexity metrics...")
            insights = build_insights_from_analysis(file_results, file_sizes, dependencies, graph_data, tree_info)

            all_symbols = [s for res in file_results.values() for s in res.symbols]
            total_functions = sum(1 for s in all_symbols if s.symbol_type in ("function", "method", "nested_function"))
            total_classes = sum(1 for s in all_symbols if s.symbol_type == "class")

            repo.analyzed_files_count = len(file_results)
            repo.python_files = python_count if python_count > 0 else len(file_results)
            repo.total_lines = total_lines
            repo.total_functions = total_functions
            repo.total_classes = total_classes
            repo.total_dependencies = len(dependencies)
            repo.insights_json = insights
            repo.status = "completed"
            repo.progress_stage = "completed"
            repo.progress_percent = 100
            repo.progress_message = f"Completed analysis of {len(file_results)} files"
            repo.analyzed_at = datetime.now(timezone.utc)

            self.db.commit()
            self.db.refresh(repo)
            return repo

        except Exception as exc:
            repo_id = getattr(repo, "id", None)
            repo_url = getattr(repo, "url", f"{owner}/{repo_name}")
            logger.error("Analysis failed for %s: %s", repo_url, exc, exc_info=True)
            try:
                self.db.rollback()
                if repo_id is not None:
                    persisted_repo = self.db.query(Repository).filter(Repository.id == repo_id).first()
                    if persisted_repo:
                        persisted_repo.status = "failed"
                        persisted_repo.progress_stage = "failed"
                        persisted_repo.progress_message = str(exc)[:500]
                        persisted_repo.error_message = str(exc)
                        self.db.commit()
            except Exception as db_exc:
                logger.warning("Could not persist failed status for repo %s: %s", repo_id, db_exc)
                try:
                    self.db.rollback()
                except Exception:
                    pass
            raise

    def analyze_repository(self, url: str, force_refresh: bool = False) -> Repository:
        """
        Main synchronous analysis pipeline (caches completed analyses unless force_refresh=True).
        """
        repo, cached = self.prepare_analysis(url, force_refresh=force_refresh)
        if cached:
            logger.info("Returning cached analysis for %s", repo.url)
            return repo
        return self.run_pipeline(repo)

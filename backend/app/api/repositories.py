import logging
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.analyzers.ast_parser import MultiLanguageAnalyzer
from app.analyzers.graph_builder import DependencyGraphBuilder
from app.database import SessionLocal, get_db
from app.models.repository import ChatMessage, Dependency, Repository, RepositoryFile, Symbol
from app.schemas.repository import (
    AIStatusResponse,
    ChatAskRequest,
    ChatAskResponse,
    ChatMessageResponse,
    DependencyGraphEdge,
    DependencyGraphNode,
    DependencyGraphResponse,
    FileDetailResponse,
    FileResponse,
    RelatedFileRef,
    RepositoryAnalyzeRequest,
    RepositoryInsightsResponse,
    RepositoryProgressResponse,
    RepositoryResponse,
    RepositoryStatistics,
    SymbolResponse,
)
from app.services.ai_assistant import RepositoryAIAssistant
from app.services.analyzer_service import RepositoryAnalyzerService, compute_insights_from_db
from app.services.github import (
    GitHubError,
    GitHubRateLimitError,
    InvalidURLError,
    RepositoryNotFoundError,
)

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/repositories", tags=["Repositories"])


def _run_background_analysis(repo_id: int) -> None:
    db = SessionLocal()
    try:
        repo = db.query(Repository).filter(Repository.id == repo_id).first()
        if not repo:
            return
        service = RepositoryAnalyzerService(db=db)
        service.run_pipeline(repo)
    except Exception as exc:
        logger.error("Background analysis failed for repo_id=%s: %s", repo_id, exc)
    finally:
        db.close()


@router.post("/analyze", response_model=RepositoryResponse, status_code=status.HTTP_200_OK)
def analyze_repository(request: RepositoryAnalyzeRequest, db: Session = Depends(get_db)):
    """Trigger synchronous analysis of a GitHub repository by URL."""
    service = RepositoryAnalyzerService(db=db)
    try:
        repo = service.analyze_repository(request.url, force_refresh=request.force_refresh)
        return repo
    except InvalidURLError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except RepositoryNotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))
    except GitHubRateLimitError as e:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(e))
    except GitHubError as e:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Analysis failed: {str(e)}")


@router.post("/analyze/start", response_model=RepositoryResponse, status_code=status.HTTP_202_ACCEPTED)
def start_repository_analysis(
    request: RepositoryAnalyzeRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    """Validate URL and launch repository analysis in a background task with live progress polling."""
    service = RepositoryAnalyzerService(db=db)
    try:
        repo, cached = service.prepare_analysis(request.url, force_refresh=request.force_refresh)
        if not cached:
            background_tasks.add_task(_run_background_analysis, repo.id)
        return repo
    except InvalidURLError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Failed to start analysis: {str(e)}")


@router.get("/ai/status", response_model=AIStatusResponse)
def get_ai_status(db: Session = Depends(get_db)):
    """Report whether an LLM provider key is configured on the backend."""
    assistant = RepositoryAIAssistant(db=db)
    configured, provider, model = assistant.is_llm_configured()
    return AIStatusResponse(llm_configured=configured, provider=provider, model=model)


@router.get("", response_model=list[RepositoryResponse])
def list_repositories(db: Session = Depends(get_db)):
    """List all analyzed repositories ordered by latest first."""
    return db.query(Repository).order_by(Repository.created_at.desc()).all()


@router.get("/{repository_id}", response_model=RepositoryResponse)
def get_repository(repository_id: int, db: Session = Depends(get_db)):
    """Get details of a specific repository."""
    repo = db.query(Repository).filter(Repository.id == repository_id).first()
    if not repo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Repository {repository_id} not found")
    return repo


@router.delete("/{repository_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_repository(repository_id: int, db: Session = Depends(get_db)):
    """Delete an analyzed repository and all associated files, symbols, dependencies, and chat history."""
    repo = db.query(Repository).filter(Repository.id == repository_id).first()
    if not repo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Repository {repository_id} not found")
    db.delete(repo)
    db.commit()
    return None


@router.get("/{repository_id}/progress", response_model=RepositoryProgressResponse)
def get_repository_progress(repository_id: int, db: Session = Depends(get_db)):
    """Poll live analysis stage and percentage for a repository."""
    repo = db.query(Repository).filter(Repository.id == repository_id).first()
    if not repo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Repository {repository_id} not found")
    return repo


@router.get("/{repository_id}/files", response_model=list[FileResponse])
def get_repository_files(
    repository_id: int,
    search: str | None = Query(None, description="Search files by path or name"),
    language: str | None = Query(None, description="Filter by language"),
    db: Session = Depends(get_db),
):
    """Get list of source files belonging to a repository."""
    repo = db.query(Repository).filter(Repository.id == repository_id).first()
    if not repo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Repository {repository_id} not found")

    query = db.query(RepositoryFile).filter(RepositoryFile.repository_id == repository_id)
    if search:
        query = query.filter(
            (RepositoryFile.path.ilike(f"%{search}%")) | (RepositoryFile.name.ilike(f"%{search}%"))
        )
    if language:
        query = query.filter(RepositoryFile.language == language)

    return query.order_by(RepositoryFile.path.asc()).all()


@router.get("/{repository_id}/files/{file_id}", response_model=FileDetailResponse)
def get_repository_file_detail(repository_id: int, file_id: int, db: Session = Depends(get_db)):
    """Get actual source code content, detected symbols, and related imports for a specific file."""
    repo = db.query(Repository).filter(Repository.id == repository_id).first()
    if not repo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Repository {repository_id} not found")

    file_obj = db.query(RepositoryFile).filter(
        RepositoryFile.id == file_id,
        RepositoryFile.repository_id == repository_id,
    ).first()
    if not file_obj:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"File {file_id} not found in repository {repository_id}",
        )

    # Compute summary/role on the fly if missing from older DB rows
    role = file_obj.role
    summary = file_obj.summary
    if not summary:
        parsed = MultiLanguageAnalyzer.analyze_source(file_obj.path, file_obj.content or "")
        role = role or parsed.role
        summary = parsed.summary

    # Build related files (imports & imported-by)
    all_files = {
        f.path: f
        for f in db.query(RepositoryFile).filter(RepositoryFile.repository_id == repository_id).all()
    }
    outgoing = db.query(Dependency).filter(
        Dependency.repository_id == repository_id,
        Dependency.source_file == file_obj.path,
    ).all()
    incoming = db.query(Dependency).filter(
        Dependency.repository_id == repository_id,
        Dependency.target_file == file_obj.path,
        Dependency.is_internal == True,
    ).all()

    out_map: dict[str, list[str]] = {}
    ext_modules: list[str] = []
    for d in outgoing:
        if d.is_internal and d.target_file and d.target_file in all_files:
            sym = d.imported_symbol or d.imported_module
            out_map.setdefault(d.target_file, [])
            if sym and sym not in out_map[d.target_file]:
                out_map[d.target_file].append(sym)
        elif not d.is_internal and d.imported_module:
            root_mod = d.imported_module.split(".")[0] if not d.imported_module.startswith(".") else d.imported_module
            if root_mod not in ext_modules:
                ext_modules.append(root_mod)

    in_map: dict[str, list[str]] = {}
    for d in incoming:
        if d.source_file in all_files:
            sym = d.imported_symbol or d.imported_module
            in_map.setdefault(d.source_file, [])
            if sym and sym not in in_map[d.source_file]:
                in_map[d.source_file].append(sym)

    imports_internal = [
        RelatedFileRef(id=all_files[p].id, path=p, name=all_files[p].name, symbols=syms)
        for p, syms in sorted(out_map.items())
    ]
    imported_by = [
        RelatedFileRef(id=all_files[p].id, path=p, name=all_files[p].name, symbols=syms)
        for p, syms in sorted(in_map.items())
    ]

    return FileDetailResponse(
        id=file_obj.id,
        repository_id=file_obj.repository_id,
        path=file_obj.path,
        name=file_obj.name,
        size=file_obj.size,
        lines_count=file_obj.lines_count,
        language=file_obj.language,
        content=file_obj.content,
        complexity=file_obj.complexity or 1,
        role=role,
        summary=summary,
        is_entry_point=bool(file_obj.is_entry_point),
        is_config=bool(file_obj.is_config),
        symbols=file_obj.symbols,
        imports_internal=imports_internal,
        imported_by=imported_by,
        external_imports=sorted(ext_modules),
    )


@router.get("/{repository_id}/statistics", response_model=RepositoryStatistics)
def get_repository_statistics(repository_id: int, db: Session = Depends(get_db)):
    """Get detailed code intelligence statistics for a repository."""
    repo = db.query(Repository).filter(Repository.id == repository_id).first()
    if not repo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Repository {repository_id} not found")

    internal_deps = db.query(Dependency).filter(
        Dependency.repository_id == repository_id,
        Dependency.is_internal == True,
    ).count()

    external_deps = db.query(Dependency).filter(
        Dependency.repository_id == repository_id,
        Dependency.is_internal == False,
    ).count()

    analyzed_count = repo.analyzed_files_count or db.query(RepositoryFile).filter(RepositoryFile.repository_id == repository_id).count()
    total_dirs = repo.total_directories or len({
        f.path.rsplit("/", 1)[0]
        for f in db.query(RepositoryFile.path).filter(RepositoryFile.repository_id == repository_id).all()
        if "/" in f.path
    })

    return RepositoryStatistics(
        total_files=repo.total_files,
        total_directories=total_dirs,
        analyzed_files_count=analyzed_count,
        python_files=repo.python_files,
        total_lines=repo.total_lines,
        total_functions=repo.total_functions,
        total_classes=repo.total_classes,
        total_dependencies=repo.total_dependencies,
        internal_dependencies=internal_deps,
        external_dependencies=external_deps,
    )


@router.get("/{repository_id}/insights", response_model=RepositoryInsightsResponse)
def get_repository_insights(repository_id: int, db: Session = Depends(get_db)):
    """Get rich architectural insights: language breakdown, entry points, complexity, circular deps, hubs."""
    repo = db.query(Repository).filter(Repository.id == repository_id).first()
    if not repo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Repository {repository_id} not found")

    insights = repo.insights_json
    if not insights:
        insights = compute_insights_from_db(db, repo)
        repo.insights_json = insights
        db.commit()

    return RepositoryInsightsResponse(
        repository_id=repo.id,
        languages=insights.get("languages", []),
        entry_points=insights.get("entry_points", []),
        config_files=insights.get("config_files", []),
        circular_dependencies=insights.get("circular_dependencies", []),
        complexity_summary=insights.get("complexity_summary", {}),
        hub_modules=insights.get("hub_modules", {}),
        class_relationships=insights.get("class_relationships", []),
        top_external_packages=insights.get("top_external_packages", []),
        directory_summary=insights.get("directory_summary", []),
        test_files_count=insights.get("test_files_count", 0),
        source_files_count=insights.get("source_files_count", 0),
        tree_truncated=bool(insights.get("tree_truncated", False)),
        total_repo_files=insights.get("total_repo_files", repo.total_files),
    )


@router.get("/{repository_id}/symbols", response_model=list[SymbolResponse])
def get_repository_symbols(
    repository_id: int,
    file_id: int | None = Query(None, description="Filter by file ID"),
    symbol_type: str | None = Query(None, description="Filter by symbol type (function, class, method, nested_function)"),
    search: str | None = Query(None, description="Search symbols by name"),
    db: Session = Depends(get_db),
):
    """Get extracted functions, classes, and methods for a repository."""
    repo = db.query(Repository).filter(Repository.id == repository_id).first()
    if not repo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Repository {repository_id} not found")

    query = db.query(Symbol).filter(Symbol.repository_id == repository_id)

    if file_id is not None:
        query = query.filter(Symbol.file_id == file_id)
    if symbol_type:
        query = query.filter(Symbol.symbol_type == symbol_type)
    if search:
        query = query.filter(Symbol.name.ilike(f"%{search}%"))

    return query.order_by(Symbol.file_id, Symbol.line_number).all()


@router.get("/{repository_id}/dependencies", response_model=DependencyGraphResponse)
def get_repository_dependencies(
    repository_id: int,
    internal_only: bool = Query(True, description="Filter for internal dependency graph"),
    db: Session = Depends(get_db),
):
    """
    Get the structured dependency graph (nodes and directed edges)
    with degree metrics and circular dependency detection for React Flow visualization.
    """
    repo = db.query(Repository).filter(Repository.id == repository_id).first()
    if not repo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Repository {repository_id} not found")

    files = db.query(RepositoryFile).filter(RepositoryFile.repository_id == repository_id).all()
    all_symbols = db.query(Symbol).filter(Symbol.repository_id == repository_id).all()

    func_counts: dict[int, int] = {}
    class_counts: dict[int, int] = {}
    for sym in all_symbols:
        if sym.symbol_type == "class":
            class_counts[sym.file_id] = class_counts.get(sym.file_id, 0) + 1
        elif sym.symbol_type in ("function", "method", "nested_function"):
            func_counts[sym.file_id] = func_counts.get(sym.file_id, 0) + 1

    raw_deps = db.query(Dependency).filter(Dependency.repository_id == repository_id).all()

    # Build internal edge aggregation & degree counts
    internal_edge_map: dict[tuple[str, str], list[str]] = {}
    in_deg: dict[str, int] = {}
    out_deg: dict[str, int] = {}

    for d in raw_deps:
        if d.is_internal and d.target_file and d.source_file != d.target_file:
            key = (d.source_file, d.target_file)
            sym = d.imported_symbol or d.imported_module
            if key not in internal_edge_map:
                internal_edge_map[key] = []
                out_deg[d.source_file] = out_deg.get(d.source_file, 0) + 1
                in_deg[d.target_file] = in_deg.get(d.target_file, 0) + 1
            if sym and sym not in internal_edge_map[key]:
                internal_edge_map[key].append(sym)

    # Detect cycles using NetworkX
    import networkx as nx
    import itertools

    g = nx.DiGraph()
    for f in files:
        g.add_node(f.path)
    for src, tgt in internal_edge_map:
        g.add_edge(src, tgt)

    cycles: list[list[str]] = []
    try:
        for cycle in itertools.islice(nx.simple_cycles(g), 20):
            if len(cycle) >= 2:
                cycles.append(cycle)
    except Exception:
        pass
    cycle_nodes = {n for c in cycles for n in c}

    nodes: list[DependencyGraphNode] = []
    for f in files:
        nodes.append(
            DependencyGraphNode(
                id=f.path,
                label=f.name,
                type="package" if f.name == "__init__.py" else "module",
                lines=f.lines_count,
                functions_count=func_counts.get(f.id, 0),
                classes_count=class_counts.get(f.id, 0),
                in_degree=in_deg.get(f.path, 0),
                out_degree=out_deg.get(f.path, 0),
                in_cycle=f.path in cycle_nodes,
                language=f.language,
                role=f.role,
                complexity=f.complexity or 1,
            )
        )

    edges: list[DependencyGraphEdge] = []
    for (src, tgt), syms in internal_edge_map.items():
        edges.append(
            DependencyGraphEdge(
                id=f"{src}->{tgt}",
                source=src,
                target=tgt,
                symbols=syms,
                is_internal=True,
            )
        )

    # Include top external packages if requested
    if not internal_only:
        ext_edge_map: dict[tuple[str, str], list[str]] = {}
        ext_counts: dict[str, int] = {}
        for d in raw_deps:
            if not d.is_internal and d.imported_module and not d.imported_module.startswith("."):
                pkg = d.imported_module.split(".")[0]
                ext_id = f"ext:{pkg}"
                ext_counts[ext_id] = ext_counts.get(ext_id, 0) + 1
                key = (d.source_file, ext_id)
                ext_edge_map.setdefault(key, [])
                sym = d.imported_symbol or d.imported_module
                if sym not in ext_edge_map[key]:
                    ext_edge_map[key].append(sym)

        top_ext_ids = {
            ext_id for ext_id, _ in sorted(ext_counts.items(), key=lambda x: x[1], reverse=True)[:25]
        }
        for ext_id in sorted(top_ext_ids):
            pkg_name = ext_id.replace("ext:", "", 1)
            nodes.append(
                DependencyGraphNode(
                    id=ext_id,
                    label=pkg_name,
                    type="external",
                    lines=0,
                    functions_count=0,
                    classes_count=0,
                    in_degree=ext_counts.get(ext_id, 0),
                    out_degree=0,
                    in_cycle=False,
                    language="External",
                    role="External Package",
                    complexity=0,
                )
            )
        for (src, tgt), syms in ext_edge_map.items():
            if tgt in top_ext_ids:
                edges.append(
                    DependencyGraphEdge(
                        id=f"{src}->{tgt}",
                        source=src,
                        target=tgt,
                        symbols=syms,
                        is_internal=False,
                    )
                )

    return DependencyGraphResponse(
        nodes=nodes,
        edges=edges,
        total_nodes=len(nodes),
        total_edges=len(edges),
        circular_dependencies=cycles,
    )


@router.get("/{repository_id}/chat", response_model=list[ChatMessageResponse])
def get_repository_chat_history(repository_id: int, db: Session = Depends(get_db)):
    """Retrieve persisted AI assistant conversation history for a repository."""
    repo = db.query(Repository).filter(Repository.id == repository_id).first()
    if not repo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Repository {repository_id} not found")

    return (
        db.query(ChatMessage)
        .filter(ChatMessage.repository_id == repository_id)
        .order_by(ChatMessage.created_at.asc(), ChatMessage.id.asc())
        .all()
    )


@router.post("/{repository_id}/chat", response_model=ChatAskResponse)
def ask_repository_assistant(
    repository_id: int,
    request: ChatAskRequest,
    db: Session = Depends(get_db),
):
    """Ask the grounded AI assistant a question about the analyzed repository."""
    repo = db.query(Repository).filter(Repository.id == repository_id).first()
    if not repo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Repository {repository_id} not found")
    if repo.status != "completed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Repository analysis must be completed before asking questions.",
        )

    assistant = RepositoryAIAssistant(db=db)
    try:
        return assistant.ask(repo, request.question, active_file_path=request.active_file_path)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except Exception as e:
        logger.error("Chat assistant error for repo %s: %s", repository_id, e, exc_info=True)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Assistant failed: {str(e)}")


@router.delete("/{repository_id}/chat", status_code=status.HTTP_204_NO_CONTENT)
def clear_repository_chat(repository_id: int, db: Session = Depends(get_db)):
    """Clear conversation history for a repository."""
    repo = db.query(Repository).filter(Repository.id == repository_id).first()
    if not repo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Repository {repository_id} not found")

    db.query(ChatMessage).filter(ChatMessage.repository_id == repository_id).delete()
    db.commit()
    return None

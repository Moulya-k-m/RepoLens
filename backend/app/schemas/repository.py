from datetime import datetime
from typing import Any
from pydantic import BaseModel, ConfigDict, Field


class RepositoryAnalyzeRequest(BaseModel):
    url: str = Field(..., description="Public GitHub repository URL", json_schema_extra={"example": "https://github.com/psf/requests"})
    force_refresh: bool = Field(default=False, description="Force re-analysis even if cached in SQLite")


class SymbolResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    symbol_type: str
    parent_name: str | None = None
    line_number: int
    end_line_number: int | None = None
    docstring: str | None = None
    arguments: list[str] | None = None
    bases: list[str] | None = None
    complexity: int = 1
    file_id: int


class DependencyResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    source_file: str
    target_file: str | None = None
    imported_module: str
    imported_symbol: str | None = None
    is_internal: bool
    line_number: int | None = None


class RelatedFileRef(BaseModel):
    id: int
    path: str
    name: str
    symbols: list[str] = []


class FileResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    path: str
    name: str
    size: int
    lines_count: int
    language: str
    complexity: int = 1
    role: str | None = None
    summary: str | None = None
    is_entry_point: bool = False
    is_config: bool = False


class FileDetailResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    repository_id: int
    path: str
    name: str
    size: int
    lines_count: int
    language: str
    content: str | None = None
    complexity: int = 1
    role: str | None = None
    summary: str | None = None
    is_entry_point: bool = False
    is_config: bool = False
    symbols: list[SymbolResponse] = []
    imports_internal: list[RelatedFileRef] = []
    imported_by: list[RelatedFileRef] = []
    external_imports: list[str] = []


class RepositoryStatistics(BaseModel):
    total_files: int
    total_directories: int = 0
    analyzed_files_count: int = 0
    python_files: int
    total_lines: int
    total_functions: int
    total_classes: int
    total_dependencies: int
    internal_dependencies: int
    external_dependencies: int


class RepositoryProgressResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    status: str
    progress_stage: str | None = "pending"
    progress_percent: int = 0
    progress_message: str | None = None
    error_message: str | None = None


class RepositoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    owner: str
    name: str
    url: str
    default_branch: str
    description: str | None = None
    language: str | None = None
    stars_count: int = 0
    forks_count: int = 0
    open_issues_count: int = 0
    status: str
    error_message: str | None = None
    progress_stage: str | None = "pending"
    progress_percent: int = 0
    progress_message: str | None = None
    total_files: int = 0
    total_directories: int = 0
    analyzed_files_count: int = 0
    python_files: int = 0
    total_lines: int = 0
    total_functions: int = 0
    total_classes: int = 0
    total_dependencies: int = 0
    created_at: datetime
    analyzed_at: datetime | None = None


class DependencyGraphNode(BaseModel):
    id: str
    label: str
    type: str  # module, package, or external
    lines: int = 0
    functions_count: int = 0
    classes_count: int = 0
    in_degree: int = 0
    out_degree: int = 0
    in_cycle: bool = False
    language: str = "Python"
    role: str | None = None
    complexity: int = 1


class DependencyGraphEdge(BaseModel):
    id: str
    source: str
    target: str
    symbols: list[str] = []
    is_internal: bool = True


class DependencyGraphResponse(BaseModel):
    nodes: list[DependencyGraphNode]
    edges: list[DependencyGraphEdge]
    total_nodes: int
    total_edges: int
    circular_dependencies: list[list[str]] = []


class RepositoryInsightsResponse(BaseModel):
    repository_id: int
    languages: list[dict[str, Any]] = []
    entry_points: list[dict[str, Any]] = []
    config_files: list[dict[str, Any]] = []
    circular_dependencies: list[list[str]] = []
    complexity_summary: dict[str, Any] = {}
    hub_modules: dict[str, Any] = {}
    class_relationships: list[dict[str, Any]] = []
    top_external_packages: list[dict[str, Any]] = []
    directory_summary: list[dict[str, Any]] = []
    test_files_count: int = 0
    source_files_count: int = 0
    tree_truncated: bool = False
    total_repo_files: int = 0


class ChatAskRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=2000)
    active_file_path: str | None = None


class ChatReference(BaseModel):
    file_path: str
    file_id: int | None = None
    symbol_name: str | None = None
    line_number: int | None = None
    reason: str | None = None


class ChatAskResponse(BaseModel):
    id: int
    answer: str
    llm_configured: bool
    provider: str
    model: str
    notice: str | None = None
    references: list[ChatReference] = []
    created_at: datetime


class ChatMessageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    role: str
    content: str
    references: list[dict[str, Any]] | None = None
    llm_configured: bool = False
    created_at: datetime


class AIStatusResponse(BaseModel):
    llm_configured: bool
    provider: str
    model: str

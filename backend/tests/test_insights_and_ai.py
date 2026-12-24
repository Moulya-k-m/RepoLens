from unittest.mock import MagicMock, patch
from app.analyzers.ast_parser import MultiLanguageAnalyzer, PythonASTAnalyzer
from app.analyzers.graph_builder import DependencyGraphBuilder
from app.services.github import GitHubRateLimitError, RepositoryNotFoundError


def test_multilang_js_ts_and_complexity():
    ts_code = """
import { api } from './api';
import React from 'react';

export class BaseService extends EventEmitter {
    run() {}
}

export async function processItems(items: string[]) {
    if (!items.length) return [];
    for (const item of items) {
        if (item.startsWith('a') && item.length > 2) {
            return [item];
        }
    }
    return items;
}

export const helperArrow = (x: number) => x * 2;
"""
    res = MultiLanguageAnalyzer.analyze_source("src/services/worker.ts", ts_code)
    assert res.language == "TypeScript"
    assert res.complexity >= 4
    names = {s.name: s for s in res.symbols}
    assert "BaseService" in names
    assert names["BaseService"].bases == ["EventEmitter"]
    assert "processItems" in names
    assert "helperArrow" in names
    assert len(res.imports) == 2

    builder = DependencyGraphBuilder({
        "src/services/worker.ts": res,
        "src/services/api.ts": MultiLanguageAnalyzer.analyze_source("src/services/api.ts", "export const api = {};"),
    })
    deps, graph = builder.build()
    internal = [d for d in deps if d.is_internal]
    assert len(internal) == 1
    assert internal[0].target_file == "src/services/api.ts"


def test_python_inheritance_complexity_and_cycles():
    a_code = """
from .b import func_b

class Child(ParentA, ParentB):
    def method_a(self, flag):
        if flag:
            return 1
        return 0
"""
    b_code = """
from .a import Child

def func_b():
    pass

if __name__ == "__main__":
    func_b()
"""
    res_a = PythonASTAnalyzer.analyze_source("pkg/a.py", a_code)
    res_b = PythonASTAnalyzer.analyze_source("pkg/b.py", b_code)

    assert res_b.has_main_guard is True
    assert res_b.is_entry_point is True

    cls_child = next(s for s in res_a.symbols if s.name == "Child")
    assert cls_child.bases == ["ParentA", "ParentB"]
    method_a = next(s for s in res_a.symbols if s.name == "method_a")
    assert method_a.complexity >= 2

    builder = DependencyGraphBuilder({"pkg/a.py": res_a, "pkg/b.py": res_b})
    _, graph_data = builder.build()
    assert len(graph_data["circular_dependencies"]) >= 1


@patch("app.services.analyzer_service.GitHubService")
def test_caching_insights_ai_chat_and_delete(mock_gh_cls, client):
    mock_gh = mock_gh_cls.return_value
    mock_gh.get_repository_metadata.return_value = {
        "description": "Demo service",
        "language": "Python",
        "default_branch": "main",
        "stargazers_count": 42,
        "forks_count": 7,
        "open_issues_count": 1,
    }
    mock_gh.get_file_tree_with_stats.return_value = {
        "files": [
            {"path": "README.md", "name": "README.md", "size": 50},
            {"path": "app/main.py", "name": "main.py", "size": 120},
            {"path": "app/utils.py", "name": "utils.py", "size": 80},
        ],
        "total_directories": 1,
        "total_repo_files": 3,
        "total_supported_files": 3,
        "truncated": False,
    }
    mock_gh.fetch_files_batch.return_value = {
        "README.md": "# Demo\nA sample repository.",
        "app/main.py": 'from .utils import greet\n\ndef run():\n    return greet("world")\n\nif __name__ == "__main__":\n    run()\n',
        "app/utils.py": 'import json\n\ndef greet(name: str):\n    """Greet user."""\n    return f"hi {name}"\n',
    }

    # 1. First analyze
    res1 = client.post("/api/v1/repositories/analyze", json={"url": "https://github.com/demo/app"})
    assert res1.status_code == 200
    repo_id = res1.json()["id"]
    assert res1.json()["total_directories"] == 1
    assert res1.json()["analyzed_files_count"] == 3

    # 2. Duplicate analyze without force_refresh uses cache (metadata not fetched again)
    res2 = client.post("/api/v1/repositories/analyze", json={"url": "https://github.com/demo/app"})
    assert res2.status_code == 200
    assert res2.json()["id"] == repo_id
    assert mock_gh.get_repository_metadata.call_count == 1

    # 3. Progress endpoint
    prog_res = client.get(f"/api/v1/repositories/{repo_id}/progress")
    assert prog_res.status_code == 200
    assert prog_res.json()["progress_percent"] == 100

    # 4. Insights endpoint
    ins_res = client.get(f"/api/v1/repositories/{repo_id}/insights")
    assert ins_res.status_code == 200
    ins = ins_res.json()
    assert len(ins["entry_points"]) == 1
    assert ins["entry_points"][0]["path"] == "app/main.py"
    assert any(l["language"] == "Python" for l in ins["languages"])

    # 5. Dependencies with external packages
    dep_ext = client.get(f"/api/v1/repositories/{repo_id}/dependencies?internal_only=false")
    assert dep_ext.status_code == 200
    node_ids = [n["id"] for n in dep_ext.json()["nodes"]]
    assert "ext:json" in node_ids

    # 6. Related files in file detail
    files = client.get(f"/api/v1/repositories/{repo_id}/files").json()
    main_file = next(f for f in files if f["path"] == "app/main.py")
    detail = client.get(f"/api/v1/repositories/{repo_id}/files/{main_file['id']}").json()
    assert len(detail["imports_internal"]) == 1
    assert detail["imports_internal"][0]["path"] == "app/utils.py"

    # 7. AI Assistant grounded static fallback (without key)
    ai_status = client.get("/api/v1/repositories/ai/status").json()
    assert "llm_configured" in ai_status

    chat_res = client.post(
        f"/api/v1/repositories/{repo_id}/chat",
        json={"question": "Where does execution begin?"},
    )
    assert chat_res.status_code == 200
    chat_data = chat_res.json()
    assert "app/main.py" in chat_data["answer"]
    assert len(chat_data["references"]) >= 1

    hist_res = client.get(f"/api/v1/repositories/{repo_id}/chat")
    assert hist_res.status_code == 200
    assert len(hist_res.json()) == 2

    # 8. AI Assistant with mocked Gemini key
    with patch("app.services.ai_assistant.settings.gemini_api_key", "fake-key"), \
         patch("app.services.ai_assistant.httpx.Client") as mock_http:
        mock_client_inst = MagicMock()
        mock_http.return_value.__enter__.return_value = mock_client_inst
        mock_client_inst.post.return_value = MagicMock(
            status_code=200,
            json=lambda: {"candidates": [{"content": {"parts": [{"text": "Execution starts in `app/main.py`."}]}}]},
        )
        llm_res = client.post(
            f"/api/v1/repositories/{repo_id}/chat",
            json={"question": "What does greet do?"},
        )
        assert llm_res.status_code == 200
        assert llm_res.json()["llm_configured"] is True
        assert "app/main.py" in llm_res.json()["answer"]

    # 9. Delete repository
    del_res = client.delete(f"/api/v1/repositories/{repo_id}")
    assert del_res.status_code == 204
    assert client.get(f"/api/v1/repositories/{repo_id}").status_code == 404


@patch("app.services.analyzer_service.GitHubService")
def test_github_error_status_codes(mock_gh_cls, client):
    mock_gh = mock_gh_cls.return_value
    mock_gh.get_repository_metadata.side_effect = RepositoryNotFoundError("Repository not found")
    res_404 = client.post("/api/v1/repositories/analyze", json={"url": "https://github.com/missing/repo"})
    assert res_404.status_code == 404

    mock_gh.get_repository_metadata.side_effect = GitHubRateLimitError("Rate limit exceeded")
    res_429 = client.post("/api/v1/repositories/analyze", json={"url": "https://github.com/rate/limited"})
    assert res_429.status_code == 429

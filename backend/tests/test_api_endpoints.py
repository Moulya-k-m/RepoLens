from unittest.mock import patch

def test_health_check(client):
    """Verify Phase 1 health check still works properly."""
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}

def test_analyze_invalid_url(client):
    response = client.post("/api/v1/repositories/analyze", json={"url": "https://invalid-site.com/foo/bar"})
    assert response.status_code == 400
    assert "Only GitHub repositories are supported" in response.json()["detail"]

@patch("app.services.analyzer_service.GitHubService")
def test_analyze_and_query_endpoints(mock_github_cls, client):
    # Setup mock github service
    mock_gh = mock_github_cls.return_value
    mock_gh.get_repository_metadata.return_value = {
        "description": "A test repository",
        "language": "Python",
        "default_branch": "main",
        "stargazers_count": 100,
        "forks_count": 20,
        "open_issues_count": 5
    }
    mock_gh.get_file_tree.return_value = [
        {"path": "sample/__init__.py", "name": "__init__.py", "size": 30},
        {"path": "sample/core.py", "name": "core.py", "size": 150},
    ]
    def mock_fetch(owner, repo, branch, path):
        if path == "sample/__init__.py":
            return "from .core import main_func\n"
        elif path == "sample/core.py":
            return '"""Core module."""\ndef main_func(x: int):\n    """Execute."""\n    return x + 1\n\nclass SampleClass:\n    pass\n'
        return None

    mock_gh.fetch_file_content.side_effect = mock_fetch

    # Trigger analysis
    response = client.post(
        "/api/v1/repositories/analyze",
        json={"url": "https://github.com/mock-owner/mock-repo"}
    )
    assert response.status_code == 200
    data = response.json()
    repo_id = data["id"]
    assert data["owner"] == "mock-owner"
    assert data["name"] == "mock-repo"
    assert data["status"] == "completed"
    assert data["python_files"] == 2
    assert data["total_functions"] >= 1
    assert data["total_classes"] >= 1

    # Test list repositories
    list_res = client.get("/api/v1/repositories")
    assert list_res.status_code == 200
    repos = list_res.json()
    assert len(repos) >= 1
    assert any(r["id"] == repo_id for r in repos)

    # Test get repository by id
    detail_res = client.get(f"/api/v1/repositories/{repo_id}")
    assert detail_res.status_code == 200
    assert detail_res.json()["name"] == "mock-repo"

    # Test statistics endpoint
    stats_res = client.get(f"/api/v1/repositories/{repo_id}/statistics")
    assert stats_res.status_code == 200
    stats = stats_res.json()
    assert stats["python_files"] == 2
    assert stats["total_functions"] >= 1
    assert stats["internal_dependencies"] >= 1

    # Test symbols endpoint
    sym_res = client.get(f"/api/v1/repositories/{repo_id}/symbols")
    assert sym_res.status_code == 200
    syms = sym_res.json()
    sym_names = [s["name"] for s in syms]
    assert "main_func" in sym_names
    assert "SampleClass" in sym_names

    # Test dependencies graph endpoint
    dep_res = client.get(f"/api/v1/repositories/{repo_id}/dependencies")
    assert dep_res.status_code == 200
    dep_data = dep_res.json()
    assert dep_data["total_nodes"] == 2
    assert dep_data["total_edges"] == 1
    assert dep_data["edges"][0]["source"] == "sample/__init__.py"
    assert dep_data["edges"][0]["target"] == "sample/core.py"

    # Test files list endpoint
    files_res = client.get(f"/api/v1/repositories/{repo_id}/files")
    assert files_res.status_code == 200
    files_data = files_res.json()
    assert len(files_data) == 2
    paths = [f["path"] for f in files_data]
    assert "sample/__init__.py" in paths
    assert "sample/core.py" in paths

    # Test file search
    search_res = client.get(f"/api/v1/repositories/{repo_id}/files?search=core")
    assert search_res.status_code == 200
    assert len(search_res.json()) == 1

    # Test file detail endpoint (content + symbols)
    core_file = next(f for f in files_data if f["path"] == "sample/core.py")
    detail_file_res = client.get(f"/api/v1/repositories/{repo_id}/files/{core_file['id']}")
    assert detail_file_res.status_code == 200
    detail_data = detail_file_res.json()
    assert "def main_func(x: int):" in detail_data["content"]
    assert len(detail_data["symbols"]) >= 2

    # Test file detail 404
    assert client.get(f"/api/v1/repositories/{repo_id}/files/99999").status_code == 404

    # Test 404 on nonexistent repo
    not_found_res = client.get("/api/v1/repositories/99999")
    assert not_found_res.status_code == 404

import base64
import logging
import os
import re
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlparse

import httpx

from app.core.settings import settings

logger = logging.getLogger(__name__)


class GitHubError(Exception):
    """Base exception for GitHub API errors."""
    pass


class InvalidURLError(GitHubError):
    """Raised when the repository URL is invalid."""
    pass


class RepositoryNotFoundError(GitHubError):
    """Raised when repository does not exist or is private without access."""
    pass


class GitHubRateLimitError(GitHubError):
    """Raised when GitHub API rate limit is exceeded."""
    pass


def validate_github_url(url: str) -> tuple[str, str, str]:
    """
    Validates a GitHub repository URL and extracts (owner, repo, normalized_url).
    Supports formats like:
      - https://github.com/owner/repo
      - http://github.com/owner/repo
      - github.com/owner/repo
      - https://github.com/owner/repo.git
    Rejects unsupported domains, invalid structures, etc.
    """
    if not url or not isinstance(url, str):
        raise InvalidURLError("Repository URL cannot be empty.")

    cleaned_url = url.strip()
    if not cleaned_url.startswith(("http://", "https://")):
        cleaned_url = "https://" + cleaned_url

    parsed = urlparse(cleaned_url)

    host = (parsed.hostname or "").lower()
    if host not in ("github.com", "www.github.com"):
        raise InvalidURLError(f"Only GitHub repositories are supported. Provided domain: '{host or 'none'}'")

    path_parts = [p for p in parsed.path.strip("/").split("/") if p]
    if len(path_parts) < 2:
        raise InvalidURLError("Invalid GitHub URL. Expected format: https://github.com/owner/repo")

    owner = path_parts[0]
    repo = path_parts[1]

    if repo.endswith(".git"):
        repo = repo[:-4]

    if not re.match(r"^[a-zA-Z0-9_\-\.]+$", owner) or not re.match(r"^[a-zA-Z0-9_\-\.]+$", repo):
        raise InvalidURLError(f"Invalid characters in repository identifier '{owner}/{repo}'.")

    normalized_url = f"https://github.com/{owner}/{repo}"
    return owner, repo, normalized_url


def _format_rate_limit_message(response: httpx.Response) -> str:
    reset_ts = response.headers.get("x-ratelimit-reset")
    reset_note = ""
    if reset_ts and reset_ts.isdigit():
        reset_dt = datetime.fromtimestamp(int(reset_ts), tz=timezone.utc).strftime("%H:%M:%S UTC")
        reset_note = f" Resets around {reset_dt}."
    return f"GitHub API rate limit exceeded.{reset_note} Configure GITHUB_TOKEN in .env for higher limits."


class GitHubService:
    IGNORED_DIRS = {
        ".git",
        "__pycache__",
        "node_modules",
        "venv",
        ".venv",
        "env",
        ".tox",
        ".pytest_cache",
        ".mypy_cache",
        ".ruff_cache",
        ".idea",
        ".vscode",
        "dist",
        "build",
        "coverage",
        ".next",
        ".nuxt",
        "target",
        ".eggs",
    }

    IGNORED_FILES = {
        "package-lock.json",
        "yarn.lock",
        "pnpm-lock.yaml",
        "poetry.lock",
        "pipfile.lock",
        "cargo.lock",
        "composer.lock",
    }

    IGNORED_SUFFIXES = (
        ".min.js",
        ".min.css",
        ".map",
        ".lock",
        ".pyc",
        ".pyo",
        ".png",
        ".jpg",
        ".jpeg",
        ".gif",
        ".svg",
        ".ico",
        ".woff",
        ".woff2",
        ".ttf",
        ".pdf",
        ".zip",
    )

    def __init__(self, token: str | None = None):
        self.token = token or settings.github_token
        self.headers = {
            "Accept": "application/vnd.github.v3+json",
            "User-Agent": "RepoLens-Static-Analyzer/1.0",
        }
        if self.token:
            self.headers["Authorization"] = f"Bearer {self.token}"

    def get_repository_metadata(self, owner: str, repo: str) -> dict[str, Any]:
        """Fetches repository metadata from GitHub REST API."""
        api_url = f"https://api.github.com/repos/{owner}/{repo}"
        try:
            with httpx.Client(headers=self.headers, timeout=20.0) as client:
                response = client.get(api_url)

                if response.status_code == 404:
                    raise RepositoryNotFoundError(f"Repository '{owner}/{repo}' was not found or is private.")
                elif response.status_code in (401, 403):
                    if "rate limit" in response.text.lower() or response.headers.get("x-ratelimit-remaining") == "0":
                        raise GitHubRateLimitError(_format_rate_limit_message(response))
                    raise GitHubError(f"GitHub access denied (HTTP {response.status_code}): {response.text}")
                elif response.status_code != 200:
                    raise GitHubError(f"GitHub API error (HTTP {response.status_code}): {response.text}")

                return response.json()
        except httpx.RequestError as exc:
            raise GitHubError(f"Network error while connecting to GitHub: {exc}") from exc

    def _is_supported_file(self, path: str) -> bool:
        lower_path = path.lower()
        filename = os.path.basename(lower_path)
        if filename in self.IGNORED_FILES or lower_path.endswith(self.IGNORED_SUFFIXES):
            return False
        if os.path.basename(path) in settings.important_filenames or filename in {f.lower() for f in settings.important_filenames}:
            return True
        return any(lower_path.endswith(ext) for ext in settings.supported_extensions)

    def _priority_key(self, item: dict[str, Any]) -> tuple[int, str]:
        """Prioritize primary code and key config files ahead of docs/text if repository exceeds max_files."""
        path = item["path"].lower()
        name = item["name"].lower()
        if name in ("readme.md", "package.json", "pyproject.toml", "requirements.txt", "dockerfile", "go.mod", "cargo.toml"):
            return (0, path)
        if path.endswith((".py", ".ts", ".tsx", ".js", ".jsx")):
            return (1, path)
        if path.endswith((".go", ".rs", ".java", ".rb", ".php", ".c", ".cpp", ".cs")):
            return (2, path)
        return (3, path)

    def get_file_tree_with_stats(self, owner: str, repo: str, default_branch: str) -> dict[str, Any]:
        """
        Retrieves repository file tree recursively, counts directories and total files,
        and filters supported source & config files within max_files limit.
        """
        api_url = f"https://api.github.com/repos/{owner}/{repo}/git/trees/{default_branch}?recursive=1"
        try:
            with httpx.Client(headers=self.headers, timeout=30.0) as client:
                response = client.get(api_url)
                if response.status_code == 404:
                    raise RepositoryNotFoundError(f"Branch '{default_branch}' not found for '{owner}/{repo}'.")
                elif response.status_code in (401, 403):
                    if "rate limit" in response.text.lower() or response.headers.get("x-ratelimit-remaining") == "0":
                        raise GitHubRateLimitError(_format_rate_limit_message(response))
                    raise GitHubError(f"Access error (HTTP {response.status_code}): {response.text}")
                elif response.status_code != 200:
                    raise GitHubError(f"Failed to fetch file tree (HTTP {response.status_code})")

                data = response.json()
                raw_tree = data.get("tree", [])
                truncated = bool(data.get("truncated", False))

                directories: set[str] = set()
                total_repo_files = 0
                supported_files: list[dict[str, Any]] = []

                for item in raw_tree:
                    item_type = item.get("type")
                    path = item.get("path", "")
                    parts = path.split("/")

                    # Ignore hidden/vendor directories
                    if any(p in self.IGNORED_DIRS or p.endswith(".egg-info") for p in parts[:-1]):
                        continue

                    if item_type == "tree":
                        if path and not any(p in self.IGNORED_DIRS for p in parts):
                            directories.add(path)
                        continue

                    if item_type != "blob":
                        continue

                    total_repo_files += 1
                    if len(parts) > 1:
                        for i in range(1, len(parts)):
                            directories.add("/".join(parts[:i]))

                    if self._is_supported_file(path):
                        supported_files.append({
                            "path": path,
                            "name": parts[-1],
                            "size": item.get("size", 0),
                            "sha": item.get("sha"),
                        })

                supported_files.sort(key=self._priority_key)
                limited_files = supported_files[: settings.max_files]
                limited_files.sort(key=lambda x: x["path"])

                return {
                    "files": limited_files,
                    "total_directories": len(directories),
                    "total_repo_files": total_repo_files,
                    "total_supported_files": len(supported_files),
                    "truncated": truncated or len(supported_files) > settings.max_files,
                }
        except httpx.RequestError as exc:
            raise GitHubError(f"Network error while fetching file tree: {exc}") from exc

    def get_file_tree(self, owner: str, repo: str, default_branch: str) -> list[dict[str, Any]]:
        """Backward-compatible wrapper returning filtered file items."""
        return self.get_file_tree_with_stats(owner, repo, default_branch)["files"]

    def _fetch_single_with_client(
        self,
        raw_client: httpx.Client,
        api_client: httpx.Client,
        owner: str,
        repo: str,
        default_branch: str,
        path: str,
    ) -> str | None:
        raw_url = f"https://raw.githubusercontent.com/{owner}/{repo}/{default_branch}/{path}"
        try:
            res = raw_client.get(raw_url)
            if res.status_code == 200:
                raw_bytes = res.content
                if len(raw_bytes) > settings.max_file_size_bytes:
                    return None
                if b"\x00" in raw_bytes[:1024]:
                    return None  # Skip binary files safely
                return raw_bytes.decode("utf-8", errors="replace")
        except Exception:
            pass

        api_url = f"https://api.github.com/repos/{owner}/{repo}/contents/{path}?ref={default_branch}"
        try:
            res = api_client.get(api_url)
            if res.status_code == 200:
                data = res.json()
                if data.get("size", 0) > settings.max_file_size_bytes:
                    return None
                if data.get("encoding") == "base64" and data.get("content"):
                    decoded = base64.b64decode(data["content"]).decode("utf-8", errors="replace")
                    return decoded
        except Exception:
            pass

        return None

    def fetch_file_content(self, owner: str, repo: str, default_branch: str, path: str) -> str | None:
        """
        Safely fetches content of a single source file without executing it.
        Uses raw.githubusercontent.com first, then falls back to GitHub Contents API.
        Enforces max_file_size_bytes.
        """
        raw_headers = {"User-Agent": "RepoLens/1.0"}
        if self.token:
            raw_headers["Authorization"] = f"token {self.token}"

        with (
            httpx.Client(headers=raw_headers, timeout=15.0) as raw_client,
            httpx.Client(headers=self.headers, timeout=15.0) as api_client,
        ):
            return self._fetch_single_with_client(raw_client, api_client, owner, repo, default_branch, path)

    def fetch_files_batch(
        self,
        owner: str,
        repo: str,
        default_branch: str,
        items: list[dict[str, Any]],
        max_workers: int = 8,
    ) -> dict[str, str]:
        """
        Concurrently fetches multiple files within size limits using connection pooling.
        Falls back gracefully to `fetch_file_content` when subclassed/mocked in tests.
        """
        contents: dict[str, str] = {}
        cumulative_size = 0

        eligible_items: list[dict[str, Any]] = []
        for item in items:
            sz = item.get("size", 0) or 0
            if sz > settings.max_file_size_bytes:
                continue
            if cumulative_size + sz > settings.max_repo_size_bytes:
                logger.warning("Reached max repo size limit (%d bytes)", settings.max_repo_size_bytes)
                break
            cumulative_size += sz
            eligible_items.append(item)

        if not eligible_items:
            return contents

        raw_headers = {"User-Agent": "RepoLens/1.0"}
        if self.token:
            raw_headers["Authorization"] = f"token {self.token}"

        with (
            httpx.Client(headers=raw_headers, timeout=15.0, limits=httpx.Limits(max_connections=max_workers)) as raw_client,
            httpx.Client(headers=self.headers, timeout=15.0, limits=httpx.Limits(max_connections=max_workers)) as api_client,
        ):
            with ThreadPoolExecutor(max_workers=min(max_workers, len(eligible_items))) as pool:
                future_map = {
                    pool.submit(
                        self._fetch_single_with_client,
                        raw_client,
                        api_client,
                        owner,
                        repo,
                        default_branch,
                        item["path"],
                    ): item["path"]
                    for item in eligible_items
                }
                for future in as_completed(future_map):
                    path = future_map[future]
                    try:
                        text = future.result()
                        if text is not None:
                            contents[path] = text
                    except Exception as exc:
                        logger.debug("Failed to fetch %s: %s", path, exc)

        return contents

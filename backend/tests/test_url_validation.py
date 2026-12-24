import pytest
from app.services.github import validate_github_url, InvalidURLError

def test_valid_github_urls():
    urls = [
        "https://github.com/psf/requests",
        "http://github.com/psf/requests",
        "github.com/psf/requests",
        "https://github.com/psf/requests.git",
        "https://www.github.com/psf/requests/",
        "github.com/pallets/flask",
        "https://github.com/tiangolo/fastapi.git",
    ]
    for u in urls:
        owner, repo, normalized = validate_github_url(u)
        assert owner in ("psf", "pallets", "tiangolo")
        assert repo in ("requests", "flask", "fastapi")
        assert normalized.startswith("https://github.com/")

def test_invalid_github_urls():
    invalid_urls = [
        "",
        "   ",
        "https://gitlab.com/psf/requests",
        "https://bitbucket.org/psf/requests",
        "https://github.com/psf",
        "https://github.com/",
        "https://google.com",
        "not_a_url",
        "https://github.com/invalid owner/requests",
    ]
    for u in invalid_urls:
        with pytest.raises(InvalidURLError):
            validate_github_url(u)

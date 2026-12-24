import os
from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import Field

_ROOT_ENV = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", ".env"))
_BACKEND_ENV = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".env"))


class Settings(BaseSettings):
    # GitHub personal access token (optional, for higher rate limits)
    github_token: str | None = Field(default=None, alias="GITHUB_TOKEN")

    # AI / LLM provider configuration (optional, grounded static fallback when absent)
    llm_provider: str = Field(default="gemini", alias="LLM_PROVIDER")
    gemini_api_key: str | None = Field(default=None, alias="GEMINI_API_KEY")
    gemini_model: str = Field(default="gemini-2.5-flash", alias="GEMINI_MODEL")
    openai_api_key: str | None = Field(default=None, alias="OPENAI_API_KEY")
    openai_base_url: str = Field(default="https://api.openai.com/v1", alias="OPENAI_BASE_URL")
    openai_model: str = Field(default="gpt-4o-mini", alias="OPENAI_MODEL")

    # Maximum number of files to process per repository
    max_files: int = 500

    # Maximum cumulative size (bytes) of downloaded files (15 MiB)
    max_repo_size_bytes: int = 15 * 1024 * 1024

    # Maximum size per individual file (bytes) (500 KiB)
    max_file_size_bytes: int = 500 * 1024

    # Supported source code & configuration extensions
    supported_extensions: list[str] = [
        ".py",
        ".js", ".jsx", ".mjs", ".cjs",
        ".ts", ".tsx",
        ".go", ".rs", ".java", ".rb", ".php",
        ".c", ".cpp", ".h", ".hpp", ".cs",
        ".html", ".css", ".scss", ".sql", ".sh",
        ".json", ".yml", ".yaml", ".toml", ".md", ".txt",
    ]

    # Important extensionless or special configuration filenames
    important_filenames: list[str] = [
        "Dockerfile",
        "Makefile",
        "Procfile",
        "Gemfile",
        "Rakefile",
        ".env.example",
        ".gitignore",
        "LICENSE",
    ]

    # Database URL
    database_url: str = "sqlite:///./repo_lens.db"

    model_config = SettingsConfigDict(
        env_file=[_BACKEND_ENV, _ROOT_ENV, ".env"],
        env_file_encoding="utf-8",
        extra="ignore"
    )


settings = Settings()

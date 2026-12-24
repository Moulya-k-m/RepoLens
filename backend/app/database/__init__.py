import os
import logging
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker, declarative_base
from app.core.settings import settings

logger = logging.getLogger(__name__)

# Normalize sqlite path if relative
db_url = settings.database_url
if db_url.startswith("sqlite:///./"):
    base_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
    db_file = db_url.replace("sqlite:///./", "")
    db_url = f"sqlite:///{os.path.join(base_dir, db_file)}"

engine = create_engine(
    db_url,
    connect_args={"check_same_thread": False} if "sqlite" in db_url else {}
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def ensure_schema_migrations(target_engine=engine) -> None:
    """Safely add newly introduced columns to existing SQLite tables without data loss."""
    if "sqlite" not in str(target_engine.url):
        return

    expected_columns: dict[str, list[tuple[str, str]]] = {
        "repositories": [
            ("progress_stage", "VARCHAR(64) DEFAULT 'pending'"),
            ("progress_percent", "INTEGER DEFAULT 0"),
            ("progress_message", "VARCHAR(512)"),
            ("total_directories", "INTEGER DEFAULT 0"),
            ("analyzed_files_count", "INTEGER DEFAULT 0"),
            ("insights_json", "JSON"),
        ],
        "repository_files": [
            ("complexity", "INTEGER DEFAULT 1"),
            ("role", "VARCHAR(64)"),
            ("summary", "TEXT"),
            ("is_entry_point", "BOOLEAN DEFAULT 0"),
            ("is_config", "BOOLEAN DEFAULT 0"),
        ],
        "symbols": [
            ("bases", "JSON"),
            ("complexity", "INTEGER DEFAULT 1"),
        ],
    }

    with target_engine.begin() as conn:
        for table_name, columns in expected_columns.items():
            table_exists = conn.execute(
                text("SELECT name FROM sqlite_master WHERE type='table' AND name=:t"),
                {"t": table_name},
            ).fetchone()
            if not table_exists:
                continue

            existing = {
                row[1]
                for row in conn.execute(text(f"PRAGMA table_info({table_name})")).fetchall()
            }
            for col_name, col_def in columns:
                if col_name not in existing:
                    logger.info("Migrating SQLite table %s: adding column %s", table_name, col_name)
                    conn.execute(text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_def}"))


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

from datetime import datetime, timezone
from sqlalchemy import (
    Column,
    Integer,
    String,
    Text,
    Boolean,
    DateTime,
    ForeignKey,
    JSON
)
from sqlalchemy.orm import relationship
from app.database import Base


class Repository(Base):
    __tablename__ = "repositories"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    owner = Column(String(255), nullable=False, index=True)
    name = Column(String(255), nullable=False, index=True)
    url = Column(String(512), nullable=False, unique=True, index=True)
    default_branch = Column(String(128), default="main")
    description = Column(Text, nullable=True)
    language = Column(String(64), nullable=True)
    stars_count = Column(Integer, default=0)
    forks_count = Column(Integer, default=0)
    open_issues_count = Column(Integer, default=0)

    # Status: pending, analyzing, completed, failed
    status = Column(String(32), default="pending", index=True)
    error_message = Column(Text, nullable=True)

    # Live progress tracking
    progress_stage = Column(String(64), default="pending")
    progress_percent = Column(Integer, default=0)
    progress_message = Column(String(512), nullable=True)

    # Metrics
    total_files = Column(Integer, default=0)
    total_directories = Column(Integer, default=0)
    analyzed_files_count = Column(Integer, default=0)
    python_files = Column(Integer, default=0)
    total_lines = Column(Integer, default=0)
    total_functions = Column(Integer, default=0)
    total_classes = Column(Integer, default=0)
    total_dependencies = Column(Integer, default=0)

    # Rich computed insights (languages, entry_points, circular_deps, complexity, hubs, etc.)
    insights_json = Column(JSON, nullable=True)

    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    analyzed_at = Column(DateTime, nullable=True)

    # Relationships
    files = relationship("RepositoryFile", back_populates="repository", cascade="all, delete-orphan")
    symbols = relationship("Symbol", back_populates="repository", cascade="all, delete-orphan")
    dependencies = relationship("Dependency", back_populates="repository", cascade="all, delete-orphan")
    chat_messages = relationship("ChatMessage", back_populates="repository", cascade="all, delete-orphan")


class RepositoryFile(Base):
    __tablename__ = "repository_files"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    repository_id = Column(Integer, ForeignKey("repositories.id", ondelete="CASCADE"), nullable=False, index=True)
    path = Column(String(1024), nullable=False, index=True)
    name = Column(String(255), nullable=False)
    size = Column(Integer, default=0)
    lines_count = Column(Integer, default=0)
    language = Column(String(64), default="Python")
    content = Column(Text, nullable=True)
    complexity = Column(Integer, default=1)
    role = Column(String(64), nullable=True)
    summary = Column(Text, nullable=True)
    is_entry_point = Column(Boolean, default=False)
    is_config = Column(Boolean, default=False)

    repository = relationship("Repository", back_populates="files")
    symbols = relationship("Symbol", back_populates="file", cascade="all, delete-orphan")


class Symbol(Base):
    __tablename__ = "symbols"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    repository_id = Column(Integer, ForeignKey("repositories.id", ondelete="CASCADE"), nullable=False, index=True)
    file_id = Column(Integer, ForeignKey("repository_files.id", ondelete="CASCADE"), nullable=False, index=True)

    name = Column(String(255), nullable=False, index=True)
    # Symbol type: function, method, nested_function, class
    symbol_type = Column(String(32), nullable=False, index=True)
    parent_name = Column(String(255), nullable=True)  # E.g. enclosing class name for methods
    line_number = Column(Integer, nullable=False)
    end_line_number = Column(Integer, nullable=True)
    docstring = Column(Text, nullable=True)
    arguments = Column(JSON, nullable=True)  # List of argument names
    bases = Column(JSON, nullable=True)  # Base classes for class symbols
    complexity = Column(Integer, default=1)

    repository = relationship("Repository", back_populates="symbols")
    file = relationship("RepositoryFile", back_populates="symbols")


class Dependency(Base):
    __tablename__ = "dependencies"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    repository_id = Column(Integer, ForeignKey("repositories.id", ondelete="CASCADE"), nullable=False, index=True)

    source_file = Column(String(1024), nullable=False, index=True)
    target_file = Column(String(1024), nullable=True, index=True)
    imported_module = Column(String(512), nullable=False, index=True)
    imported_symbol = Column(String(255), nullable=True)
    is_internal = Column(Boolean, default=False, index=True)
    line_number = Column(Integer, nullable=True)

    repository = relationship("Repository", back_populates="dependencies")


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    repository_id = Column(Integer, ForeignKey("repositories.id", ondelete="CASCADE"), nullable=False, index=True)
    role = Column(String(32), nullable=False)  # 'user' or 'assistant'
    content = Column(Text, nullable=False)
    references = Column(JSON, nullable=True)  # Grounded file/symbol references
    llm_configured = Column(Boolean, default=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    repository = relationship("Repository", back_populates="chat_messages")

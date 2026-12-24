"""FastAPI application entry point for RepoLens backend."""

import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database import Base, engine, ensure_schema_migrations
from app.api.repositories import router as repositories_router

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Initialize SQLite database tables and migrate existing schema cleanly on startup
    Base.metadata.create_all(bind=engine)
    ensure_schema_migrations(engine)
    yield


app = FastAPI(
    title="RepoLens Backend API",
    description="AI-powered code intelligence and repository analysis engine",
    version="1.0.0",
    lifespan=lifespan,
)

# Enable CORS for frontend development
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health", tags=["Health"])
async def health_check() -> dict:
    """Return health status."""
    return {"status": "ok"}


# Mount API v1 router
app.include_router(repositories_router, prefix="/api/v1")

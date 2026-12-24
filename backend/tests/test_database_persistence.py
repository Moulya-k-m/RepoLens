import tempfile
import os
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from app.database import Base
from app.models.repository import Repository, RepositoryFile, Symbol, Dependency

def test_sqlite_persistence_and_cascades():
    with tempfile.TemporaryDirectory() as tmpdir:
        db_path = os.path.join(tmpdir, "test_persistence.db")
        db_url = f"sqlite:///{db_path}"
        
        engine1 = create_engine(db_url)
        Base.metadata.create_all(bind=engine1)
        Session1 = sessionmaker(bind=engine1)
        
        session = Session1()
        repo = Repository(
            owner="test-owner",
            name="test-repo",
            url="https://github.com/test-owner/test-repo",
            status="completed",
            total_files=1,
            python_files=1
        )
        session.add(repo)
        session.commit()
        session.refresh(repo)

        repo_file = RepositoryFile(
            repository_id=repo.id,
            path="main.py",
            name="main.py",
            size=100,
            lines_count=10,
            language="Python"
        )
        session.add(repo_file)
        session.commit()
        session.refresh(repo_file)

        sym = Symbol(
            repository_id=repo.id,
            file_id=repo_file.id,
            name="app_start",
            symbol_type="function",
            line_number=5,
            arguments=["mode"]
        )
        session.add(sym)

        dep = Dependency(
            repository_id=repo.id,
            source_file="main.py",
            target_file=None,
            imported_module="sys",
            is_internal=False
        )
        session.add(dep)
        session.commit()
        repo_id = repo.id
        session.close()
        engine1.dispose()

        # Reopen connection (simulating server restart)
        engine2 = create_engine(db_url)
        Session2 = sessionmaker(bind=engine2)
        verify_session = Session2()

        loaded_repo = verify_session.query(Repository).filter(Repository.id == repo_id).first()
        assert loaded_repo is not None
        assert loaded_repo.name == "test-repo"
        assert len(loaded_repo.files) == 1
        assert len(loaded_repo.symbols) == 1
        assert loaded_repo.symbols[0].name == "app_start"
        assert loaded_repo.symbols[0].arguments == ["mode"]
        assert len(loaded_repo.dependencies) == 1
        assert loaded_repo.dependencies[0].imported_module == "sys"

        # Verify cascade delete
        verify_session.delete(loaded_repo)
        verify_session.commit()

        assert verify_session.query(RepositoryFile).filter(RepositoryFile.repository_id == repo_id).count() == 0
        assert verify_session.query(Symbol).filter(Symbol.repository_id == repo_id).count() == 0
        assert verify_session.query(Dependency).filter(Dependency.repository_id == repo_id).count() == 0

        verify_session.close()
        engine2.dispose()

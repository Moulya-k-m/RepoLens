from app.analyzers.ast_parser import PythonASTAnalyzer
from app.analyzers.graph_builder import DependencyGraphBuilder

def test_dependency_graph_and_resolution():
    code_init = """
from .api import get, post
"""
    code_api = """
from .models import Request, Response
import json
import httpx
"""
    code_models = """
from .utils import parse_url
"""
    code_utils = """
import urllib.parse
"""

    file_results = {
        "requests/__init__.py": PythonASTAnalyzer.analyze_source("requests/__init__.py", code_init),
        "requests/api.py": PythonASTAnalyzer.analyze_source("requests/api.py", code_api),
        "requests/models.py": PythonASTAnalyzer.analyze_source("requests/models.py", code_models),
        "requests/utils.py": PythonASTAnalyzer.analyze_source("requests/utils.py", code_utils),
    }

    builder = DependencyGraphBuilder(file_results)
    dependencies, graph_data = builder.build()

    assert graph_data["total_nodes"] == 4
    assert len(dependencies) >= 6

    # Verify internal vs external classification
    internal_deps = [d for d in dependencies if d.is_internal]
    external_deps = [d for d in dependencies if not d.is_internal]

    assert len(internal_deps) >= 3
    assert len(external_deps) >= 2  # json, httpx, urllib.parse

    # Check edges in graph
    edge_pairs = [(e["source"], e["target"]) for e in graph_data["edges"]]
    assert ("requests/__init__.py", "requests/api.py") in edge_pairs
    assert ("requests/api.py", "requests/models.py") in edge_pairs
    assert ("requests/models.py", "requests/utils.py") in edge_pairs

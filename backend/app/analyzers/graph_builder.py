import itertools
import os
import networkx as nx
from typing import Any
from app.analyzers.ast_parser import FileAnalysisResult, ParsedImport


class ResolvedDependency:
    def __init__(
        self,
        source_file: str,
        target_file: str | None,
        imported_module: str,
        imported_symbol: str | None,
        is_internal: bool,
        line_number: int | None,
    ):
        self.source_file = source_file
        self.target_file = target_file
        self.imported_module = imported_module
        self.imported_symbol = imported_symbol
        self.is_internal = is_internal
        self.line_number = line_number

    def to_dict(self) -> dict[str, Any]:
        return {
            "source_file": self.source_file,
            "target_file": self.target_file,
            "imported_module": self.imported_module,
            "imported_symbol": self.imported_symbol,
            "is_internal": self.is_internal,
            "line_number": self.line_number,
        }


class DependencyGraphBuilder:
    """
    Constructs a directed dependency graph using NetworkX based on actual import statements.
    Distinguishes internal vs external dependencies, resolves relative and absolute imports
    for Python and JS/TS, and detects cycles and architectural hubs.
    """

    JS_TS_EXTS = (".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs")

    def __init__(self, file_results: dict[str, FileAnalysisResult]):
        self.file_results = file_results
        self.graph = nx.DiGraph()

        self.file_to_module: dict[str, str] = {}
        self.module_to_file: dict[str, str] = {}
        self._build_module_mappings()

    def _build_module_mappings(self) -> None:
        """
        Maps repository file paths to Python module names.
        Examples:
          - 'requests/api.py' -> 'requests.api'
          - 'requests/__init__.py' -> 'requests'
          - 'src/foo/bar.py' -> 'src.foo.bar' and also 'foo.bar' (to handle src-layout)
        """
        for path in self.file_results.keys():
            norm_path = path.replace("\\", "/")
            if not norm_path.endswith(".py"):
                continue

            base = norm_path[:-3]
            parts = base.split("/")

            if parts[-1] == "__init__":
                module_name = ".".join(parts[:-1]) if len(parts) > 1 else parts[0]
            else:
                module_name = ".".join(parts)

            self.file_to_module[norm_path] = module_name
            self.module_to_file[module_name] = norm_path

            if parts[0] == "src" and len(parts) > 1:
                alt_module = ".".join(parts[1:])
                if parts[-1] == "__init__" and len(parts) > 2:
                    alt_module = ".".join(parts[1:-1])
                self.module_to_file[alt_module] = norm_path

    def _resolve_js_ts_import(self, norm_source: str, imp: ParsedImport) -> tuple[str | None, bool]:
        mod = imp.module
        if not mod:
            return None, False

        if mod.startswith("."):
            source_dir = os.path.dirname(norm_source).replace("\\", "/")
            joined = os.path.normpath(os.path.join(source_dir, mod)).replace("\\", "/")
            if joined.startswith("./"):
                joined = joined[2:]

            candidates = [joined]
            for ext in self.JS_TS_EXTS:
                candidates.append(f"{joined}{ext}")
                candidates.append(f"{joined}/index{ext}")

            for cand in candidates:
                if cand in self.file_results:
                    return cand, True
            return None, False

        # Support "@/..." alias pointing into src/
        if mod.startswith("@/"):
            rel = mod[2:]
            for prefix in ("src/", "frontend/src/", ""):
                base = f"{prefix}{rel}"
                candidates = [base] + [f"{base}{ext}" for ext in self.JS_TS_EXTS] + [f"{base}/index{ext}" for ext in self.JS_TS_EXTS]
                for cand in candidates:
                    if cand in self.file_results:
                        return cand, True

        return None, False

    def resolve_import(self, source_path: str, imp: ParsedImport) -> tuple[str | None, bool]:
        """
        Resolves an import statement to a target file path and whether it is internal.
        Returns (target_file, is_internal).
        """
        norm_source = source_path.replace("\\", "/")
        if norm_source.endswith(self.JS_TS_EXTS):
            return self._resolve_js_ts_import(norm_source, imp)

        source_dir = os.path.dirname(norm_source).replace("\\", "/")

        # 1. Handle relative import (level > 0)
        if imp.level > 0:
            dir_parts = [p for p in source_dir.split("/") if p]
            steps_up = imp.level - 1
            if steps_up > len(dir_parts):
                return None, False

            base_dir_parts = dir_parts[: len(dir_parts) - steps_up] if steps_up > 0 else dir_parts

            sub_parts = imp.module.split(".") if imp.module else []
            combined_parts = base_dir_parts + sub_parts

            candidate_as_file = "/".join(combined_parts) + ".py"
            candidate_as_pkg = "/".join(combined_parts) + "/__init__.py"

            if candidate_as_file in self.file_results:
                return candidate_as_file, True
            if candidate_as_pkg in self.file_results:
                return candidate_as_pkg, True

            if imp.symbol:
                symbol_parts = combined_parts + [imp.symbol]
                sym_as_file = "/".join(symbol_parts) + ".py"
                sym_as_pkg = "/".join(symbol_parts) + "/__init__.py"
                if sym_as_file in self.file_results:
                    return sym_as_file, True
                if sym_as_pkg in self.file_results:
                    return sym_as_pkg, True

            return None, False

        # 2. Handle absolute import (level == 0)
        mod = imp.module
        if not mod:
            return None, False

        if mod in self.module_to_file:
            return self.module_to_file[mod], True

        if imp.symbol:
            full_mod = f"{mod}.{imp.symbol}"
            if full_mod in self.module_to_file:
                return self.module_to_file[full_mod], True

        parts = mod.split(".")
        for i in range(len(parts), 0, -1):
            sub_mod = ".".join(parts[:i])
            if sub_mod in self.module_to_file:
                return self.module_to_file[sub_mod], True

        return None, False

    def find_circular_dependencies(self, limit: int = 20) -> list[list[str]]:
        """Find directed cycles (circular imports) in the internal dependency graph."""
        cycles: list[list[str]] = []
        try:
            for cycle in itertools.islice(nx.simple_cycles(self.graph), limit):
                if len(cycle) >= 2:
                    cycles.append(cycle)
        except Exception:
            pass
        return cycles

    def build(self) -> tuple[list[ResolvedDependency], dict[str, Any]]:
        """
        Builds the dependency graph and returns all resolved dependencies and graph data.
        """
        dependencies: list[ResolvedDependency] = []

        # Add all internal files as nodes
        for file_path, analysis in self.file_results.items():
            func_count = sum(
                1 for s in analysis.symbols if s.symbol_type in ("function", "method", "nested_function")
            )
            class_count = sum(1 for s in analysis.symbols if s.symbol_type == "class")

            self.graph.add_node(
                file_path,
                label=os.path.basename(file_path),
                type="package" if file_path.endswith("__init__.py") else "module",
                lines=analysis.lines_count,
                functions_count=func_count,
                classes_count=class_count,
                language=analysis.language,
                role=analysis.role,
                complexity=analysis.complexity,
            )

        # Process imports to create edges
        for source_file, analysis in self.file_results.items():
            for imp in analysis.imports:
                target_file, is_internal = self.resolve_import(source_file, imp)

                resolved = ResolvedDependency(
                    source_file=source_file,
                    target_file=target_file,
                    imported_module=imp.module,
                    imported_symbol=imp.symbol,
                    is_internal=is_internal,
                    line_number=imp.line_number,
                )
                dependencies.append(resolved)

                if is_internal and target_file and source_file != target_file:
                    edge_id = f"{source_file}->{target_file}"
                    if self.graph.has_edge(source_file, target_file):
                        edge_data = self.graph[source_file][target_file]
                        sym = imp.symbol or imp.module
                        if sym and sym not in edge_data.get("symbols", []):
                            edge_data["symbols"].append(sym)
                    else:
                        sym = imp.symbol or imp.module
                        symbols_list = [sym] if sym else []
                        self.graph.add_edge(
                            source_file,
                            target_file,
                            id=edge_id,
                            symbols=symbols_list,
                            is_internal=True,
                        )

        cycles = self.find_circular_dependencies()
        cycle_nodes = {node for c in cycles for node in c}

        nodes = []
        for node_id, data in self.graph.nodes(data=True):
            nodes.append(
                {
                    "id": node_id,
                    "label": data.get("label", node_id),
                    "type": data.get("type", "module"),
                    "lines": data.get("lines", 0),
                    "functions_count": data.get("functions_count", 0),
                    "classes_count": data.get("classes_count", 0),
                    "in_degree": self.graph.in_degree(node_id),
                    "out_degree": self.graph.out_degree(node_id),
                    "in_cycle": node_id in cycle_nodes,
                    "language": data.get("language", "Python"),
                    "role": data.get("role", "Module"),
                    "complexity": data.get("complexity", 1),
                }
            )

        edges = []
        for u, v, data in self.graph.edges(data=True):
            edges.append(
                {
                    "id": data.get("id", f"{u}->{v}"),
                    "source": u,
                    "target": v,
                    "symbols": data.get("symbols", []),
                    "is_internal": data.get("is_internal", True),
                }
            )

        graph_data = {
            "nodes": nodes,
            "edges": edges,
            "total_nodes": len(nodes),
            "total_edges": len(edges),
            "circular_dependencies": cycles,
        }

        return dependencies, graph_data

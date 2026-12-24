import ast
import json
import logging
import os
import re
from typing import Any

logger = logging.getLogger(__name__)

EXTENSION_LANGUAGE_MAP: dict[str, str] = {
    ".py": "Python",
    ".js": "JavaScript",
    ".jsx": "JavaScript",
    ".mjs": "JavaScript",
    ".cjs": "JavaScript",
    ".ts": "TypeScript",
    ".tsx": "TypeScript",
    ".go": "Go",
    ".rs": "Rust",
    ".java": "Java",
    ".rb": "Ruby",
    ".php": "PHP",
    ".c": "C",
    ".h": "C",
    ".cpp": "C++",
    ".hpp": "C++",
    ".cs": "C#",
    ".html": "HTML",
    ".css": "CSS",
    ".scss": "SCSS",
    ".sql": "SQL",
    ".sh": "Shell",
    ".json": "JSON",
    ".yml": "YAML",
    ".yaml": "YAML",
    ".toml": "TOML",
    ".md": "Markdown",
    ".txt": "Text",
}

CONFIG_FILENAMES: set[str] = {
    "package.json",
    "tsconfig.json",
    "vite.config.ts",
    "vite.config.js",
    "tailwind.config.js",
    "tailwind.config.ts",
    "postcss.config.js",
    "pyproject.toml",
    "setup.py",
    "setup.cfg",
    "requirements.txt",
    "requirements-dev.txt",
    "pipfile",
    "cargo.toml",
    "go.mod",
    "dockerfile",
    "docker-compose.yml",
    "docker-compose.yaml",
    "makefile",
    ".env.example",
    ".gitignore",
    "pom.xml",
    "build.gradle",
    "gemfile",
}

ENTRY_POINT_FILENAMES: set[str] = {
    "main.py",
    "app.py",
    "run.py",
    "server.py",
    "wsgi.py",
    "asgi.py",
    "manage.py",
    "cli.py",
    "__main__.py",
    "index.ts",
    "index.tsx",
    "index.js",
    "index.jsx",
    "main.ts",
    "main.tsx",
    "main.js",
    "main.jsx",
    "app.ts",
    "app.tsx",
    "app.js",
    "server.ts",
    "server.js",
    "main.go",
    "main.rs",
    "lib.rs",
}


def detect_language(path: str) -> str:
    filename = os.path.basename(path)
    lower_name = filename.lower()
    if lower_name == "dockerfile":
        return "Dockerfile"
    if lower_name == "makefile":
        return "Makefile"
    if lower_name in (".env.example", ".gitignore"):
        return "Config"
    _, ext = os.path.splitext(lower_name)
    return EXTENSION_LANGUAGE_MAP.get(ext, "Text")


class ParsedSymbol:
    def __init__(
        self,
        name: str,
        symbol_type: str,
        line_number: int,
        end_line_number: int | None = None,
        parent_name: str | None = None,
        docstring: str | None = None,
        arguments: list[str] | None = None,
        bases: list[str] | None = None,
        complexity: int = 1,
    ):
        self.name = name
        self.symbol_type = symbol_type
        self.line_number = line_number
        self.end_line_number = end_line_number
        self.parent_name = parent_name
        self.docstring = docstring
        self.arguments = arguments or []
        self.bases = bases or []
        self.complexity = complexity

    def to_dict(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "symbol_type": self.symbol_type,
            "line_number": self.line_number,
            "end_line_number": self.end_line_number,
            "parent_name": self.parent_name,
            "docstring": self.docstring,
            "arguments": self.arguments,
            "bases": self.bases,
            "complexity": self.complexity,
        }


class ParsedImport:
    def __init__(
        self,
        module: str,
        symbol: str | None = None,
        alias: str | None = None,
        level: int = 0,
        line_number: int | None = None,
    ):
        self.module = module
        self.symbol = symbol
        self.alias = alias
        self.level = level  # 0 for absolute, >0 for relative imports
        self.line_number = line_number

    def to_dict(self) -> dict[str, Any]:
        return {
            "module": self.module,
            "symbol": self.symbol,
            "alias": self.alias,
            "level": self.level,
            "line_number": self.line_number,
        }


class FileAnalysisResult:
    def __init__(self, path: str, content: str, language: str = "Python"):
        self.path = path
        self.language = language
        self.lines_count = len(content.splitlines()) if content else 0
        self.symbols: list[ParsedSymbol] = []
        self.imports: list[ParsedImport] = []
        self.syntax_error: str | None = None
        self.complexity: int = 1
        self.has_main_guard: bool = False
        self.is_entry_point: bool = False
        self.is_config: bool = False
        self.role: str = "Module"
        self.summary: str = ""
        self.package_metadata: dict[str, Any] = {}


def _compute_python_complexity(node: ast.AST) -> int:
    """Compute cyclomatic complexity approximation for a Python AST node."""
    complexity = 1
    for child in ast.walk(node):
        if isinstance(
            child,
            (
                ast.If,
                ast.For,
                ast.AsyncFor,
                ast.While,
                ast.ExceptHandler,
                ast.With,
                ast.AsyncWith,
                ast.IfExp,
            ),
        ):
            complexity += 1
        elif isinstance(child, ast.BoolOp):
            complexity += max(0, len(child.values) - 1)
        elif isinstance(child, ast.comprehension):
            complexity += 1 + len(child.ifs)
    return complexity


def _is_main_guard(node: ast.If) -> bool:
    """Check if an AST If node represents `if __name__ == "__main__":`."""
    try:
        test = node.test
        if isinstance(test, ast.Compare) and len(test.ops) == 1 and isinstance(test.ops[0], ast.Eq):
            left = test.left
            right = test.comparators[0]
            if (
                isinstance(left, ast.Name)
                and left.id == "__name__"
                and isinstance(right, ast.Constant)
                and right.value == "__main__"
            ):
                return True
            if (
                isinstance(right, ast.Name)
                and right.id == "__name__"
                and isinstance(left, ast.Constant)
                and left.value == "__main__"
            ):
                return True
    except Exception:
        pass
    return False


def _classify_file_role(path: str, language: str, result: FileAnalysisResult) -> tuple[str, bool, bool]:
    """Determine file role, whether it is an entry point, and whether it is a config file."""
    norm = path.replace("\\", "/").lower()
    filename = os.path.basename(norm)
    parts = norm.split("/")

    is_config = filename in CONFIG_FILENAMES or language in ("JSON", "YAML", "TOML", "Dockerfile", "Makefile", "Config")
    is_test = (
        any(p in ("test", "tests", "__tests__", "spec") for p in parts[:-1])
        or filename.startswith("test_")
        or filename.endswith(("_test.py", ".test.ts", ".test.tsx", ".test.js", ".test.jsx", ".spec.ts", ".spec.js"))
    )

    is_entry = result.has_main_guard or (
        filename in ENTRY_POINT_FILENAMES and not is_test
    )

    if is_entry:
        role = "Entry Point"
    elif is_test:
        role = "Test"
    elif language == "Markdown" or filename.startswith("readme"):
        role = "Documentation"
    elif is_config:
        role = "Configuration"
    elif filename == "__init__.py":
        role = "Package Init"
    elif any(k in norm for k in ("/api/", "/routes/", "/routers/", "/endpoints/", "views.py", "urls.py")):
        role = "API / Routes"
    elif any(k in norm for k in ("/models/", "/schemas/", "/entities/", "models.py", "schema.py")):
        role = "Data Model"
    elif any(k in norm for k in ("/services/", "/core/", "/controllers/", "/handlers/")):
        role = "Service / Logic"
    elif any(k in norm for k in ("/components/", "/pages/", "/hooks/", "/ui/")):
        role = "UI Component"
    elif any(k in norm for k in ("/utils/", "/helpers/", "/common/", "/lib/")):
        role = "Utility"
    else:
        role = "Module"

    return role, is_entry, is_config


def _build_file_summary(result: FileAnalysisResult) -> str:
    """Build a concise, factual summary of a file from extracted static facts."""
    parts = [f"{result.language} {result.role.lower()} ({result.lines_count} lines)"]
    classes = [s.name for s in result.symbols if s.symbol_type == "class"]
    funcs = [s.name for s in result.symbols if s.symbol_type == "function"]
    methods = [s.name for s in result.symbols if s.symbol_type == "method"]

    if classes:
        preview = ", ".join(classes[:4])
        suffix = f" (+{len(classes) - 4})" if len(classes) > 4 else ""
        parts.append(f"Defines classes: {preview}{suffix}")
    if funcs:
        preview = ", ".join(funcs[:4])
        suffix = f" (+{len(funcs) - 4})" if len(funcs) > 4 else ""
        parts.append(f"Functions: {preview}{suffix}")
    if methods and not funcs:
        parts.append(f"{len(methods)} class methods")
    if result.imports:
        parts.append(f"{len(result.imports)} imports")
    if result.syntax_error:
        parts.append(f"Parse note: {result.syntax_error}")
    return ". ".join(parts) + "."


class PythonASTAnalyzer:
    """
    Static code analyzer using Python's built-in `ast` module.
    Does NOT execute any code.
    """

    @classmethod
    def analyze_source(cls, path: str, source_code: str) -> FileAnalysisResult:
        result = FileAnalysisResult(path, source_code, language="Python")
        if not source_code or not source_code.strip():
            role, is_entry, is_config = _classify_file_role(path, "Python", result)
            result.role = role
            result.is_entry_point = is_entry
            result.is_config = is_config
            result.summary = _build_file_summary(result)
            return result

        try:
            tree = ast.parse(source_code, filename=path)
        except (SyntaxError, ValueError, MemoryError, OverflowError) as e:
            logger.warning("Syntax error in file %s: %s", path, e)
            result.syntax_error = f"SyntaxError at line {getattr(e, 'lineno', '?')}: {getattr(e, 'msg', str(e))}"
            role, is_entry, is_config = _classify_file_role(path, "Python", result)
            result.role = role
            result.is_entry_point = is_entry
            result.is_config = is_config
            result.summary = _build_file_summary(result)
            return result

        cls._extract_symbols_and_imports(tree, result)
        result.complexity = _compute_python_complexity(tree)
        role, is_entry, is_config = _classify_file_role(path, "Python", result)
        result.role = role
        result.is_entry_point = is_entry
        result.is_config = is_config
        result.summary = _build_file_summary(result)
        return result

    @classmethod
    def _extract_symbols_and_imports(cls, tree: ast.AST, result: FileAnalysisResult) -> None:
        context_stack: list[tuple[str, str]] = []

        def get_parent_info() -> tuple[str | None, str | None]:
            if not context_stack:
                return None, None
            return context_stack[-1][0], context_stack[-1][1]

        def get_function_arguments(node: ast.FunctionDef | ast.AsyncFunctionDef) -> list[str]:
            args = []
            for arg in node.args.args:
                args.append(arg.arg)
            if node.args.vararg:
                args.append(f"*{node.args.vararg.arg}")
            for arg in node.args.kwonlyargs:
                args.append(arg.arg)
            if node.args.kwarg:
                args.append(f"**{node.args.kwarg.arg}")
            return args

        def get_base_names(node: ast.ClassDef) -> list[str]:
            bases: list[str] = []
            for b in node.bases:
                try:
                    bases.append(ast.unparse(b))
                except Exception:
                    if isinstance(b, ast.Name):
                        bases.append(b.id)
            return bases

        def visit_node(node: ast.AST):
            if isinstance(node, ast.If) and _is_main_guard(node):
                result.has_main_guard = True

            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                parent_type, parent_name = get_parent_info()

                if parent_type == "class":
                    sym_type = "method"
                elif parent_type in ("function", "method", "nested_function"):
                    sym_type = "nested_function"
                else:
                    sym_type = "function"

                doc = ast.get_docstring(node)
                args = get_function_arguments(node)
                fn_complexity = _compute_python_complexity(node)

                result.symbols.append(
                    ParsedSymbol(
                        name=node.name,
                        symbol_type=sym_type,
                        line_number=node.lineno,
                        end_line_number=getattr(node, "end_lineno", node.lineno),
                        parent_name=parent_name,
                        docstring=doc,
                        arguments=args,
                        complexity=fn_complexity,
                    )
                )

                context_stack.append((sym_type, node.name))
                for child in node.body:
                    visit_node(child)
                context_stack.pop()
                return

            elif isinstance(node, ast.ClassDef):
                _, parent_name = get_parent_info()
                doc = ast.get_docstring(node)
                bases = get_base_names(node)

                result.symbols.append(
                    ParsedSymbol(
                        name=node.name,
                        symbol_type="class",
                        line_number=node.lineno,
                        end_line_number=getattr(node, "end_lineno", node.lineno),
                        parent_name=parent_name,
                        docstring=doc,
                        arguments=[],
                        bases=bases,
                        complexity=_compute_python_complexity(node),
                    )
                )

                context_stack.append(("class", node.name))
                for child in node.body:
                    visit_node(child)
                context_stack.pop()
                return

            elif isinstance(node, ast.Import):
                for alias in node.names:
                    result.imports.append(
                        ParsedImport(
                            module=alias.name,
                            symbol=None,
                            alias=alias.asname,
                            level=0,
                            line_number=node.lineno,
                        )
                    )

            elif isinstance(node, ast.ImportFrom):
                module = node.module or ""
                level = node.level or 0
                for alias in node.names:
                    result.imports.append(
                        ParsedImport(
                            module=module,
                            symbol=alias.name,
                            alias=alias.asname,
                            level=level,
                            line_number=node.lineno,
                        )
                    )

            for child in ast.iter_child_nodes(node):
                visit_node(child)

        for top_node in tree.body:
            visit_node(top_node)


class JavaScriptTSAnalyzer:
    """Lightweight regex-based static analyzer for JavaScript and TypeScript files."""

    IMPORT_RE = re.compile(
        r"""^\s*(?:import|export)\s+(?:(?P<clause>[^;'"]+?)\s+from\s+)?['"](?P<mod>[^'"]+)['"]""",
        re.MULTILINE,
    )
    REQUIRE_RE = re.compile(r"""require\(\s*['"](?P<mod>[^'"]+)['"]\s*\)""")
    CLASS_RE = re.compile(
        r"""^\s*(?:export\s+(?:default\s+)?)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)(?:\s+extends\s+([A-Za-z_$][\w$.]*))?""",
        re.MULTILINE,
    )
    FUNC_RE = re.compile(
        r"""^\s*(?:export\s+(?:default\s+)?)?(?:async\s+)?function\s*\*?\s+([A-Za-z_$][\w$]*)\s*\(([^)]*)\)""",
        re.MULTILINE,
    )
    ARROW_RE = re.compile(
        r"""^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*(?:async\s+)?\(([^)]*)\)\s*(?::[^=]+)?=>""",
        re.MULTILINE,
    )
    BRANCH_RE = re.compile(r"\b(if|else\s+if|for|while|case|catch)\b|&&|\|\||\?")

    @classmethod
    def analyze_source(cls, path: str, source_code: str, language: str) -> FileAnalysisResult:
        result = FileAnalysisResult(path, source_code, language=language)
        if not source_code or not source_code.strip():
            result.role, result.is_entry_point, result.is_config = _classify_file_role(path, language, result)
            result.summary = _build_file_summary(result)
            return result

        # Line offset helper
        def line_at(pos: int) -> int:
            return source_code[:pos].count("\n") + 1

        # Imports
        seen_imports: set[tuple[str, int]] = set()
        for m in cls.IMPORT_RE.finditer(source_code):
            mod = m.group("mod")
            ln = line_at(m.start())
            if (mod, ln) not in seen_imports:
                seen_imports.add((mod, ln))
                level = 1 if mod.startswith(".") else 0
                result.imports.append(
                    ParsedImport(module=mod, symbol=None, alias=None, level=level, line_number=ln)
                )

        for m in cls.REQUIRE_RE.finditer(source_code):
            mod = m.group("mod")
            ln = line_at(m.start())
            if (mod, ln) not in seen_imports:
                seen_imports.add((mod, ln))
                level = 1 if mod.startswith(".") else 0
                result.imports.append(
                    ParsedImport(module=mod, symbol=None, alias=None, level=level, line_number=ln)
                )

        # Classes
        for m in cls.CLASS_RE.finditer(source_code):
            name = m.group(1)
            base = m.group(2)
            ln = line_at(m.start())
            result.symbols.append(
                ParsedSymbol(
                    name=name,
                    symbol_type="class",
                    line_number=ln,
                    end_line_number=ln,
                    bases=[base] if base else [],
                )
            )

        # Named functions
        seen_funcs: set[tuple[str, int]] = set()
        for m in cls.FUNC_RE.finditer(source_code):
            name = m.group(1)
            args = [a.strip().split(":")[0].split("=")[0].strip() for a in m.group(2).split(",") if a.strip()]
            ln = line_at(m.start())
            seen_funcs.add((name, ln))
            result.symbols.append(
                ParsedSymbol(name=name, symbol_type="function", line_number=ln, end_line_number=ln, arguments=args)
            )

        for m in cls.ARROW_RE.finditer(source_code):
            name = m.group(1)
            args = [a.strip().split(":")[0].split("=")[0].strip() for a in m.group(2).split(",") if a.strip()]
            ln = line_at(m.start())
            if (name, ln) not in seen_funcs:
                result.symbols.append(
                    ParsedSymbol(name=name, symbol_type="function", line_number=ln, end_line_number=ln, arguments=args)
                )

        result.complexity = 1 + len(cls.BRANCH_RE.findall(source_code))
        result.role, result.is_entry_point, result.is_config = _classify_file_role(path, language, result)
        result.summary = _build_file_summary(result)
        return result


class MultiLanguageAnalyzer:
    """Dispatches static analysis to the appropriate language-aware analyzer."""

    GENERIC_DEF_RE = re.compile(
        r"""^\s*(?:pub\s+)?(?:async\s+)?(?:fn|func|def|class|struct|interface|trait|enum)\s+([A-Za-z_]\w*)""",
        re.MULTILINE,
    )

    @classmethod
    def analyze_source(cls, path: str, source_code: str) -> FileAnalysisResult:
        language = detect_language(path)

        if language == "Python":
            return PythonASTAnalyzer.analyze_source(path, source_code)

        if language in ("JavaScript", "TypeScript"):
            return JavaScriptTSAnalyzer.analyze_source(path, source_code, language)

        result = FileAnalysisResult(path, source_code, language=language)

        # Extract basic definitions for Go, Rust, Java, Ruby, PHP, C#, C/C++
        if language in ("Go", "Rust", "Java", "Ruby", "PHP", "C#", "C", "C++") and source_code:
            for m in cls.GENERIC_DEF_RE.finditer(source_code):
                token = m.group(0).strip().split()[0]
                sym_type = "class" if token in ("class", "struct", "interface", "trait", "enum") else "function"
                ln = source_code[: m.start()].count("\n") + 1
                result.symbols.append(
                    ParsedSymbol(name=m.group(1), symbol_type=sym_type, line_number=ln, end_line_number=ln)
                )

        # Extract package.json metadata safely
        if os.path.basename(path).lower() == "package.json" and source_code:
            try:
                pkg = json.loads(source_code)
                result.package_metadata = {
                    "name": pkg.get("name"),
                    "main": pkg.get("main"),
                    "scripts": list((pkg.get("scripts") or {}).keys()),
                    "dependencies": list((pkg.get("dependencies") or {}).keys())[:25],
                }
            except Exception:
                pass

        result.role, result.is_entry_point, result.is_config = _classify_file_role(path, language, result)
        result.summary = _build_file_summary(result)
        return result
